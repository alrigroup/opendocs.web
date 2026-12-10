/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { useEffect, useState } from 'react';
import { CapsuleNavbar } from './components/layout/CapsuleNavbar';
import { DivisionSidebar } from './components/layout/DivisionSidebar';
import { Footer } from './components/layout/Footer';
import { SearchModal } from './components/modals/SearchModal';
import { DocumentPage } from './components/reader/DocumentPage';
import { HomePage } from './components/pages/HomePage';
import { useHashRoute } from './hooks/useHashRoute';
import { useOpenDocs } from './hooks/useOpenDocs';
import { useTheme } from './hooks/useTheme';
import { cn } from './utils/cn';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const route = useHashRoute();
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const divisionId = route.kind === 'repository' ? route.divisionId : null;
  const repositoryName = route.kind === 'repository' ? route.repositoryName : null;
  const anchor = route.kind === 'repository' ? route.anchor : undefined;
  const model = useOpenDocs(divisionId, repositoryName);

  const synced = model.index.status === 'ready';
  const activeDocument = model.document.status === 'verified' ? model.document.document : undefined;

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
    setSidebarOpen(false);
    if (!anchor) window.scrollTo({ top: 0, behavior: 'auto' });
  }, [divisionId, repositoryName, anchor]);

  const closeSidebar = (): void => setSidebarOpen(false);

  return (
    <div className="flex min-h-screen flex-col">
      <CapsuleNavbar
        theme={theme}
        synced={synced}
        onToggleTheme={toggleTheme}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-3 pt-6 sm:px-6">
        <aside
          className={cn(
            'fixed inset-y-16 left-0 z-30 w-72 overflow-y-auto border-r border-line bg-elevated px-3 py-4 transition-transform duration-200 lg:sticky lg:top-20 lg:z-0 lg:block lg:h-[calc(100vh-6rem)] lg:translate-x-0 lg:border-0 lg:bg-transparent lg:px-0',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full',
          )}
          aria-label="Divisions and repositories"
        >
          <p className="mb-2 px-2 font-mono text-[10px] uppercase tracking-[0.22em] text-faint">
            Documentation
          </p>
          <DivisionSidebar
            divisions={model.index.payload?.divisions ?? []}
            activeDivisionId={divisionId}
            activeRepositoryName={repositoryName}
            activeDocument={activeDocument}
            onNavigate={closeSidebar}
          />
        </aside>

        {sidebarOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={closeSidebar}
            className="fixed inset-0 z-20 bg-black/60 lg:hidden"
          />
        )}

        <main className="min-w-0 flex-1 pb-16 lg:pl-2">
          {route.kind === 'home' && (
            <HomePage
              index={model.index.payload ?? null}
              loading={model.index.status === 'loading'}
              error={model.index.status === 'error' ? model.index.detail : undefined}
              onReload={model.reloadIndex}
            />
          )}

          {route.kind === 'repository' &&
            (model.entry ? (
              <DocumentPage
                entry={model.entry}
                state={model.document}
                anchor={anchor}
                onRetry={model.retryDocument}
              />
            ) : (
              <section className="mx-auto w-full max-w-2xl space-y-3 rounded-2xl border border-line px-5 py-6">
                <h1 className="text-lg font-semibold text-strong">Repository not indexed</h1>
                <p className="text-sm text-faint">
                  {model.index.status === 'loading'
                    ? 'Loading the synchronization index…'
                    : `The repository "${repositoryName}" is not present in the current index. It may be private, archived or missing a committed manifest.`}
                </p>
                <a href="#/" className="inline-block rounded-lg border border-line-strong px-3 py-1.5 text-sm text-strong transition-colors hover:bg-surface">
                  Back to overview
                </a>
              </section>
            ))}
        </main>
      </div>

      <Footer />

      <SearchModal
        open={searchOpen}
        index={model.index.payload ?? null}
        activeDocument={activeDocument}
        onClose={() => setSearchOpen(false)}
        onNavigate={() => setSidebarOpen(false)}
      />
    </div>
  );
}
