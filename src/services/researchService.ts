import type { ActivityItem, ExternalWork, GapAnalysisResult, RetrievalMethod, RetrievedPassage } from '../types';
import { apiClient } from './apiClient';

export const researchService = {
  async getDashboardOverview(): Promise<{
    stats: {
      totalPapers: number;
      indexedPapers: number;
      processingPapers: number;
      attentionPapers: number;
      totalChunks: number;
      totalConversations: number;
    };
    recentDocuments: Array<{
      id: string;
      title: string;
      authors: string;
      publication_year: number | null;
      processing_status: string;
      total_pages: number;
      number_of_chunks: number;
      upload_timestamp: string;
      source_type: string;
    }>;
    recentConversations: Array<{ id: string; title: string; updated_at: string; messageCount: number }>;
    recentActivity: ActivityItem[];
  }> {
    const { data } = await apiClient.get('/dashboard/overview');
    return data;
  },

  async searchPassages(params: {
    query: string;
    documentIds?: string[];
    topK?: number;
    method?: RetrievalMethod;
    rerank?: boolean;
  }): Promise<{ query: string; count: number; passages: RetrievedPassage[] }> {
    const { data } = await apiClient.post('/research/search', params);
    return data;
  },

  async analyzeGaps(params: {
    topic: string;
    documentIds: string[];
    depth?: 'standard' | 'deep';
  }): Promise<GapAnalysisResult> {
    const { data } = await apiClient.post('/research/gap-analysis', params);
    return data;
  },

  async searchExternal(params: {
    q: string;
    type?: 'topic' | 'title' | 'author' | 'doi';
    page?: number;
    per_page?: number;
  }): Promise<{ results: ExternalWork[]; total: number; page: number; perPage: number }> {
    const { data } = await apiClient.get('/external/search', { params });
    return data;
  },

  async importExternalWork(work: ExternalWork): Promise<{ documentId: string; mode: string; status: string }> {
    const { data } = await apiClient.post('/external/import', work);
    return data;
  },

  async getHistory(): Promise<{
    activities: ActivityItem[];
    collections: Array<{ id: string; name: string; description: string; documentIds: string[]; created_at: string }>;
  }> {
    const { data } = await apiClient.get('/history');
    return data;
  },

  async createCollection(name: string, description: string, documentIds: string[]) {
    const { data } = await apiClient.post('/collections', { name, description, documentIds });
    return data;
  },
};
