# ResearchMate Architecture & Deployment Notes

## System Architecture

```
React 19 + TypeScript + Vite (src/)
        │  Axios + SSE (/api/v1/*)
        ▼
Express Server (server.ts)
  ├── Auth & Ownership Middleware (server/auth.ts) — scrypt + JWT + HttpOnly cookies
  ├── SQLite Store (server/db.ts) — node:sqlite WAL mode with parameterized queries
  ├── PDF Ingestion (server/services/pdfPipeline.ts) — pdfjs-dist + OCR detection + chunking
  ├── Hybrid Retrieval (server/services/retrieval.ts) — L2-normalized cosine + Okapi BM25 + RRF
  ├── Grounded RAG & Synthesis (ragService.ts, researchTools.ts) — @google/genai gemini-4-hydrogen
  ├── OpenAlex Discovery (externalSearch.ts) — live API + SSRF-safe OA PDF ingestion
  ├── Research Agent (agentService.ts) — 7 typed FunctionDeclarations, max 6 steps
  └── RAG Evaluation (evaluationService.ts) — Precision@K, Recall@K, Hit@K, MRR, MAP
```

## Security & AI Safety Controls

- **Prompt Injection Boundary**: Retrieved PDF chunks are wrapped in `<untrusted_evidence>` XML tags with explicit system instructions prohibiting execution of embedded instructions.
- **No Client-Side AI Keys**: All `@google/genai` SDK calls execute exclusively on the server using `process.env.GEMINI_API_KEY`.
- **Path Traversal Prevention**: Upload storage filenames are UUID-prefixed, sanitized via `path.basename`, and verified with `resolved.startsWith(UPLOAD_DIR + path.sep)`.
- **SSRF Protection**: OpenAlex open-access PDF imports enforce `https:` only and reject localhost, loopback, and private/link-local IP ranges.
- **Per-Owner Isolation**: Every document, chunk, conversation, collection, agent trace, and evaluation dataset query filters strictly by authenticated `owner_id`.

## Persistent Storage Requirements

In containerized or cloud deployments, mount a persistent volume at `/app/storage` (covering `storage/researchmate.db` and `storage/uploads/`) so uploaded PDFs and indexed SQLite records survive container restarts.

## Production Commands

```bash
npm run lint
npm run build
NODE_ENV=production npm start
```
