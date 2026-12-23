
import { adminDb } from "../../firebase-admin";
import type { AITrace } from "./logger";

/**
 * Save AI execution trace to Firestore.
 */
export async function saveTrace(trace: AITrace): Promise<void> {
  try {
    await adminDb
      .collection("ai_traces")
      .doc(trace.traceId)
      .set({
        ...trace,
        updatedAt: new Date().toISOString(),
      });
  } catch (error) {
    // Observability failures should not break the AI workflow.
    console.error(
      "[Catalogix Observability] Failed to save trace:",
      error
    );
  }
}
