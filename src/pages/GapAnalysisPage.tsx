import { AlertTriangle, SearchCode } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { documentService } from '../services/documentService';
import { researchService } from '../services/researchService';
import type { GapAnalysisResult, ResearchDocument } from '../types';

export function GapAnalysisPage() {
  const [docs, setDocs] = useState<ResearchDocument[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [topic, setTopic] = useState('');
  const [depth, setDepth] = useState<'standard' | 'deep'>('standard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GapAnalysisResult | null>(null);

  useEffect(() => {
    documentService
      .list()
      .then((list) => {
        const indexed = list.filter((d) => d.processing_status === 'indexed');
        setDocs(indexed);
        setSelectedIds(indexed.map((d) => d.id));
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load papers.'));
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || selectedIds.length === 0 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await researchService.analyzeGaps({
        topic: topic.trim(),
        documentIds: selectedIds,
        depth,
      });
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gap analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">Research Gap Analysis</h2>
        <p className="mt-1 text-sm text-slate-400">
          Examine author-reported limitations, recurring datasets, conflicting outcomes, and unanswered questions within your selected collection.
        </p>
      </div>

      {docs.length === 0 ? (
        <EmptyState
          icon={SearchCode}
          title="No indexed papers to analyze"
          description="Upload and index research PDFs before running collection-level gap analysis."
          actionLabel="Upload Papers"
          actionTo="/upload"
        />
      ) : (
        <form onSubmit={handleAnalyze} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="gap-topic" className="block text-sm font-medium text-slate-300 mb-1.5">
                Focus Topic or Domain
              </label>
              <input
                id="gap-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Clinical reliability and hallucination mitigation in medical RAG"
                className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="gap-depth" className="block text-sm font-medium text-slate-300 mb-1.5">
                Analysis Depth
              </label>
              <select
                id="gap-depth"
                value={depth}
                onChange={(e) => setDepth(e.target.value as 'standard' | 'deep')}
                className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="standard">Standard (12 passages)</option>
                <option value="deep">Deep Inspection (18 passages)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-40 overflow-y-auto">
            {docs.map((d) => (
              <label
                key={d.id}
                className="flex items-center gap-2.5 rounded-lg border border-slate-800 px-3 py-2 text-xs text-slate-300 cursor-pointer hover:border-slate-700"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(d.id)}
                  onChange={() =>
                    setSelectedIds((prev) =>
                      prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                    )
                  }
                  className="h-3.5 w-3.5 rounded border-slate-700 text-blue-600"
                />
                <span className="truncate">{d.title}</span>
              </label>
            ))}
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-2.5 text-sm text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading || selectedIds.length === 0 || !topic.trim()}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {loading ? 'Analyzing Collection...' : 'Identify Potential Gaps'}
            </button>
          </div>
        </form>
      )}

      {result && (
        <div className="space-y-6">
          {/* Epistemic Scope Disclaimer */}
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-300">Collection-Scoped Finding Notice</p>
              <p>{result.scopeDisclaimer}</p>
            </div>
          </div>

          {result.collectionSummary && (
            <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6">
              <h3 className="font-display text-base font-semibold text-slate-100">Collection Synthesis</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{result.collectionSummary}</p>
            </div>
          )}

          <div className="space-y-4">
            {result.gaps.map((gap, idx) => (
              <article key={idx} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="font-display text-lg font-semibold text-slate-100">
                    {idx + 1}. {gap.title}
                  </h4>
                  <span className="text-xs font-medium text-blue-400">{gap.category}</span>
                </div>

                <p className="text-sm leading-relaxed text-slate-300">{gap.description}</p>

                <div className="grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-4 sm:grid-cols-2 text-xs">
                  <div>
                    <p className="font-medium text-slate-400">Supporting Evidence & Strength</p>
                    <p className="mt-1 text-slate-300 leading-relaxed">{gap.supportingEvidence}</p>
                    <p className="mt-1.5 text-slate-400">{gap.evidenceStrength}</p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-400">Proposed Research Question & Experiment</p>
                    <p className="mt-1 text-slate-200">{gap.potentialResearchQuestion}</p>
                    <p className="mt-1.5 text-slate-400 leading-relaxed">{gap.suggestedExperiment}</p>
                  </div>
                </div>

                {gap.citations?.length > 0 && (
                  <p className="border-t border-slate-800/80 pt-3 font-mono text-xs text-blue-400">
                    Citations: {gap.citations.join(' · ')}
                  </p>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
