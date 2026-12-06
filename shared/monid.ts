import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const endpointRef = z.object({
  provider: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/),
  endpoint: z.string().regex(/^\/[^\s\x00-\x1f]{0,299}$/u),
});

const currency = z.string().regex(/^[A-Z]{3}$/);
export const moneySchema = z.object({ value: z.number().nonnegative(), currency });

const jsonObject = z.record(z.string(), z.json());
export const runInput = z.strictObject({
  body: jsonObject.optional(),
  queryParams: jsonObject.optional(),
  pathParams: jsonObject.optional(),
}).refine((value) => JSON.stringify(value).length <= 12_000, "Run input exceeds 12,000 characters.");

export const discoverInput = z.object({ query: z.string().trim().min(1).max(200) });
export const quoteInput = endpointRef.extend({ input: runInput });
const quoteId = z.object({ id: z.uuid() });

export const endpointSummary = endpointRef.extend({
  providerName: z.string(),
  description: z.string(),
  priceType: z.string(),
  estimate: moneySchema.nullable(),
  health: z.enum(["healthy", "stable", "degraded", "outage"]).optional(),
  typicalRunMs: z.number().nonnegative().optional(),
  offerLabel: z.string().optional(),
});
export const endpointDetails = endpointSummary.extend({ inputSchema: z.json().nullable() });
export const quoteSchema = quoteInput.extend({
  id: quoteId.shape.id,
  workspace: z.string(),
  estimate: moneySchema,
  expiresAt: z.number().int(),
});

export const receiptSchema = z.object({
  runId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),
  status: z.enum(["READY", "RUNNING", "STOPPING", "COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"]),
  charge: moneySchema.nullable(),
  httpStatus: z.number().int().optional(),
  result: z.json().optional(),
  error: z.string().optional(),
});

export const quoteView = z.discriminatedUnion("state", [
  z.object({ state: z.enum(["pending", "expired", "submitting", "uncertain"]), quote: quoteSchema }),
  z.object({ state: z.enum(["running", "finished"]), quote: quoteSchema, receipt: receiptSchema }),
]);

export type EndpointRef = z.infer<typeof endpointRef>;
export type EndpointSummary = z.infer<typeof endpointSummary>;
export type EndpointDetails = z.infer<typeof endpointDetails>;
export type RunInput = z.infer<typeof runInput>;
export type QuoteInput = z.infer<typeof quoteInput>;
export type Money = z.infer<typeof moneySchema>;
export type Quote = z.infer<typeof quoteSchema>;
export type Receipt = z.infer<typeof receiptSchema>;
export type QuoteView = z.infer<typeof quoteView>;

export const discoverRpc = defineRpc({ name: "catalog.discover", input: discoverInput, output: z.array(endpointSummary) });
export const inspectRpc = defineRpc({ name: "catalog.inspect", input: endpointRef, output: endpointDetails });
export const quoteRpc = defineRpc({ name: "quote.create", input: quoteInput, output: quoteSchema });
export const readQuoteRpc = defineRpc({ name: "quote.read", input: quoteId, output: quoteView });
export const approveRpc = defineRpc({ name: "quote.approve", input: quoteId, output: quoteView });
export const timelineQuote = z.object({ id: quoteId.shape.id });
