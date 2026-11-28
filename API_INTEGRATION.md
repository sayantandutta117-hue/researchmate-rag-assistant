# ResearchMate API Integration Reference

All frontend requests flow through the centralized Axios client (`src/services/apiClient.ts`) configured via `VITE_API_BASE_URL` (default `/api/v1` for the integrated Express server, or `http://localhost:8000/api/v1` when targeting a standalone backend).

## System & Authentication

- `GET /health` — Backend readiness, Gemini availability, active model metadata.
- `GET /api/v1/system/config` — Public model & upload limit configuration (no secrets).
- `POST /api/v1/auth/register` — Create user account (`scrypt` password hash + JWT + HttpOnly session cookie).
- `POST /api/v1/auth/login` — Authenticate and receive Bearer token + HttpOnly session cookie.
- `POST /api/v1/auth/logout` — Clear session cookie.
- `GET /api/v1/auth/me` — Retrieve authenticated user profile and retrieval preferences.
- `PATCH /api/v1/auth/preferences` — Update display name, default retrieval mode, Top-K, reranker flag, and citation style.

## Documents & Ingestion

- `GET /api/v1/documents` — List owned research papers with processing status.
- `GET /api/v1/documents/:id` — Fetch paper metadata, OCR warnings, and indexed chunks.
- `POST /api/v1/documents/upload` — Multipart PDF upload (max 10 files, 25 MB each) triggering asynchronous extraction, chunking, and embedding.
- `POST /api/v1/documents/:id/reprocess` — Re-run extraction and embedding pipeline.
- `DELETE /api/v1/documents/:id` — Atomically delete paper record, chunks, and physical PDF.

## Hybrid Retrieval, RAG Chat & Synthesis

- `POST /api/v1/research/search` — Hybrid (`hybrid`, `dense`, `bm25`) passage search with optional reranking.
- `GET /api/v1/chat/history` — List user conversations.
- `GET /api/v1/chat/conversations/:id` — Fetch conversation messages and verified citations.
- `DELETE /api/v1/chat/conversations/:id` — Delete conversation.
- `POST /api/v1/chat/message` — Standard grounded RAG Q&A response.
- `POST /api/v1/chat/stream` — SSE streaming RAG Q&A (`token`, `done`, `error` events).
- `POST /api/v1/research/compare` — 10-dimension structured comparison across `>= 2` papers.
- `POST /api/v1/research/compare/followup` — Grounded follow-up Q&A over compared papers.
- `POST /api/v1/research/literature-review` — 9-section Markdown literature review generation.
- `POST /api/v1/research/gap-analysis` — Collection-scoped research gap identification.

## Discovery, Agent & Evaluation

- `GET /api/v1/external/search` — Live OpenAlex works search (`topic`, `title`, `author`, `doi`).
- `POST /api/v1/external/import` — SSRF-guarded open-access PDF import or bibliographic reference save.
- `POST /api/v1/agents/run` — Execute bounded multi-step tool-calling research agent.
- `GET /api/v1/agents/logs` — Retrieve agent execution step traces.
- `GET /api/v1/evaluation/datasets` — List evaluation datasets, questions, and last benchmark run.
- `POST /api/v1/evaluation/datasets` — Create evaluation dataset.
- `POST /api/v1/evaluation/datasets/:id/questions` — Add labeled test question.
- `POST /api/v1/evaluation/datasets/:id/run` — Execute 4-strategy retrieval & answer quality benchmark.
