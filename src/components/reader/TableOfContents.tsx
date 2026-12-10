/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import type { ArodDocument } from '../../types/arod';

interface TableOfContentsProps {
  document: ArodDocument;
}

export function TableOfContents({ document }: TableOfContentsProps) {
  return (
    <section aria-labelledby="toc" className="rounded-2xl border border-white/10 px-4 py-3.5">
      <h2 id="toc" className="mb-3 font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-500">
        Table of Contents
      </h2>
      <ol className="space-y-2">
        {document.chapters.map((chapter) => (
          <li key={chapter.id}>
            <a
              href={`#chapter-${chapter.id}`}
              className="text-sm font-medium text-zinc-200 transition-colors hover:text-white"
            >
              {chapter.order}. {chapter.title}
            </a>
            <ul className="mt-1 space-y-0.5 border-l border-white/5 pl-3">
              {chapter.sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#section-${section.id}`}
                    className="block text-[13px] text-zinc-500 transition-colors hover:text-zinc-300"
                  >
                    {chapter.order}.{section.order} {section.title}
                  </a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
