/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

export type LegalDocKey = 'terms' | 'privacy' | 'cookies';

export interface LegalSection {
  id: string;
  num: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDoc {
  eyebrow: string;
  title: string;
  subtitle: string;
  sections: LegalSection[];
}

export const LEGAL_VERSION = '2026.12.12-draft';
export const LEGAL_UPDATED_AT = '2026-12-12';
export const LEGAL_HASH = 'sha256:9f4c2b8e1a7d';

export const LEGAL_UI_COPY = {
  back: 'Back to docs',
  draftBadge: 'BASE TEMPLATE • PENDING LEGAL REVIEW',
  versionLabel: 'Version',
  updatedLabel: 'Updated',
  tabs: {
    terms: 'Terms of Use',
    privacy: 'Privacy Policy',
    cookies: 'Cookie Policy',
  } satisfies Record<LegalDocKey, string>,
  footer: {
    terms: 'Terms',
    privacy: 'Privacy',
    cookies: 'Cookies',
    manage: 'Manage cookies',
  },
  pill: {
    label: 'Cookies & Privacy',
    decline: 'Decline',
    accept: 'Accept',
    expandLabel: 'Cookie preferences',
    title: 'Cookie Settings',
    closeLabel: 'Close cookie settings',
    essentialTitle: 'Essential',
    essentialDesc: 'Required for edge security, theme preference, and saving your choice.',
    alwaysOn: 'Always On',
    analyticsTitle: 'Analytics',
    analyticsDesc: 'Disabled by default. Helps measure aggregate readership only after opt-in.',
    marketingTitle: 'Marketing',
    marketingDesc: 'Disabled by default. Not used on OpenDocs unless explicitly enabled.',
    off: 'Off',
    on: 'On',
    save: 'Save choices',
  },
};

export const LEGAL_DOCS: Record<LegalDocKey, LegalDoc> = {
  terms: {
    eyebrow: 'LEGAL / TERMS OF USE',
    title: 'Terms of Use',
    subtitle: 'ALRI GROUP OpenDocs Technical Documentation Portal (opendocs.alrigroup.com)',
    sections: [
      {
        id: 'scope',
        num: '01',
        title: 'Acceptance & Scope',
        paragraphs: [
          'By accessing opendocs.alrigroup.com, you agree to these Terms of Use governing the public technical documentation portal of ALRI GROUP.',
          'OpenDocs operates without user accounts and publishes technical manuals, specifications, and repository documentation from ALRI GROUP divisions.',
        ],
      },
      {
        id: 'use',
        num: '02',
        title: 'Permitted Use & Security',
        paragraphs: [
          'You may read, search locally, and export published documentation in accordance with the applicable repository license.',
        ],
        bullets: [
          'Do not attempt to bypass edge rate limits, integrity verification, or security controls.',
          'Do not perform abusive automated scraping that degrades portal availability.',
        ],
      },
      {
        id: 'ip',
        num: '03',
        title: 'Licensing & Intellectual Property',
        paragraphs: [
          'The OpenDocs portal software is governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).',
          'Individual documented repositories retain their respective open-source or proprietary licenses as stated in each document.',
        ],
      },
      {
        id: 'liability',
        num: '04',
        title: 'Availability & Contact',
        paragraphs: [
          'Documentation is provided "as is" for technical reference. For legal or data protection inquiries, contact privacy@alrigroup.com.',
        ],
      },
    ],
  },
  privacy: {
    eyebrow: 'LEGAL / PRIVACY POLICY',
    title: 'Privacy Policy',
    subtitle: 'Minimal data processing on opendocs.alrigroup.com',
    sections: [
      {
        id: 'controller',
        num: '01',
        title: 'Data Controller & DPO Contact',
        paragraphs: [
          'ALRI GROUP acts as Data Controller for minimal technical data processed on opendocs.alrigroup.com under LGPD (Brazil Law 13.709/2018) and GDPR where applicable.',
          'Privacy & DPO contact channel: privacy@alrigroup.com (placeholder pending final legal review).',
        ],
      },
      {
        id: 'data',
        num: '02',
        title: 'Data Collected (No Accounts)',
        paragraphs: [
          'OpenDocs does not offer user accounts, logins, or behavioral profiling. Processing is limited to:',
        ],
        bullets: [
          'Technical edge & request logs (IP address, user-agent, trace ID) for DDoS mitigation, caching, and availability.',
          'Local browser preferences (dark/light theme and cookie consent choice stored in localStorage).',
          'Client-side local search: search queries are evaluated locally in your browser against the downloaded documentation index and are not transmitted as personal search profiles.',
        ],
      },
      {
        id: 'basis',
        num: '03',
        title: 'Legal Basis & Retention',
        paragraphs: [
          'Technical edge security logs rely on legitimate interest (LGPD Art. 7, IX / GDPR Art. 6(1)(f)) and are retained for up to 30 days unless required for security incident investigation.',
          'Optional analytics, if ever enabled, operate strictly upon explicit opt-in consent (LGPD Art. 7, I / GDPR Art. 6(1)(a)).',
        ],
      },
      {
        id: 'rights',
        num: '04',
        title: 'Your Rights',
        paragraphs: [
          'You may request access, correction, or deletion of any personal data, or withdraw cookie consent at any time via "Manage cookies" in the footer.',
        ],
      },
    ],
  },
  cookies: {
    eyebrow: 'LEGAL / COOKIE POLICY',
    title: 'Cookie Policy',
    subtitle: 'Local storage keys and consent controls on opendocs.alrigroup.com',
    sections: [
      {
        id: 'what',
        num: '01',
        title: 'How We Use Cookies & Local Storage',
        paragraphs: [
          'OpenDocs uses minimal local storage strictly necessary to preserve your reading theme and privacy preferences. Non-essential categories start turned OFF.',
        ],
      },
      {
        id: 'categories',
        num: '02',
        title: 'Storage Categories',
        bullets: [
          'Essential (always active): alri_consent_v1 (stores your consent choice), theme preference (dark/light), and edge security/ARWS tokens.',
          'Analytics (opt-in, off by default): reserved for aggregate documentation readership metrics. No script runs before you click Accept.',
          'Marketing (opt-in, off by default): inactive on OpenDocs unless explicitly enabled.',
        ],
      },
      {
        id: 'manage',
        num: '03',
        title: 'Managing or Withdrawing Consent',
        paragraphs: [
          'You can decline non-essential cookies with one click or update your choices at any time using "Manage cookies" in the footer.',
        ],
      },
    ],
  },
};
