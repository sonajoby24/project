
import type { LLMRuntimeConfig } from "../llmProvider";

import { rewriteQuery } from "../queryRewriter";
import { understandQuestion } from "../nlu";
import { createPlan } from "../planner/planner";
import { retrieveEvidence } from "../retrieval/retrieval";
import { rankResults } from "../ranker";
import { validateResults } from "../validator";

import { runProcurementAnalysis } from "../procurement/procurementEngine";
import { formatVendorComparison } from "../vendorComparisonFormatter";
import { runReasoner } from "../reasoning/reasoner";
import { formatAnswer } from "../answerFormatter";

import type { CatalogixAgentStateType, AgentRoute } from "./state";

function clean(value: any): string {
  return String(value ?? "").trim();
}

function getQuoteNumber(message: string): string | null {
  const match = message.match(/\b\d{1,8}\b/);
  return match?.[0] ? match[0].padStart(8, "0") : null;
}

function getQuoteInfo(quote: any): any {
  return quote?.QuoteInfo?.[0] || quote || {};
}

function getQuoteDetailsResponse(quotes: any[]): string {
  return quotes.map((quote) => {
    const info = getQuoteInfo(quote);

    return [
      `Quote Number: ${clean(info.QuoteNumber) || "Not Available"}`,
      `Quote ID: ${clean(info.QuoteId) || "Not Available"}`,
      `Quote Name: ${clean(info.QuoteName) || "Not Available"}`,
      `Quote Type: ${clean(info.QuoteType) || "Not Available"}`,
      `Vendor Name: ${clean(info.VendorName) || "Not Available"}`,
      `Parent Quote ID: ${clean(info.ParentQuoteID) || "Not Available"}`,
    ].join("\n");
  }).join("\n\n");
}


function formatQuoteLineProductAnswer(
  question: string,
  quoteLines: any[]
): string | null {
  if (!Array.isArray(quoteLines) || quoteLines.length === 0) {
    return null;
  }

  const q = clean(question).toLowerCase();

  const asksSpecification =
    q.includes("specification") ||
    q.includes("spec value") ||
    q.includes("specvalue");

  const asksTargetPrice =
    q.includes("target price") ||
    q.includes("targetprice");

  const asksUnitPrice =
    q.includes("unit price") ||
    q.includes("unitprice") ||
    (q.includes("price") && !asksTargetPrice);

  const asksQuantity =
    q.includes("quantity") ||
    q.includes("qty");

  if (
    !asksSpecification &&
    !asksUnitPrice &&
    !asksQuantity &&
    !asksTargetPrice
  ) {
    return null;
  }

  const records = quoteLines
    .filter((line: any) =>
      clean(line?.ProductName || line?.product || line?.name)
    )
    .map((line: any) => ({
      product: clean(
        line?.ProductName || line?.product || line?.name
      ),
      specification: clean(
        line?.specValue ??
        line?.Specification ??
        line?.specification
      ),
      unitPrice:
        line?.UnitPrice ??
        line?.unitPrice ??
        line?.Price ??
        null,
      quantity:
        line?.Quantity ??
        line?.quantity ??
        null,
      targetPrice:
        line?.TargetPrice ??
        line?.targetPrice ??
        null,
      vendor: clean(line?.VendorName ?? line?.vendor),
      quoteNumber: clean(
        line?.quoteNumber ?? line?.QuoteNumber
      ),
      quoteType: clean(
        line?.quoteType ?? line?.QuoteType
      ),
    }));

  const unique = Array.from(
    new Map(
      records.map((record: any) => [
        [
          record.product,
          record.specification,
          record.unitPrice,
          record.quantity,
          record.targetPrice,
          record.vendor,
          record.quoteNumber,
        ].join("|"),
        record,
      ])
    ).values()
  );

  if (unique.length === 0) return null;

  return unique.map((record: any) => {
    let output = `Product : ${record.product}\n`;

    if (asksSpecification) {
      output += `Specification : ${record.specification || "Not Available"}\n`;
    } else if (asksUnitPrice) {
      const price = Number(
        String(record.unitPrice ?? "").replace(/[^0-9.-]/g, "")
      );
      output += `Unit Price : ${
        record.unitPrice !== null && record.unitPrice !== undefined &&
        record.unitPrice !== "" && Number.isFinite(price)
          ? price.toFixed(2)
          : "Not Available"
      }\n`;
    } else if (asksQuantity) {
      output += `Quantity : ${record.quantity ?? "Not Available"}\n`;
    } else if (asksTargetPrice) {
      const price = Number(
        String(record.targetPrice ?? "").replace(/[^0-9.-]/g, "")
      );
      output += `Target Price : ${
        record.targetPrice !== null && record.targetPrice !== undefined &&
        record.targetPrice !== "" && Number.isFinite(price)
          ? price.toFixed(2)
          : "Not Available"
      }\n`;
    }

    if (record.specification && !asksSpecification) {
      output += `Specification : ${record.specification}\n`;
    }
    if (record.vendor) output += `Vendor : ${record.vendor}\n`;
    if (record.quoteNumber) {
      output += `Quote Number : ${record.quoteNumber}\n`;
    }
    if (record.quoteType) {
      output += `Quote Type : ${record.quoteType}\n`;
    }

    return output.trim();
  }).join("\n\n");
}


export function createCatalogixNodes(llmConfig: LLMRuntimeConfig) {
  return {
    // Node 1: Rewrite query
    rewriteQueryNode: async (state: CatalogixAgentStateType) => {
      const rewrittenQuery = await rewriteQuery(state.userMessage);

      return {
        rewrittenQuery: rewrittenQuery || state.userMessage,
      };
    },

    // Node 2: Understand question
    understandQuestionNode: async (state: CatalogixAgentStateType) => {
      const nlu = await understandQuestion(state.userMessage, llmConfig);
      return { nlu };
    },

    // Node 3: Create retrieval plan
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

    // Node 4: Retrieve evidence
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

    // Node 5: Rank results
    rankResultsNode: async (state: CatalogixAgentStateType) => {
      if (!state.evidence) {
        throw new Error("Retrieved evidence is missing.");
      }

      const rankedData = await rankResults(state.evidence);
      return { rankedData };
    },

    // Node 6: Validate evidence
    validateEvidenceNode: async (state: CatalogixAgentStateType) => {
      if (!state.rankedData) {
        throw new Error("Ranked evidence is missing.");
      }

      const validation = validateResults(state.rankedData);
      return { validation };
    },

    // Node 7: Choose processing route
    routeRequestNode: async (state: CatalogixAgentStateType) => {
      const data = state.rankedData || {};
      const intent = data.intent || state.nlu?.intent;
      const message = state.userMessage;

      let route: AgentRoute = "REASONING";

      const asksQuoteDetails =
        /\b(details?|information|info|about)\b.*\bquote\b/i.test(message) ||
        /\bquote\b.*\b(details?|information|info)\b/i.test(message);

      if (asksQuoteDetails) {
        route = "QUOTE_DETAILS";
      } else if (intent === "PROCUREMENT_ANALYSIS") {
        route = "PROCUREMENT_ANALYSIS";
      } else if (intent === "COMPARE_VENDORS") {
        route = "VENDOR_COMPARISON";
      } else if (intent === "SHOW_ALL_PRODUCTS") {
        route = "SHOW_ALL_PRODUCTS";
      } else if (intent === "SHOW_ALL_VENDORS") {
        route = "SHOW_ALL_VENDORS";
      } else if (intent === "SHOW_ALL_QUOTES") {
        route = "SHOW_ALL_QUOTES";
      
} else if (intent === "SHOW_ALL_ORDERS") {
  route = "SHOW_ALL_ORDERS";
} else if (
  Array.isArray(data.quoteLines) &&
  data.quoteLines.length > 0 &&
  /\b(specification|spec value|unit price|price|quantity|qty|target price)\b/i.test(message)
) {
  route = "QUOTE_LINE_DETAILS";
} else if (
  !state.validation?.valid &&
  !data.procurement
) {
  route = "INVALID_EVIDENCE";
}


      return {
        route,
        requestedQuoteNumber: getQuoteNumber(message),
      };
    },

    // Node 8: Select the requested quote
    selectQuoteNode: async (state: CatalogixAgentStateType) => {
      const quotes = state.rankedData?.quotes || [];
      const requestedNumber = state.requestedQuoteNumber;

      if (!Array.isArray(quotes) || quotes.length === 0) {
        return { selectedQuote: null };
      }

      if (!requestedNumber) {
        return { selectedQuote: undefined };
      }

      const selectedQuote = quotes.find((quote: any) => {
        const quoteNumber = clean(
          getQuoteInfo(quote).QuoteNumber
        ).padStart(8, "0");

        return quoteNumber === requestedNumber;
      });

      return { selectedQuote: selectedQuote || null };
    },

    // Node 9: Procurement analysis
    procurementAnalysisNode: async (state: CatalogixAgentStateType) => {
      const quotes = state.rankedData?.quotes || [];

      if (!Array.isArray(quotes) || quotes.length === 0) {
        return {
          procurementResult: null,
          error: "No quotes were found for procurement analysis.",
        };
      }

      if (state.requestedQuoteNumber && !state.selectedQuote) {
        return {
          procurementResult: null,
          error: `Quote ${state.requestedQuoteNumber} was not found in the retrieved Firebase records.`,
        };
      }

      const procurementResult = await runProcurementAnalysis(
        quotes,
        state.selectedQuote || undefined,
        llmConfig
      );

      return { procurementResult, error: null };
    },

    // Node 10: Generate response
    generateResponseNode: async (state: CatalogixAgentStateType) => {
      const data = state.rankedData || {};
      const route = state.route;

      let answer = "";

      if (route === "INVALID_EVIDENCE") {
        answer = "No matching information was found in Firebase.";
      } else if (route === "QUOTE_DETAILS") {
        const quotes = Array.isArray(data.quotes) ? data.quotes : [];
        const requestedNumber = state.requestedQuoteNumber;

        const matchingQuotes = requestedNumber
          ? quotes.filter((quote: any) =>
              clean(getQuoteInfo(quote).QuoteNumber).padStart(8, "0") ===
              requestedNumber
            )
          : quotes;

        answer = matchingQuotes.length
          ? getQuoteDetailsResponse(matchingQuotes)
          : "No matching quote was found in the retrieved Firebase records.";
      } else if (route === "PROCUREMENT_ANALYSIS") {
        if (state.error) {
          answer = state.error;
        } else if (state.procurementResult?.aiAnalysis) {
          answer = JSON.stringify(
            state.procurementResult.aiAnalysis,
            null,
            2
          );
        } else {
          answer = JSON.stringify(
            state.procurementResult?.evidence ||
              state.procurementResult?.masterAnalysis ||
              {},
            null,
            2
          );
        }
      } else if (route === "VENDOR_COMPARISON") {
        const comparison = data.comparison;

        const hasComparison = Array.isArray(comparison)
          ? comparison.length > 0
          : comparison &&
            typeof comparison === "object" &&
            Object.keys(comparison).length > 0;

        answer = hasComparison
          ? formatVendorComparison(comparison, state.userMessage)
          : "No vendor comparison data was found.";
          } else if (route === "QUOTE_LINE_DETAILS") {
  answer =
    formatQuoteLineProductAnswer(
      state.userMessage,
      data.quoteLines || []
    ) || "No matching QuoteLine information was found.";
      } else {
        const reasoningResult = await runReasoner(
          state.userMessage,
          data,
          state.plan,
          llmConfig
        );

       answer =
  typeof reasoningResult === "string"
    ? reasoningResult
    : reasoningResult?.answer ||
      "No response generated.";
      }

      return {
        response: formatAnswer(answer),
      };
    },
  };
}
