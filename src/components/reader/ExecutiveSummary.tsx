/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import type { ArodDocument } from '../../types/arod';

interface ExecutiveSummaryProps {
  document: ArodDocument;
}

export function ExecutiveSummary({ document }: ExecutiveSummaryProps) {
  return (
    <section aria-labelledby="executive-summary" className="space-y-3">
      <h2 id="executive-summary" className="font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-500">
        Executive Summary
      </h2>
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3.5">
        <p className="text-[15px] leading-relaxed text-zinc-300">{document.executive_summary}</p>
        {document.metadata.tags.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {document.metadata.tags.map((tag) => (
              <li
                key={tag}
                className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500"
              >
                {tag}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
