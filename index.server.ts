import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { homedir } from "node:os";
import { join } from "node:path";
import { flowApproveRpc, flowListRpc, flowPlanRpc, flowPlanningRpc, flowProvidersRpc, flowReadRpc, flowResultRpc } from "./shared/flow";
import {
  approveRpc, discoverInput, discoverRpc, endpointRef, inspectRpc, quoteInput, quoteRpc, readQuoteRpc,
} from "./shared/monid";
import { FlowPlanner } from "./server/flow-planner";
import { FlowService } from "./server/flows";
import { MonidCli } from "./server/monid-cli";
import { QuoteService } from "./server/quotes";

export default function contribute(server: PluginServerContext) {
  const monid = new MonidCli();
  const root = join(process.env.PASEO_HOME ?? join(homedir(), ".paseo"), "plugin-data", "monid");
  const quotes = new QuoteService(root, monid);
  const flows = new FlowService(join(root, "flows"), monid);
  const planner = new FlowPlanner(monid, flows);

  server.handle(discoverRpc, ({ query }) => monid.discover(query));
  server.handle(inspectRpc, (ref) => monid.inspect(ref));
  server.handle(quoteRpc, (input) => quotes.create(input));
  server.handle(readQuoteRpc, ({ id }) => quotes.read(id));
  server.handle(approveRpc, ({ id }) => quotes.approve(id));
  server.handle(flowProvidersRpc, (_, { paseo }) => planner.providers(paseo));
  server.handle(flowPlanRpc, ({ prompt, provider, model }, { paseo }) => planner.start(prompt, provider, model, paseo));
  server.handle(flowPlanningRpc, ({ id }) => planner.read(id));
  server.handle(flowListRpc, () => flows.list());
  server.handle(flowReadRpc, ({ id }) => flows.read(id));
  server.handle(flowApproveRpc, ({ id }) => flows.approve(id));
  server.handle(flowResultRpc, ({ id, stepId }) => flows.result(id, stepId));

  const tools = [
    defineAgentTool({
      name: "monid_discover",
      description: "Search Monid's catalog for free. Use only when the user asks for Monid.",
      input: discoverInput,
      async execute({ query }) {
        return { structuredContent: await monid.discover(query) };
      },
    }),
    defineAgentTool({
      name: "monid_inspect",
      description: "Read a Monid endpoint's input schema and published pricing for free.",
      input: endpointRef,
      async execute(ref) {
        return { structuredContent: await monid.inspect(ref) };
      },
    }),
    defineAgentTool({
      name: "monid_quote",
      description: "Quote one fixed-price Monid run and post an approval card. This does not execute it.",
      input: quoteInput,
      async execute(input, { agent, paseo }) {
        const quote = await quotes.create(input);
        await paseo.agents.ref(agent.id).timeline.append({
          type: "plugin", id: quote.id, kind: "monid-quote", version: 1, data: { id: quote.id },
        });
        return {
          text: "Quote posted. Ask the user to approve it in the Monid card. Do not run the tool yourself.",
          structuredContent: { id: quote.id, estimate: quote.estimate, expiresAt: quote.expiresAt },
        };
      },
    }),
  ];
  const removeOpen = server.addHook("agent.open.before", async ({ request }) => {
    const planningTools = request.background && planner.toolsFor(request.agentId);
    if (planningTools) return { ...request, tools: [...request.tools, ...planningTools] };
    if (!request.background && request.labels["monid/enabled"] === "true") {
      return { ...request, tools: [...request.tools, ...tools] };
    }
  });
  return async () => {
    removeOpen();
    flows.close();
    await planner.close();
  };
}
