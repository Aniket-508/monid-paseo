import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { MonidScreen } from "./client/monid-screen";
import { TimelineQuoteCard } from "./client/quote-card";
import { timelineQuote } from "./shared/monid";

const SCREEN_ID = "monid";

function MonidSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="Blocks"
      active={currentScreen?.screenId === SCREEN_ID}
      onPress={() => openScreen({ screenId: SCREEN_ID })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  client.addScreen({ id: SCREEN_ID, title: "Monid", Component: MonidScreen });
  client.addSidebarHeaderItem({ id: SCREEN_ID, title: "Monid", Component: MonidSidebarItem });
  client.addTimelineRenderer({ kind: "monid-quote", version: 1, schema: timelineQuote, Component: TimelineQuoteCard });
  return () => {};
}
