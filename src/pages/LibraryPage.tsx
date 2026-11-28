import { BookOpen, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { StatusLabel } from '../components/StatusLabel';
import { documentService } from '../services/documentService';
import type { ResearchDocument } from '../types';

type FilterTab = 'all' | 'indexed' | 'processing' | 'attention';

export function LibraryPage() {
  const [docs, setDocs] = useState<ResearchDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [deleteTarget, setDeleteTarget] = useState<ResearchDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDocuments = async () => {
    try {
      const list = await documentService.list();
      setDocs(list);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocuments();
  }, []);

  // Poll every 3s while any paper is actively processing
  useEffect(() => {
    const hasActive = docs.some((d) =>
      ['uploaded', 'extracting', 'chunking', 'embedding'].includes(d.processing_status)
    );
    if (!hasActive) return;
    const timer = setInterval(() => void loadDocuments(), 3000);
    return () => clearInterval(timer);
  }, [docs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return docs.filter((doc) => {
      if (filter === 'indexed' && doc.processing_status !== 'indexed') return false;
      if (
        filter === 'processing' &&
        !['uploaded', 'extracting', 'chunking', 'embedding'].includes(doc.processing_status)
      ) {
        return false;
      }
      if (filter === 'attention' && !['failed', 'needs_ocr'].includes(doc.processing_status)) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.authors.toLowerCase().includes(q) ||
        doc.original_filename.toLowerCase().includes(q)
      );
    });
  }, [docs, searchQuery, filter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await documentService.remove(deleteTarget.id);
      setDocs((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    } finally {
      setDeleting(false);
    }
  };

  const handleReprocess = async (id: string) => {
    try {
      await documentService.reprocess(id);
      await loadDocuments();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reprocess request failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-100">Research Library</h2>
          <p className="mt-1 text-sm text-slate-400">
            Browse uploaded academic papers, inspect extraction status, and manage indexed documents.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 whitespace-nowrap shrink-0 self-start"
        >
          <Upload className="w-4 h-4" />
          <span>Upload PDFs</span>
        </Link>
      </div>

      {/* Search & Segmented Filter Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, author, or filename..."
            className="w-full rounded-lg border border-slate-800 bg-[#0F172A] pl-9 pr-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0F172A] p-1 self-start">
          {(
            [
              ['all', 'All'],
              ['indexed', 'Indexed'],
              ['processing', 'Processing'],
              ['attention', 'Issues'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">{error}</div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 rounded-xl border border-slate-800/80 bg-[#0F172A] animate-pulse" />
          ))}
        </div>
      ) : docs.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Your research library is empty"
          description="Upload PDF research papers or import open-access papers via External Discovery to get started."
          actionLabel="Upload Papers"
          actionTo="/upload"
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No papers match your filter"
          description="Try clearing your search query or switching the status filter."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearchQuery('');
            setFilter('all');
          }}
        />
      ) : (
        <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-[#0F172A]">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-800/30 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <Link
                  to={`/library/${doc.id}`}
                  className="font-display text-base font-semibold text-slate-100 hover:text-blue-400 transition-colors block truncate"
                >
                  {doc.title}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                  <span>{doc.authors || 'Authors not extracted'}</span>
                  {doc.publication_year && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{doc.publication_year}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{doc.total_pages} pages</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{doc.number_of_chunks} chunks</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Uploaded {new Date(doc.upload_timestamp).toLocaleDateString()}
                  </span>
                </div>
                {doc.error_message && (
                  <p className="mt-1.5 text-xs text-amber-300/90">{doc.error_message}</p>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <StatusLabel status={doc.processing_status} />
                {(doc.processing_status === 'failed' || doc.processing_status === 'needs_ocr') && (
                  <button
                    type="button"
                    onClick={() => void handleReprocess(doc.id)}
                    className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
                    title="Reprocess paper"
                    aria-label="Reprocess paper"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
                <Link
                  to={`/library/${doc.id}`}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                >
                  Inspect
                </Link>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(doc)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-950/40 hover:text-red-400"
                  title="Delete paper"
                  aria-label="Delete paper"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete research paper"
        description={`Are you sure you want to delete "${deleteTarget?.title}"? This removes the PDF file, all extracted text chunks, and vector embeddings permanently.`}
        confirmLabel="Delete Paper"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
