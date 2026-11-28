import crypto from 'node:crypto';
import { Type } from '@google/genai';
import { GEMINI_MODEL, getGeminiClient, isGeminiConfigured, withRetry } from '../config.ts';
import { db } from '../db.ts';
import { retrievePassages } from './retrieval.ts';

export interface StrategyMetrics {
  strategy: 'dense' | 'bm25' | 'hybrid' | 'hybrid_rerank';
  label: string;
  precisionAtK: number;
  recallAtK: number;
  hitRateAtK: number;
  mrr: number;
  map: number;
  avgLatencyMs: number;
}

export interface QuestionEvalResult {
  questionId: string;
  question: string;
  hitDense: boolean;
  hitBm25: boolean;
  hitHybrid: boolean;
  hitHybridRerank: boolean;
  generatedAnswer?: string;
  modelJudgedFaithfulness?: number;
  modelJudgedRelevance?: number;
  modelJudgedCitationAccuracy?: number;
  unsupportedClaimsNote?: string;
}

export async function runEvaluationSuite(ownerId: string, datasetId: string, topK = 5) {
  const dataset = db
    .prepare(`SELECT * FROM evaluation_datasets WHERE id = ? AND owner_id = ?`)
    .get(datasetId, ownerId) as { id: string; name: string } | undefined;

  if (!dataset) throw new Error('Evaluation dataset not found.');

  const questions = db
    .prepare(`SELECT * FROM evaluation_questions WHERE dataset_id = ? ORDER BY created_at ASC`)
    .all(datasetId) as unknown as Array<{
    id: string;
    question: string;
    expected_answer: string;
    relevant_doc_ids_json: string;
    expected_pages_json: string;
  }>;

  if (questions.length === 0) {
    throw new Error('Add at least one test question to this evaluation dataset before running benchmarks.');
  }

  const strategies: Array<{ key: 'dense' | 'bm25' | 'hybrid' | 'hybrid_rerank'; label: string; method: 'dense' | 'bm25' | 'hybrid'; rerank: boolean }> = [
    { key: 'dense', label: 'Vector Only (Dense)', method: 'dense', rerank: false },
    { key: 'bm25', label: 'BM25 Only (Sparse)', method: 'bm25', rerank: false },
    { key: 'hybrid', label: 'Hybrid RRF', method: 'hybrid', rerank: false },
    { key: 'hybrid_rerank', label: 'Hybrid RRF + Reranking', method: 'hybrid', rerank: true },
  ];

  const accumulators = new Map<
    string,
    { p: number[]; r: number[]; hit: number[]; rr: number[]; ap: number[]; lat: number[] }
  >();
  strategies.forEach((s) => accumulators.set(s.key, { p: [], r: [], hit: [], rr: [], ap: [], lat: [] }));

  const questionResults: QuestionEvalResult[] = [];

  for (const q of questions) {
    const relevantDocIds = new Set<string>(JSON.parse(q.relevant_doc_ids_json || '[]'));
    const expectedPages = new Set<number>(JSON.parse(q.expected_pages_json || '[]'));

    const isRelevant = (docId: string, page: number) => {
      if (relevantDocIds.size === 0) return false;
      if (!relevantDocIds.has(docId)) return false;
      if (expectedPages.size > 0) return expectedPages.has(page);
      return true;
    };

    const hitsByStrategy: Record<string, boolean> = {};
    let bestContextForAnswer = '';

    for (const s of strategies) {
      const start = Date.now();
      const retrieved = await retrievePassages({
        ownerId,
        query: q.question,
        topK,
        method: s.method,
        rerank: s.rerank,
      });
      const elapsed = Date.now() - start;

      if (s.key === 'hybrid_rerank') {
        bestContextForAnswer = retrieved
          .map((c) => `[${c.paperTitle}, Page ${c.pageNumber}]: ${c.text}`)
          .join('\n\n');
      }

      let relCount = 0;
      let firstRelRank = 0;
      let precisionSum = 0;

      retrieved.forEach((item, idx) => {
        if (isRelevant(item.documentId, item.pageNumber)) {
          relCount++;
          if (firstRelRank === 0) firstRelRank = idx + 1;
          precisionSum += relCount / (idx + 1);
        }
      });

      const denomTarget = Math.max(1, expectedPages.size > 0 ? expectedPages.size : relevantDocIds.size);
      const precision = retrieved.length > 0 ? relCount / retrieved.length : 0;
      const recall = relevantDocIds.size > 0 ? Math.min(1, relCount / denomTarget) : 0;
      const hit = relCount > 0 ? 1 : 0;
      const rr = firstRelRank > 0 ? 1 / firstRelRank : 0;
      const ap = relCount > 0 ? precisionSum / denomTarget : 0;

      const acc = accumulators.get(s.key)!;
      acc.p.push(precision);
      acc.r.push(recall);
      acc.hit.push(hit);
      acc.rr.push(rr);
      acc.ap.push(ap);
      acc.lat.push(elapsed);
      hitsByStrategy[s.key] = hit === 1;
    }

    const qRes: QuestionEvalResult = {
      questionId: q.id,
      question: q.question,
      hitDense: Boolean(hitsByStrategy.dense),
      hitBm25: Boolean(hitsByStrategy.bm25),
      hitHybrid: Boolean(hitsByStrategy.hybrid),
      hitHybridRerank: Boolean(hitsByStrategy.hybrid_rerank),
    };

    // Automated model-judged answer evaluation (explicitly labeled as automated, not ground truth)
    if (isGeminiConfigured() && bestContextForAnswer) {
      try {
        const ai = getGeminiClient();
        const ansRes = await withRetry(() =>
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Context:\n${bestContextForAnswer}\n\nQuestion: ${q.question}\n\nAnswer concisely using citations [Paper Title, Page N].`,
          })
        );
        const generatedAnswer = (ansRes.text || '').trim();
        qRes.generatedAnswer = generatedAnswer;

        const judgeRes = await withRetry(() =>
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Evaluate this RAG answer as an automated rubric judge.
Question: ${q.question}
Expected reference answer: ${q.expected_answer || 'Not provided'}
Retrieved context: ${bestContextForAnswer.slice(0, 3000)}
Generated answer: ${generatedAnswer}

Score from 0.0 to 1.0:
- faithfulness: Are all claims supported by the retrieved context?
- relevance: Does the answer directly address the question?
- citationAccuracy: Do inline citations match actual retrieved papers/pages?
Also note any unsupported claims.`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  faithfulness: { type: Type.NUMBER },
                  relevance: { type: Type.NUMBER },
                  citationAccuracy: { type: Type.NUMBER },
                  unsupportedClaimsNote: { type: Type.STRING },
                },
              },
            },
          })
        );
        const judge = JSON.parse((judgeRes.text || '{}').trim());
        qRes.modelJudgedFaithfulness = typeof judge.faithfulness === 'number' ? judge.faithfulness : undefined;
        qRes.modelJudgedRelevance = typeof judge.relevance === 'number' ? judge.relevance : undefined;
        qRes.modelJudgedCitationAccuracy = typeof judge.citationAccuracy === 'number' ? judge.citationAccuracy : undefined;
        qRes.unsupportedClaimsNote = typeof judge.unsupportedClaimsNote === 'string' ? judge.unsupportedClaimsNote : '';
      } catch {
        // Keep retrieval results even if answer judging hits quota
      }
    }

    questionResults.push(qRes);
  }

  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

  const strategyComparison: StrategyMetrics[] = strategies.map((s) => {
    const acc = accumulators.get(s.key)!;
    return {
      strategy: s.key,
      label: s.label,
      precisionAtK: Number(avg(acc.p).toFixed(4)),
      recallAtK: Number(avg(acc.r).toFixed(4)),
      hitRateAtK: Number(avg(acc.hit).toFixed(4)),
      mrr: Number(avg(acc.rr).toFixed(4)),
      map: Number(avg(acc.ap).toFixed(4)),
      avgLatencyMs: Math.round(avg(acc.lat)),
    };
  });

  const judgedFaith = questionResults.map((r) => r.modelJudgedFaithfulness).filter((v): v is number => v !== undefined);
  const judgedRel = questionResults.map((r) => r.modelJudgedRelevance).filter((v): v is number => v !== undefined);
  const judgedCit = questionResults.map((r) => r.modelJudgedCitationAccuracy).filter((v): v is number => v !== undefined);

  const payload = {
    datasetId: dataset.id,
    datasetName: dataset.name,
    topK,
    questionCount: questions.length,
    evaluationNote:
      'Retrieval metrics (Precision@K, Recall@K, Hit Rate@K, MRR, MAP) are computed deterministically against your labeled test cases. Answer quality scores are automated model-judged estimates rather than human ground truth.',
    strategyComparison,
    answerQuality: {
      evaluationMethod: 'automated_model_judged',
      avgFaithfulness: judgedFaith.length ? Number(avg(judgedFaith).toFixed(3)) : null,
      avgRelevance: judgedRel.length ? Number(avg(judgedRel).toFixed(3)) : null,
      avgCitationAccuracy: judgedCit.length ? Number(avg(judgedCit).toFixed(3)) : null,
    },
    questionResults,
  };

  db.prepare(
    `INSERT INTO evaluation_runs (id, dataset_id, owner_id, results_json, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), dataset.id, ownerId, JSON.stringify(payload), new Date().toISOString());

  return payload;
}
