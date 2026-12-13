/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { useEffect, useState } from 'react';
import {
  DEFAULT_CATEGORIES,
  getConsent,
  saveConsent,
  type ConsentCategories,
} from './consent';
import { LEGAL_UI_COPY } from './legalData';

interface CookiePillProps {
  forceOpenSignal: number;
}

export function CookiePill({ forceOpenSignal }: CookiePillProps) {
  const copy = LEGAL_UI_COPY.pill;

  const [visible, setVisible] = useState<boolean>(() => !getConsent());
  const [expanded, setExpanded] = useState<boolean>(false);
  const [choices, setChoices] = useState<ConsentCategories>(
    () => getConsent()?.categories ?? DEFAULT_CATEGORIES,
  );

  useEffect(() => {
    if (!forceOpenSignal) return;
    setChoices(getConsent()?.categories ?? DEFAULT_CATEGORIES);
    setVisible(true);
    setExpanded(true);
  }, [forceOpenSignal]);

  if (!visible) return null;

  const handleAcceptAll = (): void => {
    const saved = saveConsent({ essential: true, analytics: true, marketing: true });
    setChoices(saved.categories);
    setExpanded(false);
    setVisible(false);
  };

  const handleDeclineAll = (): void => {
    const saved = saveConsent({ essential: true, analytics: false, marketing: false });
    setChoices(saved.categories);
    setExpanded(false);
    setVisible(false);
  };

  const handleSave = (): void => {
    saveConsent(choices);
    setExpanded(false);
    setVisible(false);
  };

  return (
    <aside className="alri-cookie-dock print:hidden" aria-label={copy.title}>
      {expanded && (
        <div className="alri-cookie-popover" role="dialog" aria-label={copy.title}>
          <div className="alri-cookie-pop-head">
            <span className="alri-cookie-pop-title">{copy.title}</span>
            <button
              type="button"
              className="alri-cookie-close"
              aria-label={copy.closeLabel}
              onClick={() => setExpanded(false)}
            >
              ×
            </button>
          </div>

          <div className="alri-cookie-row">
            <div>
              <div className="alri-cookie-row-title">{copy.essentialTitle}</div>
              <div className="alri-cookie-row-desc">{copy.essentialDesc}</div>
            </div>
            <span className="alri-cookie-badge-fixed">{copy.alwaysOn}</span>
          </div>

          <div className="alri-cookie-row">
            <div>
              <div className="alri-cookie-row-title">{copy.analyticsTitle}</div>
              <div className="alri-cookie-row-desc">{copy.analyticsDesc}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={choices.analytics}
              className={`alri-cookie-toggle ${choices.analytics ? 'on' : ''}`}
              onClick={() => setChoices((c) => ({ ...c, analytics: !c.analytics }))}
            >
              {choices.analytics ? copy.on : copy.off}
            </button>
          </div>

          <div className="alri-cookie-row">
            <div>
              <div className="alri-cookie-row-title">{copy.marketingTitle}</div>
              <div className="alri-cookie-row-desc">{copy.marketingDesc}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={choices.marketing}
              className={`alri-cookie-toggle ${choices.marketing ? 'on' : ''}`}
              onClick={() => setChoices((c) => ({ ...c, marketing: !c.marketing }))}
            >
              {choices.marketing ? copy.on : copy.off}
            </button>
          </div>

          <button type="button" className="alri-cookie-save" onClick={handleSave}>
            {copy.save}
          </button>
        </div>
      )}

      <div className="alri-cookie-pill">
        <span className="alri-cookie-dot" aria-hidden="true" />
        <span className="alri-cookie-pill-text">{copy.label}</span>
        <button type="button" className="alri-cookie-btn" onClick={handleDeclineAll}>
          {copy.decline}
        </button>
        <button type="button" className="alri-cookie-btn" onClick={handleAcceptAll}>
          {copy.accept}
        </button>
        <button
          type="button"
          className="alri-cookie-expand"
          aria-expanded={expanded}
          aria-label={copy.expandLabel}
          title={copy.expandLabel}
          onClick={() => setExpanded((e) => !e)}
        >
          {expanded ? '⌄' : '⌃'}
        </button>
      </div>
    </aside>
  );
}
