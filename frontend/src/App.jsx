import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Sparkles } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import ChatView from './components/ChatView';
import AboutView from './components/AboutView';
import YouTubeSearchView from './components/YouTubeSearchView';
import { askRagQuestion, fetchRagStats } from './api/ragApi';

function formatTime() {
  return new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function createEmptySession() {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Conversation',
    updatedAt: 'Just now',
    messages: [],
  };
}

export default function App() {
  const [activeView, setActiveView] = useState('dashboard');
  const [sessions, setSessions] = useState(() => [createEmptySession()]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [chatError, setChatError] = useState('');
  const [lastFailedQuestion, setLastFailedQuestion] = useState('');

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');
  const [backendStatus, setBackendStatus] = useState('checking');

  const activeRequestTokenRef = useRef(0);

  const resolvedActiveSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;

  useEffect(() => {
    if (!activeSessionId && sessions.length > 0) {
      setActiveSessionId(sessions[0].id);
    }
  }, [activeSessionId, sessions]);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError('');
    setBackendStatus('checking');

    try {
      const data = await fetchRagStats();
      setStats(data);
      setBackendStatus('online');
    } catch (error) {
      setStatsError(error.message || 'Failed to connect to backend.');
      setBackendStatus('offline');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // History lists sessions that have at least one message (plus active empty session if it's the only one)
  const historySessions = sessions.filter(
    (session) => session.messages.length > 0
  );

  const handleNewChat = () => {
    activeRequestTokenRef.current += 1;
    setIsGenerating(false);
    setChatError('');
    setLastFailedQuestion('');

    const current = resolvedActiveSession;
    if (current && current.messages.length === 0) {
      setActiveSessionId(current.id);
      setActiveView('chat');
      return;
    }

    const freshSession = createEmptySession();
    setSessions((prev) => [freshSession, ...prev]);
    setActiveSessionId(freshSession.id);
    setActiveView('chat');
  };

  const handleSelectSession = (sessionId) => {
    setChatError('');
    setLastFailedQuestion('');
    setActiveSessionId(sessionId);
    setActiveView('chat');
  };

  const sendQuestionToSession = async (
    sessionId,
    rawQuestion,
    { appendUserMessage = true } = {}
  ) => {
    const cleaned = rawQuestion.trim();
    if (!cleaned) {
      setChatError('Question cannot be empty. Please enter a question.');
      return;
    }

    setChatError('');
    setLastFailedQuestion('');
    const requestToken = activeRequestTokenRef.current + 1;
    activeRequestTokenRef.current = requestToken;

    if (appendUserMessage) {
      const userMessage = {
        id: `msg-${Date.now()}`,
        role: 'user',
        content: cleaned,
        timestamp: formatTime(),
      };

      setSessions((prev) =>
        prev.map((session) => {
          if (session.id !== sessionId) return session;
          const isFirstMessage = session.messages.length === 0;
          const nextTitle = isFirstMessage
            ? cleaned.slice(0, 38) + (cleaned.length > 38 ? '…' : '')
            : session.title;
          return {
            ...session,
            title: nextTitle,
            updatedAt: 'Just now',
            messages: [...session.messages, userMessage],
          };
        })
      );
    }

    setIsGenerating(true);

    try {
      const response = await askRagQuestion(cleaned);
      if (activeRequestTokenRef.current !== requestToken) {
        return;
      }

      setBackendStatus('online');
      if (!stats) {
        loadStats();
      }

      const aiMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: response.answer,
        sources: Array.isArray(response.sources) ? response.sources : [],
        model: response.model,
        timestamp: formatTime(),
      };

      setSessions((prev) =>
        prev.map((session) =>
          session.id === sessionId
            ? {
                ...session,
                updatedAt: 'Just now',
                messages: [...session.messages, aiMessage],
              }
            : session
        )
      );
    } catch (error) {
      if (activeRequestTokenRef.current !== requestToken) {
        return;
      }

      const message =
        error?.message ||
        'The AI service is temporarily unavailable. Please try again in a moment.';
      if (message.startsWith('Backend unavailable')) {
        setBackendStatus('offline');
      }
      setLastFailedQuestion(cleaned);
      setChatError(message);
    } finally {
      if (activeRequestTokenRef.current === requestToken) {
        setIsGenerating(false);
      }
    }
  };

  const handleRetryLastQuestion = () => {
    if (!resolvedActiveSession || !lastFailedQuestion || isGenerating) return;
    sendQuestionToSession(resolvedActiveSession.id, lastFailedQuestion, {
      appendUserMessage: false,
    });
  };

  const handleSendFromChat = (questionText) => {
    if (!resolvedActiveSession) return;
    sendQuestionToSession(resolvedActiveSession.id, questionText);
  };

  const handleAskQuestionFromDashboard = (questionText) => {
    const current = resolvedActiveSession;
    if (current && current.messages.length === 0) {
      setActiveSessionId(current.id);
      setActiveView('chat');
      sendQuestionToSession(current.id, questionText);
      return;
    }

    const freshSession = createEmptySession();
    setSessions((prev) => [freshSession, ...prev]);
    setActiveSessionId(freshSession.id);
    setActiveView('chat');
    sendQuestionToSession(freshSession.id, questionText);
  };

  const handleClearConversation = () => {
    if (!resolvedActiveSession) return;
    activeRequestTokenRef.current += 1;
    setIsGenerating(false);
    setChatError('');
    setLastFailedQuestion('');

    setSessions((prev) =>
      prev.map((session) =>
        session.id === resolvedActiveSession.id
          ? {
              ...session,
              title: 'New Conversation',
              updatedAt: 'Cleared',
              messages: [],
            }
          : session
      )
    );
  };

  return (
    <div className="bg-ai-mesh flex h-screen overflow-hidden text-slate-100">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        sessions={historySessions}
        activeSessionId={resolvedActiveSession?.id || null}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
        backendStatus={backendStatus}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-slate-800/80 bg-[#070c1b]/95 backdrop-blur-md px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800/70 hover:text-white"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            <span className="text-sm font-semibold text-white">
              LearnSphere AI
            </span>
          </div>
          <div className="w-8" />
        </header>

        {/* Main View */}
        <main className="flex-1 overflow-y-auto">
          {activeView === 'dashboard' && (
            <Dashboard
              stats={stats}
              statsLoading={statsLoading}
              statsError={statsError}
              backendStatus={backendStatus}
              onRetryStats={loadStats}
              onAskVideos={handleNewChat}
              onOpenYoutubeSearch={() => setActiveView('youtube')}
              onAskQuestion={handleAskQuestionFromDashboard}
            />
          )}
          {activeView === 'youtube' && (
            <YouTubeSearchView
              youtubeConfigured={stats?.youtube_api_configured ?? null}
              onImportSuccess={loadStats}
              onOpenChatWithPrompt={handleAskQuestionFromDashboard}
            />
          )}
          {activeView === 'chat' && (
            <ChatView
              session={resolvedActiveSession}
              isGenerating={isGenerating}
              chatError={chatError}
              canRetry={Boolean(lastFailedQuestion)}
              onRetry={handleRetryLastQuestion}
              onNewChat={handleNewChat}
              onClearError={() => setChatError('')}
              onReportError={(msg) => setChatError(msg)}
              onSendMessage={handleSendFromChat}
              onClearConversation={handleClearConversation}
            />
          )}
          {activeView === 'about' && <AboutView />}
        </main>
      </div>
    </div>
  );
}
