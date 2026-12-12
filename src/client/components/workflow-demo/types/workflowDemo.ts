export type WorkflowDemoNatureId =
  | 'ex-audit'
  | 'perm-audit'
  | 'suivi-recos'
  | 'plan-audit'
  | 'risk-management'
  | 'manuel-audit'
  | 'service-audit'
  | 'doc-mission';

export type WorkflowDemoNodeType =
  | 'root'
  | 'exercice'
  | 'nature'
  | 'section'
  | 'sous-section'
  | 'activite'
  | 'collection'
  | 'signature'
  | 'document';

export type WorkflowDemoNodeStatus =
  | 'todo'
  | 'in-progress'
  | 'in-review'
  | 'validated';

export type WorkflowDemoCheckState =
  | 'unchecked'
  | 'indeterminate'
  | 'checked';

export type WorkflowDemoThemeId =
  | 'slide-menu-e'
  | 'automatique'
  | 'gris-fonce'
  | 'noir-mat'
  | 'bordeaux'
  | 'blanc';

export type WorkflowDemoViewMode = 'standard' | 'fullscreen' | 'transposable';

export interface WorkflowDemoTreeNode {
  id: string;
  label: string;
  nodeType: WorkflowDemoNodeType;
  natureId?: WorkflowDemoNatureId;
  roleTag?: string;
  sourceDocFormat?: 'docx' | 'xlsx' | 'pdf';
  status?: WorkflowDemoNodeStatus;
  locked?: boolean;
  managerReviewed?: boolean;
  dueDate?: string;
  reviewNotesCount?: number;
  todoDoneCount?: number;
  todoTotalCount?: number;
  crossRefsCount?: number;
  parentCrossRefsCount?: number;
  isMissionStep?: boolean;
  isRecoItem?: boolean;
  isRiskItem?: boolean;
  isPlanMission?: boolean;
  planCode?: string;
  children?: WorkflowDemoTreeNode[];
}

export interface WorkflowDemoContextMenuState {
  x: number;
  y: number;
  node: WorkflowDemoTreeNode | null;
}

export interface WorkflowDemoDocumentProps {
  /** Jeu de données figé personnalisé (utilise FROZEN_WORKFLOW_DEMO_TREES par défaut). */
  initialTrees?: WorkflowDemoTreeNode[];
  /** Identifiants des nœuds dépliés à l'initialisation. */
  defaultExpandedIds?: string[];
  /** Thème visuel initial ('slide-menu-e' correspond au panneau sombre Slide Menu E). */
  defaultThemeId?: WorkflowDemoThemeId;
  /** Affiche une info discrète lorsqu'un bouton d'action non actif est cliqué. */
  showDemoActionNotice?: boolean;
  /** Callback optionnel déclenché lors de la sélection d'un nœud dans l'arborescence. */
  onSelectNode?: (node: WorkflowDemoTreeNode) => void;
  /** Callback optionnel déclenché lorsqu'un bouton d'action démo non fonctionnel est cliqué. */
  onDemoActionAttempt?: (actionLabel: string, node: WorkflowDemoTreeNode | null) => void;
  /** Callback optionnel de fermeture si le composant est monté dans un tiroir refermable. */
  onClose?: () => void;
  /** Classe CSS additionnelle pour le conteneur racine (ex: 'h-full w-full'). */
  className?: string;
}
