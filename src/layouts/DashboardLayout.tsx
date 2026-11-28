import {
  BarChart3,
  BookOpen,
  Bot,
  Compass,
  FileText,
  GitCompare,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  SearchCode,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/library', label: 'Research Library', icon: BookOpen },
      { to: '/upload', label: 'Upload Papers', icon: Upload },
    ],
  },
  {
    label: 'Research & Synthesis',
    items: [
      { to: '/chat', label: 'AI Research Chat', icon: MessageSquareText },
      { to: '/agent', label: 'Research Agent', icon: Bot },
      { to: '/compare', label: 'Paper Comparison', icon: GitCompare },
      { to: '/literature-review', label: 'Literature Review', icon: FileText },
      { to: '/gap-analysis', label: 'Research Gaps', icon: SearchCode },
    ],
  },
  {
    label: 'Discovery & Quality',
    items: [
      { to: '/discover', label: 'External Discovery', icon: Compass },
      { to: '/evaluation', label: 'RAG Evaluation', icon: BarChart3 },
      { to: '/history', label: 'Research History', icon: History },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/library': 'Research Library',
  '/upload': 'Upload Papers',
  '/chat': 'AI Research Chat',
  '/agent': 'Research Agent',
  '/compare': 'Paper Comparison',
  '/literature-review': 'Literature Review Generator',
  '/gap-analysis': 'Research Gap Analysis',
  '/discover': 'External Research Discovery',
  '/evaluation': 'RAG Evaluation Framework',
  '/history': 'Research History',
  '/settings': 'Settings',
};

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const pageTitle = location.pathname.startsWith('/library/')
    ? 'Paper Details'
    : ROUTE_TITLES[location.pathname] || 'Workspace';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1120] border-r border-slate-800/80">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800/80">
        <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
            R
          </span>
          <span className="font-display text-base font-semibold tracking-tight text-slate-100">ResearchMate</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-2 text-xs font-medium text-slate-500">{group.label}</div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-blue-600/15 text-blue-400'
                            : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="flex items-center gap-3">
          <img
            src="/src/assets/images/avatar_researcher_1795870041756.jpg"
            alt={user?.name || 'Researcher'}
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-full object-cover border border-slate-700 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-200">{user?.name}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#090E1A] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/75" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-8 border-b border-slate-800/80 bg-[#090E1A]/95 px-4 sm:px-8 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">ResearchMate</span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-sm sm:text-base font-semibold text-slate-100">{pageTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload PDF</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
