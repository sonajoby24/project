
import { NextResponse } from "next/server";
import { adminDb, verifyAdminToken } from "@/lib/firebase-admin";
import { encryptAPIKey } from "@/lib/ai/llmEncryption";

export const runtime = "nodejs";

const CONFIG_DOC = "systemConfig/llmProviders";

const BUILT_IN_BASE_URLS: Record<string, string | null> = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
  openai: null,
  openrouter: "https://openrouter.ai/api/v1",
};

interface StoredProviderConfig {
  enabled?: boolean;
  models?: string[];
  defaultModel?: string;
  encryptedApiKey?: string | null;
  baseURL?: string | null;
  updatedAt?: string;
}

interface StoredConfig {
  providers?: Record<string, StoredProviderConfig>;
  default?: {
    provider?: string;
    model?: string;
  };
}

async function verifyUser(request: Request) {
  const decodedToken = await verifyAdminToken(request);
  return decodedToken?.uid ? decodedToken : null;
}

function validProviderId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(value)
  );
}

function validateBaseURL(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  try {
    const url = new URL(value.trim());

    if (
      url.protocol !== "https:" &&
      url.hostname !== "localhost" &&
      url.hostname !== "127.0.0.1"
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

// GET: Return all configured providers without exposing API keys.
export async function GET(request: Request) {
  try {
    const user = await verifyUser(request);

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const snapshot = await adminDb.doc(CONFIG_DOC).get();
    const data = (snapshot.exists
      ? snapshot.data()
      : {}) as StoredConfig;

    const providers = Object.fromEntries(
      Object.entries(data.providers ?? {}).map(
        ([provider, config]) => [
          provider,
          {
            enabled: config.enabled === true,
            models: Array.isArray(config.models)
              ? config.models
              : [],
            defaultModel: config.defaultModel ?? "",
            connected: Boolean(config.encryptedApiKey) ||
              (provider === "gemini" &&
                Boolean(process.env.GEMINI_API_KEY)),
            baseURL:
              config.baseURL ??
              BUILT_IN_BASE_URLS[provider] ??
              "",
          },
        ]
      )
    );

    return NextResponse.json({
      success: true,
      providers,
      default: data.default ?? null,
    });
  } catch (error) {
    console.error("LLM admin GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load LLM settings.",
      },
      { status: 500 }
    );
  }
}

// POST: Add or update a provider configuration.
export async function POST(request: Request) {
  try {
    const user = await verifyUser(request);

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();

    const provider = body.provider;
    const enabled = body.enabled;
    const apiKey = body.apiKey;
    const models = body.models;
    const defaultModel = body.defaultModel;
    const makeDefault =
      body.makeDefault === true ||
      body.setAsDefault === true;

    if (!validProviderId(provider)) {
      return NextResponse.json(
        { success: false, message: "Invalid provider ID." },
        { status: 400 }
      );
    }

    if (typeof enabled !== "boolean") {
      return NextResponse.json(
        { success: false, message: "Invalid enabled setting." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(models) ||
      models.length === 0 ||
      models.length > 50 ||
      !models.every(
        (model: unknown) =>
          typeof model === "string" &&
          model.trim().length > 0 &&
          model.length <= 200
      )
    ) {
      return NextResponse.json(
        { success: false, message: "Provide a valid model list." },
        { status: 400 }
      );
    }

    const cleanModels = [
      ...new Set(
        models.map((model: string) => model.trim())
      ),
    ];

    if (
      typeof defaultModel !== "string" ||
      !cleanModels.includes(defaultModel.trim())
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Choose a model from the model list.",
        },
        { status: 400 }
      );
    }

    if (
      apiKey !== undefined &&
      (typeof apiKey !== "string" || apiKey.length > 4096)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid API key." },
        { status: 400 }
      );
    }

    const builtInURL = BUILT_IN_BASE_URLS[provider];
    let baseURL: string | null;

    if (body.baseURL === undefined || body.baseURL === "") {
      baseURL = builtInURL ?? null;
    } else {
      baseURL = validateBaseURL(body.baseURL);

      if (!baseURL) {
        return NextResponse.json(
          {
            success: false,
            message: "Enter a valid HTTPS API endpoint.",
          },
          { status: 400 }
        );
      }
    }

    if (provider !== "openai" && !baseURL) {
      return NextResponse.json(
        {
          success: false,
          message: "An API endpoint is required for this provider.",
        },
        { status: 400 }
      );
    }

    const docRef = adminDb.doc(CONFIG_DOC);

    await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(docRef);
      const existingData = (snapshot.data() ?? {}) as StoredConfig;
      const existingProviders = existingData.providers ?? {};
      const existingProvider =
        existingProviders[provider] ?? {};

      let encryptedApiKey =
        existingProvider.encryptedApiKey ?? null;

      if (typeof apiKey === "string" && apiKey.trim()) {
        encryptedApiKey = encryptAPIKey(apiKey.trim());
      }

      const hasEnvironmentKey =
        provider === "gemini" &&
        Boolean(process.env.GEMINI_API_KEY);

      if (enabled && !encryptedApiKey && !hasEnvironmentKey) {
        throw new Error(
          "An API key is required to enable this provider."
        );
      }

      const updatedProvider: StoredProviderConfig = {
        enabled,
        encryptedApiKey,
        models: cleanModels,
        defaultModel: defaultModel.trim(),
        baseURL,
        updatedAt: new Date().toISOString(),
      };

      const currentDefault = existingData.default;

      if (makeDefault && !enabled) {
        throw new Error(
          "The active provider must be enabled."
        );
      }

      if (
        !makeDefault &&
        currentDefault?.provider === provider &&
        (
          !enabled ||
          !cleanModels.includes(currentDefault.model ?? "")
        )
      ) {
        throw new Error(
          "Select another active LLM before disabling this provider or removing its active model."
        );
      }

      transaction.set(
        docRef,
        {
          providers: {
            ...existingProviders,
            [provider]: updatedProvider,
          },
          updatedAt: new Date().toISOString(),
          ...(makeDefault
            ? {
                default: {
                  provider,
                  model: defaultModel.trim(),
                },
              }
            : {}),
        },
        { merge: true }
      );
    });

    return NextResponse.json({
      success: true,
      message: makeDefault
        ? "Provider saved and selected as the active LLM."
        : "LLM provider settings saved.",
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to save settings.";

    console.error("LLM admin POST error:", message);

    const isValidationError =
      message.includes("required") ||
      message.includes("active provider") ||
      message.includes("Select another");

    return NextResponse.json(
      { success: false, message },
      { status: isValidationError ? 400 : 500 }
    );
  }
}
