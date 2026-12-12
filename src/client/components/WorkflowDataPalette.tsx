import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, ChevronDown, ChevronRight, Database, FolderPlus, Layers, ShieldAlert, SlidersHorizontal } from 'lucide-react';
import type { DataNodeCategoryId, WorkflowDataNodeConfig, WorkflowTreeNode } from '../types/clientWorkflow';
import { addChildToTreeNode, updateTreeNodeById } from '../utils/clientWorkflowEngine';
import { buildDataNodeSummaryValue, checkDataNodeCompatibility, collectSelectableTargetNodes, createCollectionTreeNode, createDataTreeNode, createFolderTreeNode, findTreeNodeById, getDataCatalogItem, WORKFLOW_DATA_CATALOG, WORKFLOW_DATA_CATEGORIES, type WorkflowDataCatalogItem } from '../utils/workflowDataNodes';
import { DataIncompatibilityAlertModal, DataNodeInspectorModal } from './DataNodeInspectorModal';
import WorkflowDataIcon from './WorkflowDataIcon';

export interface WorkflowDataPaletteProps {
  tree: WorkflowTreeNode;
  selectedTargetId?: string | null;
  onSelectTargetId?: (id: string) => void;
  onChangeTree: (nextTree: WorkflowTreeNode) => void;
  compact?: boolean;
  defaultOpen?: boolean;
  title?: string;
}

export const WorkflowDataPalette: React.FC<WorkflowDataPaletteProps> = ({ tree, selectedTargetId, onSelectTargetId, onChangeTree, compact = false, defaultOpen = false, title = 'Catégories [DATA] & Context Engineering' }) => {
  const [sectionOpen, setSectionOpen] = useState<boolean>(defaultOpen);
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    data_manipulation: true,
    data_extraction: false,
    data_prompt: false,
  });
  const [searchFilter, setSearchFilter] = useState('');
  const [inspectorState, setInspectorState] = useState<{
    nodeName: string;
    config: WorkflowDataNodeConfig;
    attachedNodeId?: string;
    catalogItem?: WorkflowDataCatalogItem;
  } | null>(null);
  const [incompatibilityAlert, setIncompatibilityAlert] = useState<{
    title: string;
    reason: string;
    suggestion: string;
    nodeLabel?: string;
  } | null>(null);

  const selectableTargets = useMemo(() => collectSelectableTargetNodes(tree), [tree]);

  const effectiveTargetId = useMemo(() => {
    if (selectedTargetId && selectableTargets.some((t) => t.id === selectedTargetId)) {
      return selectedTargetId;
    }
    const firstDoc = selectableTargets.find((t) => t.kind === 'document_item' || t.kind === 'doc_collection' || t.kind === 'folder_group');
    if (firstDoc) return firstDoc.id;
    const firstEtape = selectableTargets.find((t) => t.kind === 'etape');
    return firstEtape?.id || selectableTargets[0]?.id || tree.id;
  }, [selectedTargetId, selectableTargets, tree.id]);

  const targetNode = useMemo(() => findTreeNodeById(tree, effectiveTargetId) || tree, [tree, effectiveTargetId]);

  const attachedByCatalogOnTarget = useMemo(() => {
    const map = new Map<string, WorkflowTreeNode>();
    for (const child of targetNode.children || []) {
      if (child.kind === 'data_node' && child.dataConfig?.catalogId) {
        map.set(child.dataConfig.catalogId, child);
      }
    }
    return map;
  }, [targetNode]);

  const filteredCategories = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return WORKFLOW_DATA_CATEGORIES.map((cat) => {
      const items = WORKFLOW_DATA_CATALOG.filter((item) => item.categoryId === cat.id).filter((item) => {
        if (!q) return true;
        return item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || cat.label.toLowerCase().includes(q);
      });
      return { cat, items };
    }).filter(({ items }) => items.length > 0);
  }, [searchFilter]);

  const toggleCategory = (catId: DataNodeCategoryId) => {
    setOpenCategories((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleToggleAttachCatalogItem = (item: WorkflowDataCatalogItem) => {
    const existingChild = attachedByCatalogOnTarget.get(item.catalogId);
    if (existingChild) {
      onChangeTree(
        updateTreeNodeById(tree, targetNode.id, (n) => ({
          ...n,
          children: (n.children || []).filter((c) => c.id !== existingChild.id),
        }))
      );
      return;
    }

    const compat = checkDataNodeCompatibility(item, targetNode);
    if (!compat.compatible) {
      setIncompatibilityAlert({
        title: compat.title,
        reason: compat.reason,
        suggestion: compat.suggestion,
        nodeLabel: targetNode.attachment?.name ? `${targetNode.name} (${targetNode.attachment.name})` : targetNode.name,
      });
      return;
    }

    const dataNode = createDataTreeNode(item);
    onChangeTree(addChildToTreeNode(tree, targetNode.id, dataNode));
  };

  const handleAddContainer = (kind: 'folder' | 'collection') => {
    const newNode = kind === 'folder' ? createFolderTreeNode('Dossier pièces audit') : createCollectionTreeNode('Collection documentaire');
    const etapeOrDocsTarget = selectableTargets.find((t) => t.kind === 'documents_group')?.id || selectableTargets.find((t) => t.kind === 'etape')?.id || tree.id;
    onChangeTree(addChildToTreeNode(tree, etapeOrDocsTarget, newNode));
    onSelectTargetId?.(newNode.id);
  };

  const handleOpenIconInspector = (item: WorkflowDataCatalogItem) => {
    const attached = attachedByCatalogOnTarget.get(item.catalogId);
    if (attached && attached.dataConfig) {
      setInspectorState({
        nodeName: attached.name,
        config: attached.dataConfig,
        attachedNodeId: attached.id,
        catalogItem: item,
      });
      return;
    }

    const tempConfig: WorkflowDataNodeConfig = {
      catalogId: item.catalogId,
      categoryId: item.categoryId,
      iconKey: item.iconKey,
      description: item.description,
      restriction: item.restriction,
      executionStrategy: item.executionStrategy,
      variables: item.defaultVariables.map((v) => ({ ...v })),
      jsonEntries: item.defaultJsonEntries?.map((e) => ({ ...e })),
    };
    setInspectorState({
      nodeName: item.name,
      config: tempConfig,
      catalogItem: item,
    });
  };

  const handleSaveInspector = (nextConfig: WorkflowDataNodeConfig) => {
    if (!inspectorState) return;
    if (inspectorState.attachedNodeId) {
      onChangeTree(
        updateTreeNodeById(tree, inspectorState.attachedNodeId, (n) => ({
          ...n,
          value: buildDataNodeSummaryValue(nextConfig),
          dataConfig: nextConfig,
        }))
      );
      return;
    }

    // Attach newly configured [DATA] node after compatibility check
    const catalogItem = inspectorState.catalogItem || getDataCatalogItem(nextConfig.catalogId);
    if (catalogItem) {
      const compat = checkDataNodeCompatibility(catalogItem, targetNode);
      if (!compat.compatible) {
        setIncompatibilityAlert({
          title: compat.title,
          reason: compat.reason,
          suggestion: compat.suggestion,
          nodeLabel: targetNode.attachment?.name ? `${targetNode.name} (${targetNode.attachment.name})` : targetNode.name,
        });
        return;
      }
      const created = createDataTreeNode(catalogItem);
      created.dataConfig = nextConfig;
      created.value = buildDataNodeSummaryValue(nextConfig);
      onChangeTree(addChildToTreeNode(tree, targetNode.id, created));
    }
  };

  const totalAttachedCount = attachedByCatalogOnTarget.size;

  return (
    <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 overflow-hidden'>
      {/* Collapsible Header */}
      <div className='px-3 py-2.5 bg-[var(--cp-surface-bg)] flex items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)]'>
        <button type='button' onClick={() => setSectionOpen((v) => !v)} className='flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer'>
          {sectionOpen ? <ChevronDown className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='h-3.5 w-3.5 text-[var(--cp-text-muted)] shrink-0' />}
          <Database className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' />
          <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{title}</span>
          {totalAttachedCount > 0 && <span className='rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums shrink-0'>{totalAttachedCount} actif(s)</span>}
        </button>

        <div className='flex items-center gap-1 shrink-0'>
          <button type='button' onClick={() => handleAddContainer('folder')} title='Ajouter un Dossier dans le TreeView' className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[10.5px] font-medium text-[var(--cp-text-secondary)] cursor-pointer'>
            <FolderPlus className='h-3 w-3' />
            {!compact && <span>Dossier</span>}
          </button>
          <button type='button' onClick={() => handleAddContainer('collection')} title='Ajouter une Collection documentaire (bundle multi-documents)' className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[10.5px] font-medium text-[var(--cp-text-secondary)] cursor-pointer'>
            <Layers className='h-3 w-3 text-violet-500' />
            <span>{compact ? 'Collection' : 'Collection doc.'}</span>
          </button>
        </div>
      </div>

      {sectionOpen && (
        <div className='p-3 space-y-3'>
          {/* Target Node Picker + Search */}
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
            <div>
              <label className='block text-[10px] font-medium text-[var(--cp-text-muted)] mb-1'>Cible dans le TreeView (Document / Dossier / Collection / Workflow)</label>
              <select value={effectiveTargetId} onChange={(e) => onSelectTargetId?.(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)] cursor-pointer'>
                {selectableTargets.map((t) => (
                  <option key={t.id} value={t.id} className='bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)]'>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className='block text-[10px] font-medium text-[var(--cp-text-muted)] mb-1'>Filtrer une opération [DATA]</label>
              <input type='text' value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)} placeholder='Rechercher SQL, Filter, RAG, JSON...' className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-[11px] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
            </div>
          </div>

          <div className='text-[10.5px] text-[var(--cp-text-muted)] flex items-center gap-1.5 px-1'>
            <AlertCircle className='h-3 w-3 text-[var(--cp-accent-bg)] shrink-0' />
            <span>Cochez une case pour attacher le nœud [DATA] à la cible ; cliquez sur l’icône spécifique pour ouvrir ses Variables et Restrictions.</span>
          </div>

          {/* Collapsible Category Accordions */}
          <div className='space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5'>
            {filteredCategories.map(({ cat, items }) => {
              const isOpen = searchFilter.trim().length > 0 ? true : Boolean(openCategories[cat.id]);
              const activeCountInCat = items.filter((item) => attachedByCatalogOnTarget.has(item.catalogId)).length;

              return (
                <div key={cat.id} className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden'>
                  <button type='button' onClick={() => toggleCategory(cat.id)} className='w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--cp-sidebar-hover)] cursor-pointer transition-colors'>
                    <div className='flex items-center gap-2 min-w-0'>
                      {isOpen ? <ChevronDown className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='h-3.5 w-3.5 text-[var(--cp-text-muted)] shrink-0' />}
                      <span className='font-mono text-[10px] font-bold text-[var(--cp-accent-bg)] shrink-0'>{cat.code}.</span>
                      <span className='text-[11.5px] font-semibold text-[var(--cp-text-primary)] truncate'>{cat.label}</span>
                    </div>
                    <div className='flex items-center gap-1.5 shrink-0'>
                      {activeCountInCat > 0 && <span className='rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums'>{activeCountInCat}</span>}
                      <span className='text-[10px] text-[var(--cp-text-muted)] tabular-nums'>{items.length}</span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className='border-t border-[var(--cp-border-subtle)] divide-y divide-[var(--cp-border-subtle)]/60 bg-[var(--cp-canvas-bg)]/35'>
                      {items.map((item) => {
                        const attachedNode = attachedByCatalogOnTarget.get(item.catalogId);
                        const isChecked = Boolean(attachedNode);
                        const compatPreview = checkDataNodeCompatibility(item, targetNode);

                        return (
                          <div key={item.catalogId} className='px-2.5 py-2 flex items-start gap-2 hover:bg-[var(--cp-sidebar-hover)]/50 transition-colors'>
                            {/* Checkbox */}
                            <button type='button' onClick={() => handleToggleAttachCatalogItem(item)} title={isChecked ? `Retirer ${item.name} de ${targetNode.name}` : `Attacher ${item.name} à ${targetNode.name}`} className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer ${isChecked ? 'border-[var(--cp-accent-bg)] cp-accent-btn' : !compatPreview.compatible ? 'border-red-400/70 bg-red-500/10' : 'border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)]'}`}>
                              {isChecked && <Check className='h-2.5 w-2.5' />}
                            </button>

                            {/* Clickable Specific Icon (declines Variables & Restriction) */}
                            <button type='button' onClick={() => handleOpenIconInspector(item)} title={`Cliquer pour ouvrir les Variables & Restrictions de ${item.name}`} className='mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] cursor-pointer transition-colors'>
                              <WorkflowDataIcon iconKey={item.iconKey} className='h-3.5 w-3.5' />
                            </button>

                            {/* Label + Description + Restriction Alert hint */}
                            <div className='min-w-0 flex-1 space-y-0.5'>
                              <div className='flex flex-wrap items-center gap-1.5'>
                                <span className='text-[11.5px] font-semibold text-[var(--cp-text-primary)]'>{item.name}</span>
                                {!compatPreview.compatible && (
                                  <span className='inline-flex items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-red-600 dark:text-red-400'>
                                    <ShieldAlert className='h-2.5 w-2.5' />
                                    Incompatible sur cible
                                  </span>
                                )}
                                {isChecked && (
                                  <button type='button' onClick={() => handleOpenIconInspector(item)} className='inline-flex items-center gap-1 rounded border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--cp-accent-bg)] hover:border-[var(--cp-accent-bg)] cursor-pointer'>
                                    <SlidersHorizontal className='h-2.5 w-2.5' />
                                    <span>Variables</span>
                                  </button>
                                )}
                              </div>
                              <p className='text-[10.5px] text-[var(--cp-text-muted)] leading-snug line-clamp-2'>{item.description}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Inspector Modal (opened on Icon click or Variables button) */}
      <DataNodeInspectorModal open={Boolean(inspectorState)} nodeName={inspectorState?.nodeName || ''} config={inspectorState?.config || null} targetLabel={targetNode.attachment?.name ? `${targetNode.name} (${targetNode.attachment.name})` : targetNode.name} onClose={() => setInspectorState(null)} onSave={handleSaveInspector} />

      {/* Incompatibility Alert Modal */}
      <DataIncompatibilityAlertModal alert={incompatibilityAlert} onClose={() => setIncompatibilityAlert(null)} />
    </div>
  );
};

export default WorkflowDataPalette;
