import { Bot, CheckCircle2, Play, XCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { agentService } from '../services/agentService';
import type { AgentRunResult } from '../types';

const EXAMPLE_PROMPTS = [
  'Search my research library and summarize the main methodologies used across indexed papers.',
  'Identify potential research gaps in my uploaded collection and suggest follow-up experiments.',
  'Find external OpenAlex papers related to my uploaded papers and explain how they complement my collection.',
];

export function AgentPage() {
  const [request, setRequest] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<AgentRunResult | null>(null);
  const [history, setHistory] = useState<AgentRunResult[]>([]);

  useEffect(() => {
    agentService
      .listLogs()
      .then((logs) => {
        setHistory(logs);
        if (logs.length > 0) setActiveRun(logs[0]);
      })
      .catch(() => {
        // Ignore initial load error
      });
  }, []);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!request.trim() || running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await agentService.run(request.trim());
      setActiveRun(res);
      setHistory((prev) => [res, ...prev]);
      setRequest('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Agent execution failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">Research Agent</h2>
        <p className="mt-1 text-sm text-slate-400">
          Multi-step research assistant executing typed library search, hybrid retrieval, comparison, gap analysis, and OpenAlex tools with full execution traces.
        </p>
      </div>

      <form onSubmit={handleRun} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-4">
        <label htmlFor="agent-input" className="block text-sm font-medium text-slate-300">
          Research Objective
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="agent-input"
            type="text"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="e.g. Compare methodologies in my uploaded papers and find related recent works on OpenAlex"
            className="flex-1 rounded-lg border border-slate-800 bg-[#090E1A] px-4 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={running || !request.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4" />
            <span>{running ? 'Executing Tools...' : 'Run Agent'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {EXAMPLE_PROMPTS.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setRequest(p)}
              className="rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-1.5 text-xs text-slate-400 hover:border-slate-700 hover:text-slate-200 text-left"
            >
              {p}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Agent Runs */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-800/90 bg-[#0F172A]">
          <div className="border-b border-slate-800/80 px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">Execution History</h3>
          </div>
          {history.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">No agent runs recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-[540px] overflow-y-auto">
              {history.map((run) => (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setActiveRun(run)}
                  className={`w-full px-5 py-3.5 text-left transition-colors ${
                    activeRun?.id === run.id ? 'bg-blue-600/15' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <p className="truncate text-sm font-medium text-slate-200">{run.request}</p>
                  <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                    {run.steps.length} tool steps · {new Date(run.createdAt).toLocaleString()}
                  </p>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* Execution Trace & Synthesis */}
        <section className="lg:col-span-8 space-y-6">
          {!activeRun ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800/90 bg-[#0F172A] px-6 py-16 text-center">
              <Bot className="w-8 h-8 text-slate-500" />
              <h3 className="mt-3 text-base font-semibold text-slate-200">No active agent run</h3>
              <p className="mt-1 text-sm text-slate-400">Submit a research objective above to inspect tool selection and execution logs.</p>
            </div>
          ) : (
            <>
              {/* Tool Trace */}
              <div className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
                <div className="border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-slate-100">Tool Execution Trace</h3>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">{activeRun.steps.length} steps</span>
                </div>
                {activeRun.steps.length === 0 ? (
                  <p className="p-6 text-sm text-slate-400">Answered directly without tool invocation.</p>
                ) : (
                  <div className="divide-y divide-slate-800/80">
                    {activeRun.steps.map((s, idx) => (
                      <div key={idx} className="px-6 py-4 space-y-2">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            {s.status === 'success' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                            )}
                            <span className="font-mono text-xs font-semibold text-blue-400">
                              Step {s.step}: {s.toolName}
                            </span>
                          </div>
                          <span className="font-mono text-xs text-slate-500 tabular-nums">{s.durationMs} ms</span>
                        </div>
                        <p className="font-mono text-xs text-slate-400 break-all">
                          Args: {JSON.stringify(s.args)}
                        </p>
                        <p className="text-xs text-slate-300 break-words">{s.resultSummary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Grounded Final Synthesis */}
              <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-3">
                <h3 className="font-display text-base font-semibold text-slate-100">Agent Final Synthesis</h3>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                  {activeRun.finalResponse}
                </div>
                {activeRun.citations.length > 0 && (
                  <p className="border-t border-slate-800/80 pt-3 font-mono text-xs text-blue-400">
                    Retrieved Sources:{' '}
                    {activeRun.citations
                      .slice(0, 8)
                      .map((c) => `[${c.paperTitle}, p. ${c.pageNumber}]`)
                      .join(' · ')}
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
