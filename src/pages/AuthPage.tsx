import { ArrowRight, BookOpenCheck, ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090E1A] text-slate-100 grid lg:grid-cols-12">
      {/* Left Visual Column */}
      <div className="relative hidden lg:flex lg:col-span-5 flex-col justify-between overflow-hidden border-r border-slate-800/80 bg-[#0B1120]">
        <img
          src="/src/assets/images/auth_research_study_1795870040797.jpg"
          alt="Academic research reading room"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090E1A] via-[#090E1A]/65 to-[#090E1A]/40" />

        <div className="relative z-10 p-10">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              R
            </span>
            <span className="font-display text-lg font-semibold tracking-tight text-white">ResearchMate</span>
          </div>
        </div>

        <div className="relative z-10 p-10 space-y-6">
          <h2 className="font-display text-3xl font-semibold leading-tight text-white">
            Evidence-grounded synthesis for academic literature.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300 max-w-md">
            Ingest full-text PDFs with page-level provenance, run hybrid vector and BM25 retrieval, compare methodologies across papers, and discover open-access works.
          </p>
          <div className="flex flex-col gap-2.5 pt-2 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Page-verified citations and source passage inspection</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Private per-researcher library isolation and prompt-safe RAG</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Auth Form Column */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              R
            </span>
            <span className="font-display text-lg font-semibold text-white">ResearchMate</span>
          </div>

          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-100">
              {mode === 'login' ? 'Sign in to your workspace' : 'Create a researcher account'}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {mode === 'login'
                ? 'Access your indexed papers, conversations, and evaluation benchmarks.'
                : 'Set up your private academic library and RAG analysis workspace.'}
            </p>
          </div>

          {/* Segmented Tab Switch */}
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#0F172A] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Elena Vance"
                  className="w-full rounded-lg border border-slate-800 bg-[#0F172A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="researcher@university.edu"
                className="w-full rounded-lg border border-slate-800 bg-[#0F172A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-slate-800 bg-[#0F172A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-sm text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
            >
              <span>{submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Workspace'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
