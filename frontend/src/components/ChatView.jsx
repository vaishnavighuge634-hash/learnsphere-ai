import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Trash2,
  Plus,
  Bot,
  User,
  Sparkles,
  Loader2,
  AlertCircle,
  RefreshCw,
  X,
} from 'lucide-react';
import { STARTER_QUESTIONS } from '../data/projectInfo';
import MarkdownRenderer from './MarkdownRenderer';
import SourceCard from './SourceCard';

const LOADING_MESSAGES = [
  'Searching your video knowledge...',
  'Generating your answer...',
];

export default function ChatView({
  session,
  isGenerating,
  chatError,
  canRetry,
  onRetry,
  onNewChat,
  onClearError,
  onReportError,
  onSendMessage,
  onClearConversation,
}) {
  const [input, setInput] = useState('');
  const [loadingStep, setLoadingStep] = useState(0);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    setInput('');
  }, [session?.id]);

  useEffect(() => {
    if (!isGenerating) {
      setLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStep((prev) => (prev === 0 ? 1 : 0));
    }, 1900);
    return () => clearInterval(timer);
  }, [isGenerating]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.messages, isGenerating]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isGenerating) return;

    const trimmed = input.trim();
    if (!trimmed) {
      onReportError('Question cannot be empty. Please enter a question.');
      return;
    }

    onClearError();
    onSendMessage(trimmed);
    setInput('');
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit(event);
    }
  };

  const messages = session?.messages || [];

  return (
    <div className="flex h-full flex-col">
      {/* Chat Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#070c1b]/90 backdrop-blur-md px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-white">
            {session?.title || 'New Conversation'}
          </h1>
          <p className="text-xs text-slate-400">
            Grounded answers from ChromaDB &amp; Gemini 3.5 Flash Lite
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setInput('');
              onNewChat();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/20 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </button>

          <button
            type="button"
            onClick={() => {
              setInput('');
              onClearConversation();
            }}
            disabled={messages.length === 0 || isGenerating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Clear Conversation</span>
            <span className="sm:hidden">Clear</span>
          </button>
        </div>
      </header>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-6">
          {messages.length === 0 ? (
            <div className="glass-card rounded-3xl p-6 text-center sm:p-10 animate-fade-in">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/20 via-indigo-500/20 to-violet-500/20 text-indigo-300 border border-indigo-500/30 shadow-lg shadow-indigo-950/50">
                <Sparkles className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-semibold text-white">
                Ask Anything About Your Course Videos
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
                Your question is embedded with <code className="text-indigo-300">all-MiniLM-L6-v2</code>,
                matched against ChromaDB, and answered strictly from your video
                transcripts.
              </p>

              <div className="mt-6 grid gap-3 text-left sm:grid-cols-2">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => {
                      onClearError();
                      onSendMessage(q);
                    }}
                    className="rounded-xl border border-slate-800/90 bg-slate-900/70 px-4 py-3 text-xs font-medium text-slate-200 hover:border-indigo-500/45 hover:bg-slate-800/80 disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === 'user';
              return (
                <div
                  key={message.id}
                  className={`flex gap-3 sm:gap-4 animate-fade-in ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {!isUser && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/20 to-violet-500/25 text-indigo-300 border border-indigo-500/30">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`min-w-0 max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3.5 sm:px-5 ${
                      isUser
                        ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-blue-950/40 ring-1 ring-white/10'
                        : 'glass-card text-slate-200 shadow-lg shadow-slate-950/40'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">
                        {message.content}
                      </p>
                    ) : (
                      <MarkdownRenderer content={message.content} />
                    )}

                    {/* Source Transcript Cards */}
                    {!isUser && message.sources && message.sources.length > 0 && (
                      <div className="mt-4 border-t border-slate-800/90 pt-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Source Transcripts ({message.sources.length})
                        </p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {message.sources.map((source, idx) => (
                            <SourceCard
                              key={`${message.id}-${source}`}
                              filename={source}
                              rank={idx + 1}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <p
                      className={`mt-2.5 text-[10px] ${
                        isUser ? 'text-blue-100/80' : 'text-slate-500'
                      }`}
                    >
                      {message.timestamp}
                      {message.model ? ` · ${message.model}` : ''}
                    </p>
                  </div>

                  {isUser && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800/90 text-slate-200 border border-slate-700/80">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Animated Loading Indicator */}
          {isGenerating && (
            <div className="flex items-start gap-3 sm:gap-4 animate-fade-in">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/20 to-violet-500/25 text-indigo-300 border border-indigo-500/30">
                <Bot className="h-4 w-4" />
              </div>
              <div className="glass-card flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm text-slate-200">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-400" />
                <div>
                  <p className="font-medium text-indigo-200">
                    {LOADING_MESSAGES[loadingStep]}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Retrieving ChromaDB chunks &amp; grounding Gemini response
                  </p>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Fixed Bottom Input Area */}
      <div className="border-t border-slate-800/80 bg-[#070c1b]/95 backdrop-blur-md px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-3">
          {chatError && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{chatError}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {canRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    disabled={isGenerating}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-400/35 bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-100 hover:bg-rose-500/30 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClearError}
                  className="rounded p-0.5 text-rose-300 hover:bg-rose-500/20 hover:text-white cursor-pointer"
                  aria-label="Dismiss error"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2.5 rounded-2xl border border-slate-800 bg-[#0c1428] p-2 shadow-lg shadow-slate-950/50 focus-within:border-indigo-500/60 focus-within:ring-1 focus-within:ring-indigo-500/25 transition-all"
          >
            <textarea
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (chatError) onClearError();
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question about Python, SQL, or Machine Learning..."
              className="max-h-32 flex-1 resize-none bg-transparent px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-950/50 hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
