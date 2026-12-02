import type { ThemeMode } from '../types';

export interface AppThemeSpec {
  id: ThemeMode;
  mode: 'light' | 'dark';
  name: string;
  description: string;
  previewBg: string;
  previewSurface: string;
  previewHeaderBg: string;
  previewHeaderFg: string;
  previewAccent: string;
  previewAccent2: string;
  previewText: string;
  swatches: readonly [string, string, string, string];
  searchText: string;
}

export const APP_THEMES: readonly AppThemeSpec[] = [
  {
    id: 'light',
    mode: 'light',
    name: 'Daylight',
    description: 'Deep navy-to-blue header over a cool mist canvas with crisp white cards.',
    previewBg: '#E7ECF2',
    previewSurface: '#FFFFFF',
    previewHeaderBg: 'linear-gradient(135deg, #0D253F 0%, #0055B8 55%, #0071E3 100%)',
    previewHeaderFg: '#FFFFFF',
    previewAccent: '#0071E3',
    previewAccent2: '#32ADE6',
    previewText: '#1D1D1F',
    swatches: ['#E7ECF2', '#FFFFFF', '#0055B8', '#0071E3'],
    searchText: 'light daylight alabaster classic blue sky default',
  },
  {
    id: 'light-forest',
    mode: 'light',
    name: 'Nordic Forest',
    description: 'Nordic pine header over a warm stone canvas with ice-blue mist and crisp ink.',
    previewBg: '#EAECE6',
    previewSurface: '#FFFFFF',
    previewHeaderBg: 'linear-gradient(135deg, #1D764A 0%, #16603C 100%)',
    previewHeaderFg: '#FFFFFF',
    previewAccent: '#1D764A',
    previewAccent2: '#155E3A',
    previewText: '#222222',
    swatches: ['#1D764A', '#EAECE6', '#DBEEFE', '#155E3A'],
    searchText: 'light nordic forest green sage ice mist stone',
  },
  {
    id: 'light-aurora',
    mode: 'light',
    name: 'Aurora Mist',
    description: 'Indigo-to-aqua header over a cool pearl canvas with vivid slate-indigo accents.',
    previewBg: '#E4EBF2',
    previewSurface: '#FFFFFF',
    previewHeaderBg: 'linear-gradient(135deg, #3D4594 0%, #5761B2 50%, #159F88 100%)',
    previewHeaderFg: '#FFFFFF',
    previewAccent: '#5761B2',
    previewAccent2: '#1FC5A8',
    previewText: '#1C2230',
    swatches: ['#E4EBF2', '#FFFFFF', '#5761B2', '#159F88'],
    searchText: 'light aurora mist pearl indigo aqua teal gradient',
  },
  {
    id: 'light-cobalt',
    mode: 'light',
    name: 'Royal Amethyst',
    description: 'Deep plum-to-violet header over a cool lavender canvas with crisp white cards.',
    previewBg: '#EFEBF7',
    previewSurface: '#FFFFFF',
    previewHeaderBg: 'linear-gradient(135deg, #2A0A52 0%, #5B21B6 55%, #7C3AED 100%)',
    previewHeaderFg: '#FFFFFF',
    previewAccent: '#7C3AED',
    previewAccent2: '#A855F7',
    previewText: '#1B1528',
    swatches: ['#EFEBF7', '#FFFFFF', '#5B21B6', '#7C3AED'],
    searchText: 'light royal amethyst violet purple plum lavender jewel',
  },
  {
    id: 'dark',
    mode: 'dark',
    name: 'Obsidian',
    description: 'Deep obsidian canvas with elevated charcoal cards and electric-blue accents.',
    previewBg: '#050507',
    previewSurface: '#1A1A22',
    previewHeaderBg: 'rgba(20, 20, 26, 0.92)',
    previewHeaderFg: '#F5F5F7',
    previewAccent: '#0A84FF',
    previewAccent2: '#64D2FF',
    previewText: '#F5F5F7',
    swatches: ['#050507', '#1A1A22', '#0A84FF', '#64D2FF'],
    searchText: 'dark obsidian black charcoal blue default',
  },
  {
    id: 'dark-ocean',
    mode: 'dark',
    name: 'Deep Ocean',
    description: 'Abyssal marine canvas with layered teal-navy cards and crisp aqua accents.',
    previewBg: '#041220',
    previewSurface: '#0F2F4A',
    previewHeaderBg: 'linear-gradient(135deg, #071C30 0%, #0E3552 100%)',
    previewHeaderFg: '#EAF6F8',
    previewAccent: '#2F9BB0',
    previewAccent2: '#A2D7DC',
    previewText: '#EAF6F8',
    swatches: ['#041220', '#0F2F4A', '#2F9BB0', '#A2D7DC'],
    searchText: 'dark deep ocean marine teal aqua sea navy',
  },
  {
    id: 'dark-volt',
    mode: 'dark',
    name: 'Volt Carbon',
    description: 'Matte carbon-graphite canvas energized by high-contrast electric volt accents.',
    previewBg: '#080A08',
    previewSurface: '#191E19',
    previewHeaderBg: 'linear-gradient(135deg, #101410 0%, #171D17 100%)',
    previewHeaderFg: '#F4F5F0',
    previewAccent: '#D5FF40',
    previewAccent2: '#9BE62E',
    previewText: '#F4F5F0',
    swatches: ['#080A08', '#191E19', '#D5FF40', '#9BE62E'],
    searchText: 'dark volt carbon lime chartreuse neon graphite',
  },
  {
    id: 'dark-ember',
    mode: 'dark',
    name: 'Midnight Amber',
    description: 'Deep twilight-indigo canvas illuminated by warm solar-orange and amber accents.',
    previewBg: '#0D0F1D',
    previewSurface: '#1E223D',
    previewHeaderBg: 'linear-gradient(135deg, #161829 0%, #24294A 100%)',
    previewHeaderFg: '#F5F5FA',
    previewAccent: '#F97316',
    previewAccent2: '#F9B17A',
    previewText: '#F5F5FA',
    swatches: ['#0D0F1D', '#1E223D', '#F97316', '#F9B17A'],
    searchText: 'dark midnight amber ember orange indigo twilight warm',
  },
] as const;

export const APP_THEME_MAP: Record<ThemeMode, AppThemeSpec> = {
  light: APP_THEMES[0],
  'light-forest': APP_THEMES[1],
  'light-aurora': APP_THEMES[2],
  'light-cobalt': APP_THEMES[3],
  dark: APP_THEMES[4],
  'dark-ocean': APP_THEMES[5],
  'dark-volt': APP_THEMES[6],
  'dark-ember': APP_THEMES[7],
};

export function isValidThemeMode(raw: unknown): raw is ThemeMode {
  return typeof raw === 'string' && raw in APP_THEME_MAP;
}

export function isDarkTheme(theme: ThemeMode | string | null | undefined): boolean {
  if (!isValidThemeMode(theme)) return false;
  return APP_THEME_MAP[theme].mode === 'dark';
}

export function getAppTheme(theme: ThemeMode | string | null | undefined): AppThemeSpec {
  if (isValidThemeMode(theme)) {
    return APP_THEME_MAP[theme];
  }
  return APP_THEME_MAP.light;
}
