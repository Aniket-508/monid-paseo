import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import test, { type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { PaseoApi } from "@getpaseo/client";
import { FlowPlanner } from "../server/flow-planner";
import { FlowService } from "../server/flows";
import { MonidCli } from "../server/monid-cli";

async function attemptLaunch(t: TestContext, model: string, models: { id: string; isDefault?: boolean; isSelectable?: boolean }[]) {
  const monid = new MonidCli();
  const planner = new FlowPlanner(monid, new FlowService(tmpdir(), monid));
  t.after(() => planner.close());
  const launches: string[] = [];
  const paseo = {
    providers: {
      async listAvailable() { return { providers: [{ provider: "omp", available: true }] }; },
      async listModels(provider: string) {
        assert.equal(provider, "omp");
        return { models };
      },
    },
    agents: {
      async create({ config: { provider, toolPolicy, mcpServers } }) {
        const invalidPreapproval = toolPolicy?.preapproved.find((rule) => !Object.hasOwn(mcpServers ?? {}, rule.server));
        if (invalidPreapproval) throw new Error(`Cannot preapprove a tool on missing MCP server ${invalidPreapproval.server}.`);
        launches.push(provider);
        // Exercise model resolution without sending a prompt to a real account.
        throw new Error("Stopped before model usage.");
      },
    },
  } satisfies {
    providers: { listAvailable(): Promise<{ providers: { provider: string; available: boolean }[] }>; listModels(provider: string): Promise<{ models: typeof models }> };
    agents: Pick<PaseoApi["agents"], "create">;
  };
  const { id } = planner.start("Plan a Flow", "omp", model, paseo as unknown as PaseoApi);
  for (let i = 0; i < 100; i++) {
    const view = planner.read(id);
    if (view.state !== "planning") return { view, launches };
    await delay(5);
  }
  assert.fail("Planner did not settle.");
}

test("OMP launches the selected nested model ID without preapproving an undeclared MCP server", async (t) => {
  const { view, launches } = await attemptLaunch(t, "openrouter/openai/gpt-test", [
    { id: "anthropic/default", isDefault: true },
    { id: "openrouter/openai/gpt-test" },
  ]);
  assert.deepEqual(launches, ["omp/openrouter/openai/gpt-test"]);
  assert.deepEqual(view, { state: "failed", error: "Stopped before model usage." });
});

test("OMP never substitutes a model when the user's selection becomes unavailable", async (t) => {
  for (const models of [[{ id: "selected", isSelectable: false }, { id: "available" }], [{ id: "available" }]]) {
    const result = await attemptLaunch(t, "selected", models);
    assert.deepEqual(result.launches, []);
    assert.match(result.view.state === "failed" ? result.view.error : "", /no longer selectable for omp/);
  }
});
