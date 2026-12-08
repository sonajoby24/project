
'use client';

import { useEffect, useState } from 'react';
import { auth } from '@/lib/firebase';
import { Bot, Loader2 } from 'lucide-react';

interface ActiveLLM {
  provider: string;
  model: string;
}

export default function LLMSettingsPage() {
  const [activeLLM, setActiveLLM] = useState<ActiveLLM | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadActiveLLM = async () => {
      try {
        const user = auth.currentUser;

        if (!user) {
          throw new Error('Please log in to view AI settings.');
        }

        const token = await user.getIdToken();

        const response = await fetch('/api/active-llm', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: 'no-store',
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Unable to load active AI model.');
        }

        setActiveLLM(data.activeLLM || null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load AI settings.');
      } finally {
        setLoading(false);
      }
    };

    loadActiveLLM();
  }, []);

  return (
    <main className="min-h-screen bg-background p-4 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Active AI Model</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The administrator selects one AI provider and model for the entire application.
          </p>
        </div>

        <section className="rounded-xl border bg-card p-6 shadow-sm">
          {loading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading active AI model...
            </div>
          ) : error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : activeLLM ? (
            <div className="flex items-start gap-4">
              <div className="rounded-lg bg-primary/10 p-3">
                <Bot className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">{activeLLM.provider}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Model: {activeLLM.model}
                </p>
                <p className="mt-3 text-sm text-green-600">
                  Active across the application
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No active AI model has been configured by the administrator.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
