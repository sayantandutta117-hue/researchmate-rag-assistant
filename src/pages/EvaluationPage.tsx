import { BarChart3, Play, Plus } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { documentService } from '../services/documentService';
import { evaluationService } from '../services/evaluationService';
import type { EvaluationDataset, EvaluationRunResult, ResearchDocument } from '../types';

export function EvaluationPage() {
  const [datasets, setDatasets] = useState<EvaluationDataset[]>([]);
  const [docs, setDocs] = useState<ResearchDocument[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [dsName, setDsName] = useState('');
  const [dsDesc, setDsDesc] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [relevantDocIds, setRelevantDocIds] = useState<string[]>([]);
  const [expectedPagesInput, setExpectedPagesInput] = useState('');
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<EvaluationRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [dsList, docList] = await Promise.all([evaluationService.listDatasets(), documentService.list()]);
      setDatasets(dsList);
      setDocs(docList.filter((d) => d.processing_status === 'indexed'));
      if (dsList.length > 0 && !selectedDatasetId) {
        setSelectedDatasetId(dsList[0].id);
        setRunResult(dsList[0].lastRun);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load evaluation data.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const activeDataset = datasets.find((d) => d.id === selectedDatasetId) || null;

  const handleCreateDataset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dsName.trim()) return;
    try {
      const created = await evaluationService.createDataset(dsName.trim(), dsDesc.trim());
      setDsName('');
      setDsDesc('');
      await loadAll();
      setSelectedDatasetId(created.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create dataset.');
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDataset || !questionText.trim()) return;
    try {
      const pages = expectedPagesInput
        .split(',')
        .map((p) => Number(p.trim()))
        .filter((n) => !Number.isNaN(n) && n > 0);
      await evaluationService.addQuestion(activeDataset.id, {
        question: questionText.trim(),
        expectedAnswer: expectedAnswer.trim(),
        relevantDocIds,
        expectedPages: pages,
      });
      setQuestionText('');
      setExpectedAnswer('');
      setExpectedPagesInput('');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add test case.');
    }
  };

  const handleRunBenchmark = async () => {
    if (!activeDataset || running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await evaluationService.runBenchmark(activeDataset.id, 5);
      setRunResult(res);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Benchmark run failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">RAG Evaluation Framework</h2>
        <p className="mt-1 text-sm text-slate-400">
          Build ground-truth test cases and benchmark Vector, BM25, Hybrid RRF, and Hybrid+Rerank retrieval using Precision@K, Recall@K, Hit Rate@K, MRR, and MAP.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Create & Select Dataset */}
        <aside className="lg:col-span-4 space-y-5">
          <form onSubmit={handleCreateDataset} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-100">New Evaluation Dataset</h3>
            <input
              type="text"
              required
              value={dsName}
              onChange={(e) => setDsName(e.target.value)}
              placeholder="Dataset name"
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <input
              type="text"
              value={dsDesc}
              onChange={(e) => setDsDesc(e.target.value)}
              placeholder="Optional description"
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Dataset
            </button>
          </form>

          <div className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
            <div className="border-b border-slate-800/80 px-5 py-3.5">
              <h3 className="font-display text-sm font-semibold text-slate-100">Datasets</h3>
            </div>
            {datasets.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">No evaluation datasets created yet.</p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {datasets.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSelectedDatasetId(d.id);
                      setRunResult(d.lastRun);
                    }}
                    className={`w-full px-5 py-3 text-left transition-colors ${
                      selectedDatasetId === d.id ? 'bg-blue-600/15' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <p className="text-sm font-medium text-slate-100">{d.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                      {d.questions.length} test cases
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right Column: Test Cases & Benchmark Results */}
        <section className="lg:col-span-8 space-y-6">
          {!activeDataset ? (
            <EmptyState
              icon={BarChart3}
              title="Select or create an evaluation dataset"
              description="Define test questions paired with expected source papers and page numbers to measure retrieval accuracy objectively."
            />
          ) : (
            <>
              {/* Add Test Case Form */}
              <form onSubmit={handleAddQuestion} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {activeDataset.name} · Add Test Case
                  </h3>
                  <button
                    type="button"
                    onClick={() => void handleRunBenchmark()}
                    disabled={running || activeDataset.questions.length === 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{running ? 'Running 4-Way Benchmark...' : 'Run Benchmark Suite'}</span>
                  </button>
                </div>

                <input
                  type="text"
                  required
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Test question (e.g. What dataset size was used for fine-tuning?)"
                  className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={expectedAnswer}
                    onChange={(e) => setExpectedAnswer(e.target.value)}
                    placeholder="Expected answer summary (optional)"
                    className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={expectedPagesInput}
                    onChange={(e) => setExpectedPagesInput(e.target.value)}
                    placeholder="Expected supporting pages (e.g. 4, 5)"
                    className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 font-mono text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-400 mb-1.5">Relevant Source Papers</p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 max-h-32 overflow-y-auto">
                    {docs.map((d) => (
                      <label key={d.id} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={relevantDocIds.includes(d.id)}
                          onChange={() =>
                            setRelevantDocIds((prev) =>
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

                <button
                  type="submit"
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Save Test Case
                </button>
              </form>

              {/* Results Table */}
              {runResult && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] overflow-x-auto">
                    <div className="border-b border-slate-800/80 px-6 py-4">
                      <h4 className="font-display text-base font-semibold text-slate-100">
                        Retrieval Strategy Comparison (K={runResult.topK})
                      </h4>
                      <p className="mt-1 text-xs text-slate-400">{runResult.evaluationNote}</p>
                    </div>
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-800 bg-[#131C2E] text-xs text-slate-400">
                          <th className="px-5 py-3 font-medium">Strategy</th>
                          <th className="px-4 py-3 text-right font-medium">Precision@K</th>
                          <th className="px-4 py-3 text-right font-medium">Recall@K</th>
                          <th className="px-4 py-3 text-right font-medium">Hit Rate</th>
                          <th className="px-4 py-3 text-right font-medium">MRR</th>
                          <th className="px-4 py-3 text-right font-medium">MAP</th>
                          <th className="px-4 py-3 text-right font-medium">Latency</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80 font-mono text-xs tabular-nums">
                        {runResult.strategyComparison.map((row) => (
                          <tr key={row.strategy} className="hover:bg-slate-800/30">
                            <td className="px-5 py-3 font-sans text-sm font-medium text-slate-100">{row.label}</td>
                            <td className="px-4 py-3 text-right text-slate-200">{row.precisionAtK.toFixed(3)}</td>
                            <td className="px-4 py-3 text-right text-slate-200">{row.recallAtK.toFixed(3)}</td>
                            <td className="px-4 py-3 text-right text-slate-200">{row.hitRateAtK.toFixed(3)}</td>
                            <td className="px-4 py-3 text-right text-blue-400">{row.mrr.toFixed(3)}</td>
                            <td className="px-4 py-3 text-right text-slate-200">{row.map.toFixed(3)}</td>
                            <td className="px-4 py-3 text-right text-slate-400">{row.avgLatencyMs} ms</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Model-judged Answer Quality */}
                  {runResult.answerQuality.avgFaithfulness !== null && (
                    <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-display text-base font-semibold text-slate-100">
                          Answer Quality (Automated Model-Judged)
                        </h4>
                        <span className="text-xs text-amber-300">Automated judge estimate · Not human ground truth</span>
                      </div>
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 font-mono tabular-nums">
                        <div>
                          <p className="font-sans text-xs text-slate-400">Faithfulness</p>
                          <p className="mt-1 text-xl font-semibold text-slate-100">
                            {runResult.answerQuality.avgFaithfulness?.toFixed(2)}
                          </p>
                        </div>
                        <div>
                          <p className="font-sans text-xs text-slate-400">Answer Relevance</p>
                          <p className="mt-1 text-xl font-semibold text-slate-100">
                            {runResult.answerQuality.avgRelevance?.toFixed(2)}
                          </p>
                        </div>
                        <div>
                          <p className="font-sans text-xs text-slate-400">Citation Accuracy</p>
                          <p className="mt-1 text-xl font-semibold text-slate-100">
                            {runResult.answerQuality.avgCitationAccuracy?.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
