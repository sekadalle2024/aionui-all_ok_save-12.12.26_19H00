export type NodeType = 'chapter' | 'group' | 'component' | 'comment';

export interface ReportNodeOptions {
  style?: string;
  longueur?: string;
  instruction?: string;
}

export interface ReportNode {
  id: string;
  type: NodeType;
  title: string;
  open: boolean;
  ref?: string;
  text?: string;
  children: ReportNode[];
  options?: ReportNodeOptions;
}

export interface LibraryItem {
  ref: string;
  kind: 'component' | 'comment';
  title: string;
  tag?: string;
  text?: string;
}

export type ReportTree = ReportNode[];

export type CoverBlockKey = 'conf' | 'entite' | 'titre' | 'sous' | 'ligne' | 'table';

export interface CoverBlockItem {
  k: CoverBlockKey;
  on: boolean;
}

export interface CoverConfig {
  blocks: CoverBlockItem[];
  conf: string;
  entite: string;
  titre: string;
  sous: string;
  ligne: string;
  rows: [string, string][];
  opts: {
    fiche: boolean;
    sommaire: boolean;
  };
}

export type ReportPanelKey = 'A' | 'B' | 'P' | 'C' | 'S' | 'E';

export interface ManualPipelineTreeItem {
  id: string;
  label: string;
  description: string;
  kind: 'frap_command' | 'report_component' | 'report_comment' | 'report_chapter';
  ref?: string;
  commandText?: string;
  norme?: string;
  defaultText?: string;
}

export interface ManualPipelineGroup {
  id: string;
  label: string;
  subtitle: string;
  items: ManualPipelineTreeItem[];
}

export interface ReportModelerPreset {
  id: string;
  headerTitle: string;
  headerSubtitle: string;
  footerLabel: string;
  storageKeyPrefix: string;
  library: LibraryItem[];
  createDefaultTree: () => ReportTree;
  createDefaultCover: () => CoverConfig;
  manualPipelineGroups?: ManualPipelineGroup[];
}
