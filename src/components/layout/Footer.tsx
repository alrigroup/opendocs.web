/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

export function Footer() {
  return (
    <footer className="border-t border-white/5 px-4 py-6">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-zinc-600">
        <p>© 2026 ALRI GROUP and its affiliates. Public documentation portal.</p>
        <p className="flex items-center gap-3">
          <span>English only · en-US</span>
          <a
            href="https://github.com/alrigroup"
            target="_blank"
            rel="noreferrer noopener"
            className="transition-colors hover:text-zinc-300"
          >
            github.com/alrigroup
          </a>
        </p>
      </div>
    </footer>
  );
}
