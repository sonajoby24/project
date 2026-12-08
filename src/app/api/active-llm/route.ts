
import { NextResponse } from "next/server";
import { adminDb, verifyAuthToken } from "@/lib/firebase-admin";

export const runtime = "nodejs";

const CONFIG_DOC = "systemConfig/llmProviders";

const ALLOWED_PROVIDERS = ["gemini", "openai", "openrouter"];

export async function GET(request: Request) {
  try {
    const user = await verifyAuthToken(request);

    if (!user || !user.uid) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const snapshot = await adminDb.doc(CONFIG_DOC).get();
    const data = snapshot.exists ? snapshot.data() : {};

    const active = data?.default;
    const providers = data?.providers ?? {};

    if (
      !active ||
      !ALLOWED_PROVIDERS.includes(active.provider) ||
      typeof active.model !== "string"
    ) {
      return NextResponse.json({
        success: true,
        activeLLM: null,
      });
    }

    const providerConfig = providers[active.provider];

    if (
      providerConfig?.enabled !== true ||
      !Array.isArray(providerConfig.models) ||
      !providerConfig.models.includes(active.model)
    ) {
      return NextResponse.json({
        success: true,
        activeLLM: null,
      });
    }

    return NextResponse.json({
      success: true,
      activeLLM: {
        provider: active.provider,
        model: active.model,
      },
    });
  } catch (error) {
    console.error("Active LLM GET error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to load active AI model." },
      { status: 500 }
    );
  }
}
