import { ArrowRight, BookOpen, MessageSquareText, Search, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { StatusLabel } from '../components/StatusLabel';
import { researchService } from '../services/researchService';
import type { ActivityItem } from '../types';

export function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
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
    }>;
    recentConversations: Array<{ id: string; title: string; updated_at: string; messageCount: number }>;
    recentActivity: ActivityItem[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    researchService
      .getDashboardOverview()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to reach ResearchMate API.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl border border-slate-800/80 bg-[#0F172A] animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl border border-slate-800/80 bg-[#0F172A] animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-6 text-sm text-red-300">
        {error || 'Failed to load dashboard metrics.'}
      </div>
    );
  }

  const statItems = [
    { label: 'Uploaded Papers', value: data.stats.totalPapers, sub: `${data.stats.processingPapers} processing` },
    { label: 'Indexed Documents', value: data.stats.indexedPapers, sub: `${data.stats.attentionPapers} needing attention` },
    { label: 'Indexed Passages', value: data.stats.totalChunks, sub: 'Page-aware chunks' },
    { label: 'Conversations', value: data.stats.totalConversations, sub: 'Grounded Q&A threads' },
  ];

  return (
    <div className="space-y-8">
      {/* Header Action Strip */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-100">Research Overview</h2>
          <p className="mt-1 text-sm text-slate-400">
            Manage uploaded literature, inspect indexing progress, and launch evidence-grounded analysis.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0F172A] px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <MessageSquareText className="w-4 h-4 text-blue-400" />
            <span>Ask Research Chat</span>
          </Link>
          <Link
            to="/upload"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Papers</span>
          </Link>
        </div>
      </div>

      {/* 4-Column Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statItems.map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-5">
            <p className="text-xs font-medium text-slate-400">{item.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-100 tabular-nums">{item.value}</p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">{item.sub}</p>
          </div>
        ))}
      </div>

      {/* Main Split: Library Overview + Conversations & Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Library Overview */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0F172A]">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
            <h3 className="font-display text-base font-semibold text-slate-100">Recent Research Papers</h3>
            <Link to="/library" className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300">
              <span>View library</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {data.recentDocuments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={BookOpen}
                title="No research papers uploaded yet"
                description="Upload academic PDFs or import open-access papers from OpenAlex to build your searchable corpus."
                actionLabel="Upload First Paper"
                actionTo="/upload"
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {data.recentDocuments.map((doc) => (
                <Link
                  key={doc.id}
                  to={`/library/${doc.id}`}
                  className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">{doc.title}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      <span>{doc.authors || 'Unknown authors'}</span>
                      {doc.publication_year && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{doc.publication_year}</span>
                        </>
                      )}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{doc.total_pages} pages</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{doc.number_of_chunks} chunks</span>
                    </p>
                  </div>
                  <StatusLabel status={doc.processing_status} />
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Recent Conversations & Activity */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-100">Recent Conversations</h3>
              <Link to="/chat" className="text-xs font-medium text-blue-400 hover:text-blue-300">
                Open chat
              </Link>
            </div>
            {data.recentConversations.length === 0 ? (
              <div className="px-6 py-8 text-center text-sm text-slate-400">
                No conversations started yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {data.recentConversations.map((c) => (
                  <Link
                    key={c.id}
                    to={`/chat?c=${c.id}`}
                    className="flex items-center justify-between gap-4 px-6 py-3 hover:bg-slate-800/40 transition-colors"
                  >
                    <p className="truncate text-sm text-slate-200">{c.title}</p>
                    <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                      {c.messageCount} msgs
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-100">Recent Activity</h3>
              <Link to="/history" className="text-xs font-medium text-blue-400 hover:text-blue-300">
                All activity
              </Link>
            </div>
            {data.recentActivity.length === 0 ? (
              <div className="px-6 py-8 text-center text-sm text-slate-400">
                Activity will appear here as you index and analyze papers.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {data.recentActivity.slice(0, 5).map((act) => (
                  <div key={act.id} className="px-6 py-3">
                    <p className="truncate text-sm text-slate-200">{act.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      {act.activity_type.replace(/_/g, ' ')} · {new Date(act.created_at).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Quick Tools Strip */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6">
        <h3 className="font-display text-sm font-semibold text-slate-200">Quick Research Workflows</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Link
            to="/compare"
            className="flex items-center justify-between rounded-lg border border-slate-800 px-4 py-3 text-sm text-slate-200 hover:border-slate-700 hover:bg-slate-800/40 transition-colors"
          >
            <span>Compare Paper Methodologies</span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
          <Link
            to="/literature-review"
            className="flex items-center justify-between rounded-lg border border-slate-800 px-4 py-3 text-sm text-slate-200 hover:border-slate-700 hover:bg-slate-800/40 transition-colors"
          >
            <span>Generate Literature Review</span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
          <Link
            to="/discover"
            className="flex items-center justify-between rounded-lg border border-slate-800 px-4 py-3 text-sm text-slate-200 hover:border-slate-700 hover:bg-slate-800/40 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-400" />
              Discover on OpenAlex
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
        </div>
      </section>
    </div>
  );
}
