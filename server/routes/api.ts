import crypto from 'node:crypto';
import fs from 'node:fs';
import express, { type Response } from 'express';
import multer from 'multer';
import {
  type AuthenticatedRequest,
  DEFAULT_PREFERENCES,
  clearSessionCookie,
  hashPassword,
  parsePreferences,
  requireAuth,
  setSessionCookie,
  signToken,
  verifyPassword,
} from '../auth.ts';
import {
  GEMINI_EMBEDDING_MODEL,
  GEMINI_MODEL,
  MAX_FILE_SIZE_BYTES,
  isGeminiConfigured,
} from '../config.ts';
import { db, logActivity } from '../db.ts';
import { runResearchAgent } from '../services/agentService.ts';
import { runEvaluationSuite } from '../services/evaluationService.ts';
import { type ExternalWork, importOpenAccessWork, searchOpenAlex } from '../services/externalSearch.ts';
import {
  isPdfBuffer,
  processDocumentPipeline,
  resolveSafeUploadPath,
  sanitizeStoredFilename,
} from '../services/pdfPipeline.ts';
import { runRagChat } from '../services/ragService.ts';
import {
  analyzeResearchGaps,
  answerComparisonFollowup,
  comparePapers,
  generateLiteratureReview,
} from '../services/researchTools.ts';
import { retrievePassages } from '../services/retrieval.ts';

export const apiRouter = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 10 },
});

// Simple sliding-window rate limiter per IP for auth & AI endpoints
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: Response, next: express.NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (hits.length >= maxRequests) {
      res.status(429).json({ detail: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

// Root API metadata
apiRouter.get('/', (_req, res) => {
  res.json({
    service: 'ResearchMate API',
    version: '1.0.0',
    status: 'operational',
  });
});

// System model & connectivity config (never exposes keys)
apiRouter.get('/system/config', (_req, res) => {
  res.json({
    geminiConfigured: isGeminiConfigured(),
    chatModel: GEMINI_MODEL,
    embeddingModel: GEMINI_EMBEDDING_MODEL,
    maxUploadMb: Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024)),
    retrievalModes: ['hybrid', 'dense', 'bm25'],
  });
});

// ==================== AUTH ====================
apiRouter.post('/auth/register', rateLimit(15, 60_000), (req, res) => {
  const { name, email, password } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ detail: 'Name must be at least 2 characters.' });
    return;
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ detail: 'Provide a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ detail: 'Password must be at least 8 characters.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
  if (existing) {
    res.status(409).json({ detail: 'An account with this email already exists.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, preferences_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, name.trim(), normalizedEmail, passwordHash, JSON.stringify(DEFAULT_PREFERENCES), now);

  const token = signToken(id, normalizedEmail);
  setSessionCookie(res, token);

  res.status(201).json({
    access_token: token,
    token_type: 'bearer',
    user: {
      id,
      name: name.trim(),
      email: normalizedEmail,
      preferences: DEFAULT_PREFERENCES,
      created_at: now,
    },
  });
});

apiRouter.post('/auth/login', rateLimit(20, 60_000), (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ detail: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = db
    .prepare(`SELECT id, name, email, password_hash, preferences_json, created_at FROM users WHERE email = ?`)
    .get(normalizedEmail) as
    | { id: string; name: string; email: string; password_hash: string; preferences_json: string; created_at: string }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ detail: 'Invalid email or password.' });
    return;
  }

  const token = signToken(user.id, user.email);
  setSessionCookie(res, token);

  res.json({
    access_token: token,
    token_type: 'bearer',
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      preferences: parsePreferences(user.preferences_json),
      created_at: user.created_at,
    },
  });
});

apiRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

apiRouter.patch('/auth/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const incoming = req.body || {};
  const merged = {
    ...req.user!.preferences,
    ...(incoming.defaultRetrievalMethod && ['hybrid', 'dense', 'bm25'].includes(incoming.defaultRetrievalMethod)
      ? { defaultRetrievalMethod: incoming.defaultRetrievalMethod }
      : {}),
    ...(typeof incoming.defaultTopK === 'number'
      ? { defaultTopK: Math.max(1, Math.min(20, Math.round(incoming.defaultTopK))) }
      : {}),
    ...(typeof incoming.enableReranker === 'boolean' ? { enableReranker: incoming.enableReranker } : {}),
    ...(incoming.citationStyle && ['bracket_page', 'apa_inline'].includes(incoming.citationStyle)
      ? { citationStyle: incoming.citationStyle }
      : {}),
  };

  if (typeof incoming.name === 'string' && incoming.name.trim().length >= 2) {
    db.prepare(`UPDATE users SET name = ?, preferences_json = ? WHERE id = ?`).run(
      incoming.name.trim(),
      JSON.stringify(merged),
      userId
    );
  } else {
    db.prepare(`UPDATE users SET preferences_json = ? WHERE id = ?`).run(JSON.stringify(merged), userId);
  }

  res.json({ preferences: merged });
});

// ==================== DASHBOARD & HISTORY ====================
apiRouter.get('/dashboard/overview', requireAuth, (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;

  const stats = db
    .prepare(
      `SELECT
        COUNT(*) as totalPapers,
        SUM(CASE WHEN processing_status = 'indexed' THEN 1 ELSE 0 END) as indexedPapers,
        SUM(CASE WHEN processing_status IN ('uploaded', 'extracting', 'chunking', 'embedding') THEN 1 ELSE 0 END) as processingPapers,
        SUM(CASE WHEN processing_status IN ('failed', 'needs_ocr') THEN 1 ELSE 0 END) as attentionPapers,
        COALESCE(SUM(number_of_chunks), 0) as totalChunks
       FROM research_documents WHERE owner_id = ?`
    )
    .get(ownerId) as Record<string, number>;

  const convCount = (
    db.prepare(`SELECT COUNT(*) as c FROM conversations WHERE owner_id = ?`).get(ownerId) as { c: number }
  ).c;

  const recentDocuments = db
    .prepare(
      `SELECT id, title, authors, publication_year, processing_status, total_pages, number_of_chunks, upload_timestamp, source_type
       FROM research_documents WHERE owner_id = ? ORDER BY upload_timestamp DESC LIMIT 6`
    )
    .all(ownerId);

  const recentConversations = db
    .prepare(
      `SELECT id, title, updated_at,
        (SELECT COUNT(*) FROM chat_messages m WHERE m.conversation_id = conversations.id) as messageCount
       FROM conversations WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 5`
    )
    .all(ownerId);

  const recentActivity = db
    .prepare(
      `SELECT id, activity_type, title, details_json, created_at
       FROM research_activity WHERE owner_id = ? ORDER BY created_at DESC LIMIT 10`
    )
    .all(ownerId)
    .map((r: Record<string, unknown>) => ({
      ...r,
      details: JSON.parse(String(r.details_json || '{}')),
    }));

  res.json({
    stats: {
      totalPapers: stats.totalPapers || 0,
      indexedPapers: stats.indexedPapers || 0,
      processingPapers: stats.processingPapers || 0,
      attentionPapers: stats.attentionPapers || 0,
      totalChunks: stats.totalChunks || 0,
      totalConversations: convCount || 0,
    },
    recentDocuments,
    recentConversations,
    recentActivity,
  });
});

apiRouter.get('/history', requireAuth, (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const activities = db
    .prepare(
      `SELECT id, activity_type, title, details_json, created_at
       FROM research_activity WHERE owner_id = ? ORDER BY created_at DESC LIMIT 100`
    )
    .all(ownerId)
    .map((r: Record<string, unknown>) => ({
      id: r.id,
      activity_type: r.activity_type,
      title: r.title,
      details: JSON.parse(String(r.details_json || '{}')),
      created_at: r.created_at,
    }));

  const collections = db
    .prepare(`SELECT id, name, description, document_ids_json, created_at FROM research_collections WHERE owner_id = ? ORDER BY created_at DESC`)
    .all(ownerId)
    .map((c: Record<string, unknown>) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      documentIds: JSON.parse(String(c.document_ids_json || '[]')),
      created_at: c.created_at,
    }));

  res.json({ activities, collections });
});

apiRouter.post('/collections', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, description, documentIds } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ detail: 'Collection name must be at least 2 characters.' });
    return;
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO research_collections (id, owner_id, name, description, document_ids_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    name.trim(),
    typeof description === 'string' ? description.trim() : '',
    JSON.stringify(Array.isArray(documentIds) ? documentIds : []),
    now
  );
  res.status(201).json({ id, name: name.trim(), created_at: now });
});

// ==================== DOCUMENTS ====================
apiRouter.get('/documents', requireAuth, (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const rows = db
    .prepare(
      `SELECT id, original_filename, title, authors, publication_year, abstract, upload_timestamp,
              processing_status, error_message, total_pages, ocr_required_pages, number_of_chunks,
              file_size, source_type, external_doi, external_url
       FROM research_documents WHERE owner_id = ? ORDER BY upload_timestamp DESC`
    )
    .all(ownerId)
    .map((d: Record<string, unknown>) => ({
      ...d,
      ocr_required_pages: JSON.parse(String(d.ocr_required_pages || '[]')),
    }));

  res.json({ documents: rows });
});

apiRouter.get('/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const doc = db
    .prepare(
      `SELECT id, original_filename, title, authors, publication_year, abstract, upload_timestamp,
              processing_status, error_message, total_pages, ocr_required_pages, number_of_chunks,
              file_size, source_type, external_doi, external_url
       FROM research_documents WHERE id = ? AND owner_id = ?`
    )
    .get(req.params.id, ownerId) as Record<string, unknown> | undefined;

  if (!doc) {
    res.status(404).json({ detail: 'Document not found.' });
    return;
  }

  const chunks = db
    .prepare(
      `SELECT id, chunk_index, page_number, page_end, text, token_count
       FROM document_chunks WHERE document_id = ? AND owner_id = ? ORDER BY chunk_index ASC LIMIT 120`
    )
    .all(req.params.id, ownerId);

  res.json({
    document: {
      ...doc,
      ocr_required_pages: JSON.parse(String(doc.ocr_required_pages || '[]')),
    },
    chunks,
  });
});

apiRouter.post('/documents/upload', requireAuth, upload.array('files', 10), async (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const files = req.files as Express.Multer.File[] | undefined;

  if (!files || files.length === 0) {
    res.status(400).json({ detail: 'Select at least one PDF file to upload.' });
    return;
  }

  const results: Array<{ id?: string; filename: string; status: string; error?: string }> = [];

  for (const file of files) {
    const originalName = file.originalname || 'paper.pdf';
    if (!originalName.toLowerCase().endsWith('.pdf') && file.mimetype !== 'application/pdf') {
      results.push({ filename: originalName, status: 'rejected', error: 'Only PDF files are accepted.' });
      continue;
    }
    if (file.size === 0 || !isPdfBuffer(file.buffer)) {
      results.push({ filename: originalName, status: 'rejected', error: 'File is empty or not a valid PDF document.' });
      continue;
    }

    const docId = crypto.randomUUID();
    const safeStored = sanitizeStoredFilename(originalName);
    const storagePath = resolveSafeUploadPath(safeStored);
    fs.writeFileSync(storagePath, file.buffer);

    const now = new Date().toISOString();
    const initialTitle = originalName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();

    db.prepare(
      `INSERT INTO research_documents
       (id, owner_id, original_filename, stored_filename, storage_path, file_size, title, upload_timestamp, processing_status, source_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'uploaded', 'upload')`
    ).run(docId, ownerId, originalName, safeStored, storagePath, file.size, initialTitle, now);

    // Run extraction & embedding asynchronously so UI can poll real progress
    void processDocumentPipeline(docId);

    results.push({ id: docId, filename: originalName, status: 'uploaded' });
  }

  res.status(202).json({ uploaded: results });
});

apiRouter.post('/documents/:id/reprocess', requireAuth, (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const doc = db
    .prepare(`SELECT id FROM research_documents WHERE id = ? AND owner_id = ?`)
    .get(req.params.id, ownerId) as { id: string } | undefined;

  if (!doc) {
    res.status(404).json({ detail: 'Document not found.' });
    return;
  }

  db.prepare(`UPDATE research_documents SET processing_status = 'uploaded', error_message = NULL WHERE id = ?`).run(
    doc.id
  );
  void processDocumentPipeline(doc.id);
  res.json({ ok: true, status: 'uploaded' });
});

apiRouter.delete('/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const doc = db
    .prepare(`SELECT id, stored_filename, title FROM research_documents WHERE id = ? AND owner_id = ?`)
    .get(req.params.id, ownerId) as { id: string; stored_filename: string; title: string } | undefined;

  if (!doc) {
    res.status(404).json({ detail: 'Document not found.' });
    return;
  }

  db.exec('BEGIN');
  try {
    db.prepare(`DELETE FROM document_chunks WHERE document_id = ? AND owner_id = ?`).run(doc.id, ownerId);
    db.prepare(`DELETE FROM research_documents WHERE id = ? AND owner_id = ?`).run(doc.id, ownerId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  try {
    const filePath = resolveSafeUploadPath(doc.stored_filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Physical file cleanup best-effort
  }

  logActivity(ownerId, 'document_deleted', `Deleted "${doc.title}"`);
  res.json({ ok: true });
});

// ==================== RETRIEVAL & RESEARCH ====================
apiRouter.get('/research', requireAuth, (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const indexedCount = (
    db
      .prepare(`SELECT COUNT(*) as c FROM research_documents WHERE owner_id = ? AND processing_status = 'indexed'`)
      .get(ownerId) as { c: number }
  ).c;
  res.json({ indexedDocuments: indexedCount, retrievalMethods: ['hybrid', 'dense', 'bm25'] });
});

apiRouter.post('/research/search', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { query, documentIds, topK, method, rerank } = req.body || {};
    if (typeof query !== 'string' || !query.trim()) {
      res.status(400).json({ detail: 'Search query is required.' });
      return;
    }

    const passages = await retrievePassages({
      ownerId: req.user!.id,
      query: query.trim(),
      selectedDocIds: Array.isArray(documentIds) ? documentIds : undefined,
      topK: typeof topK === 'number' ? topK : 6,
      method: ['hybrid', 'dense', 'bm25'].includes(method) ? method : 'hybrid',
      rerank: Boolean(rerank),
    });

    res.json({ query: query.trim(), count: passages.length, passages });
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/research/compare', requireAuth, rateLimit(15, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { documentIds } = req.body || {};
    if (!Array.isArray(documentIds) || documentIds.length < 2) {
      res.status(400).json({ detail: 'Select at least 2 indexed papers to compare.' });
      return;
    }
    const result = await comparePapers(req.user!.id, documentIds.map(String));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/research/compare/followup', requireAuth, rateLimit(20, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { documentIds, question } = req.body || {};
    if (!Array.isArray(documentIds) || documentIds.length < 2 || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ detail: 'Provide compared paper IDs and a follow-up question.' });
      return;
    }
    const result = await answerComparisonFollowup({
      ownerId: req.user!.id,
      documentIds: documentIds.map(String),
      question: question.trim(),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/research/literature-review', requireAuth, rateLimit(12, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { topic, documentIds, length, researchQuestions } = req.body || {};
    if (typeof topic !== 'string' || topic.trim().length < 3) {
      res.status(400).json({ detail: 'Provide a research topic (at least 3 characters).' });
      return;
    }
    if (!Array.isArray(documentIds) || documentIds.length === 0) {
      res.status(400).json({ detail: 'Select at least one indexed paper.' });
      return;
    }
    const result = await generateLiteratureReview({
      ownerId: req.user!.id,
      topic: topic.trim(),
      documentIds: documentIds.map(String),
      length: ['concise', 'standard', 'comprehensive'].includes(length) ? length : 'standard',
      researchQuestions: Array.isArray(researchQuestions) ? researchQuestions.map(String) : undefined,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/research/gap-analysis', requireAuth, rateLimit(12, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { topic, documentIds, depth } = req.body || {};
    if (typeof topic !== 'string' || topic.trim().length < 3) {
      res.status(400).json({ detail: 'Provide a research topic for gap analysis.' });
      return;
    }
    if (!Array.isArray(documentIds) || documentIds.length === 0) {
      res.status(400).json({ detail: 'Select at least one indexed paper.' });
      return;
    }
    const result = await analyzeResearchGaps({
      ownerId: req.user!.id,
      topic: topic.trim(),
      documentIds: documentIds.map(String),
      depth: depth === 'deep' ? 'deep' : 'standard',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ==================== CHAT & STREAMING ====================
apiRouter.get('/chat/history', requireAuth, (req: AuthenticatedRequest, res) => {
  const conversations = db
    .prepare(
      `SELECT id, title, selected_doc_ids_json, created_at, updated_at
       FROM conversations WHERE owner_id = ? ORDER BY updated_at DESC`
    )
    .all(req.user!.id)
    .map((c: Record<string, unknown>) => ({
      id: c.id,
      title: c.title,
      selectedDocIds: JSON.parse(String(c.selected_doc_ids_json || '[]')),
      created_at: c.created_at,
      updated_at: c.updated_at,
    }));

  res.json({ conversations });
});

apiRouter.get('/chat/conversations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const conv = db
    .prepare(`SELECT * FROM conversations WHERE id = ? AND owner_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;

  if (!conv) {
    res.status(404).json({ detail: 'Conversation not found.' });
    return;
  }

  const messages = db
    .prepare(`SELECT id, role, content, citations_json, follow_ups_json, created_at FROM chat_messages WHERE conversation_id = ? ORDER BY created_at ASC`)
    .all(req.params.id)
    .map((m: Record<string, unknown>) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      citations: JSON.parse(String(m.citations_json || '[]')),
      followUpQuestions: JSON.parse(String(m.follow_ups_json || '[]')),
      created_at: m.created_at,
    }));

  res.json({
    conversation: {
      id: conv.id,
      title: conv.title,
      selectedDocIds: JSON.parse(String(conv.selected_doc_ids_json || '[]')),
      created_at: conv.created_at,
      updated_at: conv.updated_at,
    },
    messages,
  });
});

apiRouter.delete('/chat/conversations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = db
    .prepare(`DELETE FROM conversations WHERE id = ? AND owner_id = ?`)
    .run(req.params.id, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ detail: 'Conversation not found.' });
    return;
  }
  res.json({ ok: true });
});

apiRouter.post('/chat/message', requireAuth, rateLimit(25, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { conversationId, question, selectedDocIds, method, topK, rerank } = req.body || {};
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ detail: 'Question cannot be empty.' });
      return;
    }

    const payload = await runRagChat({
      ownerId: req.user!.id,
      conversationId: typeof conversationId === 'string' && conversationId ? conversationId : undefined,
      question: question.trim(),
      selectedDocIds: Array.isArray(selectedDocIds) ? selectedDocIds.map(String) : undefined,
      method: ['hybrid', 'dense', 'bm25'].includes(method) ? method : req.user!.preferences.defaultRetrievalMethod,
      topK: typeof topK === 'number' ? topK : req.user!.preferences.defaultTopK,
      rerank: typeof rerank === 'boolean' ? rerank : req.user!.preferences.enableReranker,
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/chat/stream', requireAuth, rateLimit(25, 60_000), async (req: AuthenticatedRequest, res) => {
  const { conversationId, question, selectedDocIds, method, topK, rerank } = req.body || {};
  if (typeof question !== 'string' || !question.trim()) {
    res.status(400).json({ detail: 'Question cannot be empty.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const payload = await runRagChat({
      ownerId: req.user!.id,
      conversationId: typeof conversationId === 'string' && conversationId ? conversationId : undefined,
      question: question.trim(),
      selectedDocIds: Array.isArray(selectedDocIds) ? selectedDocIds.map(String) : undefined,
      method: ['hybrid', 'dense', 'bm25'].includes(method) ? method : req.user!.preferences.defaultRetrievalMethod,
      topK: typeof topK === 'number' ? topK : req.user!.preferences.defaultTopK,
      rerank: typeof rerank === 'boolean' ? rerank : req.user!.preferences.enableReranker,
      onToken: (delta) => sendEvent('token', { delta }),
    });

    sendEvent('done', payload);
    res.end();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Streaming failed.';
    sendEvent('error', { detail: message });
    res.end();
  }
});

// ==================== EXTERNAL DISCOVERY (OPENALEX) ====================
apiRouter.get('/external/search', requireAuth, rateLimit(30, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const searchType = String(req.query.type || 'topic') as 'topic' | 'title' | 'author' | 'doi';
    const page = Number(req.query.page || 1);
    const perPage = Number(req.query.per_page || 10);

    if (!q) {
      res.status(400).json({ detail: 'Query parameter "q" is required.' });
      return;
    }

    const result = await searchOpenAlex({ query: q, searchType, page, perPage });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/external/import', requireAuth, rateLimit(15, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const work = req.body as ExternalWork;
    if (!work || typeof work.title !== 'string') {
      res.status(400).json({ detail: 'Valid external work metadata is required.' });
      return;
    }
    const result = await importOpenAccessWork(req.user!.id, work);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// ==================== AGENT ====================
apiRouter.post('/agents/run', requireAuth, rateLimit(12, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { request } = req.body || {};
    if (typeof request !== 'string' || request.trim().length < 3) {
      res.status(400).json({ detail: 'Provide a research request for the agent.' });
      return;
    }
    const result = await runResearchAgent(req.user!.id, request.trim());
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/agents/logs', requireAuth, (req: AuthenticatedRequest, res) => {
  const logs = db
    .prepare(`SELECT id, request_text, steps_json, final_response, citations_json, created_at FROM agent_logs WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20`)
    .all(req.user!.id)
    .map((l: Record<string, unknown>) => ({
      id: l.id,
      request: l.request_text,
      steps: JSON.parse(String(l.steps_json || '[]')),
      finalResponse: l.final_response,
      citations: JSON.parse(String(l.citations_json || '[]')),
      createdAt: l.created_at,
    }));
  res.json({ logs });
});

// ==================== EVALUATION ====================
apiRouter.get('/evaluation/datasets', requireAuth, (req: AuthenticatedRequest, res) => {
  const datasets = db
    .prepare(`SELECT id, name, description, created_at FROM evaluation_datasets WHERE owner_id = ? ORDER BY created_at DESC`)
    .all(req.user!.id) as Array<{ id: string; name: string; description: string; created_at: string }>;

  const enriched = datasets.map((d) => {
    const questions = db
      .prepare(`SELECT id, question, expected_answer, relevant_doc_ids_json, expected_pages_json, created_at FROM evaluation_questions WHERE dataset_id = ?`)
      .all(d.id)
      .map((q: Record<string, unknown>) => ({
        id: q.id,
        question: q.question,
        expectedAnswer: q.expected_answer,
        relevantDocIds: JSON.parse(String(q.relevant_doc_ids_json || '[]')),
        expectedPages: JSON.parse(String(q.expected_pages_json || '[]')),
        created_at: q.created_at,
      }));
    const lastRunRow = db
      .prepare(`SELECT results_json, created_at FROM evaluation_runs WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 1`)
      .get(d.id) as { results_json: string; created_at: string } | undefined;

    return {
      ...d,
      questions,
      lastRun: lastRunRow ? { ...JSON.parse(lastRunRow.results_json), runAt: lastRunRow.created_at } : null,
    };
  });

  res.json({ datasets: enriched });
});

apiRouter.post('/evaluation/datasets', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, description } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ detail: 'Dataset name must be at least 2 characters.' });
    return;
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO evaluation_datasets (id, owner_id, name, description, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    req.user!.id,
    name.trim(),
    typeof description === 'string' ? description.trim() : '',
    now
  );
  res.status(201).json({ id, name: name.trim(), description: description || '', created_at: now });
});

apiRouter.post('/evaluation/datasets/:id/questions', requireAuth, (req: AuthenticatedRequest, res) => {
  const ds = db
    .prepare(`SELECT id FROM evaluation_datasets WHERE id = ? AND owner_id = ?`)
    .get(req.params.id, req.user!.id);
  if (!ds) {
    res.status(404).json({ detail: 'Dataset not found.' });
    return;
  }

  const { question, expectedAnswer, relevantDocIds, expectedPages } = req.body || {};
  if (typeof question !== 'string' || question.trim().length < 5) {
    res.status(400).json({ detail: 'Test question must be at least 5 characters.' });
    return;
  }

  const qId = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO evaluation_questions (id, dataset_id, question, expected_answer, relevant_doc_ids_json, expected_pages_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    qId,
    req.params.id,
    question.trim(),
    typeof expectedAnswer === 'string' ? expectedAnswer.trim() : '',
    JSON.stringify(Array.isArray(relevantDocIds) ? relevantDocIds : []),
    JSON.stringify(Array.isArray(expectedPages) ? expectedPages.map(Number).filter((n) => !Number.isNaN(n)) : []),
    now
  );

  res.status(201).json({ id: qId, question: question.trim() });
});

apiRouter.post('/evaluation/datasets/:id/run', requireAuth, rateLimit(10, 60_000), async (req: AuthenticatedRequest, res, next) => {
  try {
    const topK = typeof req.body?.topK === 'number' ? Math.max(1, Math.min(10, req.body.topK)) : 5;
    const result = await runEvaluationSuite(req.user!.id, String(req.params.id), topK);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
