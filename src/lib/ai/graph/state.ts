
import { Annotation } from "@langchain/langgraph";
import type { ChatMessage } from "../memory";
import type { NLUResult } from "../nlu";
import type { RetrievalPlan } from "../types/planner";
import type { ReasoningResult } from "../types/reasoning";

export type AgentRoute =
  | "QUOTE_DETAILS"
  | "PROCUREMENT_ANALYSIS"
  | "INVALID_EVIDENCE"
  | "SHOW_ALL_PRODUCTS"
  | "SHOW_ALL_VENDORS"
  | "SHOW_ALL_QUOTES"
  | "SHOW_ALL_ORDERS"
  | "PROCUREMENT_RESULT"
  | "VENDOR_COMPARISON"
  | "QUOTE_LINE_DETAILS"
  | "REASONING"
  | "FALLBACK";

function replaceState<T>(_current: T, update: T): T {
  return update;
}

export const CatalogixAgentState = Annotation.Root({
  userMessage: Annotation<string>(),

  history: Annotation<ChatMessage[]>({
    value: replaceState,
    default: () => [],
  }),

  rewrittenQuery: Annotation<string>({
    value: replaceState,
    default: () => "",
  }),

  nlu: Annotation<NLUResult | null>({
    value: replaceState,
    default: () => null,
  }),

  plan: Annotation<RetrievalPlan | null>({
    value: replaceState,
    default: () => null,
  }),

  evidence: Annotation<any>({
    value: replaceState,
    default: () => null,
  }),

  rankedData: Annotation<any>({
    value: replaceState,
    default: () => null,
  }),

  validation: Annotation<{
    valid: boolean;
    confidence: number;
    reason: string;
  } | null>({
    value: replaceState,
    default: () => null,
  }),

  requestedQuoteNumber: Annotation<string | null>({
    value: replaceState,
    default: () => null,
  }),

  selectedQuote: Annotation<any>({
    value: replaceState,
    default: () => null,
  }),

  procurementResult: Annotation<any>({
    value: replaceState,
    default: () => null,
  }),

  reasoningResult: Annotation<ReasoningResult | null>({
    value: replaceState,
    default: () => null,
  }),

  route: Annotation<AgentRoute | null>({
    value: replaceState,
    default: () => null,
  }),

  response: Annotation<string>({
    value: replaceState,
    default: () => "",
  }),

  error: Annotation<string | null>({
    value: replaceState,
    default: () => null,
  }),
});

export type CatalogixAgentStateType =
  typeof CatalogixAgentState.State;
