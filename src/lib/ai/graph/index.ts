
import type { LLMRuntimeConfig } from "../llmProvider";
import type { ChatMessage } from "../memory";

import { createCatalogixWorkflow } from "./workflow";
import type { CatalogixAgentStateType } from "./state";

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

  const graph = createCatalogixWorkflow(llmConfig);

  const initialState = {
    userMessage: input.userMessage,
    history: input.history ?? [],
  };

  const result = await graph.invoke(initialState);

  return result as CatalogixAgentStateType;
}
