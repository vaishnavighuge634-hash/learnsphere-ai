import { useState } from 'react';
import { FileText, ChevronDown, ChevronUp } from 'lucide-react';

export default function SourceCard({ filename, rank }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 transition-all hover:border-indigo-500/40 hover:bg-slate-900/90">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-start justify-between gap-2.5 px-3 py-2.5 text-left cursor-pointer"
        aria-expanded={expanded}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/10 text-indigo-300">
            <FileText className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Transcript #{rank}
            </p>
            <p className="mt-0.5 break-all text-xs font-medium text-indigo-200 leading-snug">
              {filename}
            </p>
          </div>
        </div>

        <span className="mt-1 shrink-0 text-slate-500">
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-slate-800/80 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
          Retrieved from ChromaDB (<code className="text-slate-300">rag_chunks</code>) as
          citation #{rank} for this response.
        </div>
      )}
    </div>
  );
}
