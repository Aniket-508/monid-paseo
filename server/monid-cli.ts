import { execCommand } from "@getpaseo/plugin/server";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { z } from "zod";
import {
  endpointRef,
  endpointSummary,
  moneySchema,
  receiptSchema,
  type EndpointDetails,
  type EndpointRef,
  type EndpointSummary,
  type Money,
  type QuoteInput,
  type Receipt,
} from "../shared/monid";

const cliVersion = "0.2.0";
const priceSchema = z.object({ type: z.string(), amount: z.json(), currency: z.string().optional(), flatFee: z.json().optional() });
const catalogItem = endpointRef.extend({
  providerName: z.string(),
  description: z.string(),
  price: priceSchema,
  label: z.string().nullish(),
  offer: z.object({ label: z.string() }).nullish(),
  metrics: z.object({
    status: z.string(),
    runTimeMs: z.object({ p50: z.number().nonnegative().nullish() }).nullish(),
  }).nullish(),
});
const inspectResult = catalogItem.extend({ input: z.json().optional(), inputSchema: z.json().optional() });
const identityResult = z.object({ workspace: z.object({ workspaceId: z.string().min(1), name: z.string().min(1) }).optional() });
const cliError = z.object({ error: z.object({ message: z.string() }) });
const runResult = z.object({
  runId: receiptSchema.shape.runId,
  status: receiptSchema.shape.status,
  cost: moneySchema.nullish(),
  output: z.json().optional(),
  providerResponse: z.object({ httpStatus: z.number().int(), data: z.json().optional(), error: z.json().optional() }).optional(),
  error: z.union([z.string(), z.object({ message: z.string() })]).optional(),
});

export interface Monid {
  discover(query: string): Promise<EndpointSummary[]>;
  inspect(ref: EndpointRef): Promise<EndpointDetails>;
  workspace(): Promise<{ id: string; name: string }>;
  start(input: QuoteInput): Promise<Receipt>;
  receipt(runId: string): Promise<Receipt>;
}

function cliEnvironment(): NodeJS.ProcessEnv {
  const home = homedir();
  const env: NodeJS.ProcessEnv = { NO_COLOR: "1" };
  for (const key of ["HOME", "LANG", "XDG_CONFIG_HOME", "USERPROFILE", "APPDATA", "SYSTEMROOT", "COMSPEC", "PATHEXT"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const paths = (process.env.PATH ?? "").split(delimiter).filter(isAbsolute);
  paths.push(join(home, ".local", "bin"), join(home, ".volta", "bin"));
  if (process.platform === "darwin") paths.push("/opt/homebrew/bin", "/usr/local/bin");
  if (process.platform === "win32" && env.APPDATA) paths.push(join(env.APPDATA, "npm"));
  env.PATH = [...new Set(paths)].join(delimiter);
  return env;
}

function estimate(price: z.infer<typeof priceSchema>): Money | null {
  // Only a published, fixed per-call price is understood. Never treat a unit rate or a "from" price as total.
  if (price.type !== "PER_CALL" || price.flatFee != null) return null;
  const amount = typeof price.amount === "number" ? { value: price.amount, currency: price.currency } : price.amount;
  const parsed = moneySchema.safeParse(amount);
  return parsed.success ? parsed.data : null;
}

function summarize({ provider, endpoint, providerName, description, price, metrics, label, offer }: z.infer<typeof catalogItem>): EndpointSummary {
  return {
    provider,
    endpoint,
    providerName,
    description,
    priceType: price.type,
    estimate: estimate(price),
    health: endpointSummary.shape.health.safeParse(metrics?.status).data,
    typicalRunMs: metrics?.runTimeMs?.p50 ?? undefined,
    offerLabel: (offer?.label ?? label)?.trim().slice(0, 80) || undefined,
  };
}

function toReceipt(value: z.infer<typeof runResult>): Receipt {
  return {
    runId: value.runId,
    status: value.status,
    charge: value.cost ?? null,
    httpStatus: value.providerResponse?.httpStatus,
    result: value.output ?? value.providerResponse?.data ?? value.providerResponse?.error,
    error: typeof value.error === "string" ? value.error : value.error?.message,
  };
}

export class MonidCli implements Monid {
  private verified?: Promise<void>;
  private readonly env = cliEnvironment();

  constructor(private readonly executable = process.env.MONID_CLI_PATH ?? "monid") {
    if (executable !== "monid" && !isAbsolute(executable)) throw new Error("MONID_CLI_PATH must be absolute.");
  }

  private exec(args: string[]) {
    return execCommand(this.executable, args, { env: this.env, timeout: 20_000, maxBuffer: 4 * 1024 * 1024 });
  }

  private async verifyVersion() {
    let stdout: string;
    try {
      ({ stdout } = await this.exec(["--version"]));
    } catch {
      throw new Error(`Install @monid-ai/cli@${cliVersion} on the Paseo daemon host and make monid available on its PATH.`);
    }
    const reportedVersion = stripVTControlCharacters(stdout).trim().replace(/^monid\s+/iu, "");
    if (reportedVersion !== cliVersion) throw new Error(`This plugin requires @monid-ai/cli@${cliVersion} on the daemon host.`);
  }

  private async json<T extends z.ZodType>(schema: T, args: string[], acceptRunBody = false): Promise<z.output<T>> {
    this.verified ??= this.verifyVersion().catch((error: unknown) => {
      this.verified = undefined;
      throw error;
    });
    await this.verified;

    let stdout: string;
    let failed = false;
    try {
      ({ stdout } = await this.exec([...args, "--json"]));
    } catch (error) {
      if (!(error instanceof Error) || !("stdout" in error) || typeof error.stdout !== "string" || !error.stdout.trim()) {
        throw new Error("The Monid CLI did not return a response.");
      }
      stdout = error.stdout;
      failed = true;
    }

    let data: unknown;
    try {
      data = JSON.parse(stdout);
    } catch {
      throw new Error("The Monid CLI did not return valid JSON.");
    }
    const result = schema.safeParse(data);
    if (result.success && (!failed || acceptRunBody)) return result.data;
    const responseError = cliError.safeParse(data);
    if (responseError.success) throw new Error(responseError.data.error.message);
    throw new Error("The Monid CLI returned an unexpected response.");
  }

  async discover(query: string) {
    const { results } = await this.json(z.object({ results: z.array(catalogItem) }), ["discover", `--query=${query}`, "--limit", "12"]);
    return results.map(summarize);
  }

  async inspect({ provider, endpoint }: EndpointRef) {
    const result = await this.json(inspectResult, ["inspect", "--provider", provider, "--endpoint", endpoint]);
    if (result.provider !== provider || result.endpoint !== endpoint) throw new Error("Monid returned a different endpoint than requested.");
    return { ...summarize(result), inputSchema: result.input ?? result.inputSchema ?? null };
  }

  async workspace() {
    const { workspace } = await this.json(identityResult, ["whoami"]);
    if (!workspace) throw new Error("The active Monid key must belong to a workspace.");
    return { id: workspace.workspaceId, name: workspace.name };
  }

  async start({ provider, endpoint, input }: QuoteInput) {
    const args = ["run", "--provider", provider, "--endpoint", endpoint];
    for (const [flag, value] of [["--input", input.body], ["--query", input.queryParams], ["--path", input.pathParams]] as const) {
      if (value !== undefined) args.push(flag, JSON.stringify(value));
    }
    // The CLI exits nonzero for some completed provider errors. Their run bodies still carry the receipt.
    return toReceipt(await this.json(runResult, args, true));
  }

  async receipt(runId: string) {
    const receipt = toReceipt(await this.json(runResult, ["runs", "get", "--run-id", runId], true));
    if (receipt.runId !== runId) throw new Error("Monid returned a different run than requested.");
    return receipt;
  }
}
