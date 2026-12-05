import type { PluginServerContext } from "@getpaseo/plugin/server";

// Monid server contributions are added here in later phases:
//   - registerUsageSource     (Monid balance in the native Usage pane)
//   - addHook("agent.open.before")    (inject Monid MCP + budget policy)
//   - addHook("agent.permission.before") (spend guard)
//   - addHook("agent.turn.after")     (meter usage)
//   - RPC handlers + notifications + balance watcher
export default function contribute(server: PluginServerContext) {
  return () => {};
}
