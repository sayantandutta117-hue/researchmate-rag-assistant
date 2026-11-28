import type { DocumentChunk, ResearchDocument } from '../types';
import { apiClient } from './apiClient';

export const documentService = {
  async list(): Promise<ResearchDocument[]> {
    const { data } = await apiClient.get('/documents');
    return data.documents;
  },

  async getById(id: string): Promise<{ document: ResearchDocument; chunks: DocumentChunk[] }> {
    const { data } = await apiClient.get(`/documents/${id}`);
    return data;
  },

  async upload(
    files: File[],
    onProgress?: (percent: number) => void
  ): Promise<Array<{ id?: string; filename: string; status: string; error?: string }>> {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));

    const { data } = await apiClient.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (evt.total && onProgress) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    });
    return data.uploaded;
  },

  async reprocess(id: string): Promise<void> {
    await apiClient.post(`/documents/${id}/reprocess`);
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/documents/${id}`);
  },
};
