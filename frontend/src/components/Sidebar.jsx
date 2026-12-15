import {
  LayoutDashboard,
  MessageSquare,
  PlaySquare,
  Info,
  Plus,
  History,
  Sparkles,
  X,
  ChevronRight,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'AI Chat', icon: MessageSquare },
  { id: 'youtube', label: 'YouTube Video Search', icon: PlaySquare },
  { id: 'about', label: 'About Project', icon: Info },
];

export default function Sidebar({
  activeView,
  onSelectView,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
  backendStatus,
  isOpen,
  onClose,
}) {
  const statusLabel =
    backendStatus === 'online'
      ? 'Backend Connected'
      : backendStatus === 'offline'
        ? 'Backend Offline'
        : 'Checking…';

  const statusDotClass =
    backendStatus === 'online'
      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
      : backendStatus === 'offline'
        ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.75)]'
        : 'bg-amber-400';

  const statusTextClass =
    backendStatus === 'online'
      ? 'text-emerald-300'
      : backendStatus === 'offline'
        ? 'text-rose-300'
        : 'text-amber-300';

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/75 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-slate-800/80 bg-[#070c1b]/95 backdrop-blur-xl transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-slate-800/70 px-5 py-4">
          <button
            type="button"
            onClick={() => {
              onSelectView('dashboard');
              onClose();
            }}
            className="flex items-center gap-3 text-left group cursor-pointer"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-950/70 ring-1 ring-white/15 group-hover:scale-105 transition-transform">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold tracking-tight text-white">
                LearnSphere <span className="text-indigo-400">AI</span>
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                Video Knowledge Assistant
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/70 hover:text-white lg:hidden cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* New Chat CTA */}
        <div className="p-4">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/50 ring-1 ring-white/15 hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </button>
        </div>

        {/* Navigation */}
        <nav className="px-3 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  onClose();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-500/15 to-violet-500/15 text-white border border-indigo-500/35 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-indigo-300' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {isActive && (
                  <ChevronRight className="h-3.5 w-3.5 text-indigo-300" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Recent Chat History */}
        <div className="mt-6 flex flex-1 flex-col overflow-hidden border-t border-slate-800/70 pt-4">
          <div className="flex items-center justify-between px-5 pb-2">
            <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <History className="h-3.5 w-3.5 text-indigo-400" />
              Recent Chat History
            </span>
            {sessions.length > 0 && (
              <span className="rounded-full bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                {sessions.length}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1.5">
            {sessions.length === 0 ? (
              <div className="mx-1 rounded-xl border border-dashed border-slate-800/90 bg-slate-900/30 px-3.5 py-3 text-xs text-slate-500">
                No conversations yet. Ask a question to create history.
              </div>
            ) : (
              sessions.map((session) => {
                const isSelected =
                  activeView === 'chat' && session.id === activeSessionId;
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => {
                      onSelectSession(session.id);
                      onClose();
                    }}
                    className={`w-full rounded-xl px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-800/90 text-white border border-indigo-500/30 shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800/50 border border-transparent'
                    }`}
                  >
                    <p className="truncate text-sm font-medium">{session.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {session.messages.length} message
                      {session.messages.length === 1 ? '' : 's'} · {session.updatedAt}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Backend Connection Status */}
        <div className="border-t border-slate-800/70 p-3.5">
          <div className="flex items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/60 px-3.5 py-2.5 text-xs">
            <span className="font-medium text-slate-400">FastAPI Status</span>
            <span className={`inline-flex items-center gap-2 font-medium ${statusTextClass}`}>
              <span className={`h-2 w-2 rounded-full ${statusDotClass}`} />
              {statusLabel}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
