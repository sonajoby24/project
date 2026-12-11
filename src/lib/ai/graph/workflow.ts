
import {
  StateGraph,
  START,
  END,
} from "@langchain/langgraph";

import type { LLMRuntimeConfig } from "../llmProvider";

import { CatalogixAgentState } from "./state";
import { createCatalogixNodes } from "./nodes";

export function createCatalogixWorkflow(
  llmConfig: LLMRuntimeConfig
): any {
  const nodes: ReturnType<typeof createCatalogixNodes> =
    createCatalogixNodes(llmConfig);

  return new StateGraph(CatalogixAgentState)
    .addNode("rewriteQuery", nodes.rewriteQueryNode)
    .addNode("understandQuestion", nodes.understandQuestionNode)
    .addNode("createPlan", nodes.createPlanNode)
    .addNode("retrieveEvidence", nodes.retrieveEvidenceNode)
    .addNode("rankResults", nodes.rankResultsNode)
    .addNode("validateEvidence", nodes.validateEvidenceNode)

    .addEdge(START, "rewriteQuery")
    .addEdge("rewriteQuery", "understandQuestion")
    .addEdge("understandQuestion", "createPlan")
    .addEdge("createPlan", "retrieveEvidence")
    .addEdge("retrieveEvidence", "rankResults")
    .addEdge("rankResults", "validateEvidence")
    .addEdge("validateEvidence", END)

    .compile();
}
