import type { User, UserPreferences } from '../types';
import { apiClient, setAuthToken } from './apiClient';

export const authService = {
  async register(name: string, email: string, password: string): Promise<User> {
    const { data } = await apiClient.post('/auth/register', { name, email, password });
    setAuthToken(data.access_token);
    return data.user;
  },

  async login(email: string, password: string): Promise<User> {
    const { data } = await apiClient.post('/auth/login', { email, password });
    setAuthToken(data.access_token);
    return data.user;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setAuthToken(null);
    }
  },

  async me(): Promise<User> {
    const { data } = await apiClient.get('/auth/me');
    return data.user;
  },

  async updatePreferences(prefs: Partial<UserPreferences> & { name?: string }): Promise<UserPreferences> {
    const { data } = await apiClient.patch('/auth/preferences', prefs);
    return data.preferences;
  },

  async getSystemConfig(): Promise<{
    geminiConfigured: boolean;
    chatModel: string;
    embeddingModel: string;
    maxUploadMb: number;
    retrievalModes: string[];
  }> {
    const { data } = await apiClient.get('/system/config');
    return data;
  },

  async checkHealth(): Promise<{ status: string; geminiConfigured: boolean; model: string; timestamp: string }> {
    const { data } = await apiClient.get('/health', { baseURL: '' });
    return data;
  },
};
