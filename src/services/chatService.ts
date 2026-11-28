import type { ChatMessage, ConversationSummary, RetrievalMethod, StructuredCitation } from '../types';
import { API_BASE_URL, apiClient, getAuthToken } from './apiClient';

export const chatService = {
  async listConversations(): Promise<ConversationSummary[]> {
    const { data } = await apiClient.get('/chat/history');
    return data.conversations;
  },

  async getConversation(id: string): Promise<{ conversation: ConversationSummary; messages: ChatMessage[] }> {
    const { data } = await apiClient.get(`/chat/conversations/${id}`);
    return data;
  },

  async deleteConversation(id: string): Promise<void> {
    await apiClient.delete(`/chat/conversations/${id}`);
  },

  async sendMessage(params: {
    conversationId?: string;
    question: string;
    selectedDocIds?: string[];
    method?: RetrievalMethod;
    topK?: number;
    rerank?: boolean;
  }) {
    const { data } = await apiClient.post('/chat/message', params);
    return data;
  },

  async streamMessage(
    params: {
      conversationId?: string;
      question: string;
      selectedDocIds?: string[];
      method?: RetrievalMethod;
      topK?: number;
      rerank?: boolean;
    },
    handlers: {
      onToken: (delta: string) => void;
      onDone: (payload: {
        conversationId: string;
        userMessageId: string;
        assistantMessageId: string;
        answer: string;
        citations: StructuredCitation[];
        followUpQuestions: string[];
      }) => void;
      onError: (message: string) => void;
    }
  ): Promise<void> {
    const token = getAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const resp = await fetch(`${API_BASE_URL}/chat/stream`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(params),
    });

    if (!resp.ok || !resp.body) {
      const errData = await resp.json().catch(() => ({}));
      throw new Error(errData.detail || `Streaming failed (${resp.status}).`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const evt of events) {
        const lines = evt.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        if (!dataStr) continue;
        try {
          const parsed = JSON.parse(dataStr);
          if (eventName === 'token') handlers.onToken(parsed.delta || '');
          if (eventName === 'done') handlers.onDone(parsed);
          if (eventName === 'error') handlers.onError(parsed.detail || 'Stream error');
        } catch {
          // Ignore malformed chunk
        }
      }
    }
  },
};
