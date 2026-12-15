import {
  Layers,
  CheckCircle2,
  ArrowDown,
  Cpu,
  GitBranch,
  Target,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  ARCHITECTURE_FLOW,
  PROJECT_INFO,
  RAG_STAGES,
  TECH_STACK,
} from '../data/projectInfo';

export default function AboutView() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6 lg:p-10 animate-fade-in">
      {/* Project Overview */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-[#0e1736] via-[#0b1228] to-[#1a123a] p-6 sm:p-8 shadow-xl">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
          <Layers className="h-4 w-4 text-blue-400" />
          <span>Project Overview</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          About LearnSphere AI – Video Knowledge Assistant
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
          {PROJECT_INFO.overview}
        </p>
      </section>

      {/* Problem Statement & Objectives */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/25">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h2 className="text-lg font-semibold text-white">
              Problem Statement
            </h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            {PROJECT_INFO.problemStatement}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 border border-blue-500/25">
              <Target className="h-4 w-4" />
            </div>
            <h2 className="text-lg font-semibold text-white">
              Project Objectives
            </h2>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-slate-300">
            {PROJECT_INFO.objectives.map((objective) => (
              <li key={objective} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                <span className="leading-relaxed">{objective}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* What is RAG? */}
      <section className="glass-card rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2 text-indigo-300">
          <Sparkles className="h-4 w-4" />
          <h2 className="text-lg font-semibold text-white">
            What is Retrieval-Augmented Generation (RAG)?
          </h2>
        </div>
        <p className="mt-3 max-w-4xl text-sm leading-relaxed text-slate-300">
          <strong>Retrieval-Augmented Generation (RAG)</strong> pairs semantic
          vector search with a Large Language Model. Rather than relying only on
          general pre-trained weights, the system converts your question into an
          embedding, retrieves the closest matching passages from your own indexed
          video transcripts inside ChromaDB, and feeds those excerpts to Gemini
          3.5 Flash Lite so every answer stays grounded in your actual course
          content with clear source attribution.
        </p>
      </section>

      {/* Architecture Flow Diagram + 7-Stage RAG Breakdown */}
      <section className="grid gap-6 lg:grid-cols-[0.95fr_1.25fr] lg:items-start">
        {/* Vertical Architecture Flow Diagram */}
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-indigo-400" />
            <h2 className="text-lg font-semibold text-white">
              Architecture Flow Diagram
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Complete end-to-end data pipeline from video files to cited answers.
          </p>

          <div className="mt-5 flex flex-col items-center">
            {ARCHITECTURE_FLOW.map((step, index) => (
              <div key={step.label} className="flex w-full flex-col items-center">
                <div className="w-full rounded-xl border border-indigo-500/30 bg-gradient-to-r from-[#0e1733] to-[#13183b] px-4 py-2.5 text-center shadow-sm">
                  <p className="text-xs font-semibold text-white sm:text-sm">
                    {step.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {step.subtitle}
                  </p>
                </div>

                {index < ARCHITECTURE_FLOW.length - 1 && (
                  <div className="my-1 flex h-6 items-center justify-center text-indigo-400">
                    <ArrowDown className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Seven-Stage RAG Architecture */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-indigo-400" />
            <h2 className="text-lg font-semibold text-white">
              Seven-Stage RAG Architecture
            </h2>
          </div>

          <div className="space-y-3">
            {RAG_STAGES.map((item) => (
              <div
                key={item.stage}
                className="glass-card glass-card-hover flex gap-4 rounded-2xl p-4 sm:p-5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/20 to-violet-500/25 text-sm font-bold text-indigo-300 border border-indigo-500/35">
                  {item.stage}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {item.title}
                    </h3>
                    <span className="rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[11px] text-indigo-200">
                      {item.artifact}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Technologies Used */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-indigo-400" />
          <h2 className="text-lg font-semibold text-white">Technologies Used</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TECH_STACK.map((tech) => (
            <div
              key={tech.name}
              className="glass-card glass-card-hover rounded-2xl p-5"
            >
              <h3 className="text-sm font-semibold text-indigo-300">
                {tech.name}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                {tech.role}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
