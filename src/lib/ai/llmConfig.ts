
import "server-only";

import { adminDb } from "@/lib/firebase-admin";
import { decryptAPIKey } from "@/lib/ai/llmEncryption";

import type {
  LLMProvider,
  LLMRuntimeConfig,
} from "@/lib/ai/llmProvider";

const CONFIG_DOC = "systemConfig/llmProviders";

interface StoredProviderConfig {
  enabled?: boolean;
  models?: string[];
  defaultModel?: string;
  encryptedApiKey?: string | null;
  baseURL?: string | null;
}

interface StoredDefault {
  provider?: string;
  model?: string;
}

function isValidProvider(
  provider: unknown
): provider is LLMProvider {
  return (
    typeof provider === "string" &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(provider)
  );
}

export async function resolveActiveLLMConfig(): Promise<LLMRuntimeConfig> {
  const configSnapshot = await adminDb.doc(CONFIG_DOC).get();

  if (!configSnapshot.exists) {
    throw new Error("LLM configuration not found.");
  }

  const configData = configSnapshot.data();

  const providerConfigs = (
    configData?.providers ?? {}
  ) as Record<string, StoredProviderConfig>;

  const active = configData?.default as
    | StoredDefault
    | undefined;

  if (
    !active ||
    !isValidProvider(active.provider) ||
    typeof active.model !== "string" ||
    !active.model.trim()
  ) {
    throw new Error(
      "No valid active LLM has been selected by the administrator."
    );
  }

  const selectedConfig = providerConfigs[active.provider];

  if (
    selectedConfig?.enabled !== true ||
    !Array.isArray(selectedConfig.models) ||
    !selectedConfig.models.includes(active.model)
  ) {
    throw new Error(
      "The active LLM provider or model is not enabled or configured correctly."
    );
  }

  let apiKey: string;

  if (selectedConfig.encryptedApiKey) {
    apiKey = decryptAPIKey(selectedConfig.encryptedApiKey);
  } else if (
    active.provider === "gemini" &&
    process.env.GEMINI_API_KEY
  ) {
    apiKey = process.env.GEMINI_API_KEY;
  } else {
    throw new Error(
      `API key is not configured for ${active.provider}.`
    );
  }

  const baseURL =
    typeof selectedConfig.baseURL === "string" &&
    selectedConfig.baseURL.trim()
      ? selectedConfig.baseURL.trim()
      : undefined;

  return {
    provider: active.provider,
    model: active.model,
    apiKey,
    ...(baseURL ? { baseURL } : {}),
  };
}
