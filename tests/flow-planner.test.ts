import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { PaseoApi } from "@getpaseo/client";
import { FlowPlanner } from "../server/flow-planner";
import { FlowService } from "../server/flows";
import type { Monid } from "../server/monid-cli";
import type { EndpointDetails } from "../shared/monid";

const model = "openai-codex/gpt-test";
const detail: EndpointDetails = {
  provider: "catalog", endpoint: "/free/search", providerName: "Search", description: "Find public pages.",
  priceType: "PER_CALL", estimate: { value: 0, currency: "USD" }, inputSchema: null,
};
const steps = ["one", "two"].map((id) => ({
  id, title: `Search ${id}`, provider: detail.provider, endpoint: detail.endpoint,
  input: { queryParams: { query: id } }, bindings: [],
}));

async function setup(t: TestContext, answers: string[], selectable = true) {
  const root = await mkdtemp(join(tmpdir(), "monid-plan-test-"));
  const queries: string[] = [];
  const completions: string[] = [];
  let submissions = 0;
  const monid: Monid = {
    async discover(query) { queries.push(query); return [detail]; },
    async inspect() { return detail; },
    async workspace() { return { id: "wallet", name: "Sample" }; },
    async start() { submissions++; throw new Error("Planning must not start a run."); },
    async receipt() { throw new Error("Planning must not fetch a receipt."); },
  };
  const flows = new FlowService(root, monid);
  const planner = new FlowPlanner(monid, flows, async (_cwd, selected, prompt) => {
    assert.equal(selected, model);
    completions.push(prompt);
    const reply = answers.shift();
    assert.ok(reply, "Unexpected request to the model.");
    return reply;
  });
  t.after(async () => { planner.close(); await rm(root, { recursive: true, force: true }); });
  // The planner only receives provider discovery; there are no Paseo agent actions in this fixture.
  const paseo = { providers: {
    async listAvailable() { return { providers: [{ provider: "omp", available: true }, { provider: "claude", available: true }] }; },
    async listModels() { return { models: [{ id: model, isSelectable: selectable }] }; },
  } } as unknown as PaseoApi;

  async function plan() {
    const { id } = planner.start("Find two public pages", "omp", model, paseo);
    for (let i = 0; i < 100; i++) {
      const view = planner.read(id);
      if (view.state !== "planning") return view;
      await delay(5);
    }
    assert.fail("Planner did not settle.");
  }

  return { flows, planner, paseo, plan, queries, completions, get submissions() { return submissions; } };
}

test("restricted planning turns inspected catalog data into an unapproved zero-cost Flow", async (t) => {
  const ctx = await setup(t, ['["free web search","free web search"]', JSON.stringify({ title: "Search twice", steps })]);
  const result = await ctx.plan();
  assert.equal(result.state, "ready");
  const board = await ctx.flows.read(result.flowId);
  assert.equal(board.state, "review");
  assert.equal(board.estimate.value, 0);
  assert.deepEqual(ctx.queries, ["free web search"]);
  assert.match(ctx.completions[1]!, /Find public pages/);
  assert.equal(ctx.submissions, 0);
});

test("model output cannot plan an uninspected endpoint or submit anything", async (t) => {
  const draft = { title: "Search twice", steps: [steps[0], { ...steps[1], endpoint: "/unexpected" }] };
  const ctx = await setup(t, ['["search"]', JSON.stringify(draft)]);
  assert.deepEqual(await ctx.plan(), { state: "failed", error: "The planner proposed a tool outside the inspected catalog. No calls were submitted." });
  assert.deepEqual(await ctx.flows.list(), []);
  assert.equal(ctx.submissions, 0);
});

test("providers without enforced restriction and deselected models do not launch", async (t) => {
  const ctx = await setup(t, [], false);
  assert.deepEqual(await ctx.planner.providers(ctx.paseo), [{ id: "omp", label: "OMP" }]);
  assert.throws(() => ctx.planner.start("Make a plan", "claude", model, ctx.paseo), /only supports restricted OMP/);
  const result = await ctx.plan();
  assert.equal(result.state, "failed");
  assert.match(result.error, /no longer selectable/);
  assert.deepEqual(ctx.completions, []);
  assert.deepEqual(ctx.queries, []);
});
