
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/auth-context';
import {
  Bot,
  Save,
  RefreshCw,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';

type Provider = string;

interface ProviderConfig {
  enabled: boolean;
  models: string[];
  defaultModel: string;
  connected: boolean;
  apiKey: string;
  baseURL: string;
}

interface ProviderResponse {
  enabled?: boolean;
  models?: string[];
  defaultModel?: string;
  connected?: boolean;
  baseURL?: string;
}


const INITIAL_CONFIG: Record<string, ProviderConfig> = {
 gemini: {
  enabled: false,
  models: [],
  defaultModel: '',
  connected: false,
  apiKey: '',
  baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
},
openai: {
  enabled: false,
  models: [],
  defaultModel: '',
  connected: false,
  apiKey: '',
  baseURL: '',
},
openrouter: {
  enabled: false,
  models: [],
  defaultModel: '',
  connected: false,
  apiKey: '',
  baseURL: 'https://openrouter.ai/api/v1',
},
};

export default function LLMSettingsPage() {
  const { user } = useAuth();

  const [configs, setConfigs] = useState(INITIAL_CONFIG);
  const [defaultProvider, setDefaultProvider] = useState<Provider>('gemini');
  const [defaultModel, setDefaultModel] = useState('');
  const [newProviderId, setNewProviderId] = useState('');
const [newProviderBaseURL, setNewProviderBaseURL] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<Provider | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [visibleKeys, setVisibleKeys] = useState<Record<Provider, boolean>>({
    gemini: false,
    openai: false,
    openrouter: false,
  });

  const loadSettings = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    setError('');

    try {
      const token = await user.getIdToken(true);

      const response = await fetch('/api/admin/llm-config', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to load LLM settings.');
      }

const loadedConfigs: Record<string, ProviderConfig> = {
  ...INITIAL_CONFIG,
};

for (const [provider, savedValue] of Object.entries(
  data.providers ?? {}
)) {
  const saved = savedValue as ProviderResponse;

  loadedConfigs[provider] = {
    enabled: saved.enabled === true,
    models: Array.isArray(saved.models) ? saved.models : [],
    defaultModel: saved.defaultModel || '',
    connected: saved.connected === true,
    apiKey: '',
    baseURL:
      saved.baseURL ||
      loadedConfigs[provider]?.baseURL ||
      '',
  };
}

setConfigs(loadedConfigs);

const availableProviders = Object.entries(loadedConfigs)
  .filter(([, config]) => config.enabled && config.models.length > 0);

const savedProvider = data.default?.provider;
const savedModel = data.default?.model;

if (
  savedProvider &&
  loadedConfigs[savedProvider]?.enabled &&
  loadedConfigs[savedProvider]?.models.includes(savedModel)
) {
  setDefaultProvider(savedProvider);
  setDefaultModel(savedModel);
} else if (availableProviders.length > 0) {
  const [firstProvider, firstConfig] = availableProviders[0];
  setDefaultProvider(firstProvider);
  setDefaultModel(
    firstConfig.models.includes(firstConfig.defaultModel)
      ? firstConfig.defaultModel
      : firstConfig.models[0]
  );
} else {
  setDefaultProvider('');
  setDefaultModel('');
}
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load settings.'
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const updateConfig = (
    provider: Provider,
    field: keyof ProviderConfig,
    value: string | boolean | string[]
  ) => {
    setConfigs((previous) => ({
      ...previous,
      [provider]: {
        ...previous[provider],
        [field]: value,
      },
    }));
  };

  const addCustomProvider = () => {
  const providerId = newProviderId.trim().toLowerCase();

  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(providerId)) {
    setError('Use only letters, numbers, underscores, and hyphens for the provider ID.');
    return;
  }

  if (configs[providerId]) {
    setError('This provider already exists.');
    return;
  }
  if (!newProviderBaseURL.trim()) {
  setError('Enter the API Base URL for this provider.');
  return;
}

try {
  const url = new URL(newProviderBaseURL.trim());

  if (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(url.hostname))) {
    setError('Enter a valid HTTPS API Base URL.');
    return;
  }
} catch {
  setError('Enter a valid API Base URL.');
  return;
}

  setConfigs((previous) => ({
    ...previous,
    [providerId]: {
      enabled: false,
      models: [],
      defaultModel: '',
      connected: false,
      apiKey: '',
      baseURL: newProviderBaseURL.trim(),
    },
  }));

  setVisibleKeys((previous) => ({
    ...previous,
    [providerId]: false,
  }));

  setNewProviderId('');
  setNewProviderBaseURL('');
  setError('');
  setMessage(`Provider "${providerId}" added. Configure its API key and models, then save it.`);
};

  const saveProvider = async (provider: Provider) => {
    if (!user) return;

    setSaving(provider);
    setMessage('');
    setError('');

    try {
      const token = await user.getIdToken();
      const config = configs[provider];

      const response = await fetch('/api/admin/llm-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
body: JSON.stringify({
  provider,
  enabled: config.enabled,
  models: config.models,
  defaultModel: config.defaultModel,
  apiKey: config.apiKey,
  baseURL: config.baseURL,
  setAsDefault: false,
}),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || `Unable to save ${provider} settings.`);
      }

      setConfigs((previous) => ({
        ...previous,
        [provider]: {
          ...previous[provider],
          apiKey: '',
          connected: true,
        },
      }));

      setMessage(`${provider} settings saved successfully.`);
      await loadSettings();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save settings.'
      );
    } finally {
      setSaving(null);
    }
  };

  const saveDefault = async () => {
    if (!user) return;

    if (!defaultModel.trim()) {
      setError('Select a default model first.');
      return;
    }

    setError('');
    setMessage('');

    try {
      const token = await user.getIdToken();
      const config = configs[defaultProvider];

      if (!config.enabled || !config.models.includes(defaultModel)) {
        throw new Error('The selected default model is not enabled.');
      }

      const response = await fetch('/api/admin/llm-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
body: JSON.stringify({
  provider: defaultProvider,
  enabled: config.enabled,
  models: config.models,
  defaultModel: defaultModel,
  apiKey: '',
  baseURL: config.baseURL,
  setAsDefault: true,
}),
      });

      const data = await response.json();

      if (!response.ok) {
       throw new Error(data.message || 'Unable to save the default model.');
      }

      setMessage('Default LLM selection saved.');
      await loadSettings();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save default.'
      );
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">LLM Settings</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Configure AI providers and choose the language model used by the application.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSettings}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4" />
          {message}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}
      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
  <h2 className="text-xl font-semibold">Add Custom Provider</h2>

  <p className="mt-1 text-sm text-muted-foreground">
    Register another provider that supports the OpenAI-compatible API format.
  </p>

  <div className="mt-4 grid gap-4 sm:grid-cols-2">
    <div className="space-y-2">
      <label className="text-sm font-medium">Provider ID</label>
      <input
        value={newProviderId}
        onChange={(e) => setNewProviderId(e.target.value)}
        placeholder="Example: deepseek"
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
    </div>

    <div className="space-y-2">
      <label className="text-sm font-medium">API Base URL</label>
      <input
        type="url"
        value={newProviderBaseURL}
        onChange={(e) => setNewProviderBaseURL(e.target.value)}
        placeholder="https://api.example.com/v1"
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
    </div>
  </div>

  <div className="mt-4 flex justify-end">
    <button
      type="button"
      onClick={addCustomProvider}
      className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
    >
      Add Provider
    </button>
  </div>
</section>

<div className="grid gap-6">
  {Object.entries(configs).map(([provider, config]) => {

          return (
            <section
              key={provider}
              className="rounded-xl border bg-card p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-3">
                    <Bot className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold capitalize">
                     {provider === 'openrouter'
  ? 'OpenRouter'
  : provider === 'openai'
    ? 'OpenAI'
    : provider === 'gemini'
      ? 'Google Gemini'
      : provider}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {config.connected ? 'API key configured' : 'API key not configured'}
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={config.enabled}
                    onChange={(e) =>
                      updateConfig(provider, 'enabled', e.target.checked)
                    }
                    className="h-4 w-4"
                  />
                  Enabled
                </label>
              </div>

              <div className="mt-6 space-y-5">
                <div className="space-y-2">
  <label className="text-sm font-medium">
    API Base URL
  </label>

  <input
    type="url"
    value={config.baseURL}
    onChange={(e) =>
      updateConfig(provider, 'baseURL', e.target.value)
    }
    placeholder="https://api.example.com/v1"
    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
  />

  <p className="text-xs text-muted-foreground">
    Enter the OpenAI-compatible API endpoint for this provider.
  </p>
</div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    API Key
                  </label>

                  <div className="flex gap-2">
                    <input
                      type={visibleKeys[provider] ? 'text' : 'password'}
                      value={config.apiKey}
                      onChange={(e) =>
                        updateConfig(provider, 'apiKey', e.target.value)
                      }
                      placeholder={
                        config.connected
                          ? 'Saved key is hidden. Enter a new key only to replace it.'
                          : 'Enter provider API key'
                      }
                      autoComplete="new-password"
                      className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm"
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setVisibleKeys((previous) => ({
                          ...previous,
                          [provider]: !previous[provider],
                        }))
                      }
                      className="rounded-md border px-3 hover:bg-muted"
                      aria-label="Toggle API key visibility"
                    >
                      {visibleKeys[provider] ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    API keys are sent to the server for encrypted storage. They are not displayed after saving.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Available Models
                  </label>

                  <textarea
                    value={config.models.join('\n')}
                    onChange={(e) =>
                      updateConfig(
                        provider,
                        'models',
                        e.target.value
                          .split('\n')
                          .map((model) => model.trim())
                          .filter(Boolean)
                      )
                    }
                    placeholder={'Enter one model ID per line\nExample: gemini-2.5-flash'}
                    rows={4}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
                  />

                  <p className="text-xs text-muted-foreground">
                    Enter exact model IDs supported by this provider, one per line.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Provider Default Model
                  </label>

                  <select
                    value={config.defaultModel}
                    onChange={(e) =>
                      updateConfig(provider, 'defaultModel', e.target.value)
                    }
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Select a model</option>
                    {config.models.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => saveProvider(provider)}
                    disabled={saving !== null}
                    className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    {saving === provider ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                   Save {provider === 'openrouter'
  ? 'OpenRouter'
  : provider === 'openai'
    ? 'OpenAI'
    : provider === 'gemini'
      ? 'Gemini'
      : provider}
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <h2 className="text-xl font-semibold">Active LLM Selection</h2>
        <p className="mt-1 text-sm text-muted-foreground">
        This provider and model will be used globally across the application. Only one LLM is active at a time.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">Provider</label>
            <select
  value={defaultProvider}
  onChange={(e) => {
    const provider = e.target.value;
    setDefaultProvider(provider);
    setDefaultModel(configs[provider]?.defaultModel || '');
  }}
  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
>
  {Object.entries(configs)
    .filter(([, config]) => config.enabled && config.models.length > 0)
    .map(([provider]) => (
      <option key={provider} value={provider}>
        {provider === 'openrouter'
          ? 'OpenRouter'
          : provider === 'openai'
            ? 'OpenAI'
            : provider === 'gemini'
              ? 'Google Gemini'
              : provider}
      </option>
    ))}
</select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Model</label>
            <select
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select a model</option>
              {(configs[defaultProvider]?.models ?? []).map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={saveDefault}
            disabled={saving !== null}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Save Active LLM
          </button>
        </div>
      </section>
    </div>
  );
}
