import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { EndpointDetails, QuoteInput, Receipt } from "../shared/monid";
import type { Monid } from "../server/monid-cli";
import { QuoteService } from "../server/quotes";

const input = { provider: "echo", endpoint: "/say", input: { body: { text: "Approved input" } } };
const estimate = { value: 0.01, currency: "USD" };
const finished: Receipt = { runId: "run-1", status: "COMPLETED", charge: estimate, result: { text: "Approved input" } };

async function setup(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "monid-quote-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const submitted: QuoteInput[] = [];
  const price: EndpointDetails = { provider: input.provider, endpoint: input.endpoint, providerName: "Echo", description: "Echo text", priceType: "PER_CALL", estimate, inputSchema: null };
  const workspace = { id: "wallet-1", name: "Test wallet" };
  const monid: Monid = {
    async discover() { return [price]; },
    async inspect() { return price; },
    async workspace() { return workspace; },
    async start({ provider, endpoint, input }) {
      submitted.push({ provider, endpoint, input });
      return { runId: finished.runId, status: "RUNNING", charge: null };
    },
    async receipt() { return finished; },
  };
  const clock = { now: 0 };
  const open = () => new QuoteService(root, monid, () => clock.now);
  return { open, monid, price, workspace, clock, submitted };
}

test("quote is free; racing approvals across services dispatch the stored input only once", async (t) => {
  const { open, submitted } = await setup(t);
  const service = open();
  const quote = await service.create(input);
  assert.equal((await service.read(quote.id)).state, "pending");
  assert.deepEqual(submitted, []);

  const outcomes = await Promise.allSettled([service.approve(quote.id), open().approve(quote.id)]);
  assert.deepEqual(submitted, [input]);
  const approval = outcomes.find((r) => r.status === "fulfilled");
  const replay = outcomes.find((r) => r.status === "rejected");
  assert.equal(approval?.value.state, "running");
  assert.match(String(replay?.reason), /already been used/);
  assert.deepEqual(await open().read(quote.id), { state: "finished", quote, receipt: finished });
  await assert.rejects(open().approve(quote.id), /already been used/);
});

test("expiry during preflight prevents paid submission", async (t) => {
  const { open, clock, monid, price, submitted } = await setup(t);
  const service = open();
  const quote = await service.create(input);
  monid.inspect = async () => { clock.now = quote.expiresAt; return price; };
  await assert.rejects(service.approve(quote.id), /expired/);
  assert.equal((await service.read(quote.id)).state, "expired");
  assert.deepEqual(submitted, []);
});

test("new prices, unsupported pricing, and changed workspaces require a new quote", async (t) => {
  const { open, price, workspace, submitted } = await setup(t);
  const service = open();
  const quote = await service.create(input);
  price.estimate = { ...estimate, value: 0.02 };
  await assert.rejects(service.approve(quote.id), /price changed/);
  price.estimate = null;
  price.priceType = "PER_RESULT";
  await assert.rejects(service.create(input), /Cannot quote PER_RESULT/);
  price.estimate = estimate;
  workspace.id = "wallet-2";
  await assert.rejects(service.approve(quote.id), /workspace changed/);
  assert.deepEqual(submitted, []);
});

test("an ambiguous submission stays consumed after a restart", async (t) => {
  const { open, monid, submitted } = await setup(t);
  const service = open();
  const quote = await service.create(input);
  const start = monid.start;
  monid.start = async (approved) => { await start(approved); throw new Error("Connection dropped"); };
  await assert.rejects(service.approve(quote.id), /Connection dropped/);
  assert.equal((await open().read(quote.id)).state, "uncertain");
  await assert.rejects(open().approve(quote.id), /already been used/);
  assert.equal(submitted.length, 1);
});
