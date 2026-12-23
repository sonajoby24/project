
import type { LLMRuntimeConfig } from "../llmProvider";
import type { ChatMessage } from "../memory";

import { createCatalogixWorkflow } from "./workflow";
import type { CatalogixAgentStateType } from "./state";

import {
  createTrace,
  completeTrace,
} from "../observability/logger";

import { saveTrace } from "../observability/traceStorage";

export interface CatalogixGraphInput {
  userMessage: string;
  history: ChatMessage[];
}

export async function runCatalogixGraph(
  input: CatalogixGraphInput,
  llmConfig: LLMRuntimeConfig
): Promise<CatalogixAgentStateType> {
  if (!input.userMessage.trim()) {
    throw new Error("User message cannot be empty.");
  }

  // 1. Create and save the initial trace
  const trace = createTrace(input.userMessage);

  await saveTrace(trace);

  console.info("[Catalogix Observability] AI execution started", {
    traceId: trace.traceId,
    startedAt: trace.startedAt,
  });

  try {
    const graph = createCatalogixWorkflow(llmConfig);

    const initialState = {
      userMessage: input.userMessage,
      history: input.history ?? [],
    };

    const result = await graph.invoke(initialState);

    // 2. Save successful execution
    const completedTrace = completeTrace(trace, "success");

    await saveTrace(completedTrace);

    console.info("[Catalogix Observability] AI execution completed", {
      traceId: completedTrace.traceId,
      status: completedTrace.status,
      durationMs: completedTrace.durationMs,
    });

    return result as CatalogixAgentStateType;
  } catch (error) {
    // 3. Save failed execution
    const errorMessage =
      error instanceof Error ? error.message : "Unknown AI execution error";

    const failedTrace = completeTrace(trace, "error", errorMessage);

    await saveTrace(failedTrace);

    console.error("[Catalogix Observability] AI execution failed", {
      traceId: failedTrace.traceId,
      status: failedTrace.status,
      durationMs: failedTrace.durationMs,
      error: errorMessage,
    });

    throw error;
  }
}
