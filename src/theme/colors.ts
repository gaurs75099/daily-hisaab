export type ThemeColors = {
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  danger: string;
  warning: string;
  inputBg: string;
  tabBar: string;
  tabBarBorder: string;
};

export type ResolvedThemeName =
  | 'dark'
  | 'light'
  | 'midnight'
  | 'royal'
  | 'sunset';

export type ThemeName = 'system' | ResolvedThemeName;

export type ThemeOptionMeta = {
  id: ThemeName;
  name: string;
  subtitle: string;
  isDarkPreview: boolean;
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
};

export const darkThemeColors: ThemeColors = {
  bg: '#0B0F14',
  surface: '#141A22',
  surfaceElevated: '#1C2430',
  border: '#222C3A',
  text: '#F8FAFC',
  muted: '#94A3B8',
  accent: '#22C55E',
  accentSoft: '#22C55E22',
  accentText: '#052E16',
  income: '#22C55E',
  incomeSoft: '#10B98120',
  expense: '#F43F5E',
  expenseSoft: '#F43F5E20',
  danger: '#EF4444',
  warning: '#F59E0B',
  inputBg: '#0F151D',
  tabBar: '#0E131A',
  tabBarBorder: '#1E2734',
};

export const lightThemeColors: ThemeColors = {
  bg: '#F4F7FA',
  surface: '#FFFFFF',
  surfaceElevated: '#EEF2F6',
  border: '#E2E8F0',
  text: '#0F172A',
  muted: '#64748B',
  accent: '#16A34A',
  accentSoft: '#DCFCE7',
  accentText: '#FFFFFF',
  income: '#16A34A',
  incomeSoft: '#DCFCE7',
  expense: '#EF4444',
  expenseSoft: '#FEE2E2',
  danger: '#DC2626',
  warning: '#D97706',
  inputBg: '#F8FAFC',
  tabBar: '#FFFFFF',
  tabBarBorder: '#E2E8F0',
};

export const midnightThemeColors: ThemeColors = {
  bg: '#070D1A',
  surface: '#0F172A',
  surfaceElevated: '#17223B',
  border: '#1E2E4D',
  text: '#F1F5F9',
  muted: '#94A3B8',
  accent: '#38BDF8',
  accentSoft: '#38BDF824',
  accentText: '#082F49',
  income: '#34D399',
  incomeSoft: '#34D39922',
  expense: '#FB7185',
  expenseSoft: '#FB718522',
  danger: '#F43F5E',
  warning: '#FBBF24',
  inputBg: '#0B1324',
  tabBar: '#091020',
  tabBarBorder: '#1B2945',
};

export const royalThemeColors: ThemeColors = {
  bg: '#0D0916',
  surface: '#161026',
  surfaceElevated: '#211838',
  border: '#2D214A',
  text: '#FAF5FF',
  muted: '#A799C4',
  accent: '#A855F7',
  accentSoft: '#A855F726',
  accentText: '#FFFFFF',
  income: '#34D399',
  incomeSoft: '#34D39922',
  expense: '#FB7185',
  expenseSoft: '#FB718522',
  danger: '#F43F5E',
  warning: '#FBBF24',
  inputBg: '#120C20',
  tabBar: '#100B1B',
  tabBarBorder: '#261B40',
};

export const sunsetThemeColors: ThemeColors = {
  bg: '#FAF6F0',
  surface: '#FFFFFF',
  surfaceElevated: '#F3EBE0',
  border: '#E7DACB',
  text: '#1C1917',
  muted: '#78716C',
  accent: '#EA580C',
  accentSoft: '#FFEDD5',
  accentText: '#FFFFFF',
  income: '#15803D',
  incomeSoft: '#DCFCE7',
  expense: '#DC2626',
  expenseSoft: '#FEE2E2',
  danger: '#B91C1C',
  warning: '#D97706',
  inputBg: '#FDFBF7',
  tabBar: '#FFFFFF',
  tabBarBorder: '#E7DACB',
};

export const THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: 'system',
    name: 'System Automatic',
    subtitle: 'Matches phone dark/light mode',
    isDarkPreview: true,
    previewBg: '#0B0F14',
    previewSurface: '#F4F7FA',
    previewAccent: '#22C55E',
  },
  {
    id: 'dark',
    name: 'Emerald Dark',
    subtitle: 'Deep obsidian with crisp emerald',
    isDarkPreview: true,
    previewBg: darkThemeColors.bg,
    previewSurface: darkThemeColors.surface,
    previewAccent: darkThemeColors.accent,
  },
  {
    id: 'light',
    name: 'Pure Light',
    subtitle: 'Clean daytime contrast',
    isDarkPreview: false,
    previewBg: lightThemeColors.bg,
    previewSurface: lightThemeColors.surface,
    previewAccent: lightThemeColors.accent,
  },
  {
    id: 'midnight',
    name: 'Midnight Ocean',
    subtitle: 'Deep navy & electric sky blue',
    isDarkPreview: true,
    previewBg: midnightThemeColors.bg,
    previewSurface: midnightThemeColors.surface,
    previewAccent: midnightThemeColors.accent,
  },
  {
    id: 'royal',
    name: 'Royal Amethyst',
    subtitle: 'Velvet dark & vibrant violet',
    isDarkPreview: true,
    previewBg: royalThemeColors.bg,
    previewSurface: royalThemeColors.surface,
    previewAccent: royalThemeColors.accent,
  },
  {
    id: 'sunset',
    name: 'Warm Sand',
    subtitle: 'Soft cream & warm terracotta',
    isDarkPreview: false,
    previewBg: sunsetThemeColors.bg,
    previewSurface: sunsetThemeColors.surface,
    previewAccent: sunsetThemeColors.accent,
  },
];

export function isDarkTheme(theme: ResolvedThemeName): boolean {
  return theme === 'dark' || theme === 'midnight' || theme === 'royal';
}

export function getThemeColors(theme: ResolvedThemeName | boolean): ThemeColors {
  if (typeof theme === 'boolean') {
    return theme ? darkThemeColors : lightThemeColors;
  }
  switch (theme) {
    case 'light':
      return lightThemeColors;
    case 'midnight':
      return midnightThemeColors;
    case 'royal':
      return royalThemeColors;
    case 'sunset':
      return sunsetThemeColors;
    case 'dark':
    default:
      return darkThemeColors;
  }
}

export function scaleFont(size: number, scale: number): number {
  return Math.round(size * scale);
}

export const colors = {
  primary: '#22C55E',
  background: '#0B0F14',
  surface: '#141A22',
  text: '#F8FAFC',
  muted: '#94A3B8',
  success: '#22C55E',
  danger: '#F43F5E',
};
