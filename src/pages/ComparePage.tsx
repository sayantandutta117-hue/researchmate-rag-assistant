import { AlertCircle, GitCompare, Send } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { comparisonService } from '../services/comparisonService';
import { documentService } from '../services/documentService';
import type { ComparisonResult, ResearchDocument, StructuredCitation } from '../types';

export function ComparePage() {
  const [docs, setDocs] = useState<ResearchDocument[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ComparisonResult | null>(null);

  const [followupQ, setFollowupQ] = useState('');
  const [followupBusy, setFollowupBusy] = useState(false);
  const [followupResp, setFollowupResp] = useState<{ answer: string; citations: StructuredCitation[] } | null>(null);

  useEffect(() => {
    documentService
      .list()
      .then((list) => setDocs(list.filter((d) => d.processing_status === 'indexed')))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load documents.'));
  }, []);

  const toggle = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCompare = async () => {
    if (selectedIds.length < 2 || loading) return;
    setLoading(true);
    setError(null);
    setFollowupResp(null);
    try {
      const res = await comparisonService.compare(selectedIds);
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Comparison failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followupQ.trim() || followupBusy || selectedIds.length < 2) return;
    setFollowupBusy(true);
    try {
      const res = await comparisonService.askFollowup(selectedIds, followupQ.trim());
      setFollowupResp(res);
      setFollowupQ('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Follow-up query failed.');
    } finally {
      setFollowupBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">Paper Comparison Engine</h2>
        <p className="mt-1 text-sm text-slate-400">
          Select two or more indexed papers to compare problems, methodologies, datasets, architectures, metrics, and limitations side-by-side.
        </p>
      </div>

      {docs.length < 2 ? (
        <EmptyState
          icon={GitCompare}
          title="At least two indexed papers are required"
          description="Upload and index at least two academic PDFs in your library to run a structured 10-dimension comparison."
          actionLabel="Upload Papers"
          actionTo="/upload"
        />
      ) : (
        <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-display text-sm font-semibold text-slate-200">
              Select Papers to Compare ({selectedIds.length} selected)
            </h3>
            <button
              type="button"
              onClick={() => void handleCompare()}
              disabled={selectedIds.length < 2 || loading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
            >
              <GitCompare className="w-4 h-4" />
              <span>{loading ? 'Analyzing Papers...' : 'Compare Selected'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {docs.map((doc) => {
              const checked = selectedIds.includes(doc.id);
              return (
                <label
                  key={doc.id}
                  className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                    checked ? 'border-blue-500/60 bg-blue-950/20' : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(doc.id)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-700 text-blue-600"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 line-clamp-2">{doc.title}</p>
                    <p className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                      {doc.publication_year || 'Year N/A'} · {doc.total_pages} pp
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {result.summary && (
            <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6">
              <h3 className="font-display text-base font-semibold text-slate-100">Comparative Synthesis</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{result.summary}</p>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-800/90 bg-[#0F172A]">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-[#131C2E]">
                  <th className="w-44 px-5 py-3.5 font-display text-xs font-semibold text-slate-300">Dimension</th>
                  {result.papers.map((p) => (
                    <th key={p.id} className="px-5 py-3.5 font-display text-xs font-semibold text-slate-100">
                      {p.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {result.rows.map((row) => (
                  <tr key={row.dimension} className="align-top hover:bg-slate-800/20">
                    <td className="px-5 py-4 font-medium text-slate-200">{row.dimension}</td>
                    {result.papers.map((p) => {
                      const cell = row.cells.find(
                        (c) => c.documentId === p.id || c.paperTitle.toLowerCase() === p.title.toLowerCase()
                      );
                      if (!cell) {
                        return (
                          <td key={p.id} className="px-5 py-4 text-xs text-slate-500">
                            No evidence reported
                          </td>
                        );
                      }
                      return (
                        <td key={p.id} className="px-5 py-4 space-y-1.5">
                          <p
                            className={`text-sm font-medium ${
                              cell.missingEvidence ? 'text-amber-300' : 'text-slate-100'
                            }`}
                          >
                            {cell.finding}
                          </p>
                          <p className="text-xs leading-relaxed text-slate-400">{cell.explanation}</p>
                          <p className="font-mono text-xs text-blue-400">{cell.citation}</p>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Follow-up Question Section */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-100">Ask a Follow-Up Question</h3>
            <form onSubmit={handleFollowup} className="flex gap-3">
              <input
                type="text"
                value={followupQ}
                onChange={(e) => setFollowupQ(e.target.value)}
                placeholder="e.g. Which paper achieved stronger generalization on out-of-domain data?"
                className="flex-1 rounded-lg border border-slate-800 bg-[#090E1A] px-4 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={followupBusy || !followupQ.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>{followupBusy ? 'Asking...' : 'Ask'}</span>
              </button>
            </form>
            {followupResp && (
              <div className="border-t border-slate-800/80 pt-4 space-y-2">
                <p className="text-sm leading-relaxed text-slate-200 whitespace-pre-wrap">{followupResp.answer}</p>
                {followupResp.citations.length > 0 && (
                  <p className="font-mono text-xs text-slate-400">
                    Citations:{' '}
                    {followupResp.citations.map((c) => `[${c.paperTitle}, p. ${c.pageNumber}]`).join(' · ')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
