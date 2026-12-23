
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
  const nodes = createCatalogixNodes(llmConfig);

  return new StateGraph(CatalogixAgentState)

    // Existing six nodes
    .addNode("rewriteQuery", nodes.rewriteQueryNode)
    .addNode("understandQuestion", nodes.understandQuestionNode)
    .addNode("createPlan", nodes.createPlanNode)
    .addNode("retrieveEvidence", nodes.retrieveEvidenceNode)
    .addNode("rankResults", nodes.rankResultsNode)
    .addNode("validateEvidence", nodes.validateEvidenceNode)

    // New processing nodes
    .addNode("routeRequest", nodes.routeRequestNode)
    .addNode("selectQuote", nodes.selectQuoteNode)
    .addNode("procurementAnalysis", nodes.procurementAnalysisNode)
    .addNode("generateResponse", nodes.generateResponseNode)

    // Initial workflow
    .addEdge(START, "rewriteQuery")
    .addEdge("rewriteQuery", "understandQuestion")
    .addEdge("understandQuestion", "createPlan")
    .addEdge("createPlan", "retrieveEvidence")
    .addEdge("retrieveEvidence", "rankResults")
    .addEdge("rankResults", "validateEvidence")

    // Route after evidence validation
    .addEdge("validateEvidence", "routeRequest")

    // Choose the next processing stage
    .addConditionalEdges(
      "routeRequest",
      (state) => {
        if (state.route === "PROCUREMENT_ANALYSIS") {
          return "selectQuote";
        }

        return "generateResponse";
      },
      {
        selectQuote: "selectQuote",
        generateResponse: "generateResponse",
      }
    )

    // Procurement workflow
    .addEdge("selectQuote", "procurementAnalysis")
    .addEdge("procurementAnalysis", "generateResponse")

    // Finish
    .addEdge("generateResponse", END)

    .compile();
}
