import { DarkTheme, type Theme } from 'expo-router/react-navigation';

/**
 * Colour tokens for places Tailwind classes can't reach: SVG fills, Reanimated
 * styles, BlurView tints and the navigation theme. Must match global.css.
 * LifeCache is dark only.
 */
export const TOKENS = {
  background: '#0E0E10',
  ink: '#FFFFFF',
  ink2: '#D4D4D4',
  ink3: 'rgba(255,255,255,0.50)',
  surface: 'rgba(255,255,255,0.04)',
  surfaceBorder: 'rgba(255,255,255,0.06)',
  rail: 'rgba(255,255,255,0.10)',
  accent: '#8B7CFF',
  conflict: '#FFB224',
  ok: '#3DD68C',
  tabBar: 'rgba(30,30,34,0.72)',
  tabChip: 'rgba(255,255,255,0.10)',
  dockBar: '#151517',
  mapBg: '#141C18',
  mapGrid: 'rgba(255,255,255,0.05)',
} as const;

/** The four Evidence Spark petals: photo, voice, place, plan. */
export const BRAND = {
  photo: '#FF7A70',
  voice: '#8B7CFF',
  place: '#3DD6B0',
  plan: '#FFB45C',
  bloomViolet: '#8B7CFF',
  bloomCoral: '#FF7A90',
  bloomAmber: '#FFC46B',
} as const;

export const NAV_THEME: Theme = {
  ...DarkTheme,
  colors: {
    background: TOKENS.background,
    border: 'rgba(255,255,255,0.08)',
    card: TOKENS.background,
    notification: TOKENS.conflict,
    primary: TOKENS.accent,
    text: TOKENS.ink,
  },
};
