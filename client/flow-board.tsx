import { usePaseo, useRpc } from "@getpaseo/plugin/client";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  flowApproveRpc, flowListRpc, flowPlanRpc, flowPlanningRpc, flowProvidersRpc, flowReadRpc, flowResultRpc,
  type BoardStep, type FlowBoard,
} from "../shared/flow";
import { ResultCards } from "./result-cards";
import { Button, ErrorText, JsonBlock, ScreenBody, errorMessage, formatMoney, useMonidStyles, type Theme } from "./ui";

const queryOptions = { networkMode: "always", retry: false } as const;
const listKey = ["monid", "flow", "list"] as const;
const boardLabels = {
  review: "Awaiting approval", expired: "Expired", running: "Running", completed: "Completed", failed: "Needs attention", interrupted: "Interrupted",
};
const stepLabels = { pending: "Waiting", running: "Running", completed: "Completed", failed: "Failed", skipped: "Skipped" };
const layout = StyleSheet.create({
  hero: { padding: 18, gap: 12 }, title: { fontSize: 26 }, eyebrow: { fontWeight: "700", letterSpacing: 1.1 },
  editor: { minHeight: 98, textAlignVertical: "top" },
  headingRow: { flexDirection: "row", alignItems: "flex-start", flexWrap: "wrap", gap: 12, justifyContent: "space-between" },
  headingCopy: { flexGrow: 1, flexBasis: 220, minWidth: 0, gap: 6 },
  columns: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 12 },
  column: { flexBasis: 225, flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 10 },
  stage: { borderLeftWidth: 2, paddingLeft: 10, gap: 8 },
  stageHeading: { fontWeight: "700" },
  pulse: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
});

type Styles = ComponentProps<typeof Button>["styles"];

export function FlowScreen({ theme, hostId, compact }: { theme: Theme; hostId: string; compact: boolean }) {
  const styles = useMonidStyles(theme);
  const cache = useQueryClient();
  const paseo = usePaseo();
  const [prompt, setPrompt] = useState("");
  const [provider, setProvider] = useState<string>();
  const [selectedModel, setSelectedModel] = useState<string>();
  const [modelSearch, setModelSearch] = useState("");
  const [choosingModel, setChoosingModel] = useState(false);
  const [flowId, setFlowId] = useState<string>();
  const [jobId, setJobId] = useState<string>();
  const providersRpc = useRpc(flowProvidersRpc);
  const listRpc = useRpc(flowListRpc);
  const planRpc = useRpc(flowPlanRpc);
  const planningRpc = useRpc(flowPlanningRpc);
  const historyKey = [...listKey, hostId] as const;
  const providers = useQuery({ ...queryOptions, queryKey: ["monid", "flow", hostId, "providers"], queryFn: () => providersRpc({}), staleTime: 30_000 });
  const history = useQuery({ ...queryOptions, queryKey: historyKey, queryFn: () => listRpc({}), enabled: !flowId && !jobId });
  const planning = useQuery({
    ...queryOptions, queryKey: ["monid", "flow", hostId, "plan", jobId],
    queryFn: () => planningRpc({ id: jobId! }), enabled: !!jobId,
    refetchInterval: ({ state }) => state.data?.state === "planning" ? 1_000 : false,
  });
  const plan = useMutation({ ...queryOptions, mutationFn: planRpc, onSuccess: ({ id }) => setJobId(id) });
  const chosenProvider = providers.data?.find((entry) => entry.id === provider)?.id ?? providers.data?.[0]?.id;
  const models = useQuery({
    ...queryOptions, queryKey: ["monid", "flow", hostId, "models", chosenProvider],
    enabled: !!chosenProvider, staleTime: 30_000,
    queryFn: async () => {
      const { models, error } = await paseo.providers.listModels(chosenProvider!);
      if (error) throw new Error(error);
      return models?.filter((model) => model.isSelectable !== false) ?? [];
    },
  });
  const model = selectedModel === undefined
    ? models.data?.find((entry) => entry.isDefault) ?? (models.data?.length === 1 ? models.data[0] : undefined)
    : models.data?.find((entry) => entry.id === selectedModel);
  const showModels = !!models.data?.length && (choosingModel || !model);
  const filter = modelSearch.trim().toLowerCase();
  const matches = showModels ? models.data?.filter((entry) => entry.label.toLowerCase().includes(filter) || entry.id.toLowerCase().includes(filter)) : undefined;
  const pending = plan.isPending || (!!jobId && (!planning.data || planning.data.state === "planning"));
  const openId = flowId ?? (planning.data?.state === "ready" ? planning.data.flowId : undefined);

  function reset() {
    setFlowId(undefined);
    setJobId(undefined);
    plan.reset();
    void cache.invalidateQueries({ queryKey: historyKey });
  }

  if (openId) return (
    <ScreenBody styles={styles} compact={compact}>
      <Button styles={styles} label="Back to Flows" onPress={reset} />
      <Board key={openId} id={openId} hostId={hostId} styles={styles} theme={theme} compact={compact} />
    </ScreenBody>
  );

  return (
    <ScreenBody styles={styles} compact={compact}>
      <View style={[styles.card, layout.hero]}>
        <Text style={[styles.muted, layout.eyebrow]}>MONID WORKFLOWS</Text>
        <Text accessibilityRole="header" style={[styles.title, layout.title]}>Flow</Text>
        <Text style={styles.text}>Describe a task. Paseo plans the steps, then waits for you to review their inputs and combined Monid estimate.</Text>
        <TextInput
          accessibilityLabel="Flow task" placeholder="What should this Flow do?" placeholderTextColor={theme.colors.foregroundMuted}
          multiline value={prompt} onChangeText={setPrompt} maxLength={3000} editable={!pending} style={[styles.input, layout.editor]}
        />
        <Text accessibilityRole="header" style={styles.heading}>Planning agent</Text>
        {providers.isPending && <Text style={styles.muted}>Looking for available agents…</Text>}
        {providers.isError && <ErrorText styles={styles}>{`Could not load agents: ${errorMessage(providers.error)}`}</ErrorText>}
        {providers.isError && <Button styles={styles} label="Refresh agents" onPress={() => { void providers.refetch(); }} />}
        {providers.data?.length === 0 && <Text style={styles.muted}>Enable Oh My Pi (OMP) in Paseo to plan Flows. Find a Tool works without an agent.</Text>}
        <View style={styles.row}>
          {providers.data?.map(({ id, label }) => (
            <Button key={id} styles={styles} label={label} accessibilityLabel={`${label}${id === chosenProvider ? ", selected" : ""}`}
              primary={id === chosenProvider} disabled={pending} onPress={() => {
                if (id === chosenProvider) return;
                setProvider(id);
                setSelectedModel(undefined);
                setChoosingModel(false);
                setModelSearch("");
              }} />
          ))}
        </View>
        {!!chosenProvider && <Text accessibilityRole="header" style={styles.heading}>Planning model</Text>}
        {!!chosenProvider && models.isPending && <Text style={styles.muted}>Loading models…</Text>}
        {models.isError && <ErrorText styles={styles}>{`Could not load models: ${errorMessage(models.error)}`}</ErrorText>}
        {models.isError && <Button styles={styles} label="Refresh models" onPress={() => { void models.refetch(); }} />}
        {models.data?.length === 0 && <Text style={styles.muted}>This agent has no selectable models.</Text>}
        {model && <View style={styles.row}>
          <Text style={styles.text}>{model.label}</Text>
          <Button styles={styles} label={showModels ? "Close model picker" : "Change model"} disabled={pending} onPress={() => setChoosingModel(!choosingModel)} />
        </View>}
        {showModels && <View style={styles.list}>
          {!model && <Text style={styles.muted}>Choose a model you can use with this agent.</Text>}
          <TextInput accessibilityLabel="Filter planning models" placeholder="Filter models by name or ID" placeholderTextColor={theme.colors.foregroundMuted}
            style={styles.input} value={modelSearch} onChangeText={setModelSearch} editable={!pending} />
          <View style={styles.row}>
            {matches?.slice(0, 8).map((entry) => <Button key={entry.id} styles={styles} label={entry.label}
              accessibilityLabel={`Select ${entry.label} (${entry.id})`} primary={entry.id === model?.id} disabled={pending}
              onPress={() => { setSelectedModel(entry.id); setChoosingModel(false); setModelSearch(""); }} />)}
          </View>
          {matches?.length === 0 && <Text style={styles.muted}>No matching models.</Text>}
          {!!matches && matches.length > 8 && <Text style={styles.muted}>Showing 8 of {matches.length}. Filter to find a model.</Text>}
        </View>}
        <Text style={styles.muted}>Flow uses OMP with no model tools. Planning reads the Monid catalog without running it. Model usage may apply.</Text>
        {plan.isError && <ErrorText styles={styles}>{errorMessage(plan.error)}</ErrorText>}
        {planning.isError && <ErrorText styles={styles}>{errorMessage(planning.error)}</ErrorText>}
        {planning.isError && <Button styles={styles} label="Refresh planning status" onPress={() => { void planning.refetch(); }} />}
        {planning.data?.state === "failed" && <ErrorText styles={styles}>{planning.data.error}</ErrorText>}
        <Button styles={styles} primary label={pending ? "Planning…" : "Plan Flow"} disabled={!prompt.trim() || !chosenProvider || !model || pending || models.isError}
          onPress={() => { if (chosenProvider && model && !pending) plan.mutate({ prompt: prompt.trim(), provider: chosenProvider, model: model.id }); }} />
      </View>
      <Text accessibilityRole="header" style={styles.heading}>Saved Flows</Text>
      {history.isError && <ErrorText styles={styles}>{errorMessage(history.error)}</ErrorText>}
      {history.isError && <Button styles={styles} label="Refresh saved Flows" onPress={() => { void history.refetch(); }} />}
      {history.data?.length === 0 && <Text style={styles.muted}>Plans appear here after the planning agent finishes.</Text>}
      {history.data?.map((flow) => (
        <View key={flow.id} style={[styles.card, layout.headingRow]}>
          <View style={layout.headingCopy}>
            <Text style={styles.heading}>{flow.title}</Text>
            <Text style={styles.muted}>{boardLabels[flow.state]} · {formatMoney(flow.estimate)} estimated</Text>
          </View>
          <Button styles={styles} label="Open Flow" accessibilityLabel={`Open ${flow.title}`} onPress={() => setFlowId(flow.id)} />
        </View>
      ))}
    </ScreenBody>
  );
}

function Board({ id, hostId, styles, theme, compact }: { id: string; hostId: string; styles: Styles; theme: Theme; compact: boolean }) {
  const load = useRpc(flowReadRpc);
  const approve = useRpc(flowApproveRpc);
  const cache = useQueryClient();
  const key = ["monid", "flow", hostId, "board", id] as const;
  const read = useQuery({
    ...queryOptions, queryKey: key, queryFn: () => load({ id }),
    refetchInterval: ({ state }) => state.data?.state === "running" ? 1_500 : state.data?.state === "review" ? 10_000 : false,
  });
  const run = useMutation({
    ...queryOptions, mutationFn: approve,
    onMutate: () => cache.cancelQueries({ queryKey: key }),
    onSuccess: (view) => { cache.setQueryData(key, view); },
    onSettled: () => cache.invalidateQueries({ queryKey: key }),
  });
  const board = read.data;
  if (!board) return (
    <View style={styles.card}>
      {read.isError ? <>
        <ErrorText styles={styles}>{errorMessage(read.error)}</ErrorText>
        <Button styles={styles} label="Refresh Flow" onPress={() => { void read.refetch(); }} />
      </> : <Text style={styles.muted}>Loading Flow…</Text>}
    </View>
  );
  const stages = groupStages(board);
  const finished = board.steps.filter((step) => step.state === "completed").length;
  return (
    <>
      <View style={[styles.card, layout.hero]}>
        <View style={layout.headingRow}>
          <View style={layout.headingCopy}>
            <Text style={[styles.muted, layout.eyebrow]}>YOUR PLAN</Text>
            <Text accessibilityRole="header" style={[styles.title, layout.title]}>{board.title}</Text>
            <Text accessibilityLiveRegion="polite" style={styles.heading}>{boardLabels[board.state]} · {finished} of {board.steps.length} completed</Text>
          </View>
          {board.state === "review" && <Button styles={styles} primary label={run.isPending ? "Approving…" : `Run all ${board.steps.length}`}
            disabled={run.isPending || read.isError} onPress={() => { if (!run.isPending) run.mutate({ id }); }} />}
        </View>
        <Text selectable style={styles.text}>{board.prompt}</Text>
        <Text style={styles.muted}>{`Workspace: ${board.workspace} · Estimate: ${formatMoney(board.estimate)} (not a hard cap)`}</Text>
        {board.state === "review" && <Text style={styles.muted}>One approval submits the listed tools. Bindings pass selected values from earlier results to later providers; unlinked steps can run in parallel.</Text>}
        {board.state === "expired" && <Text style={styles.muted}>This estimate expired. Return to Flows and plan again.</Text>}
        {board.error && <ErrorText styles={styles}>{board.error}</ErrorText>}
        {run.isError && <ErrorText styles={styles}>{errorMessage(run.error)}</ErrorText>}
        {read.isError && <ErrorText styles={styles}>{errorMessage(read.error)}</ErrorText>}
        {read.isError && <Button styles={styles} label="Refresh Flow" onPress={() => { void read.refetch(); }} />}
      </View>
      <View style={compact ? styles.list : layout.columns}>
        {stages.map((steps, index) => (
          <View key={index} style={[!compact && layout.column, layout.stage, { borderLeftColor: theme.colors.border }]}>
            <View style={styles.row}>
              <Icon name={index === 0 ? "Play" : "GitBranch"} size={16} color={theme.colors.accent} />
              <Text style={[styles.heading, layout.stageHeading]}>{index === 0 ? "Starts together" : `After upstream steps · Stage ${index + 1}`}</Text>
            </View>
            {steps.map((step) => <StepCard key={step.id} board={board} step={step} hostId={hostId} styles={styles} theme={theme} />)}
          </View>
        ))}
      </View>
    </>
  );
}

function groupStages(board: FlowBoard) {
  const stageByStep = new Map<string, number>();
  const stages: BoardStep[][] = [];
  for (const step of board.steps) {
    let stage = 0;
    for (const link of step.bindings) stage = Math.max(stage, (stageByStep.get(link.fromStep) ?? 0) + 1);
    stageByStep.set(step.id, stage);
    (stages[stage] ??= []).push(step);
  }
  return stages;
}

function StepCard({ board, step, hostId, styles, theme }: { board: FlowBoard; step: BoardStep; hostId: string; styles: Styles; theme: Theme }) {
  const [showInput, setShowInput] = useState(true);
  const [showResult, setShowResult] = useState(false);
  const load = useRpc(flowResultRpc);
  const receipt = step.receipt;
  const result = useQuery({
    ...queryOptions,
    queryKey: ["monid", "flow", hostId, "receipt", board.id, step.id, receipt?.status],
    queryFn: () => load({ id: board.id, stepId: step.id }), enabled: showResult,
  });
  const shownReceipt = result.data ?? receipt;
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.muted}>{`STEP ${board.steps.indexOf(step) + 1}`}</Text>
        <Text style={[styles.text, layout.pulse, { backgroundColor: theme.colors.surface0 }]}>{stepLabels[step.state]}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.heading}>{step.title}</Text>
      <Text selectable style={styles.text}>{step.provider} · {step.endpoint}</Text>
      <Text style={styles.muted}>{formatMoney(step.estimate)} estimated</Text>
      {step.bindings.map((link) => {
        const source = board.steps.find(({ id }) => id === link.fromStep)?.title ?? link.fromStep;
        return (
          <View style={styles.row} key={`${link.toPart}.${link.toField}`}>
            <Icon name="Link" size={14} color={theme.colors.accent} />
            <Text selectable style={styles.muted}>{`${source} ${JSON.stringify(link.resultPath)} → ${link.toPart}.${link.toField} (${link.valueType})`}</Text>
          </View>
        );
      })}
      {showInput && <JsonBlock styles={styles} label="Fixed input" value={step.input} />}
      <Button styles={styles} label={showInput ? "Hide input" : "Show input"} onPress={() => setShowInput(!showInput)} />
      {step.error && <ErrorText styles={styles}>{step.error}</ErrorText>}
      {shownReceipt && <Text selectable style={styles.muted}>{`${shownReceipt.status} · Run ${shownReceipt.runId} · Charge: ${shownReceipt.charge ? formatMoney(shownReceipt.charge) : "not reported"}`}</Text>}
      {!!receipt && (receipt.hasResult || step.state !== "completed") && (
        <Button styles={styles} label={showResult ? "Hide result" : "Show result"} accessibilityLabel={`${showResult ? "Hide" : "Show"} result for ${step.title}`}
          onPress={() => setShowResult(!showResult)} />
      )}
      {showResult && result.isPending && <Text style={styles.muted}>Loading result…</Text>}
      {showResult && result.isError && <ErrorText styles={styles}>{errorMessage(result.error)}</ErrorText>}
      {showResult && result.data?.result !== undefined && <ResultCards styles={styles} value={result.data.result} requireReveal={false} />}
      {showResult && result.data && result.data.result === undefined && <Text style={styles.muted}>Monid did not report output for this run.</Text>}
      {showResult && (result.isError || result.data?.result === undefined && !!result.data) && <Button styles={styles} label="Refresh result" onPress={() => { void result.refetch(); }} />}
    </View>
  );
}
