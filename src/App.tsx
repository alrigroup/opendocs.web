/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { useEffect, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { CapsuleNavbar } from './components/layout/CapsuleNavbar';
import { DivisionSidebar } from './components/layout/DivisionSidebar';
import { DocumentRail } from './components/layout/DocumentRail';
import { Footer } from './components/layout/Footer';
import { ExportModal } from './components/modals/ExportModal';
import { SearchModal } from './components/modals/SearchModal';
import { DocumentPage } from './components/reader/DocumentPage';
import { ReadingProgress } from './components/reader/ReadingProgress';
import { HomePage } from './components/pages/HomePage';
import { navigateTo, useHashRoute } from './hooks/useHashRoute';
import { useOpenDocs } from './hooks/useOpenDocs';
import { useTheme } from './hooks/useTheme';
import { CookiePill } from './legal/CookiePill';
import { LegalView } from './legal/LegalView';
import './legal/legal.css';
import { cn } from './utils/cn';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const route = useHashRoute();
  const [searchOpen, setSearchOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [cookieSignal, setCookieSignal] = useState(0);

  const divisionId = route.kind === 'repository' ? route.divisionId : null;
  const repositoryName = route.kind === 'repository' ? route.repositoryName : null;
  const anchor = route.kind === 'repository' ? route.anchor : undefined;
  const model = useOpenDocs(divisionId, repositoryName);

  const synced = model.index.status === 'ready';
  const activeDocument = model.document.status === 'verified' ? model.document.document : undefined;
  const inDocument = route.kind === 'repository';

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onScroll = (): void => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
    setExportOpen(false);
    if (!anchor) window.scrollTo({ top: 0, behavior: 'auto' });
  }, [divisionId, repositoryName, anchor]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previous = window.document.body.style.overflow;
    window.document.body.style.overflow = 'hidden';
    return () => {
      window.document.body.style.overflow = previous;
    };
  }, [sidebarOpen]);

  const closeSidebar = (): void => setSidebarOpen(false);
  const routeKey =
    route.kind === 'repository'
      ? `${route.divisionId}/${route.repositoryName}`
      : route.kind === 'legal'
        ? `legal/${route.docKey}`
        : 'home';

  return (
    <div className="flex min-h-screen flex-col">
      <button
        type="button"
        onClick={() => document.getElementById('main-content')?.focus()}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:border focus:border-line-strong focus:bg-elevated focus:px-4 focus:py-2 focus:text-sm focus:text-strong focus:shadow-lg print:hidden"
      >
        Skip to content
      </button>

      <div id="app-shell" className="contents" inert={searchOpen || exportOpen}>
        {inDocument && <ReadingProgress />}

      <CapsuleNavbar
        theme={theme}
        synced={synced}
        scrolled={scrolled}
        sidebarOpen={sidebarOpen}
        divisionName={model.entry?.division ?? null}
        repositoryTitle={model.entry?.title ?? repositoryName}
        onToggleTheme={toggleTheme}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-3 pt-7 print:block print:px-0 print:pt-0 sm:px-6">
        {inDocument && model.entry && (
          <DocumentRail entry={model.entry} document={activeDocument} />
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'min-w-0 flex-1 pb-16 focus:outline-none',
            inDocument ? 'mx-auto w-full max-w-4xl' : 'w-full',
          )}
        >
          <div key={routeKey} className="animate-page">
            {route.kind === 'home' && (
              <HomePage
                index={model.index.payload ?? null}
                loading={model.index.status === 'loading'}
                error={model.index.status === 'error' ? model.index.detail : undefined}
                onReload={model.reloadIndex}
              />
            )}

            {route.kind === 'legal' && (
              <LegalView docKey={route.docKey} onNavigate={navigateTo} />
            )}

            {route.kind === 'repository' &&
              (model.entry ? (
                <DocumentPage
                  entry={model.entry}
                  state={model.document}
                  anchor={anchor}
                  onRetry={model.retryDocument}
                  onExport={() => setExportOpen(true)}
                />
              ) : (
                <section className="mx-auto w-full max-w-2xl animate-page space-y-3 rounded-2xl border border-line bg-surface px-6 py-8">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-faint">
                    Not found
                  </p>
                  <h1 className="text-2xl font-semibold text-strong">Repository not indexed</h1>
                  <p className="text-sm leading-relaxed text-faint">
                    {model.index.status === 'loading'
                      ? 'Loading the documentation index…'
                      : `The repository "${repositoryName}" is not present in the current index. It may be private, archived or missing a committed manifest.`}
                  </p>
                  <a
                    href="#/"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong px-3.5 py-2 text-sm text-strong transition-all duration-200 hover:bg-surface active:scale-[0.98]"
                  >
                    Back to overview
                  </a>
                </section>
              ))}
          </div>
        </main>
      </div>

      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={closeSidebar}
          className="fixed inset-x-0 bottom-0 top-[4.75rem] z-20 animate-fade bg-black/50 backdrop-blur-[2px] print:hidden lg:hidden"
        />
      )}

      <aside
        id="mobile-documentation-nav"
        aria-label="Divisions and repositories"
        aria-hidden={!sidebarOpen}
        inert={!sidebarOpen}
        className={cn(
          'fixed bottom-0 left-0 top-[4.75rem] z-30 flex w-[min(21rem,90vw)] flex-col border-r border-line bg-elevated/95 shadow-2xl backdrop-blur-xl transition-transform duration-300 ease-out print:hidden lg:hidden',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-faint">
            Browse documentation
          </p>
          <button
            type="button"
            onClick={closeSidebar}
            aria-label="Close navigation"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface hover:text-strong"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          {inDocument && (
            <a
              href="#/"
              onClick={closeSidebar}
              className="group mb-3 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-faint transition-colors hover:bg-surface hover:text-strong"
            >
              <ArrowLeft size={13} className="transition-transform duration-300 group-hover:-translate-x-1" />
              All projects
            </a>
          )}
          <DivisionSidebar
            divisions={model.index.payload?.divisions ?? []}
            activeDivisionId={divisionId}
            activeRepositoryName={repositoryName}
            activeDocument={activeDocument}
            onNavigate={closeSidebar}
          />
        </div>
      </aside>

        <Footer
          theme={theme}
          onNavigate={navigateTo}
          onManageCookies={() => setCookieSignal((n) => n + 1)}
        />
      </div>

      {model.entry && activeDocument && model.document.status === 'verified' && model.document.sha256 && (
        <ExportModal
          open={exportOpen}
          entry={model.entry}
          document={activeDocument}
          sha256={model.document.sha256}
          raw={model.document.raw}
          onClose={() => setExportOpen(false)}
        />
      )}

      <SearchModal
        open={searchOpen}
        index={model.index.payload ?? null}
        activeDocument={activeDocument}
        activeEntry={model.entry ?? undefined}
        onClose={() => setSearchOpen(false)}
        onNavigate={() => setSidebarOpen(false)}
      />

      <CookiePill forceOpenSignal={cookieSignal} />
    </div>
  );
}
