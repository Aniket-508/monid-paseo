import { randomUUID } from "node:crypto";
import { access, mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { quoteSchema, receiptSchema, type QuoteInput, type QuoteView, type Receipt } from "../shared/monid";
import type { Monid } from "./monid-cli";

const quoteTtl = 30 * 60_000;
const storedQuote = z.object({ quote: quoteSchema, workspaceId: z.string() });
function isRunning(status: Receipt["status"]) {
  return status === "READY" || status === "RUNNING" || status === "STOPPING";
}

async function readOptional(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}

async function exists(path: string) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return false;
    throw error;
  }
}

export class QuoteService {
  private readonly submitting = new Set<string>();

  constructor(private readonly root: string, private readonly monid: Monid, private readonly now = Date.now) {}

  async create(input: QuoteInput) {
    const [endpoint, workspace] = await Promise.all([this.monid.inspect(input), this.monid.workspace()]);
    if (!endpoint.estimate) throw new Error(`Cannot quote ${endpoint.priceType} pricing. Choose a fixed per-call tool.`);
    const id = randomUUID();
    const quote = { ...input, id, workspace: workspace.name, estimate: endpoint.estimate, expiresAt: this.now() + quoteTtl };
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    await writeFile(this.path(id, "quote"), JSON.stringify({ quote, workspaceId: workspace.id }), { flag: "wx", mode: 0o600 });
    return quote;
  }

  async read(id: string): Promise<QuoteView> {
    const { quote } = await this.load(id);
    const saved = await readOptional(this.path(id, "receipt"));
    if (saved !== undefined) {
      const previous = receiptSchema.parse(saved);
      if (!isRunning(previous.status)) return { state: "finished", quote, receipt: previous };
      const receipt = await this.monid.receipt(previous.runId);
      if (isRunning(receipt.status)) return { state: "running", quote, receipt };
      await this.saveReceipt(id, receipt);
      return { state: "finished", quote, receipt };
    }
    if (await exists(this.path(id, "claim"))) {
      return { state: this.submitting.has(id) ? "submitting" : "uncertain", quote };
    }
    return { state: this.now() >= quote.expiresAt ? "expired" : "pending", quote };
  }

  async approve(id: string): Promise<QuoteView> {
    const { quote, workspaceId } = await this.load(id);
    if (await exists(this.path(id, "claim"))) throw new Error("This quote has already been used.");
    if (this.now() >= quote.expiresAt) throw new Error("This quote expired. Create a new quote.");
    const [endpoint, workspace] = await Promise.all([this.monid.inspect(quote), this.monid.workspace()]);
    if (workspace.id !== workspaceId) throw new Error("The active Monid workspace changed. Create a new quote.");
    if (endpoint.estimate?.value !== quote.estimate.value || endpoint.estimate.currency !== quote.estimate.currency) {
      throw new Error("The published Monid price changed. Create a new quote.");
    }
    if (this.now() >= quote.expiresAt) throw new Error("This quote expired. Create a new quote.");

    try {
      // An exclusive on-disk claim survives process restart and wins only once, even across clients.
      const claim = await open(this.path(id, "claim"), "wx", 0o600);
      await claim.close();
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "EEXIST") throw new Error("This quote has already been used.");
      throw error;
    }
    this.submitting.add(id);
    try {
      const receipt = await this.monid.start(quote);
      await this.saveReceipt(id, receipt);
      return { state: isRunning(receipt.status) ? "running" : "finished", quote, receipt };
    } finally {
      // If submission or saving failed, keep the claim. Never repeat an ambiguous paid request.
      this.submitting.delete(id);
    }
  }

  private path(id: string, suffix: "quote" | "claim" | "receipt") {
    return join(this.root, `${id}.${suffix}.json`);
  }

  private async load(id: string) {
    const data = await readOptional(this.path(id, "quote"));
    if (data === undefined) throw new Error("Quote not found on this Paseo host.");
    return storedQuote.parse(data);
  }

  private async saveReceipt(id: string, receipt: Receipt) {
    const path = this.path(id, "receipt");
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temp, JSON.stringify(receipt), { mode: 0o600, flag: "wx" });
      await rename(temp, path);
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
  }
}
