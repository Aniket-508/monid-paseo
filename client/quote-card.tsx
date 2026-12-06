import { useRpc, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import type { z } from "zod";
import { approveRpc, readQuoteRpc, type Quote, type QuoteView, type timelineQuote } from "../shared/monid";
import { ResultCards } from "./result-cards";
import { Button, errorMessage, ErrorText, formatMoney, JsonBlock, type Theme, useMonidStyles } from "./ui";

const POLL_MS = 2_000;

function useExpiry(expiresAt: number | undefined) {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (expiresAt === undefined) return;
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      setElapsed(true);
      return;
    }
    const timer = setTimeout(() => setElapsed(true), remaining);
    return () => clearTimeout(timer);
  }, [expiresAt]);
  return elapsed || (expiresAt !== undefined && expiresAt <= Date.now());
}

export function QuoteCard({ id, initialQuote, theme, onBack }: {
  id: string;
  initialQuote?: Quote;
  theme: Theme;
  onBack?: () => void;
}) {
  const styles = useMonidStyles(theme);
  const [hideIdentifiers, setHideIdentifiers] = useState(false);
  const read = useRpc(readQuoteRpc);
  const approve = useRpc(approveRpc);
  const cache = useQueryClient();
  const queryKey = ["monid", "quote", id] as const;
  const queryFilter = { queryKey, exact: true };
  const mutationKey = [...queryKey, "approve"] as const;
  const mutationFilter = { mutationKey, exact: true };

  const quoteRead = useQuery<QuoteView>({
    queryKey,
    queryFn: () => read({ id }),
    initialData: initialQuote && { state: "pending", quote: initialQuote },
    retry: false,
    networkMode: "always",
    refetchInterval({ state }) {
      return state.status !== "error" && (state.data?.state === "running" || state.data?.state === "submitting")
        ? POLL_MS : false;
    },
  });
  const view = quoteRead.data;
  const expired = useExpiry(view?.state === "pending" ? view.quote.expiresAt : undefined);

  const approval = useMutation({
    mutationKey,
    retry: false,
    networkMode: "always",
    async mutationFn() {
      // A read started before approval must not overwrite the authoritative approval result.
      await cache.cancelQueries(queryFilter);
      try {
        const next = await approve({ id });
        await cache.cancelQueries(queryFilter);
        cache.setQueryData(queryKey, next);
        return next;
      } catch (error) {
        // A transport failure does not say whether Monid saw the request. Read, never resubmit.
        void cache.invalidateQueries(queryFilter);
        throw error;
      }
    },
  });
  const [attempt] = useMutationState({ filters: mutationFilter, select: (mutation) => mutation.state });
  const approving = attempt?.status === "pending";

  function run() {
    const latest = cache.getQueryData<QuoteView>(queryKey);
    if (latest?.state !== "pending" || latest.quote.expiresAt <= Date.now() ||
        cache.getQueryState(queryKey)?.status === "error" ||
        cache.getMutationCache().find(mutationFilter)) return;
    approval.mutate();
  }

  const receipt = view && "receipt" in view ? view.receipt : undefined;
  const status = (() => {
    if (approving) return "Submitting approval…";
    switch (view?.state) {
      case "pending": return expired ? "Expired" : "Awaiting approval";
      case "expired": return "Expired";
      case "submitting": return "Submitting to Monid…";
      case "running": return "Run in progress";
      case "finished": return "Run finished";
      case "uncertain": return "Submission uncertain";
      default: return quoteRead.isError ? "Quote unavailable" : "Loading quote…";
    }
  })();

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Monid quote</Text>
      <Text accessibilityLiveRegion="polite" style={styles.heading}>{status}</Text>
      {attempt?.status === "error" && (
        <ErrorText styles={styles}>{`Approval failed: ${errorMessage(attempt.error)}`}</ErrorText>
      )}
      {quoteRead.isError && (
        <>
          <ErrorText styles={styles}>{`Could not read quote: ${errorMessage(quoteRead.error)}`}</ErrorText>
          <Button styles={styles} label="Refresh quote" disabled={quoteRead.isFetching} onPress={() => { void quoteRead.refetch(); }} />
        </>
      )}
      {view && (
        <>
          <Button
            styles={styles}
            label={hideIdentifiers ? "Show workspace and run ID" : "Hide workspace and run ID"}
            onPress={() => setHideIdentifiers(!hideIdentifiers)}
          />
          <Text selectable={!hideIdentifiers} style={styles.text}>Workspace: {hideIdentifiers ? "Hidden" : view.quote.workspace}</Text>
          <Text selectable style={styles.text}>Endpoint: {view.quote.provider} · {view.quote.endpoint}</Text>
          <Text selectable style={styles.text}>Estimate: {formatMoney(view.quote.estimate)} (not a hard cap)</Text>
          <Text selectable style={styles.muted}>Quote expiry: {new Date(view.quote.expiresAt).toISOString()}</Text>
          <JsonBlock styles={styles} label="Exact input" value={view.quote.input} />
          {view.state === "uncertain" && (
            <ErrorText styles={styles}>Monid may have received this run. Do not resubmit; check Monid for the outcome.</ErrorText>
          )}
          {view.state === "pending" && attempt?.status === "error" && (
            <Text style={styles.muted}>This quote cannot be approved again here. If Monid did not receive a run, return to the input and create a new quote.</Text>
          )}
          {view.state === "pending" && !expired && !attempt && (
            <>
              <Text style={styles.muted}>Approval submits this exact input to Monid and may incur a charge.</Text>
              <Button styles={styles} primary label="Approve and run" disabled={quoteRead.isError} onPress={run} />
            </>
          )}
          {receipt && (
            <View style={styles.list}>
              <Text accessibilityRole="header" style={styles.heading}>Monid receipt</Text>
              <Text selectable={!hideIdentifiers} style={styles.text}>Run ID: {hideIdentifiers ? "Hidden" : receipt.runId}</Text>
              <Text accessibilityLiveRegion="polite" selectable style={styles.text}>Status: {receipt.status}</Text>
              <Text selectable style={styles.text}>Monid charge: {receipt.charge === null ? "Not reported" : formatMoney(receipt.charge)}</Text>
              {receipt.httpStatus !== undefined && <Text style={styles.muted}>HTTP status: {receipt.httpStatus}</Text>}
              {receipt.error && <ErrorText styles={styles}>{receipt.error}</ErrorText>}
              {receipt.result !== undefined && (
                <ResultCards
                  key={`${receipt.runId}:${hideIdentifiers}`}
                  styles={styles}
                  value={receipt.result}
                  requireReveal={hideIdentifiers}
                />
              )}
            </View>
          )}
        </>
      )}
      {onBack && <Button styles={styles} label="Back to endpoint input" disabled={approving} onPress={onBack} />}
    </View>
  );
}

export function TimelineQuoteCard({ item, theme }: PluginTimelineItemProps<z.output<typeof timelineQuote>>) {
  return <QuoteCard key={item.data.id} id={item.data.id} theme={theme} />;
}
