import { useEffect, useRef, useState } from 'react';
import {
  Search,
  PlaySquare,
  ExternalLink,
  PlusCircle,
  Loader2,
  X,
  Upload,
  FileText,
  Film,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Sparkles,
  History,
  MessageSquare,
} from 'lucide-react';
import {
  fetchImportHistory,
  fetchImportStatus,
  fetchYoutubeVideoDetails,
  searchYoutubeVideos,
  startKnowledgeImport,
} from '../api/ragApi';

const TOPIC_SUGGESTIONS = [
  'Machine Learning',
  'Python Programming',
  'Deep Learning',
  'Data Science',
  'SQL Joins',
  'Artificial Intelligence',
  'Neural Networks',
  'Natural Language Processing',
];

function formatPublishedDate(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function StepStatusBadge({ status }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/30">
        <CheckCircle2 className="h-3 w-3" /> Done
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-medium text-blue-300 border border-blue-500/30">
        <Loader2 className="h-3 w-3 animate-spin" /> Running
      </span>
    );
  }
  if (status === 'skipped') {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-400">
        Skipped
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-300 border border-rose-500/30">
        <AlertCircle className="h-3 w-3" /> Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] text-slate-500 border border-slate-800">
      Pending
    </span>
  );
}

export default function YouTubeSearchView({
  youtubeConfigured,
  onImportSuccess,
  onOpenChatWithPrompt,
}) {
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [results, setResults] = useState([]);
  const [nextPageToken, setNextPageToken] = useState(null);
  const [totalResults, setTotalResults] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Modal / Import state
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importTab, setImportTab] = useState('transcript_file'); // 'media' | 'transcript_file' | 'transcript_text'
  const [selectedFile, setSelectedFile] = useState(null);
  const [pastedTranscript, setPastedTranscript] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [authorizedConfirmed, setAuthorizedConfirmed] = useState(false);
  const [importError, setImportError] = useState('');
  const [isStartingImport, setIsStartingImport] = useState(false);
  const [activeJob, setActiveJob] = useState(null);

  const [importHistory, setImportHistory] = useState([]);
  const pollTimerRef = useRef(null);

  const loadHistory = async () => {
    try {
      const data = await fetchImportHistory();
      setImportHistory(Array.isArray(data?.items) ? data.items : []);
    } catch {
      // Ignore history load errors if backend is offline
    }
  };

  useEffect(() => {
    loadHistory();
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  const runSearch = async (searchText, pageToken = null) => {
    const cleaned = searchText.trim();
    if (!cleaned) {
      setSearchError('Please enter a topic to search on YouTube.');
      return;
    }

    setSearchError('');
    if (pageToken) {
      setIsLoadingMore(true);
    } else {
      setIsSearching(true);
      setResults([]);
      setNextPageToken(null);
      setActiveQuery(cleaned);
    }

    try {
      const data = await searchYoutubeVideos(cleaned, 9, pageToken);
      setResults((prev) =>
        pageToken ? [...prev, ...(data.results || [])] : (data.results || [])
      );
      setNextPageToken(data.next_page_token || null);
      setTotalResults(data.total_results || 0);
    } catch (error) {
      setSearchError(error.message || 'YouTube search failed.');
    } finally {
      setIsSearching(false);
      setIsLoadingMore(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleClearSearch = () => {
    setQuery('');
    setActiveQuery('');
    setResults([]);
    setNextPageToken(null);
    setTotalResults(0);
    setSearchError('');
  };

  const resetModalState = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setSelectedFile(null);
    setPastedTranscript('');
    setAuthorizedConfirmed(false);
    setImportError('');
    setIsStartingImport(false);
    setActiveJob(null);
  };

  const handleSelectVideo = async (video) => {
    resetModalState();
    setSelectedVideo(video);
    setCustomTitle(video.title || '');
    setIsImportModalOpen(true);

    try {
      const freshDetails = await fetchYoutubeVideoDetails(video.video_id);
      setSelectedVideo((prev) => (prev?.video_id === video.video_id ? freshDetails : prev));
    } catch {
      // Fall back to search card metadata cleanly
    }
  };

  const handleOpenStandaloneImport = () => {
    resetModalState();
    setSelectedVideo(null);
    setCustomTitle('');
    setIsImportModalOpen(true);
  };

  const handleCloseModal = () => {
    resetModalState();
    setIsImportModalOpen(false);
  };

  const startPollingJob = (jobId) => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      try {
        const updated = await fetchImportStatus(jobId);
        setActiveJob(updated);
        if (updated.status === 'completed' || updated.status === 'failed') {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          if (updated.status === 'completed') {
            loadHistory();
            if (onImportSuccess) onImportSuccess();
          }
        }
      } catch (err) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
        setImportError(err.message || 'Lost connection while checking import progress.');
      }
    }, 650);
  };

  const handleStartImport = async (e) => {
    e.preventDefault();
    setImportError('');

    if (!authorizedConfirmed) {
      setImportError('Please confirm that you own or are authorized to process this content.');
      return;
    }

    if ((importTab === 'media' || importTab === 'transcript_file') && !selectedFile) {
      setImportError('Please select a file to upload.');
      return;
    }
    if (importTab === 'transcript_text' && pastedTranscript.trim().length < 10) {
      setImportError('Please paste at least 10 characters of authorized transcript text.');
      return;
    }

    setIsStartingImport(true);
    try {
      const job = await startKnowledgeImport({
        file: importTab === 'transcript_text' ? null : selectedFile,
        transcriptText: importTab === 'transcript_text' ? pastedTranscript : '',
        videoId: selectedVideo?.video_id || '',
        videoTitle: selectedVideo?.title || customTitle.trim(),
        channelName: selectedVideo?.channel_name || '',
        sourceType: selectedVideo
          ? importTab === 'media'
            ? 'youtube_authorized_media'
            : 'youtube_authorized_transcript'
          : importTab === 'media'
            ? 'uploaded_media'
            : 'uploaded_transcript',
        authorizedConfirmed,
      });
      setActiveJob(job);
      startPollingJob(job.job_id);
    } catch (error) {
      setImportError(error.message || 'Failed to start import.');
    } finally {
      setIsStartingImport(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6 lg:p-10 animate-fade-in">
      {/* Header & Search Bar */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-[#0e1736] via-[#0b1228] to-[#1a123a] p-6 sm:p-8 shadow-xl">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <PlaySquare className="h-3.5 w-3.5 text-blue-400" />
              Official YouTube Data API v3
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              YouTube Video Discovery &amp; Knowledge Integration
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">
              Search educational YouTube videos and legally expand your ChromaDB
              knowledge base by importing authorized transcripts or media files.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenStandaloneImport}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-4 py-2.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25 transition-all cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Direct Authorized Import
          </button>
        </div>

        {/* Search Input Form */}
        <form onSubmit={handleSearchSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (searchError) setSearchError('');
              }}
              placeholder="Search educational topics (e.g., Machine Learning, SQL Joins, Deep Learning)..."
              className="w-full rounded-xl border border-slate-700/80 bg-[#080d1d] py-3 pl-10 pr-10 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30"
            />
            {query && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isSearching}
              className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 disabled:opacity-50 transition-all cursor-pointer"
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Search
            </button>

            {(results.length > 0 || activeQuery) && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="rounded-xl border border-slate-700/80 bg-slate-900/70 px-4 py-3 text-sm font-medium text-slate-300 hover:text-white hover:border-slate-600 transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        {/* Suggested Topics */}
        <div className="mt-4 flex flex-wrap gap-2">
          {TOPIC_SUGGESTIONS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setQuery(topic);
                runSearch(topic);
              }}
              className="rounded-full border border-slate-700/80 bg-slate-900/60 px-3 py-1 text-xs font-medium text-slate-300 hover:border-indigo-400/50 hover:bg-indigo-500/15 hover:text-indigo-200 transition-colors cursor-pointer"
            >
              {topic}
            </button>
          ))}
        </div>
      </section>

      {/* Configuration Notice if YOUTUBE_API_KEY is missing */}
      {youtubeConfigured === false && (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <p className="font-semibold text-amber-200">
                YouTube API Key Required for Live Search
              </p>
              <p className="mt-1 leading-relaxed text-amber-100/90">
                Add <code className="rounded bg-slate-900/80 px-1.5 py-0.5 text-amber-200">YOUTUBE_API_KEY</code> to
                your root <code className="rounded bg-slate-900/80 px-1.5 py-0.5 text-amber-200">.env</code> file
                and restart FastAPI to enable YouTube Data API v3 search. You can still
                use <strong>Direct Authorized Import</strong> right now to upload and
                index your own transcripts or videos.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Search Error */}
      {searchError && (
        <section
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{searchError}</span>
        </section>
      )}

      {/* Search Loading State */}
      {isSearching && (
        <section className="glass-card flex flex-col items-center justify-center rounded-2xl p-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          <p className="mt-3 text-sm font-medium text-indigo-200">
            Searching YouTube Data API v3 for &ldquo;{query}&rdquo;...
          </p>
        </section>
      )}

      {/* Empty Results Notice */}
      {!isSearching && activeQuery && !searchError && results.length === 0 && (
        <section className="glass-card rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-slate-300">
            No YouTube videos found for &ldquo;{activeQuery}&rdquo;. Try a different keyword.
          </p>
        </section>
      )}

      {/* Search Results Grid */}
      {!isSearching && results.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">
              Results for &ldquo;{activeQuery}&rdquo;
            </h2>
            <p className="text-xs text-slate-400">
              Showing {results.length} of ~{totalResults.toLocaleString()} results
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((video) => (
              <article
                key={video.video_id}
                className="glass-card glass-card-hover flex flex-col overflow-hidden rounded-2xl"
              >
                <div className="relative aspect-video bg-slate-900 overflow-hidden">
                  {video.thumbnail_url ? (
                    <img
                      src={video.thumbnail_url}
                      alt={video.title}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-600">
                      <Film className="h-8 w-8" />
                    </div>
                  )}

                  {video.duration && (
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-950/85 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                      <Clock className="h-3 w-3 text-indigo-300" />
                      {video.duration}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <h3 className="line-clamp-2 text-sm font-semibold text-white leading-snug">
                    {video.title}
                  </h3>

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-indigo-300">
                    <span className="truncate font-medium">{video.channel_name}</span>
                    {video.published_at && (
                      <span className="text-slate-500">
                        · {formatPublishedDate(video.published_at)}
                      </span>
                    )}
                  </div>

                  <p className="mt-2.5 line-clamp-3 flex-1 text-xs leading-relaxed text-slate-400">
                    {video.description || 'No description provided.'}
                  </p>

                  <div className="mt-4 flex gap-2 border-t border-slate-800/80 pt-3">
                    <a
                      href={video.youtube_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Watch on YouTube
                    </a>
                    <button
                      type="button"
                      onClick={() => handleSelectVideo(video)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-violet-500 transition-all cursor-pointer"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      Select Video
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {nextPageToken && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => runSearch(activeQuery, nextPageToken)}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-6 py-2.5 text-sm font-medium text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isLoadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                Load More Videos
              </button>
            </div>
          )}
        </section>
      )}

      {/* Recent Import History */}
      <section className="glass-card rounded-2xl p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-white">
              Imported Knowledge History
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            {importHistory.length} imported item{importHistory.length === 1 ? '' : 's'}
          </span>
        </div>

        {importHistory.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">
            No additional transcripts or videos have been imported yet. Select a
            video above or click <strong>Direct Authorized Import</strong> to add
            new knowledge to ChromaDB.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {importHistory.map((item) => (
              <div
                key={item.job_id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-900/65 p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">
                    {item.video_title || item.source_file}
                  </p>
                  <p className="mt-0.5 break-all text-[11px] text-indigo-300">
                    {item.source_file}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {item.newly_indexed_chunks} chunk(s) · {item.source_type}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300 border border-emerald-500/25">
                  Indexed
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Video Selection & Authorized Import Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-indigo-500/30 bg-[#090f20] p-6 shadow-2xl">
            <button
              type="button"
              onClick={handleCloseModal}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 className="pr-8 text-lg font-bold text-white">
              {selectedVideo ? 'Import Knowledge for Selected Video' : 'Direct Authorized Knowledge Import'}
            </h2>

            {/* Selected Video Summary */}
            {selectedVideo && (
              <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row">
                {selectedVideo.thumbnail_url && (
                  <img
                    src={selectedVideo.thumbnail_url}
                    alt={selectedVideo.title}
                    className="h-24 w-40 shrink-0 rounded-xl object-cover"
                  />
                )}
                <div className="min-w-0 space-y-1.5">
                  <p className="text-sm font-semibold text-white">
                    {selectedVideo.title}
                  </p>
                  <p className="text-xs text-indigo-300">
                    {selectedVideo.channel_name}
                    {selectedVideo.duration ? ` · ${selectedVideo.duration}` : ''}
                  </p>
                  <a
                    href={selectedVideo.youtube_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Watch Official Video on YouTube
                  </a>
                </div>
              </div>
            )}

            {/* Legal & Technical Notice */}
            <div className="mt-4 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-4 py-3 text-xs leading-relaxed text-indigo-100">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                <p>
                  YouTube Data API search does not permit downloading video or audio
                  streams. Use an authorized transcript (<code>.txt</code> /{' '}
                  <code>.srt</code>), paste authorized transcript text, or upload a
                  video/audio file you own or are permitted to process.
                </p>
              </div>
            </div>

            {/* Import Mode Tabs */}
            <div className="mt-5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setImportTab('transcript_file');
                  setImportError('');
                }}
                className={`rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  importTab === 'transcript_file'
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white'
                }`}
              >
                Transcript (.txt/.srt)
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportTab('media');
                  setImportError('');
                }}
                className={`rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  importTab === 'media'
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white'
                }`}
              >
                Video / Audio File
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportTab('transcript_text');
                  setImportError('');
                }}
                className={`rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  importTab === 'transcript_text'
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white'
                }`}
              >
                Paste Transcript
              </button>
            </div>

            <form onSubmit={handleStartImport} className="mt-4 space-y-4">
              {!selectedVideo && (
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Source Title (optional)
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g., Deep Learning Lecture Notes"
                    className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              {importTab === 'transcript_file' && (
                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-4">
                  <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
                    <FileText className="h-6 w-6 text-indigo-400" />
                    <span className="text-xs font-medium text-slate-200">
                      {selectedFile
                        ? selectedFile.name
                        : 'Choose an authorized .txt or .srt transcript file (max 5 MB)'}
                    </span>
                    <input
                      type="file"
                      accept=".txt,.srt"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {importTab === 'media' && (
                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-4">
                  <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
                    <Film className="h-6 w-6 text-indigo-400" />
                    <span className="text-xs font-medium text-slate-200">
                      {selectedFile
                        ? selectedFile.name
                        : 'Choose an authorized video (.mp4, .webm, .mkv, .mov) or audio (.mp3, .wav, .m4a) file (max 100 MB)'}
                    </span>
                    <input
                      type="file"
                      accept=".mp4,.webm,.mkv,.mov,.mp3,.wav,.m4a"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {importTab === 'transcript_text' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Authorized Transcript Text
                  </label>
                  <textarea
                    rows={5}
                    value={pastedTranscript}
                    onChange={(e) => setPastedTranscript(e.target.value)}
                    placeholder="Paste the authorized transcript text here..."
                    className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={authorizedConfirmed}
                  onChange={(e) => setAuthorizedConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-slate-900 text-indigo-500"
                />
                <span>
                  I confirm that I own or have permission to process and index this
                  content into my LearnSphere AI knowledge base.
                </span>
              </label>

              {importError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{importError}</span>
                </div>
              )}

              {!activeJob && (
                <button
                  type="submit"
                  disabled={isStartingImport}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isStartingImport ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Start Knowledge Import
                </button>
              )}
            </form>

            {/* 7-Step Progress Tracker */}
            {activeJob && (
              <div className="mt-5 space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                    Import Progress
                  </p>
                  <span className="text-xs font-medium text-slate-300 capitalize">
                    {activeJob.status}
                  </span>
                </div>

                <div className="space-y-2">
                  {activeJob.steps.map((step, index) => (
                    <div
                      key={step.key}
                      className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#080d1d] px-3 py-2 text-xs"
                    >
                      <span className="text-slate-200">
                        {index + 1}. {step.label}
                      </span>
                      <StepStatusBadge status={step.status} />
                    </div>
                  ))}
                </div>

                {activeJob.status === 'failed' && activeJob.error && (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    {activeJob.error}
                  </div>
                )}

                {activeJob.status === 'completed' && (
                  <div className="space-y-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-100">
                    <p className="font-semibold text-emerald-200">
                      Import confirmed by ChromaDB!
                    </p>
                    <p>
                      Saved as <code className="text-emerald-200">{activeJob.source_file}</code>{' '}
                      with <strong>{activeJob.newly_indexed_chunks}</strong> newly
                      indexed chunk(s) (total ChromaDB records:{' '}
                      <strong>{activeJob.total_indexed_records}</strong>).
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const titleHint =
                          selectedVideo?.title || customTitle || activeJob.source_file;
                        handleCloseModal();
                        if (onOpenChatWithPrompt) {
                          onOpenChatWithPrompt(
                            `Explain the key concepts from ${titleHint} based on the newly added transcript.`
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Ask AI About Imported Content
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
