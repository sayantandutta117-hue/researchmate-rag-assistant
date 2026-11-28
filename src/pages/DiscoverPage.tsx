import { CheckCircle2, Compass, ExternalLink, Plus, Search } from 'lucide-react';
import React, { useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { researchService } from '../services/researchService';
import type { ExternalWork } from '../types';

export function DiscoverPage() {
  const [query, setQuery] = useState('');
  const [searchType, setSearchType] = useState<'topic' | 'title' | 'author' | 'doi'>('topic');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ExternalWork[]>([]);
  const [total, setTotal] = useState(0);
  const [importingIds, setImportingIds] = useState<Record<string, string>>({});

  const runSearch = async (targetPage = 1) => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await researchService.searchExternal({
        q: query.trim(),
        type: searchType,
        page: targetPage,
        per_page: 10,
      });
      setResults(res.results);
      setTotal(res.total);
      setPage(res.page);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'OpenAlex search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(1);
  };

  const handleImport = async (work: ExternalWork) => {
    setImportingIds((prev) => ({ ...prev, [work.openAlexId]: 'importing' }));
    try {
      const res = await researchService.importExternalWork(work);
      setImportingIds((prev) => ({
        ...prev,
        [work.openAlexId]: res.mode === 'pdf_indexing' ? 'PDF Queued' : 'Reference Saved',
      }));
    } catch (err: unknown) {
      setImportingIds((prev) => ({ ...prev, [work.openAlexId]: 'failed' }));
      setError(err instanceof Error ? err.message : 'Failed to import publication.');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">External Research Discovery</h2>
        <p className="mt-1 text-sm text-slate-400">
          Search live scholarly records via OpenAlex by topic, title, author, or DOI. Import verified open-access PDFs or save bibliographic references to your library.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-5 flex flex-col gap-3 sm:flex-row">
        <select
          value={searchType}
          onChange={(e) => setSearchType(e.target.value as 'topic' | 'title' | 'author' | 'doi')}
          aria-label="Search field"
          className="rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-sm text-slate-200 focus:border-blue-500 focus:outline-none"
        >
          <option value="topic">Topic / Keyword</option>
          <option value="title">Paper Title</option>
          <option value="author">Author Name</option>
          <option value="doi">Exact DOI</option>
        </select>

        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. retrieval augmented generation evaluation"
            className="w-full rounded-lg border border-slate-800 bg-[#090E1A] pl-9 pr-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {loading ? 'Searching...' : 'Search OpenAlex'}
        </button>
      </form>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">{error}</div>
      )}

      {!loading && results.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="Search external academic literature"
          description="Results come directly from the live OpenAlex scholarly index and are clearly separated from your local uploaded corpus."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono tabular-nums">
              {total.toLocaleString()} OpenAlex works matched · Page {page}
            </span>
            <span>External OpenAlex Result Set</span>
          </div>

          <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-[#0F172A]">
            {results.map((work) => {
              const status = importingIds[work.openAlexId];
              return (
                <article key={work.openAlexId} className="p-6 space-y-2.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="font-display text-base font-semibold text-slate-100">{work.title}</h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                        <span>{work.authors.length ? work.authors.join(', ') : 'Authors unlisted'}</span>
                        {work.publicationYear && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{work.publicationYear}</span>
                          </>
                        )}
                        {work.venue && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{work.venue}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{work.citedByCount} citations</span>
                        <span aria-hidden="true">·</span>
                        <span className={work.isOpenAccess ? 'text-emerald-400' : 'text-slate-500'}>
                          {work.isOpenAccess ? 'Open Access' : 'Publisher Controlled'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <a
                        href={work.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
                      >
                        <span>Source</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>

                      {status && status !== 'importing' && status !== 'failed' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {status}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={status === 'importing'}
                          onClick={() => void handleImport(work)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            {status === 'importing'
                              ? 'Importing...'
                              : work.isOpenAccess && work.pdfUrl
                                ? 'Import OA PDF'
                                : 'Save Reference'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {work.abstract && (
                    <p className="text-xs leading-relaxed text-slate-400 line-clamp-3">{work.abstract}</p>
                  )}

                  {work.doi && <p className="font-mono text-xs text-slate-500">DOI: {work.doi}</p>}
                </article>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => void runSearch(page - 1)}
              className="rounded-lg border border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={results.length < 10 || loading}
              onClick={() => void runSearch(page + 1)}
              className="rounded-lg border border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              Next Page
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
