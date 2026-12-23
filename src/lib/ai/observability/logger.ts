
import { randomUUID } from "node:crypto";

export type AITraceStatus = "running" | "success" | "error";

export type AIStepStatus = "started" | "completed" | "failed";

export interface AITrace {
  traceId: string;
  userMessage: string;
  status: AITraceStatus;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  error?: string;
}

export interface AIStepLog {
  traceId: string;
  stepId: string;
  stepName: string;
  status: AIStepStatus;
  timestamp: string;
  durationMs?: number;
  error?: string;
}

export function createTrace(userMessage: string): AITrace {
  return {
    traceId: randomUUID(),
    userMessage,
    status: "running",
    startedAt: new Date().toISOString(),
  };
}

export function createStepLog(
  traceId: string,
  stepName: string,
  status: AIStepStatus,
  details?: {
    durationMs?: number;
    error?: string;
  }
): AIStepLog {
  return {
    traceId,
    stepId: randomUUID(),
    stepName,
    status,
    timestamp: new Date().toISOString(),
    ...details,
  };
}

export function completeTrace(
  trace: AITrace,
  status: Exclude<AITraceStatus, "running">,
  error?: string
): AITrace {
  const completedAt = new Date();

  return {
    ...trace,
    status,
    completedAt: completedAt.toISOString(),
    durationMs:
      completedAt.getTime() - new Date(trace.startedAt).getTime(),
    ...(error ? { error } : {}),
  };
}
