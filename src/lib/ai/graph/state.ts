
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
  | "PROCUREMENT_RESULT"
  | "VENDOR_COMPARISON"
  | "QUOTE_LINE_DETAILS"
  | "REASONING"
  | "FALLBACK";

/**
 * Replaces the previous state value with the latest update.
 */
function replaceState<T>(_current: T, update: T): T {
  return update;
}

export const CatalogixAgentState = Annotation.Root({
  // Original user input
  userMessage: Annotation<string>(),

  // Conversation history
  history: Annotation<ChatMessage[]>({
    value: replaceState,
    default: () => [],
  }),

  // Query processing
  rewrittenQuery: Annotation<string>({
    value: replaceState,
    default: () => "",
  }),

  // NLU output
  nlu: Annotation<NLUResult | null>({
    value: replaceState,
    default: () => null,
  }),

  // Retrieval planning
  plan: Annotation<RetrievalPlan | null>({
    value: replaceState,
    default: () => null,
  }),

  // Retrieved evidence
  evidence: Annotation<any>({
    value: replaceState,
    default: () => null,
  }),

  // Ranked evidence
  rankedData: Annotation<any>({
    value: replaceState,
    default: () => null,
  }),

  // Evidence validation
  validation: Annotation<{
    valid: boolean;
    confidence: number;
    reason: string;
  } | null>({
    value: replaceState,
    default: () => null,
  }),

  // Procurement analysis
  procurementResult: Annotation<any>({
    value: replaceState,
    default: () => null,
  }),

  // Reasoning output
  reasoningResult: Annotation<ReasoningResult | null>({
    value: replaceState,
    default: () => null,
  }),

  // Routing decision
  route: Annotation<AgentRoute | null>({
    value: replaceState,
    default: () => null,
  }),

  // Final response
  response: Annotation<string>({
    value: replaceState,
    default: () => "",
  }),

  // Error information
  error: Annotation<string | null>({
    value: replaceState,
    default: () => null,
  }),
});

export type CatalogixAgentStateType =
  typeof CatalogixAgentState.State;
