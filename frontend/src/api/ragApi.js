const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '');

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

const CHAT_TIMEOUT_MS = 100000;
const STATS_TIMEOUT_MS = 10000;
const SEARCH_TIMEOUT_MS = 20000;
const UPLOAD_TIMEOUT_MS = 120000;

const FRIENDLY_UNAVAILABLE_MSG =
  'The AI service is temporarily unavailable. Please try again in a moment.';

function sanitizeClientErrorMessage(rawMessage) {
  if (typeof rawMessage !== 'string') {
    return FRIENDLY_UNAVAILABLE_MSG;
  }

  const trimmed = rawMessage.trim();
  const lowered = trimmed.toLowerCase();

  if (
    !trimmed ||
    lowered.includes('<html') ||
    lowered.includes('<!doctype') ||
    lowered.includes('<body') ||
    lowered.includes('traceback') ||
    lowered.includes('aiza') ||
    /<[a-z][\s\S]*>/i.test(trimmed) ||
    trimmed.length > 260
  ) {
    return FRIENDLY_UNAVAILABLE_MSG;
  }

  return trimmed;
}

async function parseErrorDetail(response) {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string' && data.detail.trim()) {
      return sanitizeClientErrorMessage(data.detail);
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      const joined = data.detail
        .map((item) => item.msg || '')
        .filter(Boolean)
        .join('; ');
      return sanitizeClientErrorMessage(joined);
    }
  } catch {
    // Non-JSON (for example HTML 502 gateway page) falls back safely
  }

  if (response.status >= 500) {
    return FRIENDLY_UNAVAILABLE_MSG;
  }
  return `Request failed with status ${response.status}.`;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = STATS_TIMEOUT_MS) {
  if (!API_BASE_URL) {
    throw new Error(
      'Backend API URL (VITE_API_BASE_URL) is not configured for production.'
    );
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error(
        'Request timed out while waiting for the backend. Please try again.'
      );
    }
    throw new Error(
      `Backend unavailable at ${API_BASE_URL}. Ensure the FastAPI server is running.`
    );
  } finally {
    clearTimeout(timerId);
  }
}

export async function fetchRagStats() {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/stats`,
    { method: 'GET' },
    STATS_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(detail);
  }

  return response.json();
}

export async function fetchHealthStatus() {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/health`,
    { method: 'GET' },
    STATS_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(detail);
  }

  return response.json();
}

export async function askRagQuestion(question, topK = 3) {
  const cleaned = typeof question === 'string' ? question.trim() : '';
  if (!cleaned) {
    throw new Error('Question cannot be empty. Please enter a question.');
  }

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/chat`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        question: cleaned,
        top_k: topK,
      }),
    },
    CHAT_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(detail);
  }

  return response.json();
}

export async function searchYoutubeVideos(query, maxResults = 9, pageToken = null) {
  const cleaned = typeof query === 'string' ? query.trim() : '';
  if (!cleaned) {
    throw new Error('Please enter a topic to search on YouTube.');
  }

  const params = new URLSearchParams({
    q: cleaned,
    max_results: String(maxResults),
  });
  if (pageToken) {
    params.set('page_token', pageToken);
  }

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/youtube/search?${params.toString()}`,
    { method: 'GET' },
    SEARCH_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(detail);
  }

  return response.json();
}

export async function fetchYoutubeVideoDetails(videoId) {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/youtube/video/${encodeURIComponent(videoId)}`,
    { method: 'GET' },
    SEARCH_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(detail);
  }

  return response.json();
}

export async function startKnowledgeImport({
  file = null,
  transcriptText = '',
  videoId = '',
  videoTitle = '',
  channelName = '',
  sourceType = '',
  authorizedConfirmed = false,
}) {
  const formData = new FormData();
  if (file) {
    formData.append('file', file);
  }
  if (transcriptText && transcriptText.trim()) {
    formData.append('transcript_text', transcriptText.trim());
  }
  if (videoId) formData.append('video_id', videoId);
  if (videoTitle) formData.append('video_title', videoTitle);
  if (channelName) formData.append('channel_name', channelName);
  if (sourceType) formData.append('source_type', sourceType);
  formData.append('authorized_confirmed', authorizedConfirmed ? 'true' : 'false');

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/import/upload`,
    {
      method: 'POST',
      body: formData,
    },
    UPLOAD_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(detail);
  }

  return response.json();
}

export async function fetchImportStatus(jobId) {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/import/status/${encodeURIComponent(jobId)}`,
    { method: 'GET' },
    STATS_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(detail);
  }

  return response.json();
}

export async function fetchImportHistory() {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/import/history`,
    { method: 'GET' },
    STATS_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(detail);
  }

  return response.json();
}
