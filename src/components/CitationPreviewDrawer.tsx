import { BookOpen, ExternalLink, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { StructuredCitation } from '../types';

interface CitationPreviewDrawerProps {
  citation: StructuredCitation | null;
  onClose: () => void;
}

export function CitationPreviewDrawer({ citation, onClose }: CitationPreviewDrawerProps) {
  if (!citation) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/65" role="dialog" aria-modal="true">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-800 bg-[#0F172A]">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-400">Source Passage Preview</p>
            <h3 className="mt-0.5 truncate text-base font-semibold text-slate-100">{citation.paperTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Close source preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
            <span>Page {citation.pageNumber}</span>
            <span aria-hidden="true">·</span>
            <span>Relevance {citation.score.toFixed(3)}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">Chunk {citation.chunkId.slice(0, 8)}</span>
          </div>

          <div className="border-t border-slate-800 pt-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-400">
              <BookOpen className="w-3.5 h-3.5" />
              Extracted Passage
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{citation.relevantPassage}</p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 px-6 py-4">
          <Link
            to={`/library/${citation.documentId}`}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300"
          >
            Open full paper record
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
