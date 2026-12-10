/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { repositoryHref } from '../../hooks/useHashRoute';
import { stripHeadingNumber } from '../../utils/arod';
import type { ArodDocument } from '../../types/arod';

interface TableOfContentsProps {
  divisionId: string;
  repositoryName: string;
  document: ArodDocument;
}

export function TableOfContents({ divisionId, repositoryName, document }: TableOfContentsProps) {
  const href = (anchor: string): string => repositoryHref(divisionId, repositoryName, anchor);

  return (
    <section aria-labelledby="toc" className="rounded-2xl border border-line bg-surface px-4 py-3.5 print:hidden lg:hidden">
      <h2 id="toc" className="mb-3 font-mono text-[11px] uppercase tracking-[0.22em] text-faint">
        Table of Contents
      </h2>
      <ol className="space-y-2">
        {document.chapters.map((chapter) => (
          <li key={chapter.id}>
            <a
              href={href(`chapter-${chapter.id}`)}
              className="text-sm font-medium text-strong transition-colors hover:text-body"
            >
              {chapter.order}. {chapter.title}
            </a>
            <ul className="mt-1 space-y-0.5 border-l border-line pl-3">
              {chapter.sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={href(`section-${section.id}`)}
                    className="block text-[13px] text-faint transition-colors hover:text-body"
                  >
                    {chapter.order}.{section.order} {stripHeadingNumber(section.title)}
                  </a>
                </li>
              ))}
            </ul>
          </li>
        ))}
        <li className="border-t border-line pt-2">
          <a
            href={href('credits')}
            className="text-[13px] text-faint transition-colors hover:text-body"
          >
            Ownership and credits
          </a>
        </li>
      </ol>
    </section>
  );
}
