export type CopilotThemeId = 'gris_clair' | 'gris_moyen' | 'gris_tres_fonce' | 'noir_clair' | 'noir_fonce' | 'marron' | 'bordeaux' | 'claire' | 'claire_eaudit' | 'sombre' | 'blanc' | 'bleu_ciel' | 'bleu_fonce' | 'rouge_bordeaux' | 'jaune' | 'marron_clair' | 'orange';

export interface CopilotThemeDefinition {
  id: CopilotThemeId;
  label: string;
  shortLabel: string;
  description: string;
  isDark?: boolean;
  swatchColor: string;
  swatchSecondary: string;
  tokens: {
    canvasBg: string;
    sidebarBg: string;
    sidebarHoverBg: string;
    sidebarActiveBg: string;
    surfaceBg: string;
    surfaceElevatedBg: string;
    topbarBg: string;
    borderSubtle: string;
    borderStrong: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accentBg: string;
    accentHoverBg: string;
    accentText: string;
    accentSoftBg: string;
    accentSoftText: string;
    userBubbleBg: string;
    userBubbleText: string;
    userBubbleBorder: string;
    tableHeadBg: string;
  };
}

export const COPILOT_THEME_STORAGE_KEY = 'eaudit_copilot_theme_v1';

export const COPILOT_THEMES: CopilotThemeDefinition[] = [
  {
    id: 'gris_clair',
    label: 'Gris clair (défaut)',
    shortLabel: 'Gris clair',
    description: 'Gris clair uniforme issu de la zone de chat Copilot',
    swatchColor: '#F8F7F6',
    swatchSecondary: '#E5E3DF',
    tokens: {
      canvasBg: '#F8F7F6',
      sidebarBg: '#F8F7F6',
      sidebarHoverBg: '#ECEAE6',
      sidebarActiveBg: '#E4E1DC',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFFFF',
      topbarBg: '#F8F7F6',
      borderSubtle: '#E5E3DF',
      borderStrong: '#D3D0CA',
      textPrimary: '#1B1A19',
      textSecondary: '#4B4A47',
      textMuted: '#72706C',
      accentBg: '#1F1F1F',
      accentHoverBg: '#363636',
      accentText: '#FFFFFF',
      accentSoftBg: '#ECEAE6',
      accentSoftText: '#1B1A19',
      userBubbleBg: '#ECEAE6',
      userBubbleText: '#1B1A19',
      userBubbleBorder: '#DFDDD8',
      tableHeadBg: '#6B1102',
    },
  },
  {
    id: 'gris_moyen',
    label: 'Gris moyen',
    shortLabel: 'Gris moyen',
    description: 'Gris moyen uniforme issu de la barre latérale Copilot',
    swatchColor: '#DCD9D2',
    swatchSecondary: '#EEEDE9',
    tokens: {
      canvasBg: '#EEEDE9',
      sidebarBg: '#EEEDE9',
      sidebarHoverBg: '#E3E1DC',
      sidebarActiveBg: '#DAD7D1',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFFFF',
      topbarBg: '#EEEDE9',
      borderSubtle: '#DFDDD7',
      borderStrong: '#C8C5BE',
      textPrimary: '#1B1A19',
      textSecondary: '#4B4A47',
      textMuted: '#72706C',
      accentBg: '#1F1F1F',
      accentHoverBg: '#363636',
      accentText: '#FFFFFF',
      accentSoftBg: '#E3E1DC',
      accentSoftText: '#1B1A19',
      userBubbleBg: '#E3E1DC',
      userBubbleText: '#1B1A19',
      userBubbleBorder: '#D4D1CA',
      tableHeadBg: '#6B1102',
    },
  },
  {
    id: 'gris_tres_fonce',
    label: 'Gris très foncé',
    shortLabel: 'Gris très foncé',
    description: 'Gris très foncé graphite uniforme sur toute l’interface',
    isDark: true,
    swatchColor: '#2B2D31',
    swatchSecondary: '#52525B',
    tokens: {
      canvasBg: '#2B2D31',
      sidebarBg: '#2B2D31',
      sidebarHoverBg: '#36393F',
      sidebarActiveBg: '#3F424A',
      surfaceBg: '#35383E',
      surfaceElevatedBg: '#3B3E45',
      topbarBg: '#2B2D31',
      borderSubtle: '#40434B',
      borderStrong: '#525660',
      textPrimary: '#F3F4F6',
      textSecondary: '#D1D5DB',
      textMuted: '#9CA3AF',
      accentBg: '#52525B',
      accentHoverBg: '#64646E',
      accentText: '#FFFFFF',
      accentSoftBg: '#3F424A',
      accentSoftText: '#F3F4F6',
      userBubbleBg: '#3B3E45',
      userBubbleText: '#F3F4F6',
      userBubbleBorder: '#4E525B',
      tableHeadBg: '#6B1102',
    },
  },
  {
    id: 'marron',
    label: 'Marron',
    shortLabel: 'Marron',
    description: 'Tons chauds expresso et parchemin uniformes',
    swatchColor: '#6F3B1B',
    swatchSecondary: '#F4EDE6',
    tokens: {
      canvasBg: '#F4EDE6',
      sidebarBg: '#F4EDE6',
      sidebarHoverBg: '#E9DFD4',
      sidebarActiveBg: '#E1D3C4',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFDFB',
      topbarBg: '#F4EDE6',
      borderSubtle: '#E3D5C8',
      borderStrong: '#CEBAAB',
      textPrimary: '#241811',
      textSecondary: '#594235',
      textMuted: '#806656',
      accentBg: '#6F3B1B',
      accentHoverBg: '#572D14',
      accentText: '#FFFFFF',
      accentSoftBg: '#E9DFD4',
      accentSoftText: '#572D14',
      userBubbleBg: '#6F3B1B',
      userBubbleText: '#FFFFFF',
      userBubbleBorder: '#572D14',
      tableHeadBg: '#6F3B1B',
    },
  },
  {
    id: 'bordeaux',
    label: 'Rouge bordeaux',
    shortLabel: 'Bordeaux',
    description: 'Accent rouge bordeaux identitaire E-audit uniforme',
    swatchColor: '#6B1102',
    swatchSecondary: '#F6EFEF',
    tokens: {
      canvasBg: '#F6EFEF',
      sidebarBg: '#F6EFEF',
      sidebarHoverBg: '#ECE0E0',
      sidebarActiveBg: '#E4D2D2',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFFFF',
      topbarBg: '#F6EFEF',
      borderSubtle: '#E5D5D5',
      borderStrong: '#D3BBBB',
      textPrimary: '#1E1515',
      textSecondary: '#573F3F',
      textMuted: '#7D6363',
      accentBg: '#6B1102',
      accentHoverBg: '#8B2112',
      accentText: '#FFFFFF',
      accentSoftBg: '#F1DFDD',
      accentSoftText: '#6B1102',
      userBubbleBg: '#6B1102',
      userBubbleText: '#FFFFFF',
      userBubbleBorder: '#540D01',
      tableHeadBg: '#6B1102',
    },
  },
  {
    id: 'claire',
    label: 'Claire',
    shortLabel: 'Claire',
    description: 'Blanc pur uniforme façon Copilot Light',
    swatchColor: '#FFFFFF',
    swatchSecondary: '#F3F4F6',
    tokens: {
      canvasBg: '#FFFFFF',
      sidebarBg: '#FFFFFF',
      sidebarHoverBg: '#F3F4F6',
      sidebarActiveBg: '#E5E7EB',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFFFF',
      topbarBg: '#FFFFFF',
      borderSubtle: '#E5E7EB',
      borderStrong: '#CBD5E1',
      textPrimary: '#111827',
      textSecondary: '#374151',
      textMuted: '#6B7280',
      accentBg: '#18181B',
      accentHoverBg: '#27272A',
      accentText: '#FFFFFF',
      accentSoftBg: '#F1F5F9',
      accentSoftText: '#111827',
      userBubbleBg: '#F3F4F6',
      userBubbleText: '#111827',
      userBubbleBorder: '#E5E7EB',
      tableHeadBg: '#1F2937',
    },
  },
  {
    id: 'claire_eaudit',
    label: 'Claire (E-audit)',
    shortLabel: 'Claire E-audit',
    description: 'Thème clair E-audit uniforme avec ardoise et carmin',
    swatchColor: '#F8FAFC',
    swatchSecondary: '#991B1B',
    tokens: {
      canvasBg: '#F8FAFC',
      sidebarBg: '#F8FAFC',
      sidebarHoverBg: '#EEF2F6',
      sidebarActiveBg: '#E2E8F0',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFFFF',
      topbarBg: '#F8FAFC',
      borderSubtle: '#E2E8F0',
      borderStrong: '#CBD5E1',
      textPrimary: '#0F172A',
      textSecondary: '#334155',
      textMuted: '#64748B',
      accentBg: '#991B1B',
      accentHoverBg: '#7F1D1D',
      accentText: '#FFFFFF',
      accentSoftBg: '#FEF2F2',
      accentSoftText: '#991B1B',
      userBubbleBg: '#0F172A',
      userBubbleText: '#FFFFFF',
      userBubbleBorder: '#1E293B',
      tableHeadBg: '#991B1B',
    },
  },
  {
    id: 'sombre',
    label: 'Sombre (E-audit)',
    shortLabel: 'Sombre',
    description: 'Thème sombre obsidienne E-audit uniforme avec accent magenta',
    isDark: true,
    swatchColor: '#141416',
    swatchSecondary: '#DB2777',
    tokens: {
      canvasBg: '#141416',
      sidebarBg: '#141416',
      sidebarHoverBg: '#222227',
      sidebarActiveBg: '#2B2B32',
      surfaceBg: '#1E1E22',
      surfaceElevatedBg: '#232328',
      topbarBg: '#141416',
      borderSubtle: '#2C2C32',
      borderStrong: '#3F3F46',
      textPrimary: '#F4F4F5',
      textSecondary: '#D4D4D8',
      textMuted: '#A1A1AA',
      accentBg: '#DB2777',
      accentHoverBg: '#BE185D',
      accentText: '#FFFFFF',
      accentSoftBg: '#3B1829',
      accentSoftText: '#F9A8D4',
      userBubbleBg: '#27272A',
      userBubbleText: '#F4F4F5',
      userBubbleBorder: '#3F3F46',
      tableHeadBg: '#9D174D',
    },
  },
  {
    id: 'noir_clair',
    label: 'Noir clair',
    shortLabel: 'Noir clair',
    description: 'Noir clair uniforme (#202020) issu de la barre latérale gauche',
    isDark: true,
    swatchColor: '#202020',
    swatchSecondary: '#2C2C2C',
    tokens: {
      canvasBg: '#202020',
      sidebarBg: '#202020',
      sidebarHoverBg: '#2C2C2C',
      sidebarActiveBg: '#2F2F2F',
      surfaceBg: '#262626',
      surfaceElevatedBg: '#2C2C2C',
      topbarBg: '#202020',
      borderSubtle: '#323232',
      borderStrong: '#444444',
      textPrimary: '#EFEFEF',
      textSecondary: '#C8C8C8',
      textMuted: '#9B9B9B',
      accentBg: '#404040',
      accentHoverBg: '#525252',
      accentText: '#FFFFFF',
      accentSoftBg: '#2F2F2F',
      accentSoftText: '#E5E5E5',
      userBubbleBg: '#2C2C2C',
      userBubbleText: '#EFEFEF',
      userBubbleBorder: '#3C3C3C',
      tableHeadBg: '#2C2C2C',
    },
  },
  {
    id: 'noir_fonce',
    label: 'Noir foncé',
    shortLabel: 'Noir foncé',
    description: 'Noir foncé profond uniforme (#191919) issu du panneau principal',
    isDark: true,
    swatchColor: '#191919',
    swatchSecondary: '#2C2C2C',
    tokens: {
      canvasBg: '#191919',
      sidebarBg: '#191919',
      sidebarHoverBg: '#242424',
      sidebarActiveBg: '#2C2C2C',
      surfaceBg: '#202020',
      surfaceElevatedBg: '#262626',
      topbarBg: '#191919',
      borderSubtle: '#2C2C2C',
      borderStrong: '#3E3E3E',
      textPrimary: '#F0F0F0',
      textSecondary: '#C5C5C5',
      textMuted: '#8F8F8F',
      accentBg: '#363636',
      accentHoverBg: '#484848',
      accentText: '#FFFFFF',
      accentSoftBg: '#282828',
      accentSoftText: '#E5E5E5',
      userBubbleBg: '#242424',
      userBubbleText: '#F0F0F0',
      userBubbleBorder: '#343434',
      tableHeadBg: '#252525',
    },
  },
  {
    id: 'blanc',
    label: 'Blanc',
    shortLabel: 'Blanc',
    description: 'Blanc pur lumineux uniforme avec contraste net',
    swatchColor: '#FFFFFF',
    swatchSecondary: '#1E293B',
    tokens: {
      canvasBg: '#FFFFFF',
      sidebarBg: '#FFFFFF',
      sidebarHoverBg: '#F4F4F5',
      sidebarActiveBg: '#E4E4E7',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFFFF',
      topbarBg: '#FFFFFF',
      borderSubtle: '#E4E4E7',
      borderStrong: '#D4D4D8',
      textPrimary: '#0F172A',
      textSecondary: '#334155',
      textMuted: '#64748B',
      accentBg: '#0F172A',
      accentHoverBg: '#1E293B',
      accentText: '#FFFFFF',
      accentSoftBg: '#F1F5F9',
      accentSoftText: '#0F172A',
      userBubbleBg: '#F4F4F5',
      userBubbleText: '#0F172A',
      userBubbleBorder: '#E4E4E7',
      tableHeadBg: '#1E293B',
    },
  },
  {
    id: 'bleu_ciel',
    label: 'Bleu ciel',
    shortLabel: 'Bleu ciel',
    description: 'Bleu ciel doux et lumineux uniforme sur toute l’interface',
    swatchColor: '#E0F2FE',
    swatchSecondary: '#0284C7',
    tokens: {
      canvasBg: '#EDF7FE',
      sidebarBg: '#EDF7FE',
      sidebarHoverBg: '#DCEEFB',
      sidebarActiveBg: '#CAE4F8',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#F8FCFF',
      topbarBg: '#EDF7FE',
      borderSubtle: '#CBE4F6',
      borderStrong: '#93C5FD',
      textPrimary: '#0C2D48',
      textSecondary: '#1E4E75',
      textMuted: '#4B779B',
      accentBg: '#0284C7',
      accentHoverBg: '#0369A1',
      accentText: '#FFFFFF',
      accentSoftBg: '#D8EEFC',
      accentSoftText: '#0369A1',
      userBubbleBg: '#D8EEFC',
      userBubbleText: '#0C2D48',
      userBubbleBorder: '#B6DCF6',
      tableHeadBg: '#0369A1',
    },
  },
  {
    id: 'bleu_fonce',
    label: 'Bleu foncé',
    shortLabel: 'Bleu foncé',
    description: 'Bleu nuit profond uniforme sur toute l’interface',
    isDark: true,
    swatchColor: '#0F1E3A',
    swatchSecondary: '#2563EB',
    tokens: {
      canvasBg: '#0F1E3A',
      sidebarBg: '#0F1E3A',
      sidebarHoverBg: '#172A4F',
      sidebarActiveBg: '#1E3561',
      surfaceBg: '#152647',
      surfaceElevatedBg: '#1A2F57',
      topbarBg: '#0F1E3A',
      borderSubtle: '#223A66',
      borderStrong: '#33538C',
      textPrimary: '#F1F5F9',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      accentBg: '#2563EB',
      accentHoverBg: '#1D4ED8',
      accentText: '#FFFFFF',
      accentSoftBg: '#1B3463',
      accentSoftText: '#93C5FD',
      userBubbleBg: '#1B3159',
      userBubbleText: '#F1F5F9',
      userBubbleBorder: '#2C497D',
      tableHeadBg: '#1E3A8A',
    },
  },
  {
    id: 'rouge_bordeaux',
    label: 'Rouge bordeaux (E-audit)',
    shortLabel: 'Rouge bordeaux',
    description: 'Rouge bordeaux profond issu du bandeau E-audit avec éclats carmin et or',
    isDark: true,
    swatchColor: '#6B1102',
    swatchSecondary: '#FACC15',
    tokens: {
      canvasBg: '#4E0D03',
      sidebarBg: '#450B02',
      sidebarHoverBg: '#5C1105',
      sidebarActiveBg: '#6B1102',
      surfaceBg: '#5A1004',
      surfaceElevatedBg: '#6B1102',
      topbarBg: '#4E0D03',
      borderSubtle: '#7D2010',
      borderStrong: '#9E3220',
      textPrimary: '#FFF7F2',
      textSecondary: '#F6D6C8',
      textMuted: '#D9A996',
      accentBg: '#C81E0E',
      accentHoverBg: '#E02412',
      accentText: '#FFFFFF',
      accentSoftBg: '#7A1A0A',
      accentSoftText: '#FDE6D8',
      userBubbleBg: '#6B1102',
      userBubbleText: '#FFF7F2',
      userBubbleBorder: '#8F2615',
      tableHeadBg: '#6B1102',
    },
  },
  {
    id: 'jaune',
    label: 'Jaune or',
    shortLabel: 'Jaune or',
    description: 'Jaune or métallique et ambre doré inspirés du cœur du logo E-audit',
    swatchColor: '#D4AF37',
    swatchSecondary: '#785605',
    tokens: {
      canvasBg: '#FDF6DC',
      sidebarBg: '#F9EBB8',
      sidebarHoverBg: '#F3DF93',
      sidebarActiveBg: '#ECD06B',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFDF5',
      topbarBg: '#FDF6DC',
      borderSubtle: '#EBD382',
      borderStrong: '#D4A82A',
      textPrimary: '#261B02',
      textSecondary: '#594007',
      textMuted: '#805E10',
      accentBg: '#B8860B',
      accentHoverBg: '#996F06',
      accentText: '#FFFFFF',
      accentSoftBg: '#F4E19C',
      accentSoftText: '#6E4E04',
      userBubbleBg: '#F3DF93',
      userBubbleText: '#261B02',
      userBubbleBorder: '#D4A82A',
      tableHeadBg: '#996F06',
    },
  },
  {
    id: 'marron_clair',
    label: 'Marron clair',
    shortLabel: 'Marron clair',
    description: 'Marron clair caramel et sable chaud inspirés de l’univers E-audit',
    swatchColor: '#C47D3B',
    swatchSecondary: '#F5E6D3',
    tokens: {
      canvasBg: '#F7EDE2',
      sidebarBg: '#F2E3D2',
      sidebarHoverBg: '#E8D3BC',
      sidebarActiveBg: '#DEC2A4',
      surfaceBg: '#FFFFFF',
      surfaceElevatedBg: '#FFFBF6',
      topbarBg: '#F7EDE2',
      borderSubtle: '#E4CEB5',
      borderStrong: '#CEAA84',
      textPrimary: '#2D1A0B',
      textSecondary: '#633E20',
      textMuted: '#8C6240',
      accentBg: '#A85D24',
      accentHoverBg: '#8F4C1A',
      accentText: '#FFFFFF',
      accentSoftBg: '#EDD9C4',
      accentSoftText: '#6E3A12',
      userBubbleBg: '#EAD5BE',
      userBubbleText: '#2D1A0B',
      userBubbleBorder: '#D4B391',
      tableHeadBg: '#9C541F',
    },
  },
  {
    id: 'orange',
    label: 'Orange foncé',
    shortLabel: 'Orange foncé',
    description: 'Orange foncé intense et terre brûlée issus des arcs lumineux du logo E-audit',
    isDark: true,
    swatchColor: '#C2410C',
    swatchSecondary: '#FDBA74',
    tokens: {
      canvasBg: '#4E1B04',
      sidebarBg: '#421603',
      sidebarHoverBg: '#5C2106',
      sidebarActiveBg: '#6B2809',
      surfaceBg: '#5C2106',
      surfaceElevatedBg: '#6B2809',
      topbarBg: '#4E1B04',
      borderSubtle: '#85340F',
      borderStrong: '#A84315',
      textPrimary: '#FFF7F0',
      textSecondary: '#FED7AA',
      textMuted: '#FDBA74',
      accentBg: '#D9480F',
      accentHoverBg: '#EA580C',
      accentText: '#FFFFFF',
      accentSoftBg: '#7C2D12',
      accentSoftText: '#FFEDD5',
      userBubbleBg: '#7C2D12',
      userBubbleText: '#FFF7F0',
      userBubbleBorder: '#9A3412',
      tableHeadBg: '#9A3412',
    },
  },
];

export function isValidCopilotThemeId(val: unknown): val is CopilotThemeId {
  return typeof val === 'string' && COPILOT_THEMES.some((t) => t.id === val);
}

export function getCopilotTheme(themeId?: CopilotThemeId | string | null): CopilotThemeDefinition {
  if (themeId === 'gray') return COPILOT_THEMES[0];
  if (themeId === 'gris_fonce') return COPILOT_THEMES[2];
  if (themeId === 'noir_sombre') return COPILOT_THEMES.find((t) => t.id === 'noir_fonce') ?? COPILOT_THEMES[0];
  if (isValidCopilotThemeId(themeId)) {
    return COPILOT_THEMES.find((t) => t.id === themeId) ?? COPILOT_THEMES[0];
  }
  return COPILOT_THEMES[0];
}

export function loadSavedCopilotTheme(): CopilotThemeId {
  if (typeof window === 'undefined') return 'gris_clair';
  try {
    const saved = window.localStorage.getItem(COPILOT_THEME_STORAGE_KEY);
    if (saved === 'gray') return 'gris_clair';
    if (saved === 'gris_fonce') return 'gris_tres_fonce';
    if (saved === 'noir_sombre') return 'noir_fonce';
    if (isValidCopilotThemeId(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'gris_clair';
}

export function saveCopilotTheme(themeId: CopilotThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COPILOT_THEME_STORAGE_KEY, themeId);
  } catch {
    // ignore storage errors
  }
}

export function applyCopilotThemeToDocument(themeId: CopilotThemeId): void {
  if (typeof document === 'undefined') return;
  const theme = getCopilotTheme(themeId);
  const root = document.documentElement;
  root.setAttribute('data-copilot-theme', theme.id);
  root.classList.toggle('dark', Boolean(theme.isDark));

  const t = theme.tokens;
  root.style.setProperty('--cp-canvas-bg', t.canvasBg);
  root.style.setProperty('--cp-sidebar-bg', t.sidebarBg);
  root.style.setProperty('--cp-sidebar-hover', t.sidebarHoverBg);
  root.style.setProperty('--cp-sidebar-active', t.sidebarActiveBg);
  root.style.setProperty('--cp-surface-bg', t.surfaceBg);
  root.style.setProperty('--cp-surface-elevated', t.surfaceElevatedBg);
  root.style.setProperty('--cp-topbar-bg', t.topbarBg);
  root.style.setProperty('--cp-border-subtle', t.borderSubtle);
  root.style.setProperty('--cp-border-strong', t.borderStrong);
  root.style.setProperty('--cp-text-primary', t.textPrimary);
  root.style.setProperty('--cp-text-secondary', t.textSecondary);
  root.style.setProperty('--cp-text-muted', t.textMuted);
  root.style.setProperty('--cp-accent-bg', t.accentBg);
  root.style.setProperty('--cp-accent-hover', t.accentHoverBg);
  root.style.setProperty('--cp-accent-text', t.accentText);
  root.style.setProperty('--cp-accent-soft-bg', t.accentSoftBg);
  root.style.setProperty('--cp-accent-soft-text', t.accentSoftText);
  root.style.setProperty('--cp-user-bubble-bg', t.userBubbleBg);
  root.style.setProperty('--cp-user-bubble-text', t.userBubbleText);
  root.style.setProperty('--cp-user-bubble-border', t.userBubbleBorder);

  if (theme.isDark) {
    root.style.setProperty('--cp-shadow-card', '0 4px 16px rgba(0, 0, 0, 0.35), 0 1px 3px rgba(0, 0, 0, 0.28)');
    root.style.setProperty('--cp-shadow-composer', '0 8px 28px rgba(0, 0, 0, 0.45), 0 1px 4px rgba(0, 0, 0, 0.32)');
    root.style.setProperty('--cp-shadow-popover', '0 14px 36px rgba(0, 0, 0, 0.58), 0 2px 10px rgba(0, 0, 0, 0.36)');
    root.style.setProperty('--cp-shadow-modal', '0 24px 64px rgba(0, 0, 0, 0.68), 0 4px 16px rgba(0, 0, 0, 0.4)');
  } else {
    root.style.setProperty('--cp-shadow-card', '0 2px 10px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.04)');
    root.style.setProperty('--cp-shadow-composer', '0 4px 20px rgba(0, 0, 0, 0.06), 0 1px 3px rgba(0, 0, 0, 0.04)');
    root.style.setProperty('--cp-shadow-popover', '0 12px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.06)');
    root.style.setProperty('--cp-shadow-modal', '0 24px 64px rgba(0, 0, 0, 0.16), 0 4px 16px rgba(0, 0, 0, 0.08)');
  }

  // Sync primary tokens used across legacy E-audit components & tables
  root.style.setProperty('--eaudit-primary', t.accentBg);
  root.style.setProperty('--eaudit-primary-hover', t.accentHoverBg);
  root.style.setProperty('--text-primary', t.textPrimary);
  root.style.setProperty('--cp-table-head-bg', t.tableHeadBg);
  root.style.setProperty('--wf-table-head-bg', t.tableHeadBg);
}
