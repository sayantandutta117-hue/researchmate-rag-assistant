import { FolderPlus, History } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { documentService } from '../services/documentService';
import { researchService } from '../services/researchService';
import type { ActivityItem, ResearchDocument } from '../types';

export function HistoryPage() {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [collections, setCollections] = useState<
    Array<{ id: string; name: string; description: string; documentIds: string[]; created_at: string }>
  >([]);
  const [docs, setDocs] = useState<ResearchDocument[]>([]);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colDocIds, setColDocIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [hist, docList] = await Promise.all([researchService.getHistory(), documentService.list()]);
      setActivities(hist.activities);
      setCollections(hist.collections);
      setDocs(docList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim()) return;
    await researchService.createCollection(colName.trim(), colDesc.trim(), colDocIds);
    setColName('');
    setColDesc('');
    setColDocIds([]);
    await load();
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-100">Research History & Collections</h2>
        <p className="mt-1 text-sm text-slate-400">
          Review chronological ingestion, Q&A, synthesis, and discovery actions, and organize papers into collections.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0F172A]">
          <div className="border-b border-slate-800/80 px-6 py-4">
            <h3 className="font-display text-base font-semibold text-slate-100">Activity Timeline</h3>
          </div>
          {loading ? (
            <div className="p-6 h-48 animate-pulse" />
          ) : activities.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={History}
                title="No research activity logged yet"
                description="Uploads, Q&A queries, comparisons, literature reviews, and agent runs will appear here."
                actionLabel="Upload First Paper"
                actionTo="/upload"
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-[600px] overflow-y-auto">
              {activities.map((a) => (
                <div key={a.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">{a.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 capitalize">
                      {a.activity_type.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                    {new Date(a.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="lg:col-span-5 space-y-6">
          <form onSubmit={handleCreateCollection} className="rounded-xl border border-slate-800/90 bg-[#0F172A] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FolderPlus className="w-4 h-4 text-blue-400" />
              <h3 className="font-display text-base font-semibold text-slate-100">Create Collection</h3>
            </div>
            <input
              type="text"
              required
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder="Collection name"
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <input
              type="text"
              value={colDesc}
              onChange={(e) => setColDesc(e.target.value)}
              placeholder="Topic focus or notes"
              className="w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            {docs.length > 0 && (
              <div className="max-h-36 overflow-y-auto space-y-1.5">
                {docs.map((d) => (
                  <label key={d.id} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={colDocIds.includes(d.id)}
                      onChange={() =>
                        setColDocIds((prev) =>
                          prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-slate-700 text-blue-600"
                    />
                    <span className="truncate">{d.title}</span>
                  </label>
                ))}
              </div>
            )}
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
            >
              Save Collection
            </button>
          </form>

          <div className="rounded-xl border border-slate-800/90 bg-[#0F172A]">
            <div className="border-b border-slate-800/80 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-100">Saved Collections</h3>
            </div>
            {collections.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">No collections created yet.</p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {collections.map((c) => (
                  <div key={c.id} className="px-6 py-3.5">
                    <p className="text-sm font-medium text-slate-100">{c.name}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {c.description || 'No description'} ·{' '}
                      <span className="font-mono tabular-nums">{c.documentIds.length} papers</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
