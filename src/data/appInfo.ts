export const APP_INFO = {
  name: 'HeadFlow',
  version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0',
  tagline: 'Open-source pump head calculator app',
  author: 'Eng. Omar Ayyash',
  copyrightHolder: 'Omar Ayyash',
  copyrightYear: '2026',
  license: 'MIT License',
  email: 'omar.m.ayyash@outlook.com',
  githubUrl: 'https://github.com/Omar-ay',
  linkedinUrl: 'https://www.linkedin.com/in/omar-m-ayyash',
  disclaimer:
    'Calculated values are intended for preliminary hydraulic sizing and engineering assistance only. Final pump selection and system design must be verified by a qualified engineer against manufacturer submittals and project specifications.',
} as const;
