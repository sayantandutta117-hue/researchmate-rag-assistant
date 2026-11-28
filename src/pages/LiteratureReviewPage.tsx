import { Download, FileText } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { documentService } from '../services/documentService';
import { literatureService } from '../services/literatureService';
import type { ResearchDocument } from '../types';

export function LiteratureReviewPage() {
  const [docs, setDocs] = useState<ResearchDocument[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [topic, setTopic] = useState('');
  const [length, setLength] = useState<'concise' | 'standard' | 'comprehensive'>('standard');
  const [questionsInput, setQuestionsInput] = useState('');
  const [markdown, setMarkdown] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    documentService
      .list()
      .then((list) => {
        const indexed = list.filter((d) => d.processing_status === 'indexed');
        setDocs(indexed);
        setSelectedIds(indexed.map((d) => d.id));
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load documents.'));
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || selectedIds.length === 0 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const rqs = questionsInput
        .split('\n')
        .map((q) => q.trim())
        .filter(Boolean);
      const res = await literatureService.generateReview({
        topic: topic.trim(),
        documentIds: selectedIds,
        length,
        researchQuestions: rqs.length > 0 ? rqs : undefined,
      });
      setMarkdown(res.markdown);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate literature review.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportMarkdown = () => {
    if (!markdown) return;
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `literature_review_${topic.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40) || 'draft'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">Literature Review Generator</h2>
        <p className="mt-1 text-sm text-slate-400">
          Synthesize selected papers into a 9-section academic review with verified inline citations, editable draft output, and Markdown export.
        </p>
      </div>

      {docs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No indexed papers available"
          description="Upload and index research papers first so the review generator can ground every section in verified sources."
          actionLabel="Upload Papers"
          actionTo="/upload"
        />
      ) : (
        <form onSubmit={handleGenerate} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="lr-topic" className="block text-sm font-medium text-slate-300 mb-1.5">
                Research Topic
              </label>
              <input
                id="lr-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Retrieval-Augmented Generation for Scientific Document QA"
                className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="lr-length" className="block text-sm font-medium text-slate-300 mb-1.5">
                Target Length
              </label>
              <select
                id="lr-length"
                value={length}
                onChange={(e) => setLength(e.target.value as 'concise' | 'standard' | 'comprehensive')}
                className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="concise">Concise (~900 words)</option>
                <option value="standard">Standard (~1500 words)</option>
                <option value="comprehensive">Comprehensive (~2400 words)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="lr-rqs" className="block text-sm font-medium text-slate-300 mb-1.5">
              Optional Research Questions (one per line)
            </label>
            <textarea
              id="lr-rqs"
              rows={2}
              value={questionsInput}
              onChange={(e) => setQuestionsInput(e.target.value)}
              placeholder="How do retrieval architectures compare across domain benchmarks?"
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <p className="text-sm font-medium text-slate-300 mb-2">
              Source Papers ({selectedIds.length} of {docs.length} selected)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-44 overflow-y-auto">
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
              {loading ? 'Synthesizing Review...' : 'Generate Literature Review'}
            </button>
          </div>
        </form>
      )}

      {markdown && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-6 py-4">
            <h3 className="font-display text-base font-semibold text-slate-100">Generated Literature Review</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditMode((v) => !v)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                {editMode ? 'Preview Text' : 'Edit Markdown'}
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
              >
                <Download className="w-3.5 h-3.5" />
                Export .md
              </button>
            </div>
          </div>

          <div className="p-6">
            {editMode ? (
              <textarea
                rows={22}
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#090E1A] p-4 font-mono text-xs leading-relaxed text-slate-200 focus:border-blue-500 focus:outline-none"
              />
            ) : (
              <div className="prose prose-invert prose-sm max-w-none whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                {markdown}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
