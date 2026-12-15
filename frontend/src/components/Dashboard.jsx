import {
  FileText,
  Layers,
  Database,
  Sparkles,
  Cpu,
  Wifi,
  WifiOff,
  ArrowRight,
  MessageSquare,
  AlertCircle,
  RefreshCw,
  Search,
  PlaySquare,
  UploadCloud,
  Video,
} from 'lucide-react';
import { STARTER_QUESTIONS } from '../data/projectInfo';

export default function Dashboard({
  stats,
  statsLoading,
  statsError,
  backendStatus,
  onRetryStats,
  onAskVideos,
  onOpenYoutubeSearch,
  onAskQuestion,
}) {
  const isOnline = backendStatus === 'online';
  const isOffline = backendStatus === 'offline';

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6 lg:p-10 animate-fade-in">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-[#0e1736] via-[#0b1228] to-[#1a123a] p-6 sm:p-8 lg:p-10 shadow-2xl shadow-indigo-950/40">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-violet-600/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-blue-500/15 blur-3xl"
        />

        <div className="relative grid gap-8 lg:grid-cols-[1.4fr_0.9fr] lg:items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-300">
              <Sparkles className="h-3.5 w-3.5 text-blue-400" />
              Powered by ChromaDB &amp; Gemini RAG
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.6rem] lg:leading-tight">
              Welcome to{' '}
              <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-violet-400 bg-clip-text text-transparent">
                LearnSphere AI
              </span>
            </h1>

            <p className="text-base font-medium text-indigo-200/90 sm:text-lg">
              Your personal AI-powered video knowledge assistant
            </p>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              Search educational YouTube topics, import authorized videos or
              transcripts into ChromaDB, and ask questions in plain English with
              grounded Gemini answers and transparent source citations.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onAskVideos}
                className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/70 ring-1 ring-white/15 hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 transition-all cursor-pointer"
              >
                <MessageSquare className="h-4 w-4" />
                Start Asking Questions
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onOpenYoutubeSearch}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/35 bg-slate-900/70 px-5 py-3.5 text-sm font-semibold text-indigo-200 hover:border-indigo-400/60 hover:bg-slate-800/80 transition-all cursor-pointer"
              >
                <PlaySquare className="h-4 w-4 text-blue-400" />
                Discover YouTube Videos
              </button>
            </div>
          </div>

          {/* Right AI Pipeline Mini-Visual */}
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              How It Works
            </p>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3.5 py-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-300">
                  <Search className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="font-medium text-slate-200">1. Discover &amp; Import</p>
                  <p className="text-slate-400">Find topics or upload authorized transcripts</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3.5 py-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                  <Cpu className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="font-medium text-slate-200">2. Grounded Synthesis</p>
                  <p className="text-slate-400">Gemini answers strictly from ChromaDB</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3.5 py-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
                  <FileText className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="font-medium text-slate-200">3. Source Citations</p>
                  <p className="text-slate-400">Shows exact transcript filenames</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Error Banner if GET /api/stats fails */}
      {statsError && (
        <section className="flex flex-col gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold text-rose-100">
                Unable to load live knowledge base statistics
              </p>
              <p className="mt-0.5 text-xs text-rose-200/85">{statsError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetryStats}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-400/35 bg-rose-500/20 px-3.5 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-500/30 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </section>
      )}

      {/* Live Knowledge Base & System Cards (from GET /api/stats) */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* 1. Indexed Records */}
        <div className="glass-card glass-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Indexed Records
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/25">
              <Database className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {statsLoading ? '—' : (stats?.indexed_records ?? 'N/A')}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            ChromaDB:{' '}
            <code className="text-indigo-300">
              {statsLoading ? '…' : (stats?.collection_name ?? 'N/A')}
            </code>
          </p>
        </div>

        {/* 2. Total Transcripts */}
        <div className="glass-card glass-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Transcripts
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 border border-blue-500/25">
              <FileText className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {statsLoading ? '—' : (stats?.total_transcripts ?? 'N/A')}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {stats ? `${stats.total_chunks} JSON chunk files` : 'Course + imported texts'}
          </p>
        </div>

        {/* 3. Newly Imported Transcripts */}
        <div className="glass-card glass-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Newly Imported
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
              <UploadCloud className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {statsLoading ? '—' : (stats?.newly_imported_transcripts ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Authorized transcripts added via UI
          </p>
        </div>

        {/* 4. Total Video Sources */}
        <div className="glass-card glass-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Video Sources
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 border border-sky-500/25">
              <Video className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {statsLoading ? '—' : (stats?.total_video_sources ?? 'N/A')}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Total distinct indexed video sources
          </p>
        </div>
      </section>

      {/* Model & Connection Row */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Embedding Model */}
        <div className="glass-card glass-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Embedding Model
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 border border-sky-500/25">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 truncate text-lg font-bold text-white">
            {statsLoading ? '…' : (stats?.embedding_model ?? 'N/A')}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {stats?.embedding_dimension
              ? `${stats.embedding_dimension}-dim dense vectors in ${stats.collection_name}`
              : 'Sentence Transformers vector encoder'}
          </p>
        </div>

        {/* Gemini Model */}
        <div className="glass-card glass-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Gemini Model
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/15 text-purple-300 border border-purple-500/25">
              <Cpu className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 truncate text-lg font-bold text-white">
            {statsLoading ? '…' : (stats?.llm_model ?? 'N/A')}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Grounded LLM synthesis via FastAPI
          </p>
        </div>

        {/* Backend Connection */}
        <div className="glass-card glass-card-hover rounded-2xl p-5 sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Backend Connection
            </span>
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                isOnline
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                  : isOffline
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/25'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/25'
              }`}
            >
              {isOffline ? (
                <WifiOff className="h-4 w-4" />
              ) : (
                <Wifi className="h-4 w-4" />
              )}
            </div>
          </div>
          <p
            className={`mt-3 text-lg font-bold ${
              isOnline
                ? 'text-emerald-300'
                : isOffline
                  ? 'text-rose-300'
                  : 'text-amber-300'
            }`}
          >
            {isOnline ? 'Connected' : isOffline ? 'Offline' : 'Connecting…'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {isOnline
              ? `YouTube API: ${stats?.youtube_api_configured ? 'Configured' : 'Not configured'}`
              : isOffline
                ? 'Start Uvicorn on port 8000 and retry'
                : 'Checking FastAPI availability'}
          </p>
        </div>
      </section>

      {/* Starter Questions */}
      <section className="glass-card rounded-2xl p-6">
        <div>
          <h2 className="text-base font-semibold text-white">
            Suggested Questions
          </h2>
          <p className="text-xs text-slate-400">
            Click any prompt to jump straight into a grounded AI conversation.
          </p>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {STARTER_QUESTIONS.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => onAskQuestion(question)}
              className="group flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-900/65 px-4 py-3 text-left text-sm text-slate-200 hover:border-indigo-500/45 hover:bg-slate-800/80 transition-all cursor-pointer"
            >
              <span className="leading-snug">{question}</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-indigo-400 group-hover:translate-x-0.5 transition-transform" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
