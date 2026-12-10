import { rewriteQuery } from "./queryRewriter";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { rankResults } from "./ranker";
import { validateResults } from "./validator";
import { buildContext } from "./contextBuilder";
import { formatAnswer } from "./answerFormatter";
import { understandQuestion } from "./nlu";
import { formatVendorComparison } from "./vendorComparisonFormatter";
import type { LLMRuntimeConfig } from "./llmProvider";

import { runProcurementAnalysis } from "./procurement/procurementEngine";

import { createPlan } from "./planner/planner";
import { runReasoner } from "./reasoning/reasoner";

import { SYSTEM_PROMPT } from "./prompts";

import { retrieveEvidence } from "./retrieval/retrieval";

import {
  ChatMessage,
  formatConversationHistory,
} from "./memory";

import {
  getLLMClient,
  getLLMModel,
  logLLMProvider,
} from "./llmProvider";

// ============================================================
// CLEAN VALUE
// ============================================================

function clean(value: any): string {
  return String(value ?? "")
    .replace(/Â/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ============================================================
// NUMBER VALUE
// ============================================================

function numberValue(
  value: any
): number | null {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const number = Number(
    String(value).replace(/[^0-9.-]/g, "")
  );

  return Number.isFinite(number)
    ? number
    : null;
}

// ============================================================
// DIRECT QUOTELINE ANSWER
//
// Used for factual product-field questions.
//
// Examples:
// - What is the specification of Resistor?
// - What is the unit price of Header?
// - What is the quantity of Header?
// - What is the target price of Header?
//
// These answers come directly from retrieved Firebase QuoteLine
// records instead of asking the LLM to calculate or invent them.
// ============================================================

function formatQuoteLineProductAnswer(
  question: string,
  quoteLines: any[]
): string | null {

  if (
    !Array.isArray(quoteLines) ||
    quoteLines.length === 0
  ) {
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
  (
    q.includes("price") &&
    !asksTargetPrice
  );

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

  // ==========================================================
  // BUILD RECORDS FROM FIREBASE QUOTE LINES
  // ==========================================================

  const records = quoteLines
    .filter(
      (line: any) =>
        clean(
          line?.ProductName ||
          line?.product ||
          line?.name
        )
    )
    .map(
      (line: any) => ({
        product: clean(
          line?.ProductName ||
          line?.product ||
          line?.name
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

        vendor: clean(
          line?.VendorName ??
          line?.vendor
        ),

        quoteNumber: clean(
          line?.quoteNumber ??
          line?.QuoteNumber
        ),

        quoteType: clean(
          line?.quoteType ??
          line?.QuoteType
        ),
      })
    );

  if (records.length === 0) {
    return null;
  }

  // ==========================================================
  // REMOVE DUPLICATES
  // ==========================================================

  const unique = Array.from(
    new Map(
      records.map(
        (record: any) => [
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
        ]
      )
    ).values()
  );

  // ==========================================================
  // SPECIFICATION
  // ==========================================================

  if (asksSpecification) {

    const lines = unique.map(
      (record: any) => {

        let output =
          `Product : ${record.product}\n`;

        output +=
          `Specification : ${
            record.specification ||
            "Not Available"
          }\n`;

        if (record.vendor) {
          output +=
            `Vendor : ${record.vendor}\n`;
        }

        if (record.quoteNumber) {
          output +=
            `Quote Number : ${record.quoteNumber}\n`;
        }

        if (record.quoteType) {
          output +=
            `Quote Type : ${record.quoteType}\n`;
        }

        return output;
      }
    );

    return lines.join("\n");
  }

  // ==========================================================
  // UNIT PRICE
  // ==========================================================

  if (asksUnitPrice) {

    const lines = unique.map(
      (record: any) => {

        const price =
          numberValue(
            record.unitPrice
          );

        let output =
          `Product : ${record.product}\n`;

        output +=
          `Unit Price : ${
            price !== null
              ? price.toFixed(2)
              : "Not Available"
          }\n`;

        if (record.specification) {
          output +=
            `Specification : ${record.specification}\n`;
        }

        if (record.vendor) {
          output +=
            `Vendor : ${record.vendor}\n`;
        }

        if (record.quoteNumber) {
          output +=
            `Quote Number : ${record.quoteNumber}\n`;
        }

        if (record.quoteType) {
          output +=
            `Quote Type : ${record.quoteType}\n`;
        }

        return output;
      }
    );

    return lines.join("\n");
  }

  // ==========================================================
  // QUANTITY
  // ==========================================================

  if (asksQuantity) {

    const lines = unique.map(
      (record: any) => {

        let output =
          `Product : ${record.product}\n`;

        output +=
          `Quantity : ${
            record.quantity ??
            "Not Available"
          }\n`;

        if (record.specification) {
          output +=
            `Specification : ${record.specification}\n`;
        }

        if (record.vendor) {
          output +=
            `Vendor : ${record.vendor}\n`;
        }

        if (record.quoteNumber) {
          output +=
            `Quote Number : ${record.quoteNumber}\n`;
        }

        return output;
      }
    );

    return lines.join("\n");
  }

  // ==========================================================
  // TARGET PRICE
  // ==========================================================

  if (asksTargetPrice) {

    const lines = unique.map(
      (record: any) => {

        const target =
          numberValue(
            record.targetPrice
          );

        let output =
          `Product : ${record.product}\n`;

        output +=
          `Target Price : ${
            target !== null
              ? target.toFixed(2)
              : "Not Available"
          }\n`;

        if (record.specification) {
          output +=
            `Specification : ${record.specification}\n`;
        }

        if (record.vendor) {
          output +=
            `Vendor : ${record.vendor}\n`;
        }

        return output;
      }
    );

    return lines.join("\n");
  }

  return null;
}

// ============================================================
// MAIN AGENT
// ============================================================



 // ============================================================
 // RESPONSE GENERATION AFTER RETRIEVAL
 // ============================================================

async function generateAgentResponse(
  userMessage: string,
  history: ChatMessage[],
  llmConfig: LLMRuntimeConfig,
  rewrittenQuery: string,
  nlu: any,
  plan: any,
  databaseData: any
): Promise<string> {
  // ==========================================================
  // DIRECT QUOTE DETAILS RESPONSE
  // ==========================================================

  const asksQuoteDetails =
    /\b(details?|information|info|about)\b.*\bquote\b/i.test(
  userMessage
    ) ||
    /\bquote\b.*\b(details?|information|info)\b/i.test(
  userMessage
    );

  if (
    asksQuoteDetails &&
    Array.isArray(databaseData.quotes) &&
    databaseData.quotes.length > 0
  ) {
    const quoteNumberMatch =
  userMessage.match(/\b\d{1,8}\b/) ||
  rewrittenQuery.match(/\b\d{1,8}\b/);

    const requestedQuoteNumber =
  quoteNumberMatch?.[0]
    ? quoteNumberMatch[0].padStart(8, "0")
    : null;

    const matchingQuotes =
  databaseData.quotes.filter((quote: any) => {

    const quoteInfo =
      quote?.QuoteInfo?.[0] || quote;

    const quoteNumber =
      clean(
        quoteInfo?.QuoteNumber
      ).padStart(8, "0");

    return (
      !requestedQuoteNumber ||
      quoteNumber === requestedQuoteNumber
    );
  });

    if (matchingQuotes.length > 0) {

  return matchingQuotes
    .map((quote: any) => {

      const info =
        quote?.QuoteInfo?.[0] || quote;

      const quoteNumber =
        clean(
          info?.QuoteNumber
        ) ||
        "Not Available";

      const quoteId =
        clean(
          info?.QuoteId
        ) ||
        "Not Available";

      const quoteType =
        clean(
          info?.QuoteType
        ) ||
        "Not Available";

      const vendor =
        clean(
          info?.VendorName
        ) ||
        "Not Available";

      const parentQuoteId =
        clean(
          info?.ParentQuoteID
        ) ||
        "Not Available";

      const quoteName =
        clean(
          info?.QuoteName
        ) ||
        "Not Available";

      let output =
        `Quote Number: ${quoteNumber}\n`;

      output +=
        `Quote ID: ${quoteId}\n`;

      output +=
        `Quote Name: ${quoteName}\n`;

      output +=
        `Quote Type: ${quoteType}\n`;

      output +=
        `Vendor Name: ${vendor}\n`;

      output +=
        `Parent Quote ID: ${parentQuoteId}`;

      return output;

    })
    .join("\n\n");
    }
  }
  // ==========================================================
  // 5. PROCUREMENT ANALYSIS
  // ==========================================================

  if (
    databaseData.intent ===
      "PROCUREMENT_ANALYSIS" &&
    databaseData.quotes?.length
  ) {

    console.log(
      "===================================="
    );

    console.log(
      "STARTING PROCUREMENT ANALYSIS"
    );

    console.log(
      "Quotes:",
      databaseData.quotes.length
    );

    console.log(
      "===================================="
    );

    // --------------------------------------------------------
    // Extract quote number
    // --------------------------------------------------------

    const quoteNumberMatch =
      userMessage.match(
        /\b\d{1,8}\b/
      ) ||
      rewrittenQuery.match(
        /\b\d{1,8}\b/
      );

    const rawQuoteNumber =
      quoteNumberMatch?.[0];

    // Normalize:
    //
    // 80       -> 00000080
    // 74       -> 00000074
    // 00000080 -> 00000080

    const requestedQuoteNumber =
      rawQuoteNumber
        ? rawQuoteNumber.padStart(
            8,
            "0"
          )
        : undefined;

    const selectedQuote =
      databaseData.quotes.find(
        (q: any) => {

          const quoteNumber =
            clean(
              q?.QuoteInfo?.[0]
                ?.QuoteNumber
            ).padStart(
              8,
              "0"
            );

          return (
            quoteNumber ===
            requestedQuoteNumber
          );
        }
      );
    if (
    requestedQuoteNumber &&
    !selectedQuote
  ) {
    console.log(
  "REQUESTED QUOTE NOT FOUND:",
  requestedQuoteNumber
    );

    return `Quote ${requestedQuoteNumber} was not found in the retrieved Firebase records.`;
  }
    console.log(
      "REQUESTED QUOTE NUMBER:",
      requestedQuoteNumber
    );

    console.log(
      "SELECTED QUOTE:",
      selectedQuote?.QuoteInfo?.[0]
    );

    console.log(
      "===================================="
    );

    console.log(
      "QUOTES SENT TO PROCUREMENT ENGINE:"
    );

    databaseData.quotes.forEach(
      (q: any) => {

        const info =
          q?.QuoteInfo?.[0];

        console.log({
          quoteNumber:
            info?.QuoteNumber,

          quoteType:
            info?.QuoteType,

          vendor:
            info?.VendorName,

          quoteId:
            info?.QuoteId,

          parentQuoteId:
            info?.ParentQuoteID,
        });
      }
    );

    console.log(
      "TOTAL QUOTES:",
      databaseData.quotes.length
    );

    console.log(
      "===================================="
    );

  databaseData.procurement =
    await runProcurementAnalysis(
  databaseData.quotes,
  selectedQuote,
  llmConfig
    );
    console.log(
      "===================================="
    );

    console.log(
      "PROCUREMENT ANALYSIS COMPLETED"
    );

    console.log(
      JSON.stringify(
        databaseData.procurement,
        null,
        2
      )
    );

    console.log(
      "===================================="
    );
  }

  // ==========================================================
  // 6. VALIDATE FIREBASE EVIDENCE
  // ==========================================================

  const validation =
    validateResults(
      databaseData
    );

  const hasFirebaseEvidence =
    (
      Array.isArray(
        databaseData.products
      ) &&
      databaseData.products.length > 0
    ) ||

    (
      Array.isArray(
        databaseData.vendors
      ) &&
      databaseData.vendors.length > 0
    ) ||

    (
      Array.isArray(
        databaseData.quotes
      ) &&
      databaseData.quotes.length > 0
    ) ||

    (
      Array.isArray(
        databaseData.orders
      ) &&
      databaseData.orders.length > 0
    ) ||

    (
      Array.isArray(
        databaseData.quoteLines
      ) &&
      databaseData.quoteLines.length > 0
    ) ||

    Boolean(
      databaseData.procurement
    );

  if (
    !validation.valid &&
    !hasFirebaseEvidence
  ) {

    return (
      "No matching information was found in Firebase."
    );
  }

  // ==========================================================
  // DIRECT ALL PRODUCTS RESPONSE
  // ==========================================================
  if (databaseData.intent === "SHOW_ALL_PRODUCTS") {

    const products = Array.isArray(databaseData.products)
  ? databaseData.products
  : [];

    if (products.length === 0) {
  return "No products were found in Firebase.";
    }

    return products
  .map((product: any, index: number) => {

    const name =
      product?.ProductName ??
      product?.productName ??
      product?.Name ??
      product?.name ??
      "Unknown Product";

    const id =
      product?.ProductID ??
      product?.productId ??
      product?.ProductId ??
      product?.ID ??
      "N/A";

    const brand =
      product?.Brand ??
      product?.brand ??
      "N/A";

    const category =
      product?.Category ??
      product?.category ??
      "N/A";

    return `${index + 1}. ${name} Product ID: ${id} Brand: ${brand} Category: ${category}`;
  })
  .join("\n");
  }

  // ==========================================================
  // DIRECT ALL VENDORS RESPONSE
  // ==========================================================
  if (databaseData.intent === "SHOW_ALL_VENDORS") {

    const vendors = Array.isArray(databaseData.vendors)
  ? databaseData.vendors
  : [];

    if (vendors.length === 0) {
  return "No vendors were found in Firebase.";
    }

    return vendors
  .map((vendor: any, index: number) => {

    const name =
      vendor?.VendorName ??
      vendor?.vendorName ??
      vendor?.Name ??
      vendor?.name ??
      "Unknown Vendor";

    const id =
      vendor?.VendorID ??
      vendor?.vendorId ??
      vendor?.VendorId ??
      vendor?.ID ??
      "N/A";

    const rating =
      vendor?.Rating ??
      vendor?.rating ??
      "N/A";

    return `${index + 1}. ${name} Vendor ID: ${id} Rating: ${rating}`;
  })
  .join("\n");
  }

  // ==========================================================
  // 7. PROCUREMENT AI RESPONSE
  // ==========================================================

  if (
    databaseData.intent ===
      "PROCUREMENT_ANALYSIS" &&
    databaseData.procurement
  ) {

    console.log(
      "Returning Procurement Analysis"
    );

    if (
      databaseData.procurement
        .aiAnalysis
    ) {

      return JSON.stringify(
        databaseData.procurement
          .aiAnalysis,
        null,
        2
      );
    }

    return JSON.stringify(
      databaseData.procurement
        .evidence ||
      databaseData.procurement
        .masterAnalysis ||
      {},
      null,
      2
    );
  }

  // ==========================================================
  // 8. VENDOR COMPARISON
  // ==========================================================

  if (
    databaseData.intent ===
    "COMPARE_VENDORS"
  ) {

    const comparison =
      databaseData.comparison;

    console.log(
      "===================================="
    );

    console.log(
      "VENDOR COMPARISON"
    );

    console.log(
      "COMPARISON DATA:",
      JSON.stringify(
        comparison,
        null,
        2
      )
    );

    console.log(
      "===================================="
    );

    // --------------------------------------------------------
    // Comparison can be:
    //
    // 1. Rating object
    // 2. Price comparison object
    // 3. Multi-criteria object
    // 4. Legacy array
    // --------------------------------------------------------

    const hasComparison =
      comparison &&
      (
        Array.isArray(
          comparison
        )
          ? comparison.length > 0
          : typeof comparison ===
              "object" &&
            Object.keys(
              comparison
            ).length > 0
      );

    if (
      hasComparison
    ) {

      return formatVendorComparison(
        comparison,
        userMessage
      );
    }
  }

  // ==========================================================
  // 9. DIRECT QUOTELINE PRODUCT QUESTIONS
  // ==========================================================

  const directQuoteLineAnswer =
    formatQuoteLineProductAnswer(
      userMessage,
      databaseData.quoteLines
    );

  if (
    directQuoteLineAnswer
  ) {

    console.log(
      "RETURNING DIRECT QUOTELINE ANSWER"
    );

    return directQuoteLineAnswer;
  }

  // ==========================================================
  // 10. NORMAL FIREBASE QUESTIONS
  // ==========================================================

  if (
    databaseData.products?.length ||
    databaseData.vendors?.length ||
    databaseData.quotes?.length ||
    databaseData.orders?.length ||
    databaseData.quoteLines?.length
  ) {

   const reasoningResult =
    await runReasoner(
  userMessage,
  databaseData,
  plan,
  llmConfig
    );

    return reasoningResult.answer;
  }

  // ==========================================================
  // 11. GENERIC AI FALLBACK
  // ==========================================================

  const conversationHistory =
    formatConversationHistory(
      history
    );

  const context =
    buildContext(
      databaseData
    );

  const databaseString =
    JSON.stringify(
      databaseData,
      null,
      2
    );

  const databaseStats = {

    products:
      databaseData?.products
        ?.length || 0,

    vendors:
      databaseData?.vendors
        ?.length || 0,

    quotes:
      databaseData?.quotes
        ?.length || 0,

    orders:
      databaseData?.orders
        ?.length || 0,

    quoteLines:
      databaseData?.quoteLines
        ?.length || 0,

    intent:
      databaseData?.intent ||
      "UNKNOWN",
  };

  console.log(
    "DATABASE SENT TO AI:",
    databaseString
  );

  const client = getLLMClient(llmConfig);
  const model = getLLMModel(llmConfig);
  logLLMProvider(llmConfig);

  const completion =
    await client.chat.completions.create({

     model,

      max_tokens:
        1000,

      messages: [

        {
          role:
            "system",

          content:
            SYSTEM_PROMPT,
        },

        {
          role:
            "user",

          content: `

  You are Catalogix AI.

  User Intent:
  ${databaseStats.intent}

  Database Summary:
  ${JSON.stringify(
    databaseStats,
    null,
    2
  )}

  Retrieved Firebase Context:
  ${context}

  Conversation:
  ${conversationHistory}

  Current User Question:
  ${userMessage}

  Instructions:

  1. Use ONLY the retrieved Firebase records.

  2. Never invent products, vendors, prices,
  specifications, quote numbers, ratings,
  or other values.

  3. If multiple matching records exist,
  present them as a bullet list or table.

  4. Never merge different product specifications.

  5. Mention Quote Number and Quote Type
  whenever available.

  6. Show Product Name, Specification,
  Quantity, Unit Price, and Target Price
  for matching records when those fields
  are available.

  7. If Target Price is not available,
  write "Target Price: Not Available."

  8. If another field is missing,
  write "Not Available."

  9. If no relevant Firebase records are found,
  reply only:

  "No matching information was found in Firebase."

  10. Do not guess.

  11. Explain the retrieved information
  clearly and professionally.

  `,
        },
      ],
    });

  const answer =
    completion
      .choices[0]
      ?.message
      ?.content
    ||
    "No response generated.";

  return formatAnswer(
    answer
  );
}


const AgentState = Annotation.Root({
  userMessage: Annotation<string>(),
  history: Annotation<ChatMessage[]>(),
  llmConfig: Annotation<LLMRuntimeConfig>(),
  rewrittenQuery: Annotation<string>(),
  nlu: Annotation<any>(),
  plan: Annotation<any>(),
  databaseData: Annotation<any>(),
  answer: Annotation<string>(),
});

/**
 * Catalogix procurement workflow. LangSmith automatically traces each node
 * when LANGSMITH_TRACING=true and LANGSMITH_API_KEY are configured.
 */
const catalogixAgentGraph = new StateGraph(AgentState)
  .addNode("understand_query", async (state) => {
    const rewrittenQuery = rewriteQuery(state.userMessage);
    const nlu = await understandQuestion(state.userMessage, state.llmConfig);
    return { rewrittenQuery, nlu };
  })
  .addNode("create_retrieval_plan", async (state) => {
    if (!state.rewrittenQuery || !state.nlu) {
      throw new Error("Query understanding did not produce the required state.");
    }
    const plan = await createPlan(state.rewrittenQuery, state.nlu, state.llmConfig);
    return { plan };
  })
  .addNode("retrieve_firebase_evidence", async (state) => {
    if (!state.rewrittenQuery || !state.plan) {
      throw new Error("Retrieval plan is missing.");
    }
    const databaseData = await retrieveEvidence(state.rewrittenQuery, state.plan);
    return { databaseData };
  })
  .addNode("rank_evidence", async (state) => {
    if (!state.databaseData) {
      throw new Error("No retrieval result was produced.");
    }
    return { databaseData: rankResults(state.databaseData) };
  })
  .addNode("generate_response", async (state) => {
    if (!state.rewrittenQuery || !state.nlu || !state.plan || !state.databaseData) {
      throw new Error("Agent state is incomplete before response generation.");
    }
    const answer = await generateAgentResponse(
      state.userMessage,
      state.history,
      state.llmConfig,
      state.rewrittenQuery,
      state.nlu,
      state.plan,
      state.databaseData
    );
    return { answer };
  })
  .addEdge(START, "understand_query")
  .addEdge("understand_query", "create_retrieval_plan")
  .addEdge("create_retrieval_plan", "retrieve_firebase_evidence")
  .addEdge("retrieve_firebase_evidence", "rank_evidence")
  .addEdge("rank_evidence", "generate_response")
  .addEdge("generate_response", END)
  .compile();

export async function runAgent(
  userMessage: string,
  history: ChatMessage[],
  llmConfig: LLMRuntimeConfig
): Promise<string> {
  try {
    const result = await catalogixAgentGraph.invoke(
      { userMessage, history, llmConfig },
      {
        runName: "Catalogix Procurement Agent",
        tags: ["catalogix", "procurement-agent"],
        metadata: { llmProvider: llmConfig.provider, llmModel: llmConfig.model },
      }
    );
    return result.answer || "No response generated.";
  } catch (error: any) {
    console.error("CATALOGIX LANGGRAPH ERROR:", error);
    if (error?.status === 402) {
      return "AI service quota exceeded. Please check the configured AI provider quota and try again later.";
    }
    return "AI agent failed.";
  }
}
