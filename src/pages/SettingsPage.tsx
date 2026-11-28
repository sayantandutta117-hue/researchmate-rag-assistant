import { CheckCircle2, Server, XCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import type { RetrievalMethod } from '../types';

export function SettingsPage() {
  const { user, updatePreferences } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [method, setMethod] = useState<RetrievalMethod>(user?.preferences.defaultRetrievalMethod || 'hybrid');
  const [topK, setTopK] = useState<number>(user?.preferences.defaultTopK || 6);
  const [enableReranker, setEnableReranker] = useState<boolean>(user?.preferences.enableReranker ?? true);
  const [citationStyle, setCitationStyle] = useState<'bracket_page' | 'apa_inline'>(
    user?.preferences.citationStyle || 'bracket_page'
  );
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [health, setHealth] = useState<{ status: string; geminiConfigured: boolean; model: string } | null>(null);
  const [sysConfig, setSysConfig] = useState<{
    chatModel: string;
    embeddingModel: string;
    maxUploadMb: number;
    geminiConfigured: boolean;
  } | null>(null);

  useEffect(() => {
    authService
      .checkHealth()
      .then((h) => setHealth(h))
      .catch(() => setHealth(null));
    authService
      .getSystemConfig()
      .then((c) => setSysConfig(c))
      .catch(() => setSysConfig(null));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      await updatePreferences({
        name,
        defaultRetrievalMethod: method,
        defaultTopK: topK,
        enableReranker,
        citationStyle,
      });
      setSaveMessage('Workspace preferences saved.');
    } catch (err: unknown) {
      setSaveMessage(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">Settings</h2>
        <p className="mt-1 text-sm text-slate-400">
          Manage researcher profile details, verify API connectivity, and configure default retrieval behavior.
        </p>
      </div>

      {/* API Connection & Model Display */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Server className="w-4 h-4 text-blue-400" />
            <h3 className="font-display text-base font-semibold text-slate-100">Backend & Model Configuration</h3>
          </div>
          {health?.status === 'ok' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              API Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400">
              <XCircle className="w-3.5 h-3.5" />
              API Unreachable
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-4 sm:grid-cols-3 text-sm">
          <div>
            <p className="text-xs text-slate-500">Reasoning & RAG Model</p>
            <p className="mt-1 font-mono text-xs text-slate-200">{sysConfig?.chatModel || 'gemini-4-hydrogen'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Embedding Model</p>
            <p className="mt-1 font-mono text-xs text-slate-200">{sysConfig?.embeddingModel || 'gemini-embedding-2'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Server AI Provider</p>
            <p className="mt-1 text-xs text-slate-200">
              {sysConfig?.geminiConfigured ? 'Configured via server environment' : 'Not configured in server secrets'}
            </p>
          </div>
        </div>
      </section>

      {/* Profile & Preferences Form */}
      <form onSubmit={handleSave} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-6">
        <h3 className="font-display text-base font-semibold text-slate-100">Researcher Profile & Retrieval Defaults</h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-name" className="block text-sm font-medium text-slate-300 mb-1.5">
              Display Name
            </label>
            <input
              id="pref-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">Account Email</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full rounded-lg border border-slate-800/70 bg-[#090E1A]/50 px-3.5 py-2 text-sm text-slate-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-5 sm:grid-cols-3">
          <div>
            <label htmlFor="pref-method" className="block text-sm font-medium text-slate-300 mb-1.5">
              Retrieval Method
            </label>
            <select
              id="pref-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as RetrievalMethod)}
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="hybrid">Hybrid (Vector + BM25 RRF)</option>
              <option value="dense">Vector Similarity Only</option>
              <option value="bm25">BM25 Keyword Only</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-topk" className="block text-sm font-medium text-slate-300 mb-1.5">
              Default Top-K Passages
            </label>
            <input
              id="pref-topk"
              type="number"
              min={1}
              max={20}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="pref-cite" className="block text-sm font-medium text-slate-300 mb-1.5">
              Citation Format
            </label>
            <select
              id="pref-cite"
              value={citationStyle}
              onChange={(e) => setCitationStyle(e.target.value as 'bracket_page' | 'apa_inline')}
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="bracket_page">[Paper Title, Page N]</option>
              <option value="apa_inline">APA Inline Style</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-3 text-sm text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={enableReranker}
            onChange={(e) => setEnableReranker(e.target.checked)}
            className="h-4 w-4 rounded border-slate-700 bg-[#090E1A] text-blue-600 focus:ring-blue-500"
          />
          <span>Enable relevance reranking stage after initial retrieval</span>
        </label>

        {saveMessage && <p className="text-sm text-blue-400">{saveMessage}</p>}

        <div className="flex justify-end border-t border-slate-800/80 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}
