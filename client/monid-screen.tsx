import { useRpc, type PluginScreenProps } from "@getpaseo/plugin/client";
import { TextInput } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { discoverRpc, inspectRpc, quoteRpc, type EndpointDetails, type EndpointRef, type EndpointSummary } from "../shared/monid";
import { buildFormToolInput, parseRawToolInput, toolInputModel } from "../shared/tool-input";
import { FlowScreen } from "./flow-board";
import { QuoteCard } from "./quote-card";
import { ToolInputForm, type ToolInputDraft } from "./tool-input-form";
import { Button, errorMessage, ErrorText, formatMoney, JsonBlock, ScreenBody, type Theme, useMonidStyles } from "./ui";

type Styles = ComponentProps<typeof Button>["styles"];

const GRID_GAP = 12;
const CARD_MIN_WIDTH = 250;
const catalogStyles = StyleSheet.create({
  hero: { padding: 20, gap: 14 },
  compactHero: { padding: 14 },
  title: { fontSize: 28 },
  compactTitle: { fontSize: 24 },
  eyebrow: { fontSize: 12, fontWeight: "700", letterSpacing: 1 },
  lead: { lineHeight: 21 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP },
  resultsHeader: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  resultsTitle: { flex: 1, minWidth: 0 },
  endpointPath: { fontSize: 13, lineHeight: 18 },
  endpointCopy: { flexGrow: 1, gap: 8 },
  endpointHeading: { gap: 3 },
  badge: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, maxWidth: "100%" },
  health: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});

const starters = ["Web search", "Extract a web page", "Research a company"];
const healthLabels = { healthy: "Healthy", stable: "Stable", degraded: "Degraded", outage: "Outage" };

export function MonidScreen({ theme, host, layout }: PluginScreenProps) {
  return <MonidHome key={host.id} theme={theme} hostId={host.id} compact={layout.compact} />;
}

function MonidHome({ theme, hostId, compact }: { theme: Theme; hostId: string; compact: boolean }) {
  const styles = useMonidStyles(theme);
  const [tab, setTab] = useState<"catalog" | "flow">("catalog");
  return (
    <View style={styles.screen}>
      <View style={[styles.content, styles.row, { paddingHorizontal: compact ? 16 : 24, paddingTop: 12 }]}>
        <Button styles={styles} label="Find a Tool" primary={tab === "catalog"} onPress={() => setTab("catalog")} />
        <Button styles={styles} label="Flow" primary={tab === "flow"} onPress={() => setTab("flow")} />
      </View>
      {tab === "catalog" ? <Catalog theme={theme} compact={compact} /> : <FlowScreen theme={theme} hostId={hostId} compact={compact} />}
    </View>
  );
}

function Catalog({ theme, compact }: { theme: Theme; compact: boolean }) {
  const styles = useMonidStyles(theme);
  const discover = useRpc(discoverRpc);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<EndpointRef | null>(null);
  const search = useMutation({ mutationFn: discover, retry: false, networkMode: "always" });

  function submitSearch(value: string) {
    const trimmed = value.trim();
    if (trimmed && !search.isPending) search.mutate({ query: trimmed });
  }

  if (selected) {
    return <EndpointInspector theme={theme} compact={compact} endpoint={selected} onBack={() => setSelected(null)} />;
  }

  return (
    <ScreenBody styles={styles} compact={compact}>
      <View style={[styles.card, catalogStyles.hero, compact && catalogStyles.compactHero]}>
        <View style={styles.list}>
          <Text style={[styles.muted, catalogStyles.eyebrow]}>MONID CATALOG</Text>
          <Text accessibilityRole="header" style={[styles.title, compact ? catalogStyles.compactTitle : catalogStyles.title]}>Find a Tool</Text>
          <Text style={[styles.text, catalogStyles.lead]}>Search by task or provider. Inspect an endpoint and get a free quote before you decide to run it.</Text>
        </View>
        <View style={styles.searchRow}>
          <TextInput
            accessibilityLabel="Search Monid endpoints"
            placeholder="What do you want to do?"
            placeholderTextColor={theme.colors.foregroundMuted}
            style={[styles.input, styles.searchInput]}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => submitSearch(query)}
            maxLength={200}
            returnKeyType="search"
          />
          <Button styles={styles} primary label="Search" disabled={!query.trim() || search.isPending} onPress={() => submitSearch(query)} />
        </View>
        {!search.data && (
          <View style={styles.row}>
            <Text style={styles.muted}>Try:</Text>
            {starters.map((starter) => (
              <Button key={starter} styles={styles} label={starter} disabled={search.isPending} onPress={() => {
                setQuery(starter);
                submitSearch(starter);
              }} />
            ))}
          </View>
        )}
      </View>
      {search.isPending && <Text accessibilityLiveRegion="polite" style={styles.text}>Searching Monid…</Text>}
      {search.isError && <ErrorText styles={styles}>{`Search failed: ${errorMessage(search.error)}`}</ErrorText>}
      {search.data && (
        <View style={styles.list}>
          <View style={catalogStyles.resultsHeader}>
            <Text accessibilityRole="header" style={[styles.heading, catalogStyles.resultsTitle]}>Results for “{search.variables?.query}”</Text>
            <Text accessibilityLiveRegion="polite" style={styles.muted}>{search.data.length} {search.data.length === 1 ? "endpoint" : "endpoints"}</Text>
          </View>
          {search.data.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.heading}>No matching endpoints</Text>
              <Text style={styles.muted}>Try a different task or search by provider name.</Text>
            </View>
          ) : (
            <ResultGrid results={search.data} compact={compact} theme={theme} styles={styles} onSelect={setSelected} />
          )}
        </View>
      )}
    </ScreenBody>
  );
}

function ResultGrid({ results, compact, theme, styles, onSelect }: {
  results: EndpointSummary[];
  compact: boolean;
  theme: Theme;
  styles: Styles;
  onSelect: (endpoint: EndpointRef) => void;
}) {
  const [width, setWidth] = useState(0);
  const columns = compact ? 1 : Math.max(1, Math.floor((width + GRID_GAP) / (CARD_MIN_WIDTH + GRID_GAP)));
  const cardWidth = columns === 1 ? "100%" : Math.floor((width - (columns - 1) * GRID_GAP) / columns);

  return (
    <View style={catalogStyles.grid} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {results.map((endpoint) => (
        <View key={`${endpoint.provider}:${endpoint.endpoint}`} style={[styles.card, { width: cardWidth }]}>
          <View style={catalogStyles.endpointCopy}>
            <View style={catalogStyles.endpointHeading}>
              <Text accessibilityRole="header" style={styles.heading}>{endpoint.providerName || endpoint.provider}</Text>
              <Text selectable style={[styles.muted, catalogStyles.endpointPath]}>{endpoint.endpoint}</Text>
            </View>
            <EndpointFacts endpoint={endpoint} theme={theme} styles={styles} />
            {endpoint.description ? <Text numberOfLines={3} style={styles.text}>{endpoint.description}</Text> : null}
          </View>
          <Text style={endpoint.estimate ? styles.text : styles.muted}>{endpointPrice(endpoint)}</Text>
          <Button
            styles={styles}
            label="Inspect"
            accessibilityLabel={`Inspect ${endpoint.providerName || endpoint.provider} ${endpoint.endpoint}`}
            onPress={() => onSelect({ provider: endpoint.provider, endpoint: endpoint.endpoint })}
          />
        </View>
      ))}
    </View>
  );
}

function endpointPrice({ estimate, priceType }: EndpointSummary) {
  if (estimate) return `Estimate: ${formatMoney(estimate)} per call`;
  return priceType === "PER_CALL"
    ? "Quote unavailable: no fixed per-call price reported."
    : `Quote unavailable: ${priceType.toLowerCase().replaceAll("_", "-") || "this"} pricing isn't fixed per call.`;
}

function runtimeLabel(ms: number) {
  if (ms < 1_000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${Number((ms / 1_000).toFixed(1))} s`;
  return `${Number((ms / 60_000).toFixed(1))} min`;
}

function EndpointFacts({ endpoint: { health, typicalRunMs, offerLabel }, theme: { colors }, styles }: {
  endpoint: EndpointSummary;
  theme: Theme;
  styles: Styles;
}) {
  if (!health && typicalRunMs === undefined && !offerLabel) return null;
  const healthColor = health === "healthy" ? colors.statusSuccess : health === "degraded" ? colors.statusWarning
    : health === "outage" ? colors.statusDanger : colors.foregroundMuted;
  return (
    <View style={styles.row}>
      {offerLabel && (
        <View style={[catalogStyles.badge, { backgroundColor: colors.surface2 }]}>
          <Text style={styles.text}>{offerLabel}</Text>
        </View>
      )}
      {health && (
        <View style={[catalogStyles.badge, catalogStyles.health, { backgroundColor: colors.surface2 }]}>
          <View style={[catalogStyles.dot, { backgroundColor: healthColor }]} />
          <Text style={styles.muted}>{healthLabels[health]}</Text>
        </View>
      )}
      {typicalRunMs !== undefined && <Text style={styles.muted}>Typical run: {runtimeLabel(typicalRunMs)}</Text>}
    </View>
  );
}

function EndpointInspector({ theme, compact, endpoint, onBack }: {
  theme: Theme;
  compact: boolean;
  endpoint: EndpointRef;
  onBack: () => void;
}) {
  const styles = useMonidStyles(theme);
  const inspect = useRpc(inspectRpc);
  const details = useQuery({
    queryKey: ["monid", "endpoint", endpoint.provider, endpoint.endpoint],
    queryFn: () => inspect(endpoint),
    retry: false,
    networkMode: "always",
    refetchOnWindowFocus: false,
  });
  const inspectStatus = details.isError ? (
    <>
      <ErrorText styles={styles}>{`Inspect failed: ${errorMessage(details.error)}`}</ErrorText>
      <Button styles={styles} label="Inspect again" disabled={details.isFetching} onPress={() => { void details.refetch(); }} />
    </>
  ) : details.isPending ? <Text accessibilityLiveRegion="polite" style={styles.text}>Inspecting endpoint…</Text> : null;

  if (details.data) {
    return (
      <EndpointInputScreen
        theme={theme}
        compact={compact}
        endpoint={details.data}
        styles={styles}
        inspectStatus={inspectStatus}
        inspectFailed={details.isError}
        onBack={onBack}
      />
    );
  }

  return (
    <ScreenBody styles={styles} compact={compact}>
      <Button styles={styles} label="Back to results" onPress={onBack} />
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Endpoint details</Text>
        <Text selectable style={styles.heading}>{endpoint.provider} · {endpoint.endpoint}</Text>
        {inspectStatus}
      </View>
    </ScreenBody>
  );
}

function EndpointInputScreen({ theme, compact, endpoint, styles, inspectStatus, inspectFailed, onBack }: {
  theme: Theme;
  compact: boolean;
  endpoint: EndpointDetails;
  styles: Styles;
  inspectStatus: ReactNode;
  inspectFailed: boolean;
  onBack: () => void;
}) {
  const create = useRpc(quoteRpc);
  const quote = useMutation({ mutationFn: create, retry: false, networkMode: "always" });
  const [draft, setDraft] = useState<ToolInputDraft>(() => {
    const model = toolInputModel(endpoint.inputSchema);
    return model ? { mode: "fields", model, fields: {} } : { mode: "raw", model: null, text: "{}" };
  });
  const [inputError, setInputError] = useState<string | null>(null);
  const [schemaExpanded, setSchemaExpanded] = useState(false);

  function createQuote() {
    if (quote.isPending || !endpoint.estimate || inspectFailed) return;
    const validated = draft.mode === "fields" ? buildFormToolInput(draft.model, draft.fields) : parseRawToolInput(draft.text);
    if (!validated.ok) {
      setInputError(validated.error);
      return;
    }
    setInputError(null);
    quote.mutate({ provider: endpoint.provider, endpoint: endpoint.endpoint, input: validated.value });
  }

  if (quote.data) {
    return (
      <ScreenBody key={quote.data.id} styles={styles} compact={compact}>
        <QuoteCard id={quote.data.id} initialQuote={quote.data} theme={theme} onBack={quote.reset} />
      </ScreenBody>
    );
  }

  return (
    <ScreenBody styles={styles} compact={compact}>
      <Button styles={styles} label="Back to results" disabled={quote.isPending} onPress={onBack} />
      <View style={styles.card}>
        <View style={catalogStyles.endpointHeading}>
          <Text accessibilityRole="header" style={styles.title}>{endpoint.providerName || endpoint.provider}</Text>
          <Text selectable style={styles.muted}>{endpoint.endpoint}</Text>
        </View>
        <EndpointFacts endpoint={endpoint} theme={theme} styles={styles} />
        {endpoint.description ? <Text style={styles.text}>{endpoint.description}</Text> : null}
        <Text style={endpoint.estimate ? styles.text : styles.muted}>{endpointPrice(endpoint)}</Text>
        {inspectStatus}
        {endpoint.inputSchema !== null && (
          <>
            <Button styles={styles} label={schemaExpanded ? "Hide input schema" : "Show input schema"} disabled={quote.isPending}
              onPress={() => setSchemaExpanded((expanded) => !expanded)} />
            {schemaExpanded && <JsonBlock styles={styles} label="Input schema" value={endpoint.inputSchema} preview />}
          </>
        )}
      </View>
      {(endpoint.estimate !== null || quote.isPending || quote.isError) && (
        <View style={styles.card}>
          <ToolInputForm
            draft={draft}
            onChange={(next) => {
              setDraft(next);
              setInputError(null);
              if (quote.isError) quote.reset();
            }}
            schemaReported={endpoint.inputSchema !== null}
            disabled={quote.isPending}
            theme={theme}
            styles={styles}
          />
          {inputError && <ErrorText styles={styles}>{inputError}</ErrorText>}
          {quote.isError && <ErrorText styles={styles}>{`Could not create quote: ${errorMessage(quote.error)}`}</ErrorText>}
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {quote.isPending ? "Creating your quote. No run has started." : "Creating a quote is free. Running requires your approval."}
          </Text>
          <Button
            styles={styles}
            primary
            label={quote.isPending ? "Creating quote…" : "Create quote"}
            disabled={!endpoint.estimate || inspectFailed || quote.isPending}
            onPress={createQuote}
          />
        </View>
      )}
    </ScreenBody>
  );
}
