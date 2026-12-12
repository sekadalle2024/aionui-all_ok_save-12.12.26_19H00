import type React from 'react';
import type { WorkflowDemoThemeId } from '../types/workflowDemo';

export interface WorkflowDemoThemeDefinition {
  id: WorkflowDemoThemeId;
  label: string;
  description: string;
  swatchHex: string;
  swatchBorderHex: string;
  isLight: boolean;
  panelBg: string;
  panelElevatedBg: string;
  panelBorder: string;
  panelText: string;
  panelMutedText: string;
  treeHoverBg: string;
  treeActiveBg: string;
  primaryBtnBg: string;
  primaryBtnHoverBg: string;
  primaryBtnText: string;
  primaryBtnBorder: string;
  badgeBg: string;
  badgeText: string;
}

export const WORKFLOW_DEMO_THEMES: WorkflowDemoThemeDefinition[] = [
  {
    id: 'slide-menu-e',
    label: 'Slide Menu E (Sombre)',
    description: 'Palette ardoise sombre harmonisée avec Slide Menu E',
    swatchHex: '#23272E',
    swatchBorderHex: '#4B5563',
    isLight: false,
    panelBg: '#1C1F24',
    panelElevatedBg: '#23272E',
    panelBorder: '#2F343D',
    panelText: '#E5E7EB',
    panelMutedText: '#9CA3AF',
    treeHoverBg: '#262B33',
    treeActiveBg: '#2E3440',
    primaryBtnBg: '#3B82F6',
    primaryBtnHoverBg: '#2563EB',
    primaryBtnText: '#FFFFFF',
    primaryBtnBorder: '#60A5FA',
    badgeBg: '#2A303B',
    badgeText: '#D1D5DB',
  },
  {
    id: 'automatique',
    label: 'Automatique',
    description: 'Ardoise nuit profonde & accent bleu vif',
    swatchHex: '#1D4ED8',
    swatchBorderHex: '#1E3A8A',
    isLight: false,
    panelBg: '#111620',
    panelElevatedBg: '#0B0F17',
    panelBorder: '#2C3545',
    panelText: '#F3F4F6',
    panelMutedText: '#9CA3AF',
    treeHoverBg: '#1E2736',
    treeActiveBg: '#1E3A8A',
    primaryBtnBg: '#1D4ED8',
    primaryBtnHoverBg: '#2563EB',
    primaryBtnText: '#FFFFFF',
    primaryBtnBorder: '#3B82F6',
    badgeBg: '#1E3A8A',
    badgeText: '#DBEAFE',
  },
  {
    id: 'gris-fonce',
    label: 'Gris foncé',
    description: 'Gris anthracite moderne & surfaces neutres',
    swatchHex: '#52525B',
    swatchBorderHex: '#71717A',
    isLight: false,
    panelBg: '#2B2D31',
    panelElevatedBg: '#25272B',
    panelBorder: '#40434B',
    panelText: '#F3F4F6',
    panelMutedText: '#A1A1AA',
    treeHoverBg: '#35383E',
    treeActiveBg: '#3F424A',
    primaryBtnBg: '#52525B',
    primaryBtnHoverBg: '#3F3F46',
    primaryBtnText: '#FFFFFF',
    primaryBtnBorder: '#71717A',
    badgeBg: '#3F424A',
    badgeText: '#F3F4F6',
  },
  {
    id: 'noir-mat',
    label: 'Noir carbone',
    description: 'Noir mat uniforme & monochrome sobre',
    swatchHex: '#202020',
    swatchBorderHex: '#525252',
    isLight: false,
    panelBg: '#161618',
    panelElevatedBg: '#101012',
    panelBorder: '#2C2C30',
    panelText: '#F5F5F5',
    panelMutedText: '#A3A3A3',
    treeHoverBg: '#242428',
    treeActiveBg: '#303036',
    primaryBtnBg: '#404040',
    primaryBtnHoverBg: '#525252',
    primaryBtnText: '#FFFFFF',
    primaryBtnBorder: '#737373',
    badgeBg: '#2F2F2F',
    badgeText: '#F5F5F5',
  },
  {
    id: 'bordeaux',
    label: 'Rouge Bordeaux',
    description: 'Palette bordeaux signature Workflow Documentaire',
    swatchHex: '#8B0000',
    swatchBorderHex: '#5F0B14',
    isLight: false,
    panelBg: '#19070B',
    panelElevatedBg: '#110407',
    panelBorder: '#5C111E',
    panelText: '#FFF1F2',
    panelMutedText: '#FDA4AF',
    treeHoverBg: '#320A12',
    treeActiveBg: '#590E1A',
    primaryBtnBg: '#8B0000',
    primaryBtnHoverBg: '#A10D0D',
    primaryBtnText: '#FFFFFF',
    primaryBtnBorder: '#F87171',
    badgeBg: '#4C0519',
    badgeText: '#FFE4E6',
  },
  {
    id: 'blanc',
    label: 'Blanc clair',
    description: 'Thème clair épuré blanc & contraste ardoise',
    swatchHex: '#FFFFFF',
    swatchBorderHex: '#94A3B8',
    isLight: true,
    panelBg: '#FFFFFF',
    panelElevatedBg: '#F8FAFC',
    panelBorder: '#CBD5E1',
    panelText: '#0F172A',
    panelMutedText: '#475569',
    treeHoverBg: '#F1F5F9',
    treeActiveBg: '#E2E8F0',
    primaryBtnBg: '#0F172A',
    primaryBtnHoverBg: '#1E293B',
    primaryBtnText: '#FFFFFF',
    primaryBtnBorder: '#475569',
    badgeBg: '#E2E8F0',
    badgeText: '#0F172A',
  },
];

export function getWorkflowDemoTheme(
  themeId?: WorkflowDemoThemeId | string | null
): WorkflowDemoThemeDefinition {
  const fallback = WORKFLOW_DEMO_THEMES[0];
  if (!themeId) return fallback;
  return WORKFLOW_DEMO_THEMES.find((t) => t.id === themeId) ?? fallback;
}

export function getWorkflowDemoThemeStyleVars(
  theme: WorkflowDemoThemeDefinition
): React.CSSProperties {
  return {
    '--wfd-panel-bg': theme.panelBg,
    '--wfd-panel-elevated': theme.panelElevatedBg,
    '--wfd-panel-border': theme.panelBorder,
    '--wfd-panel-text': theme.panelText,
    '--wfd-panel-muted': theme.panelMutedText,
    '--wfd-tree-hover': theme.treeHoverBg,
    '--wfd-tree-active': theme.treeActiveBg,
    '--wfd-primary': theme.primaryBtnBg,
    '--wfd-primary-hover': theme.primaryBtnHoverBg,
    '--wfd-primary-text': theme.primaryBtnText,
    '--wfd-primary-border': theme.primaryBtnBorder,
    '--wfd-badge-bg': theme.badgeBg,
    '--wfd-badge-text': theme.badgeText,
  } as React.CSSProperties;
}
