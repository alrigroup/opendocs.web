/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { useState } from 'react';
import {
  LEGAL_DOCS,
  LEGAL_HASH,
  LEGAL_UI_COPY,
  LEGAL_UPDATED_AT,
  LEGAL_VERSION,
  type LegalDocKey,
} from './legalData';

interface LegalViewProps {
  docKey: LegalDocKey;
  onNavigate: (path: string) => void;
}

export function LegalView({ docKey, onNavigate }: LegalViewProps) {
  const safeKey: LegalDocKey = LEGAL_DOCS[docKey] ? docKey : 'privacy';
  const ui = LEGAL_UI_COPY;
  const doc = LEGAL_DOCS[safeKey];

  const [openId, setOpenId] = useState<string | null>(doc.sections[0]?.id ?? null);

  const handleTab = (nextKey: LegalDocKey): void => {
    const nextDoc = LEGAL_DOCS[nextKey];
    setOpenId(nextDoc.sections[0]?.id ?? null);
    onNavigate(`/legal/${nextKey}`);
  };

  return (
    <section className="alri-legal-page" aria-label={doc.title}>
      <div className="alri-legal-topbar">
        <button
          type="button"
          className="alri-legal-back"
          onClick={() => onNavigate('/')}
        >
          ← {ui.back}
        </button>

        <nav className="alri-legal-tabs" aria-label="Legal documents">
          {(['terms', 'privacy', 'cookies'] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={`alri-legal-tab ${safeKey === key ? 'active' : ''}`}
              onClick={() => handleTab(key)}
            >
              {ui.tabs[key]}
            </button>
          ))}
        </nav>
      </div>

      <div className="alri-legal-eyebrow">{doc.eyebrow}</div>
      <h1 className="alri-legal-title">{doc.title}</h1>
      <p className="alri-legal-subtitle">{doc.subtitle}</p>

      <div className="alri-legal-meta">
        <span className="alri-legal-pill draft">{ui.draftBadge}</span>
        <span className="alri-legal-pill">
          {ui.versionLabel}: {LEGAL_VERSION}
        </span>
        <span className="alri-legal-pill">
          {ui.updatedLabel}: {LEGAL_UPDATED_AT}
        </span>
        <span className="alri-legal-pill">{LEGAL_HASH}</span>
      </div>

      <div className="alri-legal-accordion" role="region" aria-label={doc.title}>
        {doc.sections.map((sec) => {
          const isOpen = openId === sec.id;
          return (
            <div key={sec.id} className="alri-legal-item">
              <button
                type="button"
                className="alri-legal-trigger"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : sec.id)}
              >
                <span className="alri-legal-trigger-left">
                  <span className="alri-legal-num">{sec.num}.</span>
                  <span className="alri-legal-sec-title">{sec.title}</span>
                </span>
                <span className="alri-legal-icon" aria-hidden="true">
                  {isOpen ? '−' : '+'}
                </span>
              </button>

              {isOpen && (
                <div className="alri-legal-panel">
                  {sec.paragraphs?.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                  {sec.bullets && (
                    <ul>
                      {sec.bullets.map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
