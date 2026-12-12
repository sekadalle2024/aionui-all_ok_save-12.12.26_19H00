export { WorkflowDocumentaireDemo } from './components/WorkflowDocumentaireDemo';
export { WorkflowDemoContextMenu } from './components/WorkflowDemoContextMenu';

export {
  FROZEN_WORKFLOW_DEMO_TREES,
  DEFAULT_DEMO_EXPANDED_IDS,
  WORKFLOW_DEMO_NATURE_CATALOG,
} from './data/frozenWorkflowDemoData';

export {
  WORKFLOW_DEMO_THEMES,
  getWorkflowDemoTheme,
  getWorkflowDemoThemeStyleVars,
  type WorkflowDemoThemeDefinition,
} from './utils/workflowDemoThemes';

export {
  WORKFLOW_DEMO_STATUS_LABELS,
  findDemoNodeById,
  findDemoNodePath,
  collectDemoAllNodeIds,
  collectDemoExpandableIds,
  collectDemoSubtreeExpandableIds,
  collectDemoLeafIds,
  collectDemoCollections,
  collectDemoDocumentDescendants,
  getDemoCheckState,
  demoNodeMatchesSearch,
  countDemoDocumentsInNode,
} from './utils/workflowDemoTreeOps';

export type {
  WorkflowDemoNatureId,
  WorkflowDemoNodeType,
  WorkflowDemoNodeStatus,
  WorkflowDemoCheckState,
  WorkflowDemoThemeId,
  WorkflowDemoViewMode,
  WorkflowDemoTreeNode,
  WorkflowDemoContextMenuState,
  WorkflowDemoDocumentProps,
} from './types/workflowDemo';
