import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Type } from '@google/genai';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  GEMINI_EMBEDDING_MODEL,
  GEMINI_MODEL,
  UPLOAD_DIR,
  getGeminiClient,
  isGeminiConfigured,
  withRetry,
} from '../config.ts';
import { db, logActivity } from '../db.ts';

export interface PageText {
  pageNumber: number;
  text: string;
  needsOcr: boolean;
}

export interface TextChunk {
  chunkIndex: number;
  pageNumber: number;
  pageEnd: number;
  text: string;
  tokenCount: number;
}

export function sanitizeStoredFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(base).toLowerCase() === '.pdf' ? '.pdf' : '.pdf';
  const stem = base.replace(/\.pdf$/i, '').slice(0, 60) || 'paper';
  return `${crypto.randomUUID()}_${stem}${ext}`;
}

export function resolveSafeUploadPath(storedFilename: string): string {
  const safeName = path.basename(storedFilename);
  const resolved = path.resolve(UPLOAD_DIR, safeName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  return resolved;
}

export function isPdfBuffer(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

export async function extractPdfPages(filePath: string): Promise<{
  pages: PageText[];
  totalPages: number;
  pdfTitle?: string;
  pdfAuthors?: string;
  pdfYear?: number;
}> {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
    verbosity: 0,
  });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;

  if (totalPages === 0) {
    throw new Error('PDF contains zero pages.');
  }

  let pdfTitle: string | undefined;
  let pdfAuthors: string | undefined;
  let pdfYear: number | undefined;

  try {
    const meta = await pdfDoc.getMetadata();
    const info = (meta?.info ?? {}) as Record<string, unknown>;
    if (typeof info.Title === 'string' && info.Title.trim().length > 2) {
      pdfTitle = info.Title.trim();
    }
    if (typeof info.Author === 'string' && info.Author.trim().length > 1) {
      pdfAuthors = info.Author.trim();
    }
    if (typeof info.CreationDate === 'string') {
      const m = info.CreationDate.match(/D:(\d{4})/);
      if (m) {
        const y = Number(m[1]);
        if (y >= 1900 && y <= new Date().getFullYear() + 1) pdfYear = y;
      }
    }
  } catch {
    // Metadata optional
  }

  const pages: PageText[] = [];
  for (let p = 1; p <= totalPages; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const strings: string[] = [];
    let lastY: number | null = null;
    for (const item of content.items) {
      if ('str' in item) {
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
          strings.push('\n');
        }
        strings.push(item.str);
        lastY = y;
      }
    }
    const rawText = strings
      .join(' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

    const alphaCount = (rawText.match(/[a-zA-Z0-9]/g) || []).length;
    pages.push({
      pageNumber: p,
      text: rawText,
      needsOcr: alphaCount < 40,
    });
  }

  await loadingTask.destroy();
  return { pages, totalPages, pdfTitle, pdfAuthors, pdfYear };
}

export function chunkPages(pages: PageText[], chunkSize = 1000, chunkOverlap = 180): TextChunk[] {
  const chunks: TextChunk[] = [];
  let idx = 0;

  for (const page of pages) {
    if (page.needsOcr || !page.text.trim()) continue;
    const paragraphs = page.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    let buffer = '';
    for (const para of paragraphs) {
      if (para.length > chunkSize) {
        if (buffer.trim()) {
          chunks.push({
            chunkIndex: idx++,
            pageNumber: page.pageNumber,
            pageEnd: page.pageNumber,
            text: buffer.trim(),
            tokenCount: Math.ceil(buffer.trim().length / 4),
          });
          buffer = '';
        }
        // Sentence-aware split for large paragraphs
        let start = 0;
        while (start < para.length) {
          let end = Math.min(start + chunkSize, para.length);
          if (end < para.length) {
            const period = para.lastIndexOf('. ', end);
            if (period > start + chunkSize * 0.4) {
              end = period + 1;
            }
          }
          const slice = para.slice(start, end).trim();
          if (slice.length >= 30) {
            chunks.push({
              chunkIndex: idx++,
              pageNumber: page.pageNumber,
              pageEnd: page.pageNumber,
              text: slice,
              tokenCount: Math.ceil(slice.length / 4),
            });
          }
          if (end >= para.length) break;
          start = Math.max(end - chunkOverlap, start + 1);
        }
      } else if ((buffer + '\n\n' + para).length <= chunkSize) {
        buffer = buffer ? `${buffer}\n\n${para}` : para;
      } else {
        if (buffer.trim().length >= 30) {
          chunks.push({
            chunkIndex: idx++,
            pageNumber: page.pageNumber,
            pageEnd: page.pageNumber,
            text: buffer.trim(),
            tokenCount: Math.ceil(buffer.trim().length / 4),
          });
        }
        const overlapTail = buffer.slice(Math.max(0, buffer.length - chunkOverlap)).trim();
        buffer = overlapTail ? `${overlapTail}\n\n${para}` : para;
      }
    }

    if (buffer.trim().length >= 30) {
      chunks.push({
        chunkIndex: idx++,
        pageNumber: page.pageNumber,
        pageEnd: page.pageNumber,
        text: buffer.trim(),
        tokenCount: Math.ceil(buffer.trim().length / 4),
      });
    }
  }

  return chunks;
}

async function extractPaperMetadataWithGemini(
  firstPagesText: string,
  fallbackTitle: string
): Promise<{ title: string; authors: string; publicationYear: number | null; abstract: string }> {
  if (!isGeminiConfigured() || firstPagesText.trim().length < 80) {
    return {
      title: fallbackTitle,
      authors: '',
      publicationYear: null,
      abstract: '',
    };
  }

  try {
    const ai = getGeminiClient();
    const res = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Extract bibliographic metadata strictly from the opening text of this academic paper. Do not invent missing fields.\n\n<paper_opening>\n${firstPagesText.slice(0, 4500)}\n</paper_opening>`,
        config: {
          systemInstruction:
            'Extract only factual metadata present in the opening text. Return empty string or null if a field is not explicitly present.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              authors: { type: Type.STRING },
              publicationYear: {
                type: Type.INTEGER,
                description: 'Four-digit publication year, or 0 if not stated.',
              },
              abstract: { type: Type.STRING },
            },
          },
        },
      })
    );
    const parsed = JSON.parse((res.text || '{}').trim());
    return {
      title: typeof parsed.title === 'string' && parsed.title.trim().length > 3 ? parsed.title.trim() : fallbackTitle,
      authors: typeof parsed.authors === 'string' ? parsed.authors.trim() : '',
      publicationYear:
        typeof parsed.publicationYear === 'number' && parsed.publicationYear >= 1900 && parsed.publicationYear <= 2100
          ? parsed.publicationYear
          : null,
      abstract: typeof parsed.abstract === 'string' ? parsed.abstract.trim().slice(0, 2000) : '',
    };
  } catch {
    return {
      title: fallbackTitle,
      authors: '',
      publicationYear: null,
      abstract: '',
    };
  }
}

function normalizeVector(vals: number[]): number[] {
  let norm = 0;
  for (const v of vals) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return vals.map((v) => v / norm);
}

export async function embedTextsBatch(texts: string[]): Promise<number[][]> {
  const ai = getGeminiClient();
  const vectors: number[][] = [];
  const batchSize = 20;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const contentItems = batch.map((text) => ({
      role: 'user',
      parts: [{ text }],
    }));

    const response = await withRetry(() =>
      ai.models.embedContent({
        model: GEMINI_EMBEDDING_MODEL,
        contents: contentItems,
      })
    );
    const embeddings = response.embeddings || [];

    if (embeddings.length === batch.length) {
      for (const emb of embeddings) {
        const vals = emb.values || [];
        if (!Array.isArray(vals) || vals.length === 0) {
          throw new Error('Received empty embedding vector from Gemini API.');
        }
        vectors.push(normalizeVector(vals));
      }
    } else {
      // Fallback: embed items individually in small concurrent groups
      for (let j = 0; j < batch.length; j += 4) {
        const group = batch.slice(j, j + 4);
        const singleVectors = await Promise.all(
          group.map(async (text) => {
            const singleResp = await withRetry(() =>
              ai.models.embedContent({
                model: GEMINI_EMBEDDING_MODEL,
                contents: [{ role: 'user', parts: [{ text }] }],
              })
            );
            const vals = singleResp.embeddings?.[0]?.values || [];
            if (!Array.isArray(vals) || vals.length === 0) {
              throw new Error('Received empty embedding vector from Gemini API.');
            }
            return normalizeVector(vals);
          })
        );
        vectors.push(...singleVectors);
      }
    }
  }
  return vectors;
}

export async function processDocumentPipeline(documentId: string): Promise<void> {
  const doc = db
    .prepare(`SELECT * FROM research_documents WHERE id = ?`)
    .get(documentId) as
    | {
        id: string;
        owner_id: string;
        original_filename: string;
        storage_path: string;
        title: string;
        authors: string;
        publication_year: number | null;
      }
    | undefined;

  if (!doc) return;

  const setStatus = (status: string, errorMessage: string | null = null) => {
    db.prepare(`UPDATE research_documents SET processing_status = ?, error_message = ? WHERE id = ?`).run(
      status,
      errorMessage,
      documentId
    );
  };

  try {
    setStatus('extracting');
    const extraction = await extractPdfPages(doc.storage_path);
    const ocrPages = extraction.pages.filter((p) => p.needsOcr).map((p) => p.pageNumber);
    const readablePages = extraction.pages.filter((p) => !p.needsOcr);

    db.prepare(`UPDATE research_documents SET total_pages = ?, ocr_required_pages = ? WHERE id = ?`).run(
      extraction.totalPages,
      JSON.stringify(ocrPages),
      documentId
    );

    if (readablePages.length === 0) {
      setStatus(
        'needs_ocr',
        'No extractable text layer detected. This PDF appears to be scanned or image-only and requires OCR.'
      );
      return;
    }

    setStatus('chunking');
    const fallbackTitle =
      extraction.pdfTitle || doc.original_filename.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
    const openingText = readablePages
      .slice(0, 2)
      .map((p) => p.text)
      .join('\n\n');
    const meta = await extractPaperMetadataWithGemini(openingText, fallbackTitle);

    const finalTitle = meta.title && meta.title !== fallbackTitle ? meta.title : extraction.pdfTitle || fallbackTitle;
    const finalAuthors = doc.authors || meta.authors || extraction.pdfAuthors || '';
    const finalYear = doc.publication_year || meta.publicationYear || extraction.pdfYear || null;

    const chunks = chunkPages(extraction.pages);
    if (chunks.length === 0) {
      setStatus('failed', 'No usable text chunks could be created from extracted pages.');
      return;
    }

    setStatus('embedding');
    let embeddings: (number[] | null)[] = chunks.map(() => null);
    let embeddingModel: string | null = null;

    if (isGeminiConfigured()) {
      embeddings = await embedTextsBatch(chunks.map((c) => c.text));
      embeddingModel = GEMINI_EMBEDDING_MODEL;
    }

    // Atomic replacement of chunks inside transaction
    db.exec('BEGIN');
    try {
      db.prepare(`DELETE FROM document_chunks WHERE document_id = ?`).run(documentId);
      const insertStmt = db.prepare(
        `INSERT INTO document_chunks
         (id, document_id, owner_id, chunk_index, page_number, page_end, text, token_count, embedding_json, embedding_model, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const now = new Date().toISOString();
      chunks.forEach((chunk, i) => {
        insertStmt.run(
          crypto.randomUUID(),
          documentId,
          doc.owner_id,
          chunk.chunkIndex,
          chunk.pageNumber,
          chunk.pageEnd,
          chunk.text,
          chunk.tokenCount,
          embeddings[i] ? JSON.stringify(embeddings[i]) : null,
          embeddingModel,
          JSON.stringify({ title: finalTitle, page: chunk.pageNumber }),
          now
        );
      });

      db.prepare(
        `UPDATE research_documents
         SET title = ?, authors = ?, publication_year = ?, abstract = ?, number_of_chunks = ?, processing_status = 'indexed', error_message = NULL
         WHERE id = ?`
      ).run(finalTitle, finalAuthors, finalYear, meta.abstract, chunks.length, documentId);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    logActivity(doc.owner_id, 'document_indexed', `Indexed "${finalTitle}"`, {
      documentId,
      pages: extraction.totalPages,
      chunks: chunks.length,
      ocrPagesCount: ocrPages.length,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unexpected processing failure.';
    setStatus('failed', msg.slice(0, 500));
  }
}
