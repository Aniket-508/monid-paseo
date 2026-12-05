import type { PluginClientContext } from "@getpaseo/plugin/client";

// Monid UI contributions are added here in later phases:
//   - addWorkspacePanel / addAgentPanel   (Flow board, Studio)
//   - addComposerPillItem                 (balance chip)
//   - addTimelineTransformer/Renderer     (quote + receipt cards)
//   - addHeaderButton, addSettingsScreen, addSlashCommand, addCommandCenterItem
//
// Client code runs on desktop, web, and mobile (React Native, no DOM/CSS).
export default function contribute(client: PluginClientContext) {
  return () => {};
}
