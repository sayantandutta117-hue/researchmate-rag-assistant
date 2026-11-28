export type RetrievalMethod = 'hybrid' | 'dense' | 'bm25';

export interface UserPreferences {
  defaultRetrievalMethod: RetrievalMethod;
  defaultTopK: number;
  enableReranker: boolean;
  citationStyle: 'bracket_page' | 'apa_inline';
}

export interface User {
  id: string;
  name: string;
  email: string;
  preferences: UserPreferences;
  created_at: string;
}

export type ProcessingStatus =
  | 'uploaded'
  | 'extracting'
  | 'chunking'
  | 'embedding'
  | 'indexed'
  | 'needs_ocr'
  | 'failed';

export interface ResearchDocument {
  id: string;
  original_filename: string;
  title: string;
  authors: string;
  publication_year: number | null;
  abstract: string;
  upload_timestamp: string;
  processing_status: ProcessingStatus;
  error_message: string | null;
  total_pages: number;
  ocr_required_pages: number[];
  number_of_chunks: number;
  file_size: number;
  source_type: string;
  external_doi: string | null;
  external_url: string | null;
}

export interface DocumentChunk {
  id: string;
  chunk_index: number;
  page_number: number;
  page_end: number;
  text: string;
  token_count: number;
}

export interface StructuredCitation {
  chunkId: string;
  documentId: string;
  paperTitle: string;
  pageNumber: number;
  relevantPassage: string;
  score: number;
}

export interface ConversationSummary {
  id: string;
  title: string;
  selectedDocIds: string[];
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: StructuredCitation[];
  followUpQuestions: string[];
  created_at: string;
}

export interface RetrievedPassage {
  chunkId: string;
  documentId: string;
  paperTitle: string;
  authors: string;
  publicationYear: number | null;
  pageNumber: number;
  pageEnd: number;
  text: string;
  denseScore: number | null;
  bm25Score: number | null;
  rrfScore: number | null;
  rerankScore: number | null;
  finalScore: number;
  retrievalMethod: string;
  explanation: string;
}

export interface ComparisonCell {
  documentId: string;
  paperTitle: string;
  finding: string;
  explanation: string;
  citation: string;
  missingEvidence: boolean;
}

export interface ComparisonRow {
  dimension: string;
  cells: ComparisonCell[];
}

export interface ComparisonResult {
  papers: Array<{ id: string; title: string; authors: string; publication_year: number | null }>;
  dimensions: string[];
  summary: string;
  rows: ComparisonRow[];
}

export interface ResearchGap {
  title: string;
  category: string;
  description: string;
  supportingEvidence: string;
  relatedPapers: string[];
  citations: string[];
  evidenceStrength: string;
  potentialResearchQuestion: string;
  suggestedExperiment: string;
}

export interface GapAnalysisResult {
  topic: string;
  papers: Array<{ id: string; title: string }>;
  scopeDisclaimer: string;
  collectionSummary: string;
  gaps: ResearchGap[];
}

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

export interface AgentStepLog {
  step: number;
  toolName: string;
  args: Record<string, unknown>;
  resultSummary: string;
  status: 'success' | 'error';
  durationMs: number;
}

export interface AgentRunResult {
  id: string;
  request: string;
  steps: AgentStepLog[];
  finalResponse: string;
  citations: Array<{ paperTitle: string; pageNumber: number; documentId: string; chunkId: string }>;
  createdAt: string;
}

export interface EvaluationDataset {
  id: string;
  name: string;
  description: string;
  created_at: string;
  questions: Array<{
    id: string;
    question: string;
    expectedAnswer: string;
    relevantDocIds: string[];
    expectedPages: number[];
    created_at: string;
  }>;
  lastRun: EvaluationRunResult | null;
}

export interface EvaluationRunResult {
  datasetId: string;
  datasetName: string;
  topK: number;
  questionCount: number;
  evaluationNote: string;
  runAt?: string;
  strategyComparison: Array<{
    strategy: string;
    label: string;
    precisionAtK: number;
    recallAtK: number;
    hitRateAtK: number;
    mrr: number;
    map: number;
    avgLatencyMs: number;
  }>;
  answerQuality: {
    evaluationMethod: string;
    avgFaithfulness: number | null;
    avgRelevance: number | null;
    avgCitationAccuracy: number | null;
  };
  questionResults: Array<{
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
  }>;
}

export interface ActivityItem {
  id: string;
  activity_type: string;
  title: string;
  details: Record<string, unknown>;
  created_at: string;
}
