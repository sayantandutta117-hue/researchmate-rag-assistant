import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import { MAX_FILE_SIZE_BYTES } from '../config.ts';
import { db, logActivity } from '../db.ts';
import { isPdfBuffer, processDocumentPipeline, resolveSafeUploadPath, sanitizeStoredFilename } from './pdfPipeline.ts';

export interface ExternalWork {
  openAlexId: string;
  title: string;
  authors: string[];
  publicationYear: number | null;
  abstract: string;
  doi: string | null;
  isOpenAccess: boolean;
  openAccessUrl: string | null;
  pdfUrl: string | null;
  venue: string | null;
  citedByCount: number;
  externalUrl: string;
}

interface CacheEntry {
  expiresAt: number;
  payload: { results: ExternalWork[]; total: number; page: number; perPage: number };
}

const searchCache = new Map<string, CacheEntry>();

function reconstructAbstract(invertedIndex: Record<string, number[]> | null | undefined): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  return words.filter(Boolean).join(' ').trim();
}

export async function searchOpenAlex(params: {
  query: string;
  searchType?: 'topic' | 'title' | 'author' | 'doi';
  page?: number;
  perPage?: number;
}) {
  const q = params.query.trim();
  if (!q) throw new Error('Search query cannot be empty.');
  const searchType = params.searchType || 'topic';
  const page = Math.max(1, params.page || 1);
  const perPage = Math.max(1, Math.min(25, params.perPage || 10));

  const cacheKey = `${searchType}:${q.toLowerCase()}:${page}:${perPage}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('page', String(page));
  url.searchParams.set('per-page', String(perPage));
  url.searchParams.set('mailto', 'researchmate@example.org');

  if (searchType === 'doi') {
    const cleanDoi = q.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
    url.searchParams.set('filter', `doi:https://doi.org/${cleanDoi}`);
  } else if (searchType === 'title') {
    url.searchParams.set('filter', `title.search:${q}`);
  } else if (searchType === 'author') {
    url.searchParams.set('filter', `raw_author_name.search:${q}`);
  } else {
    url.searchParams.set('search', q);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  let resp: Response;
  try {
    resp = await fetch(url.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'ResearchMate/1.0' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (resp.status === 429) {
    throw new Error('OpenAlex rate limit reached. Please wait a moment before retrying.');
  }
  if (!resp.ok) {
    throw new Error(`OpenAlex search failed with HTTP ${resp.status}.`);
  }

  const data = (await resp.json()) as {
    meta?: { count?: number };
    results?: Array<{
      id?: string;
      title?: string;
      publication_year?: number;
      doi?: string;
      cited_by_count?: number;
      open_access?: { is_oa?: boolean; oa_url?: string };
      best_oa_location?: { pdf_url?: string; landing_page_url?: string };
      primary_location?: { source?: { display_name?: string }; landing_page_url?: string };
      authorships?: Array<{ author?: { display_name?: string } }>;
      abstract_inverted_index?: Record<string, number[]>;
    }>;
  };

  const results: ExternalWork[] = (data.results || []).map((w) => {
    const authors = (w.authorships || [])
      .map((a) => a.author?.display_name)
      .filter((n): n is string => Boolean(n))
      .slice(0, 8);
    const pdfUrl = w.best_oa_location?.pdf_url || null;
    const oaUrl = w.open_access?.oa_url || w.best_oa_location?.landing_page_url || null;
    return {
      openAlexId: w.id || '',
      title: w.title || 'Untitled Work',
      authors,
      publicationYear: w.publication_year || null,
      abstract: reconstructAbstract(w.abstract_inverted_index),
      doi: w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : null,
      isOpenAccess: Boolean(w.open_access?.is_oa),
      openAccessUrl: oaUrl,
      pdfUrl,
      venue: w.primary_location?.source?.display_name || null,
      citedByCount: w.cited_by_count || 0,
      externalUrl: w.doi || w.primary_location?.landing_page_url || w.id || 'https://openalex.org',
    };
  });

  const payload = {
    results,
    total: data.meta?.count || results.length,
    page,
    perPage,
  };

  searchCache.set(cacheKey, {
    expiresAt: Date.now() + 5 * 60 * 1000,
    payload,
  });

  return payload;
}

function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '::1' || host.endsWith('.local')) return false;
    if (net.isIP(host)) {
      if (
        host.startsWith('127.') ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function importOpenAccessWork(ownerId: string, work: ExternalWork) {
  const docId = crypto.randomUUID();
  const now = new Date().toISOString();
  const authorsStr = (work.authors || []).join(', ');

  // Only attempt PDF download if explicitly open-access and pdfUrl is safe HTTPS
  if (work.isOpenAccess && work.pdfUrl && isSafePublicHttpsUrl(work.pdfUrl)) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const resp = await fetch(work.pdfUrl, {
        headers: { 'User-Agent': 'ResearchMate/1.0' },
        signal: controller.signal,
      });
      const contentType = resp.headers.get('content-type') || '';
      if (resp.ok && (contentType.includes('pdf') || contentType.includes('octet-stream'))) {
        const arrBuf = await resp.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        if (buf.length > 0 && buf.length <= MAX_FILE_SIZE_BYTES && isPdfBuffer(buf)) {
          const safeFilename = sanitizeStoredFilename(`${work.title.slice(0, 40)}.pdf`);
          const storagePath = resolveSafeUploadPath(safeFilename);
          fs.writeFileSync(storagePath, buf);

          db.prepare(
            `INSERT INTO research_documents
             (id, owner_id, original_filename, stored_filename, storage_path, file_size, title, authors, publication_year, abstract, upload_timestamp, processing_status, source_type, external_doi, external_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'uploaded', 'openalex_pdf', ?, ?)`
          ).run(
            docId,
            ownerId,
            `${work.title.slice(0, 80)}.pdf`,
            safeFilename,
            storagePath,
            buf.length,
            work.title,
            authorsStr,
            work.publicationYear,
            work.abstract || '',
            now,
            work.doi,
            work.externalUrl
          );

          // Kick off indexing asynchronously
          void processDocumentPipeline(docId);
          logActivity(ownerId, 'external_import', `Imported open-access PDF "${work.title}"`, {
            docId,
            doi: work.doi,
          });
          return { documentId: docId, mode: 'pdf_indexing', status: 'uploaded' };
        }
      }
    } catch {
      // Fall through to metadata reference import if publisher blocks automated PDF fetch
    } finally {
      clearTimeout(timeout);
    }
  }

  // Fallback: save verified bibliographic reference & abstract without violating publisher paywalls
  const abstractText =
    work.abstract && work.abstract.length > 40
      ? work.abstract
      : `External OpenAlex Reference: ${work.title}. Authors: ${authorsStr || 'Unknown'}. Venue: ${work.venue || 'N/A'}. DOI: ${work.doi || 'N/A'}.`;

  const safeFilename = sanitizeStoredFilename(`ref_${work.title.slice(0, 32)}.txt`);
  const storagePath = resolveSafeUploadPath(safeFilename);
  fs.writeFileSync(storagePath, abstractText, 'utf8');

  db.prepare(
    `INSERT INTO research_documents
     (id, owner_id, original_filename, stored_filename, storage_path, file_size, title, authors, publication_year, abstract, upload_timestamp, processing_status, total_pages, number_of_chunks, source_type, external_doi, external_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'indexed', 1, 1, 'openalex_reference', ?, ?)`
  ).run(
    docId,
    ownerId,
    `${work.title.slice(0, 80)} (Reference)`,
    safeFilename,
    storagePath,
    Buffer.byteLength(abstractText),
    work.title,
    authorsStr,
    work.publicationYear,
    work.abstract || '',
    now,
    work.doi,
    work.externalUrl
  );

  let embeddingJson: string | null = null;
  let embeddingModel: string | null = null;
  try {
    const { isGeminiConfigured, GEMINI_EMBEDDING_MODEL } = await import('../config.ts');
    if (isGeminiConfigured()) {
      const { embedTextsBatch } = await import('./pdfPipeline.ts');
      const [vec] = await embedTextsBatch([abstractText]);
      if (vec) {
        embeddingJson = JSON.stringify(vec);
        embeddingModel = GEMINI_EMBEDDING_MODEL;
      }
    }
  } catch {
    // Reference still indexed for BM25 even if embedding fails
  }

  db.prepare(
    `INSERT INTO document_chunks (id, document_id, owner_id, chunk_index, page_number, page_end, text, token_count, embedding_json, embedding_model, metadata_json, created_at)
     VALUES (?, ?, ?, 0, 1, 1, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    docId,
    ownerId,
    abstractText,
    Math.ceil(abstractText.length / 4),
    embeddingJson,
    embeddingModel,
    JSON.stringify({ title: work.title, source: 'openalex_abstract' }),
    now
  );

  logActivity(ownerId, 'external_reference', `Saved OpenAlex reference "${work.title}"`, {
    docId,
    doi: work.doi,
  });

  return { documentId: docId, mode: 'metadata_reference', status: 'indexed' };
}
