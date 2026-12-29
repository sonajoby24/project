
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/auth-context';
import {
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  AlertCircle,
  Bot,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface AITrace {
  traceId: string;
  userMessage: string;
  status: 'running' | 'success' | 'error' | 'unknown';
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  error: string | null;
}

interface APIResponse {
  success: boolean;
  total: number;
  traces: AITrace[];
  message?: string;
}

export default function ObservabilityPage() {
  const { user } = useAuth();

  const [traces, setTraces] = useState<AITrace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedTrace, setExpandedTrace] = useState<string | null>(null);

  const loadTraces = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const token = await user.getIdToken();

      const response = await fetch('/api/admin/observability', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
      });

      const data: APIResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Unable to load AI observability data.'
        );
      }

      setTraces(Array.isArray(data.traces) ? data.traces : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load observability data.'
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadTraces();
  }, [loadTraces]);

  const metrics = useMemo(() => {
    const total = traces.length;

    const successful = traces.filter(
      (trace) => trace.status === 'success'
    ).length;

    const failed = traces.filter(
      (trace) => trace.status === 'error'
    ).length;

    const running = traces.filter(
      (trace) => trace.status === 'running'
    ).length;

    const completed = traces.filter(
      (trace) =>
        typeof trace.durationMs === 'number' &&
        trace.durationMs >= 0
    );

    const averageDuration = completed.length
      ? Math.round(
          completed.reduce(
            (sum, trace) => sum + (trace.durationMs ?? 0),
            0
          ) / completed.length
        )
      : 0;

    const successRate =
      total > 0
        ? Math.round((successful / total) * 100)
        : 0;

    return {
      total,
      successful,
      failed,
      running,
      averageDuration,
      successRate,
    };
  }, [traces]);

  const formatDate = (value: string | null) => {
    if (!value) return 'Not available';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Invalid date';
    }

    return date.toLocaleString();
  };

  const formatDuration = (value: number | null) => {
    if (value === null || value === undefined) {
      return 'N/A';
    }

    return value >= 1000
      ? `${(value / 1000).toFixed(2)} s`
      : `${value} ms`;
  };

  const statusStyle = (status: string) => {
    switch (status) {
      case 'success':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'error':
        return 'bg-red-100 text-red-700 border-red-200';
      case 'running':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  if (loading && traces.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-3">
              <Activity className="h-7 w-7 text-primary" />
            </div>

            <div>
              <h1 className="text-3xl font-bold tracking-tight">
                AI Observability
              </h1>

              <p className="mt-1 text-sm text-muted-foreground">
                Monitor AI execution activity, performance, and failures.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={loadTraces}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

        <MetricCard
          title="Total AI Requests"
          value={metrics.total}
          description="Recent recorded executions"
          icon={<Bot className="h-5 w-5" />}
        />

        <MetricCard
          title="Successful Requests"
          value={metrics.successful}
          description={`${metrics.successRate}% of recorded requests`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          color="text-green-600"
        />

        <MetricCard
          title="Failed Requests"
          value={metrics.failed}
          description={`${metrics.running} currently running`}
          icon={<XCircle className="h-5 w-5" />}
          color="text-red-600"
        />

        <MetricCard
          title="Average Response Time"
          value={formatDuration(metrics.averageDuration)}
          description="Completed requests with duration"
          icon={<Clock className="h-5 w-5" />}
        />

      </div>

      {/* Trace Table */}
      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
          <div>
            <h2 className="text-xl font-semibold">
              Recent AI Executions
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              Latest {traces.length} execution records.
            </p>
          </div>

          <span className="rounded-md bg-muted px-3 py-1 text-xs font-medium">
            Last 50 traces
          </span>
        </div>

        {traces.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 p-12 text-center">
            <Activity className="h-10 w-10 text-muted-foreground" />

            <h3 className="font-semibold">
              No AI traces found
            </h3>

            <p className="max-w-md text-sm text-muted-foreground">
              Send a message through the Catalogix AI assistant.
              Its execution records will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y">

            {traces.map((trace) => {
              const isExpanded =
                expandedTrace === trace.traceId;

              return (
                <div key={trace.traceId}>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTrace(
                        isExpanded ? null : trace.traceId
                      )
                    }
                    className="grid w-full gap-3 p-5 text-left transition-colors hover:bg-muted/40 md:grid-cols-[1.5fr_1fr_1fr_1fr_auto] md:items-center"
                  >

                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {trace.userMessage || 'No message recorded'}
                      </p>

                      <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                        {trace.traceId}
                      </p>
                    </div>

                    <div>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${statusStyle(trace.status)}`}
                      >
                        {trace.status}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">
                        Started
                      </p>

                      <p className="mt-1 text-sm">
                        {formatDate(trace.startedAt)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">
                        Duration
                      </p>

                      <p className="mt-1 text-sm font-medium">
                        {formatDuration(trace.durationMs)}
                      </p>
                    </div>

                    <div className="flex justify-end">
                      {isExpanded ? (
                        <ChevronUp className="h-5 w-5" />
                      ) : (
                        <ChevronDown className="h-5 w-5" />
                      )}
                    </div>

                  </button>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="space-y-4 border-t bg-muted/20 p-5">

                      <div>
                        <p className="text-sm font-semibold">
                          Trace ID
                        </p>

                        <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                          {trace.traceId}
                        </p>
                      </div>

                      <div>
                        <p className="text-sm font-semibold">
                          User Message
                        </p>

                        <p className="mt-1 text-sm text-muted-foreground">
                          {trace.userMessage || 'Not available'}
                        </p>
                      </div>

                      <div>
                        <p className="text-sm font-semibold">
                          Started At
                        </p>

                        <p className="mt-1 text-sm text-muted-foreground">
                          {formatDate(trace.startedAt)}
                        </p>
                      </div>

                      <div>
                        <p className="text-sm font-semibold">
                          Completed At
                        </p>

                        <p className="mt-1 text-sm text-muted-foreground">
                          {formatDate(trace.completedAt)}
                        </p>
                      </div>

                      {trace.error && (
                        <div className="rounded-md border border-red-200 bg-red-50 p-4">
                          <p className="flex items-center gap-2 text-sm font-semibold text-red-700">
                            <AlertCircle className="h-4 w-4" />
                            Execution Error
                          </p>

                          <p className="mt-2 break-words text-sm text-red-700">
                            {trace.error}
                          </p>
                        </div>
                      )}

                    </div>
                  )}

                </div>
              );
            })}

          </div>
        )}

      </section>

      <p className="text-xs text-muted-foreground">
        Data is retrieved from the Catalogix Firestore ai_traces collection.
        Metrics represent the latest 50 recorded executions, not all-time totals.
      </p>

    </div>
  );
}

function MetricCard({
  title,
  value,
  description,
  icon,
  color = 'text-primary',
}: {
  title: string;
  value: string | number;
  description: string;
  icon: React.ReactNode;
  color?: string;
}) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted-foreground">
          {title}
        </p>

        <div className={color}>
          {icon}
        </div>
      </div>

      <p className="mt-4 text-3xl font-bold tracking-tight">
        {value}
      </p>

      <p className="mt-2 text-xs text-muted-foreground">
        {description}
      </p>
    </section>
  );
}
