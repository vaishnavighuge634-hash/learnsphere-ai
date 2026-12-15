export const STARTER_QUESTIONS = [
  'What is inheritance in Python?',
  'What are the main SQL commands?',
  'Explain Python variables.',
  'What is the difference between supervised and unsupervised learning?',
];

export const PROJECT_INFO = {
  overview:
    'LearnSphere AI is an end-to-end Retrieval-Augmented Generation (RAG) web application that turns educational course videos into a searchable, conversational knowledge base with grounded answers and verifiable transcript citations.',
  problemStatement:
    'Learners watching multi-video courses struggle to locate specific explanations quickly—scrubbing through timelines wastes time, while general-purpose AI chatbots often give generic or hallucinated answers unrelated to the actual course material.',
  objectives: [
    'Automatically extract audio and transcribe educational MP4 videos into clean text.',
    'Split transcripts into overlapping semantic chunks with unique IDs and source metadata.',
    'Index embeddings locally in ChromaDB for fast, private semantic similarity search.',
    'Generate concise, beginner-friendly answers grounded strictly in retrieved course transcripts.',
    'Provide a sleek React + FastAPI SaaS interface with source transcript attribution.',
  ],
};

export const ARCHITECTURE_FLOW = [
  { label: 'Educational Videos', subtitle: '17 MP4 source lessons' },
  { label: 'FFmpeg Audio Conversion', subtitle: 'MP3 extraction (process_video.py)' },
  { label: 'Whisper Transcription', subtitle: 'Speech-to-text (transcribe_audio.py)' },
  { label: 'Text Chunking', subtitle: 'JSON chunks with metadata (chunk_text.py)' },
  { label: 'Sentence Transformer Embeddings', subtitle: 'all-MiniLM-L6-v2 (384-d vectors)' },
  { label: 'ChromaDB Vector Database', subtitle: 'Persistent rag_chunks collection' },
  { label: 'Semantic Retrieval', subtitle: 'Top-k similarity search (retriever.py)' },
  { label: 'Gemini LLM', subtitle: 'Grounded synthesis (rag_pipeline.py)' },
  { label: 'Final Answer with Sources', subtitle: 'Rendered in React with source cards' },
];

export const RAG_STAGES = [
  {
    stage: 1,
    title: 'Video Collection',
    detail: 'Curated 17 educational MP4 videos covering Python, SQL, and Machine Learning fundamentals.',
    artifact: 'videos/ (17 MP4 files)',
  },
  {
    stage: 2,
    title: 'Audio Extraction (FFmpeg)',
    detail: 'Converted every video into lightweight MP3 audio tracks via process_video.py.',
    artifact: 'audios/ (17 MP3 files)',
  },
  {
    stage: 3,
    title: 'Speech Transcription (Whisper)',
    detail: 'Transcribed spoken explanations into clean text files using OpenAI Whisper base model.',
    artifact: 'transcripts/ (17 TXT files)',
  },
  {
    stage: 4,
    title: 'Text Chunking',
    detail: 'Split transcripts into overlapping passages with unique chunk IDs and source metadata.',
    artifact: 'chunks/ (17 JSON files)',
  },
  {
    stage: 5,
    title: 'Embeddings & Vector Indexing',
    detail: 'Encoded chunks into 384-dimensional vectors with all-MiniLM-L6-v2 and stored in ChromaDB.',
    artifact: 'vector_db/ (17 indexed records)',
  },
  {
    stage: 6,
    title: 'Semantic Retriever',
    detail: 'Built retrieve_relevant_chunks() in retriever.py to rank top matching video passages.',
    artifact: 'retriever.py',
  },
  {
    stage: 7,
    title: 'Grounded LLM Generation',
    detail: 'Connected retrieved context to Gemini 3.5 Flash Lite for grounded, source-cited answers.',
    artifact: 'rag_pipeline.py',
  },
];

export const TECH_STACK = [
  { name: 'React + Vite', role: 'Modular SaaS UI components and lightning-fast bundler' },
  { name: 'Tailwind CSS', role: 'Dark-navy theme tokens, glassmorphism, and responsive grids' },
  { name: 'FastAPI (Python)', role: 'REST API connecting the React UI to the Python RAG engine' },
  { name: 'ChromaDB', role: 'Persistent local vector store indexing 17 transcript chunks' },
  { name: 'all-MiniLM-L6-v2', role: 'Sentence Transformers model creating 384-d embeddings' },
  { name: 'Gemini 3.5 Flash Lite', role: 'Grounded LLM synthesis constrained to retrieved context' },
  { name: 'OpenAI Whisper', role: 'Local speech-to-text transcription from MP3 tracks' },
  { name: 'FFmpeg', role: 'High-quality MP3 audio extraction from MP4 videos' },
];
