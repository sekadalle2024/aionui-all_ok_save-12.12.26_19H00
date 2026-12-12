export type TableDesignMode = 'none' | 'with-design';

export type DesignModelingPresetId = 'auto' | 'cartographie-d1' | 'programme-d2' | 'surveillance-echelon';

export interface TableHeaderCell {
  label: string;
  colIndex: number;
  colSpan?: number;
  rowSpan?: number;
  bgColor?: string;
}

export interface TableBodyMerge {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

export interface TableCellStyle {
  bgColor?: string;
  textColor?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
}

export interface DesignModelingPresetInfo {
  id: DesignModelingPresetId;
  label: string;
  shortLabel: string;
  description: string;
}

export type N8nDesignModelingMode = 'auto' | 'manuel' | 'intelligent' | 'librairie';

export interface N8nDesignBlock {
  id: string;
  title: string;
  niveau1: string;
  niveau2: string[];
  niveau3: Record<string, string[]>;
  colonnesCouvertes: string[];
  librarySourceId?: string;
}

export interface N8nDesignStepConfig {
  stepTitle: string;
  mode: N8nDesignModelingMode;
  nbLignes: number;
  blocks: N8nDesignBlock[];
  updatedAt: number;
}
