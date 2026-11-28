import { AlertTriangle, ArrowLeft, ExternalLink, MessageSquareText, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusLabel } from '../components/StatusLabel';
import { documentService } from '../services/documentService';
import type { DocumentChunk, ResearchDocument } from '../types';

export function PaperDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<ResearchDocument | null>(null);
  const [chunks, setChunks] = useState<DocumentChunk[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    if (!id) return;
    try {
      const res = await documentService.getById(id);
      setDoc(res.document);
      setChunks(res.chunks);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load paper details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [id]);

  const handleReprocess = async () => {
    if (!id) return;
    await documentService.reprocess(id);
    await load();
  };

  const handleDelete = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      await documentService.remove(id);
      navigate('/library');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
      setDeleting(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-xl border border-slate-800/80 bg-[#0F172A] animate-pulse" />;
  }

  if (error || !doc) {
    return (
      <div className="space-y-4">
        <Link to="/library" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
          <ArrowLeft className="w-4 h-4" />
          Back to Library
        </Link>
        <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-6 text-sm text-red-300">
          {error || 'Paper not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/library" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200">
          <ArrowLeft className="w-4 h-4" />
          Back to Library
        </Link>

        <div className="flex items-center gap-3">
          <Link
            to={`/chat?doc=${doc.id}`}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Ask About This Paper
          </Link>
          <button
            type="button"
            onClick={() => void handleReprocess()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Re-index
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-950/30 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>

      {/* Paper Metadata Header Card */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <StatusLabel status={doc.processing_status} />
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {doc.original_filename} · {(doc.file_size / 1024).toFixed(1)} KB
          </span>
        </div>

        <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-100">{doc.title}</h2>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-400">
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
          {doc.external_doi && (
            <>
              <span aria-hidden="true">·</span>
              <a
                href={`https://doi.org/${doc.external_doi}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-400 hover:underline font-mono text-xs"
              >
                DOI: {doc.external_doi}
                <ExternalLink className="w-3 h-3" />
              </a>
            </>
          )}
        </div>

        {doc.abstract && (
          <div className="border-t border-slate-800/80 pt-4">
            <h3 className="text-xs font-medium text-slate-400 mb-1.5">Abstract</h3>
            <p className="text-sm leading-relaxed text-slate-300">{doc.abstract}</p>
          </div>
        )}

        {doc.ocr_required_pages.length > 0 && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-950/20 p-4 text-xs text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Pages requiring OCR detected</p>
              <p className="mt-0.5 text-amber-200/80">
                Pages {doc.ocr_required_pages.join(', ')} contain insufficient extractable text and were excluded from indexing rather than fabricated.
              </p>
            </div>
          </div>
        )}

        {doc.error_message && (
          <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-4 text-xs text-red-300">
            {doc.error_message}
          </div>
        )}
      </div>

      {/* Extracted Chunks Viewer */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
        <div className="border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-slate-100">Indexed Page Chunks</h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">Showing {chunks.length} chunks</span>
        </div>

        {chunks.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No text chunks available for this document.</div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {chunks.map((c) => (
              <div key={c.id} className="px-6 py-4 space-y-1.5">
                <div className="flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
                  <span>Chunk #{c.chunk_index + 1}</span>
                  <span aria-hidden="true">·</span>
                  <span>Page {c.page_number}</span>
                  <span aria-hidden="true">·</span>
                  <span>~{c.token_count} tokens</span>
                </div>
                <p className="text-sm leading-relaxed text-slate-300 whitespace-pre-wrap">{c.text}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        open={confirmDelete}
        title="Delete research paper"
        description={`Delete "${doc.title}" and all ${doc.number_of_chunks} indexed chunks permanently?`}
        confirmLabel="Delete"
        destructive
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
