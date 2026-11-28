import { AlertCircle, CheckCircle2, FileText, UploadCloud, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusLabel } from '../components/StatusLabel';
import { documentService } from '../services/documentService';
import type { ResearchDocument } from '../types';

const MAX_MB = 25;

export function UploadPage() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [uploadReport, setUploadReport] = useState<Array<{ id?: string; filename: string; status: string; error?: string }>>([]);
  const [trackedDocs, setTrackedDocs] = useState<ResearchDocument[]>([]);

  const validateAndAddFiles = (files: FileList | File[]) => {
    setValidationError(null);
    const arr = Array.from(files);
    const valid: File[] = [];
    const errors: string[] = [];

    for (const f of arr) {
      if (!f.name.toLowerCase().endsWith('.pdf') && f.type !== 'application/pdf') {
        errors.push(`${f.name}: Only PDF files are supported.`);
        continue;
      }
      if (f.size === 0) {
        errors.push(`${f.name}: File is empty.`);
        continue;
      }
      if (f.size > MAX_MB * 1024 * 1024) {
        errors.push(`${f.name}: Exceeds ${MAX_MB} MB limit.`);
        continue;
      }
      if (!selectedFiles.some((existing) => existing.name === f.name && existing.size === f.size)) {
        valid.push(f);
      }
    }

    if (errors.length > 0) setValidationError(errors.join(' '));
    if (valid.length > 0) setSelectedFiles((prev) => [...prev, ...valid].slice(0, 10));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      validateAndAddFiles(e.dataTransfer.files);
    }
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0 || uploading) return;
    setUploading(true);
    setProgress(0);
    setValidationError(null);

    try {
      const results = await documentService.upload(selectedFiles, (pct) => setProgress(pct));
      setUploadReport(results);
      setSelectedFiles([]);
      const allDocs = await documentService.list();
      const uploadedIds = new Set(results.map((r) => r.id).filter(Boolean));
      setTrackedDocs(allDocs.filter((d) => uploadedIds.has(d.id)));
    } catch (err: unknown) {
      setValidationError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    const needsPoll = trackedDocs.some((d) =>
      ['uploaded', 'extracting', 'chunking', 'embedding'].includes(d.processing_status)
    );
    if (!needsPoll) return;
    const timer = setInterval(async () => {
      try {
        const all = await documentService.list();
        const trackedIds = new Set(trackedDocs.map((t) => t.id));
        setTrackedDocs(all.filter((d) => trackedIds.has(d.id)));
      } catch {
        // Ignore transient poll error
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [trackedDocs]);

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">Upload Research Papers</h2>
        <p className="mt-1 text-sm text-slate-400">
          Select one or more academic PDFs. ResearchMate extracts page-aware text, detects scanned pages needing OCR, chunks paragraphs, and computes vector embeddings.
        </p>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        className={`cursor-pointer rounded-xl border border-dashed p-12 text-center transition-colors ${
          dragActive
            ? 'border-blue-500 bg-blue-950/20'
            : 'border-slate-700 bg-[#0F172A] hover:border-slate-600'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) validateAndAddFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-slate-800 bg-[#131C2E] text-blue-400">
          <UploadCloud className="w-6 h-6" />
        </div>
        <p className="mt-4 text-sm font-medium text-slate-100">
          Drag and drop PDF files here, or click to browse
        </p>
        <p className="mt-1 text-xs text-slate-400">Up to 10 PDFs per batch · Max {MAX_MB} MB per file</p>
      </div>

      {validationError && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Selected Queue */}
      {selectedFiles.length > 0 && (
        <div className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
            <span className="text-sm font-medium text-slate-200 font-mono tabular-nums">
              {selectedFiles.length} file{selectedFiles.length === 1 ? '' : 's'} ready to upload
            </span>
            <button
              type="button"
              onClick={() => void handleUpload()}
              disabled={uploading}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
            >
              {uploading ? `Uploading (${progress}%)...` : 'Start Ingestion'}
            </button>
          </div>

          {uploading && (
            <div className="h-1 w-full bg-slate-800">
              <div className="h-1 bg-blue-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}

          <ul className="divide-y divide-slate-800/80">
            {selectedFiles.map((file, idx) => (
              <li key={`${file.name}-${idx}`} className="flex items-center justify-between gap-4 px-6 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate text-sm text-slate-200">{file.name}</span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Upload Results & Live Processing Pipeline */}
      {(uploadReport.length > 0 || trackedDocs.length > 0) && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
            <h3 className="font-display text-base font-semibold text-slate-100">Ingestion Status</h3>
            <Link to="/library" className="text-xs font-medium text-blue-400 hover:text-blue-300">
              Open Research Library
            </Link>
          </div>
          <div className="divide-y divide-slate-800/80">
            {uploadReport
              .filter((r) => r.status === 'rejected')
              .map((r, i) => (
                <div key={`rej-${i}`} className="flex items-center justify-between px-6 py-3.5 text-sm">
                  <span className="text-slate-200">{r.filename}</span>
                  <span className="text-xs text-red-400">{r.error}</span>
                </div>
              ))}

            {trackedDocs.map((doc) => (
              <div key={doc.id} className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link to={`/library/${doc.id}`} className="text-sm font-medium text-slate-100 hover:text-blue-400">
                    {doc.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                    {doc.total_pages} pages · {doc.number_of_chunks} chunks
                    {doc.error_message ? ` · ${doc.error_message}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusLabel status={doc.processing_status} />
                  {doc.processing_status === 'indexed' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 hidden sm:block" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
