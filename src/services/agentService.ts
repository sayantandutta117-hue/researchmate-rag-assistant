import type { AgentRunResult } from '../types';
import { apiClient } from './apiClient';

export const agentService = {
  async run(request: string): Promise<AgentRunResult> {
    const { data } = await apiClient.post('/agents/run', { request });
    return data;
  },

  async listLogs(): Promise<AgentRunResult[]> {
    const { data } = await apiClient.get('/agents/logs');
    return data.logs;
  },
};
