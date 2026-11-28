import type { ComparisonResult, StructuredCitation } from '../types';
import { apiClient } from './apiClient';

export const comparisonService = {
  async compare(documentIds: string[]): Promise<ComparisonResult> {
    const { data } = await apiClient.post('/research/compare', { documentIds });
    return data;
  },

  async askFollowup(
    documentIds: string[],
    question: string
  ): Promise<{ answer: string; citations: StructuredCitation[] }> {
    const { data } = await apiClient.post('/research/compare/followup', { documentIds, question });
    return data;
  },
};
