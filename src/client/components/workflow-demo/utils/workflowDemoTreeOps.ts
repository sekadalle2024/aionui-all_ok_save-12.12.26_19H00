import type {
  WorkflowDemoCheckState,
  WorkflowDemoNodeStatus,
  WorkflowDemoTreeNode,
} from '../types/workflowDemo';

export const WORKFLOW_DEMO_STATUS_LABELS: Record<WorkflowDemoNodeStatus, string> = {
  todo: 'À faire',
  'in-progress': 'En cours',
  'in-review': 'En revue',
  validated: 'Validé',
};

export function findDemoNodeById(
  nodes: WorkflowDemoTreeNode[],
  targetId: string
): WorkflowDemoTreeNode | null {
  for (const node of nodes) {
    if (node.id === targetId) return node;
    if (node.children) {
      const found = findDemoNodeById(node.children, targetId);
      if (found) return found;
    }
  }
  return null;
}

export function findDemoNodePath(
  nodes: WorkflowDemoTreeNode[],
  targetId: string,
  trail: WorkflowDemoTreeNode[] = []
): WorkflowDemoTreeNode[] | null {
  for (const node of nodes) {
    const nextTrail = [...trail, node];
    if (node.id === targetId) return nextTrail;
    if (node.children) {
      const found = findDemoNodePath(node.children, targetId, nextTrail);
      if (found) return found;
    }
  }
  return null;
}

export function collectDemoAllNodeIds(nodes: WorkflowDemoTreeNode[]): string[] {
  const ids: string[] = [];
  const walk = (list: WorkflowDemoTreeNode[]) => {
    for (const node of list) {
      ids.push(node.id);
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return ids;
}

export function collectDemoExpandableIds(nodes: WorkflowDemoTreeNode[]): string[] {
  const ids: string[] = [];
  const walk = (list: WorkflowDemoTreeNode[]) => {
    for (const node of list) {
      if (node.children && node.children.length > 0) {
        ids.push(node.id);
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return ids;
}

export function collectDemoSubtreeExpandableIds(node: WorkflowDemoTreeNode): string[] {
  const ids: string[] = [];
  const walk = (current: WorkflowDemoTreeNode) => {
    if (current.children && current.children.length > 0) {
      ids.push(current.id);
      current.children.forEach(walk);
    }
  };
  walk(node);
  return ids;
}

export function collectDemoLeafIds(node: WorkflowDemoTreeNode): string[] {
  if (!node.children || node.children.length === 0) return [node.id];
  return node.children.flatMap(collectDemoLeafIds);
}

export function collectDemoCollections(
  nodes: WorkflowDemoTreeNode[]
): WorkflowDemoTreeNode[] {
  const result: WorkflowDemoTreeNode[] = [];
  const walk = (list: WorkflowDemoTreeNode[]) => {
    for (const node of list) {
      if (node.nodeType === 'collection') {
        result.push(node);
      }
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return result;
}

export function getDemoCheckState(
  node: WorkflowDemoTreeNode,
  checkedIds: Set<string>
): WorkflowDemoCheckState {
  if (!node.children || node.children.length === 0) {
    return checkedIds.has(node.id) ? 'checked' : 'unchecked';
  }
  const leaves = collectDemoLeafIds(node);
  if (leaves.length === 0) {
    return checkedIds.has(node.id) ? 'checked' : 'unchecked';
  }
  let checkedCount = 0;
  for (const id of leaves) {
    if (checkedIds.has(id)) checkedCount++;
  }
  if (checkedCount === 0) {
    return checkedIds.has(node.id) ? 'checked' : 'unchecked';
  }
  if (checkedCount === leaves.length) return 'checked';
  return 'indeterminate';
}

export function demoNodeMatchesSearch(
  node: WorkflowDemoTreeNode,
  rawQuery: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  if (node.label.toLowerCase().includes(q)) return true;
  if (node.roleTag && node.roleTag.toLowerCase().includes(q)) return true;
  if (node.planCode && node.planCode.toLowerCase().includes(q)) return true;
  if (node.children) {
    return node.children.some((child) => demoNodeMatchesSearch(child, q));
  }
  return false;
}

export function countDemoDocumentsInNode(node: WorkflowDemoTreeNode): number {
  let count = node.nodeType === 'document' ? 1 : 0;
  if (node.children) {
    for (const child of node.children) {
      count += countDemoDocumentsInNode(child);
    }
  }
  return count;
}

export function collectDemoDocumentDescendants(
  node: WorkflowDemoTreeNode
): WorkflowDemoTreeNode[] {
  const docs: WorkflowDemoTreeNode[] = [];
  const walk = (current: WorkflowDemoTreeNode) => {
    if (current.nodeType === 'document') {
      docs.push(current);
    }
    if (current.children) {
      current.children.forEach(walk);
    }
  };
  walk(node);
  return docs;
}
