//This file will connect LangGraph to your existing Catalogix functions.//



import type { LLMRuntimeConfig } from "../llmProvider";

import { rewriteQuery } from "../queryRewriter";
import { understandQuestion } from "../nlu";
import { createPlan } from "../planner/planner";
import { retrieveEvidence } from "../retrieval/retrieval";
import { rankResults } from "../ranker";
import { validateResults } from "../validator";

import type { CatalogixAgentStateType } from "./state";

/**
 * Creates Catalogix LangGraph nodes.
 *
 * The LLM configuration is provided through closures.
 * API keys are not stored in graph state.
 */
export function createCatalogixNodes(llmConfig: LLMRuntimeConfig) {
  return {
    /**
     * Node 1: Rewrite the user's query.
     */
    rewriteQueryNode: async (state: CatalogixAgentStateType) => {
      const rewrittenQuery = await rewriteQuery(state.userMessage);

      return {
        rewrittenQuery:
          rewrittenQuery || state.userMessage,
      };
    },

    /**
     * Node 2: Understand the user's question.
     */
    understandQuestionNode: async (state: CatalogixAgentStateType) => {
      const nlu = await understandQuestion(
        state.userMessage,
        llmConfig
      );

      return { nlu };
    },

    /**
     * Node 3: Generate the retrieval plan.
     */
    createPlanNode: async (state: CatalogixAgentStateType) => {
      if (!state.nlu) {
        throw new Error("NLU result is missing.");
      }

      const plan = await createPlan(
        state.rewrittenQuery,
        state.nlu,
        llmConfig
      );

      return { plan };
    },

    /**
     * Node 4: Retrieve evidence from existing sources.
     */
    retrieveEvidenceNode: async (state: CatalogixAgentStateType) => {
      if (!state.plan) {
        throw new Error("Retrieval plan is missing.");
      }

      const evidence = await retrieveEvidence(
        state.rewrittenQuery,
        state.plan
      );

      return { evidence };
    },

    /**
     * Node 5: Rank retrieved evidence.
     */
    rankResultsNode: async (state: CatalogixAgentStateType) => {
      if (!state.evidence) {
        throw new Error("Retrieved evidence is missing.");
      }

      const rankedData = await rankResults(state.evidence);

      return { rankedData };
    },

    /**
     * Node 6: Validate retrieved evidence.
     */
    validateEvidenceNode: async (state: CatalogixAgentStateType) => {
      if (!state.rankedData) {
        throw new Error("Ranked evidence is missing.");
      }

      const validation = validateResults(state.rankedData);

      return { validation };
    },
  };
}

