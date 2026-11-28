import type { EvaluationDataset, EvaluationRunResult } from '../types';
import { apiClient } from './apiClient';

export const evaluationService = {
  async listDatasets(): Promise<EvaluationDataset[]> {
    const { data } = await apiClient.get('/evaluation/datasets');
    return data.datasets;
  },

  async createDataset(name: string, description: string) {
    const { data } = await apiClient.post('/evaluation/datasets', { name, description });
    return data;
  },

  async addQuestion(
    datasetId: string,
    payload: { question: string; expectedAnswer: string; relevantDocIds: string[]; expectedPages: number[] }
  ) {
    const { data } = await apiClient.post(`/evaluation/datasets/${datasetId}/questions`, payload);
    return data;
  },

  async runBenchmark(datasetId: string, topK = 5): Promise<EvaluationRunResult> {
    const { data } = await apiClient.post(`/evaluation/datasets/${datasetId}/run`, { topK });
    return data;
  },
};
