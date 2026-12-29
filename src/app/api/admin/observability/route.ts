
import { NextResponse } from "next/server";
import { adminDb, verifyAdminToken } from "@/lib/firebase-admin";

export const runtime = "nodejs";

// GET: Return the latest 50 AI execution traces.
export async function GET(request: Request) {
  try {
    // Verify that the request belongs to an admin.
    const user = await verifyAdminToken(request);

    if (!user?.uid) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 }
      );
    }

    // Fetch the latest traces from Firestore.
    const snapshot = await adminDb
      .collection("ai_traces")
      .orderBy("startedAt", "desc")
      .limit(50)
      .get();

    const traces = snapshot.docs.map((doc) => {
      const data = doc.data();

      return {
        traceId: doc.id,
        userMessage:
          typeof data.userMessage === "string"
            ? data.userMessage.slice(0, 160)
            : "",
        status: data.status ?? "unknown",
        startedAt: data.startedAt ?? null,
        completedAt: data.completedAt ?? null,
        durationMs: data.durationMs ?? null,
        error:
          typeof data.error === "string"
            ? data.error.slice(0, 300)
            : null,
      };
    });

    return NextResponse.json({
      success: true,
      total: traces.length,
      traces,
    });
  } catch (error) {
    console.error("AI Observability API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load AI observability data.",
      },
      { status: 500 }
    );
  }
}
