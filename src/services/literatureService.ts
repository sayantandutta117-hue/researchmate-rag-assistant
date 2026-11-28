import { apiClient } from './apiClient';

export const literatureService = {
  async generateReview(params: {
    topic: string;
    documentIds: string[];
    length?: 'concise' | 'standard' | 'comprehensive';
    researchQuestions?: string[];
  }): Promise<{
    topic: string;
    markdown: string;
    papers: Array<{ id: string; title: string; authors: string; publication_year: number | null }>;
    evidenceCount: number;
  }> {
    const { data } = await apiClient.post('/research/literature-review', params);
    return data;
  },
};
