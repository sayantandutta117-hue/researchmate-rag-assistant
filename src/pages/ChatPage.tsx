import { BookOpen, MessageSquarePlus, Send, Trash2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CitationPreviewDrawer } from '../components/CitationPreviewDrawer';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { chatService } from '../services/chatService';
import { documentService } from '../services/documentService';
import type { ChatMessage, ConversationSummary, ResearchDocument, RetrievalMethod, StructuredCitation } from '../types';

export function ChatPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [docs, setDocs] = useState<ResearchDocument[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(searchParams.get('c') || undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(
    searchParams.get('doc') ? [searchParams.get('doc')!] : []
  );
  const [method, setMethod] = useState<RetrievalMethod>(user?.preferences.defaultRetrievalMethod || 'hybrid');
  const [rerank, setRerank] = useState<boolean>(user?.preferences.enableReranker ?? true);
  const [input, setInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewCitation, setPreviewCitation] = useState<StructuredCitation | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadInitial = async () => {
    try {
      const [docList, convList] = await Promise.all([documentService.list(), chatService.listConversations()]);
      setDocs(docList.filter((d) => d.processing_status === 'indexed'));
      setConversations(convList);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load chat workspace.');
    }
  };

  useEffect(() => {
    void loadInitial();
  }, []);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    chatService
      .getConversation(activeConvId)
      .then((res) => {
        setMessages(res.messages);
        if (res.conversation.selectedDocIds?.length) {
          setSelectedDocIds(res.conversation.selectedDocIds);
        }
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load conversation.'));
  }, [activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  const toggleDocScope = (id: string) => {
    setSelectedDocIds((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  };

  const handleSend = async (questionOverride?: string) => {
    const q = (questionOverride ?? input).trim();
    if (!q || sending) return;
    setError(null);
    setSending(true);
    setStreamingText('');
    if (!questionOverride) setInput('');

    const optimisticUserMsg: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: q,
      citations: [],
      followUpQuestions: [],
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      await chatService.streamMessage(
        {
          conversationId: activeConvId,
          question: q,
          selectedDocIds: selectedDocIds.length > 0 ? selectedDocIds : undefined,
          method,
          topK: user?.preferences.defaultTopK || 6,
          rerank,
        },
        {
          onToken: (delta) => setStreamingText((prev) => prev + delta),
          onDone: (payload) => {
            setStreamingText('');
            setActiveConvId(payload.conversationId);
            setMessages((prev) => [
              ...prev.slice(0, -1),
              { ...optimisticUserMsg, id: payload.userMessageId },
              {
                id: payload.assistantMessageId,
                role: 'assistant',
                content: payload.answer,
                citations: payload.citations || [],
                followUpQuestions: payload.followUpQuestions || [],
                created_at: new Date().toISOString(),
              },
            ]);
            void chatService.listConversations().then(setConversations);
          },
          onError: (msg) => setError(msg),
        }
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate grounded response.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteConv = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await chatService.deleteConversation(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConvId === id) {
      setActiveConvId(undefined);
      setMessages([]);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Conversation & Paper Scope Rail */}
      <aside className="lg:col-span-4 space-y-5">
        <div className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3.5">
            <h3 className="font-display text-sm font-semibold text-slate-100">Conversations</h3>
            <button
              type="button"
              onClick={() => {
                setActiveConvId(undefined);
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New Chat
            </button>
          </div>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/70">
            {conversations.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">No saved conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setActiveConvId(c.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setActiveConvId(c.id);
                  }}
                  className={`flex items-center justify-between gap-2 px-4 py-2.5 cursor-pointer text-xs transition-colors ${
                    activeConvId === c.id ? 'bg-blue-600/15 text-blue-300' : 'text-slate-300 hover:bg-slate-800/50'
                  }`}
                >
                  <span className="truncate font-medium">{c.title}</span>
                  <button
                    type="button"
                    onClick={(e) => void handleDeleteConv(c.id, e)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-red-400"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Paper Scope Filter */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-100">Paper Scope</h3>
            {selectedDocIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedDocIds([])}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                Use all ({docs.length})
              </button>
            )}
          </div>
          <p className="text-xs text-slate-400">
            {selectedDocIds.length === 0
              ? `Searching across all ${docs.length} indexed papers.`
              : `Scoped to ${selectedDocIds.length} selected paper${selectedDocIds.length === 1 ? '' : 's'}.`}
          </p>
          <div className="max-h-56 overflow-y-auto space-y-1.5 pt-1">
            {docs.map((d) => (
              <label
                key={d.id}
                className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800/40 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedDocIds.includes(d.id)}
                  onChange={() => toggleDocScope(d.id)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-700 bg-[#090E1A] text-blue-600"
                />
                <span className="line-clamp-2">{d.title}</span>
              </label>
            ))}
          </div>

          <div className="border-t border-slate-800/80 pt-3 grid grid-cols-2 gap-2">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as RetrievalMethod)}
              aria-label="Retrieval method"
              className="rounded-lg border border-slate-800 bg-[#090E1A] px-2.5 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="hybrid">Hybrid RRF</option>
              <option value="dense">Vector Only</option>
              <option value="bm25">BM25 Only</option>
            </select>
            <label className="flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-[#090E1A] px-2.5 py-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={rerank}
                onChange={(e) => setRerank(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-700 text-blue-600"
              />
              <span>Rerank</span>
            </label>
          </div>
        </div>
      </aside>

      {/* Main Chat Pane */}
      <section className="lg:col-span-8 flex flex-col rounded-xl border border-slate-800/90 bg-[#0F172A] min-h-[620px] max-h-[calc(100vh-11rem)]">
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {docs.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No indexed papers available for Q&A"
              description="Upload and index at least one research PDF to ask evidence-grounded questions with page citations."
              actionLabel="Upload Papers"
              actionTo="/upload"
            />
          ) : messages.length === 0 && !streamingText ? (
            <div className="py-12 text-center space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-100">Ask your research library</h3>
              <p className="mx-auto max-w-md text-sm text-slate-400">
                Questions are answered strictly from retrieved paper passages with verifiable page references.
              </p>
            </div>
          ) : (
            <>
              {messages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-800 bg-[#131C2E] text-slate-200'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  </div>

                  {m.role === 'assistant' && m.citations?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                      <span className="text-slate-500">Sources:</span>
                      {m.citations.map((cit, idx) => (
                        <button
                          key={`${cit.chunkId}-${idx}`}
                          type="button"
                          onClick={() => setPreviewCitation(cit)}
                          className="text-left text-blue-400 hover:text-blue-300 underline underline-offset-2 font-mono"
                        >
                          [{cit.paperTitle.slice(0, 32)}
                          {cit.paperTitle.length > 32 ? '...' : ''}, p. {cit.pageNumber}]
                        </button>
                      ))}
                    </div>
                  )}

                  {m.role === 'assistant' && m.followUpQuestions?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.followUpQuestions.map((fq, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => void handleSend(fq)}
                          disabled={sending}
                          className="rounded-lg border border-slate-700/80 bg-[#090E1A] px-3 py-1.5 text-xs text-slate-300 hover:border-blue-500/50 hover:text-slate-100 text-left"
                        >
                          {fq}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {streamingText && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[90%] rounded-xl border border-slate-800 bg-[#131C2E] px-4 py-3 text-sm leading-relaxed text-slate-200">
                    <p className="whitespace-pre-wrap">{streamingText}</p>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {error && (
          <div className="mx-6 mb-3 rounded-lg border border-red-500/30 bg-red-950/25 px-3.5 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="border-t border-slate-800/80 p-4 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending || docs.length === 0}
            placeholder="Ask a question across your uploaded papers..."
            className="flex-1 rounded-lg border border-slate-800 bg-[#090E1A] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={sending || !input.trim() || docs.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Thinking...' : 'Send'}</span>
          </button>
        </form>
      </section>

      <CitationPreviewDrawer citation={previewCitation} onClose={() => setPreviewCitation(null)} />
    </div>
  );
}
