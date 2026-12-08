
import OpenAI from "openai";

export type LLMProvider = string;

export interface LLMRuntimeConfig {
  provider: LLMProvider;
  model: string;
  apiKey: string;
  baseURL?: string;
}

export function getLLMClient(config: LLMRuntimeConfig): OpenAI {
  if (!config.apiKey) {
    throw new Error(`${config.provider} API key is not configured.`);
  }

  return new OpenAI({
    ...(config.baseURL ? { baseURL: config.baseURL } : {}),
    apiKey: config.apiKey,
    timeout: 45_000,
    maxRetries: 0,
  });
}

export function getLLMModel(
  configOrType?: LLMRuntimeConfig | "default" | "procurement"
): string {
  if (typeof configOrType === "object" && configOrType?.model) {
    return configOrType.model;
  }

  if (configOrType === "procurement") {
    return (
      process.env.GEMINI_PROCUREMENT_MODEL ||
      process.env.GEMINI_MODEL ||
      "gemini-3.5-flash"
    );
  }

  return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
}

export function logLLMProvider(
  configOrType?: LLMRuntimeConfig | "default" | "procurement"
): void {
  const provider =
    typeof configOrType === "object" && configOrType
      ? configOrType.provider
      : "gemini";

  console.log("====================================");
  console.log("LLM PROVIDER:", provider);
  console.log("LLM MODEL:", getLLMModel(configOrType));
  console.log("====================================");
}
