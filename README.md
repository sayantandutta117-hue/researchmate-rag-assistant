# ResearchMate

ResearchMate is an evidence-grounded AI academic research workspace for ingesting, indexing, searching, comparing, and synthesizing scholarly PDFs.

## Core Capabilities

- **PDF Ingestion & OCR Detection**: Multi-PDF upload with magic-byte verification, page-aware text extraction (`pdfjs-dist`), automatic detection of scanned pages requiring OCR, and paragraph-boundary chunking.
- **Hybrid Retrieval (Dense + BM25 + RRF)**: Combines Gemini vector embeddings (`gemini-embedding-2`) with Okapi BM25 lexical scoring via Reciprocal Rank Fusion (`RRF_score(d) = Σ 1 / (60 + rank_i(d))`) and optional relevance reranking.
- **Grounded RAG Q&A**: Streaming SSE chat grounded strictly in retrieved passages, enforcing `[Paper Title, Page N]` citations with clickable source passage previews and follow-up question suggestions.
- **Paper Comparison Engine**: Side-by-side 10-dimension comparative matrix (problem, objectives, methodology, dataset, architecture, setup, metrics, results, limitations, future work) with missing-evidence indicators and follow-up Q&A.
- **Literature Review Generator**: Generates structured 9-section academic reviews with inline citations, verified reference lists, inline Markdown editing, and `.md` export.
- **Research Gap Analysis**: Identifies potential gaps, recurring datasets, conflicting findings, and suggested experiments strictly scoped to the analyzed paper collection.
- **External Discovery (OpenAlex)**: Live scholarly search across OpenAlex by topic, title, author, or DOI with safe open-access PDF import or bibliographic reference saving.
- **Autonomous Research Agent**: Bounded multi-step tool-calling research agent with persistent execution trace logs.
- **RAG Evaluation Suite**: Deterministic Precision@K, Recall@K, Hit Rate@K, MRR, and MAP benchmarking across Vector, BM25, Hybrid RRF, and Hybrid+Rerank strategies, plus automated model-judged answer metrics.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Axios, Lucide React
- **Backend Server**: Node.js + Express (`server.ts`), SQLite (`node:sqlite`), PDF.js (`pdfjs-dist`), Google GenAI SDK (`@google/genai`), JWT + `scrypt` authentication

## Running Locally

1. Configure environment variables based on `.env.example` (set `GEMINI_API_KEY` in server secrets).
2. Install dependencies: `npm install`
3. Start full-stack dev server on port 3000: `npm run dev`
4. Type-check & build production bundle: `npm run lint && npm run build`
