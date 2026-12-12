import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight, Copy, Database, FileText, Folder, FolderOpen, FolderPlus, Layers, Paperclip, Pencil, Plus, SlidersHorizontal, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { ClientIntegratedCommand, DataNodeCategoryId, WorkflowDataNodeConfig, WorkflowTreeNode } from '../types/clientWorkflow';
import { claraAttachmentService } from '../utils/claraAttachmentService';
import { addChildToTreeNode, deleteTreeNodeById, duplicateTreeNodeById, moveTreeNodeById, nextWorkflowNodeId, updateTreeNodeById } from '../utils/clientWorkflowEngine';
import { buildDataNodeSummaryValue, checkDataNodeCompatibility, createCollectionTreeNode, createDataTreeNode, createFolderTreeNode, WORKFLOW_DATA_CATALOG, WORKFLOW_DATA_CATEGORIES, type WorkflowDataCatalogItem } from '../utils/workflowDataNodes';
import { DataIncompatibilityAlertModal, DataNodeInspectorModal } from './DataNodeInspectorModal';
import WorkflowDataIcon from './WorkflowDataIcon';

export interface CommandIntegrationTreeViewProps {
  command: ClientIntegratedCommand;
  onChangeTree: (nextTree: WorkflowTreeNode) => void;
  selectedNodeId?: string | null;
  onSelectNode?: (nodeId: string) => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  node: WorkflowTreeNode;
  isRoot: boolean;
}

interface EditModalState {
  mode: 'edit' | 'add';
  targetNodeId: string;
  name: string;
  value: string;
}

export const CommandIntegrationTreeView: React.FC<CommandIntegrationTreeViewProps> = ({ command, onChangeTree, selectedNodeId, onSelectNode }) => {
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [ctxDataOpen, setCtxDataOpen] = useState(false);
  const [ctxOpenCatId, setCtxOpenCatId] = useState<DataNodeCategoryId | null>('data_manipulation');
  const [editModal, setEditModal] = useState<EditModalState | null>(null);
  const [uploadingNodeId, setUploadingNodeId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dataInspector, setDataInspector] = useState<{
    nodeId?: string;
    nodeName: string;
    targetNodeId?: string;
    targetLabel?: string;
    config: WorkflowDataNodeConfig;
    catalogItem?: WorkflowDataCatalogItem;
  } | null>(null);
  const [incompatibilityAlert, setIncompatibilityAlert] = useState<{
    title: string;
    reason: string;
    suggestion: string;
    nodeLabel?: string;
  } | null>(null);

  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const collectionFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadTargetIdRef = useRef<string | null>(null);
  const pendingCollectionTargetIdRef = useRef<string | null>(null);

  useEffect(() => {
    const onGlobalClick = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        setEditModal(null);
      }
    };
    document.addEventListener('mousedown', onGlobalClick);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onGlobalClick);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  const handleToggleExpand = (nodeId: string) => {
    onChangeTree(
      updateTreeNodeById(command.tree, nodeId, (n) => ({
        ...n,
        expanded: !(n.expanded ?? true),
      }))
    );
  };

  const handleToggleCheck = (nodeId: string) => {
    onChangeTree(
      updateTreeNodeById(command.tree, nodeId, (n) => ({
        ...n,
        checked: !n.checked,
      }))
    );
  };

  const handleOpenContextMenu = (e: React.MouseEvent, node: WorkflowTreeNode, isRoot: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    onSelectNode?.(node.id);
    const menuWidth = 280;
    const menuHeight = 360;
    const clampedX = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const clampedY = Math.min(e.clientY, window.innerHeight - menuHeight - 12);
    setCtxDataOpen(false);
    setContextMenu({
      x: Math.max(8, clampedX),
      y: Math.max(8, clampedY),
      node,
      isRoot,
    });
  };

  const handleTriggerFileUpload = (nodeId: string) => {
    pendingUploadTargetIdRef.current = nodeId;
    setUploadError(null);
    fileInputRef.current?.click();
  };

  const handleTriggerCollectionUpload = (collectionNodeId: string) => {
    pendingCollectionTargetIdRef.current = collectionNodeId;
    setUploadError(null);
    collectionFileInputRef.current?.click();
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const targetId = pendingUploadTargetIdRef.current;
    pendingUploadTargetIdRef.current = null;
    if (!targetId || files.length === 0) return;

    setUploadingNodeId(targetId);
    setUploadError(null);
    try {
      const { attachments, errors } = await claraAttachmentService.processFileAttachments([files[0]]);
      if (attachments.length > 0) {
        const doc = attachments[0];
        onChangeTree(
          updateTreeNodeById(command.tree, targetId, (n) => ({
            ...n,
            checked: true,
            attachment: doc,
            value: n.kind === 'example_item' && !n.value.trim() ? doc.extractedText.slice(0, 600) : n.value || doc.name,
          }))
        );
      }
      if (errors.length > 0) {
        setUploadError(errors.join(' | '));
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur lors du chargement du fichier');
    } finally {
      setUploadingNodeId(null);
    }
  };

  const handleCollectionFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const collectionId = pendingCollectionTargetIdRef.current;
    pendingCollectionTargetIdRef.current = null;
    if (!collectionId || files.length === 0) return;

    setUploadingNodeId(collectionId);
    setUploadError(null);
    try {
      const { attachments, errors } = await claraAttachmentService.processFileAttachments(files);
      if (attachments.length > 0) {
        onChangeTree(
          updateTreeNodeById(command.tree, collectionId, (col) => {
            const newDocNodes: WorkflowTreeNode[] = attachments.map((att) => ({
              id: nextWorkflowNodeId('doc'),
              name: att.name,
              value: att.name,
              kind: 'document_item',
              checked: true,
              expanded: false,
              attachment: att,
              children: [],
            }));
            const nonEmptyExisting = (col.children || []).filter((c) => !(c.kind === 'document_item' && !c.attachment && c.children.length === 0));
            return {
              ...col,
              expanded: true,
              children: [...nonEmptyExisting, ...newDocNodes],
            };
          })
        );
      }
      if (errors.length > 0) {
        setUploadError(errors.join(' | '));
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur lors du chargement de la collection documentaire');
    } finally {
      setUploadingNodeId(null);
    }
  };

  const handleRemoveAttachment = (nodeId: string) => {
    onChangeTree(
      updateTreeNodeById(command.tree, nodeId, (n) => ({
        ...n,
        attachment: null,
        value: n.kind === 'document_item' ? '' : n.value,
      }))
    );
  };

  const handleAttachDataFromContextMenu = (targetNode: WorkflowTreeNode, item: WorkflowDataCatalogItem) => {
    const existing = (targetNode.children || []).find((c) => c.kind === 'data_node' && c.dataConfig?.catalogId === item.catalogId);
    if (existing) {
      onChangeTree(
        updateTreeNodeById(command.tree, targetNode.id, (n) => ({
          ...n,
          children: (n.children || []).filter((c) => c.id !== existing.id),
        }))
      );
      return;
    }

    const compat = checkDataNodeCompatibility(item, targetNode);
    if (!compat.compatible) {
      setContextMenu(null);
      setIncompatibilityAlert({
        title: compat.title,
        reason: compat.reason,
        suggestion: compat.suggestion,
        nodeLabel: targetNode.attachment?.name ? `${targetNode.name} (${targetNode.attachment.name})` : targetNode.name,
      });
      return;
    }

    const dataNode = createDataTreeNode(item);
    onChangeTree(addChildToTreeNode(command.tree, targetNode.id, dataNode));
    setContextMenu(null);
  };

  const handleSaveDataInspector = (nextConfig: WorkflowDataNodeConfig) => {
    if (!dataInspector) return;
    if (dataInspector.nodeId) {
      onChangeTree(
        updateTreeNodeById(command.tree, dataInspector.nodeId, (n) => ({
          ...n,
          value: buildDataNodeSummaryValue(nextConfig),
          dataConfig: nextConfig,
        }))
      );
      return;
    }

    if (dataInspector.targetNodeId && dataInspector.catalogItem) {
      const created = createDataTreeNode(dataInspector.catalogItem);
      created.dataConfig = nextConfig;
      created.value = buildDataNodeSummaryValue(nextConfig);
      onChangeTree(addChildToTreeNode(command.tree, dataInspector.targetNodeId, created));
    }
  };

  const handleSaveEditModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;
    const trimmedName = editModal.name.trim();
    if (!trimmedName) return;

    if (editModal.mode === 'edit') {
      onChangeTree(
        updateTreeNodeById(command.tree, editModal.targetNodeId, (n) => ({
          ...n,
          name: trimmedName,
          value: editModal.value,
        }))
      );
    } else {
      const newNode: WorkflowTreeNode = {
        id: nextWorkflowNodeId('custom'),
        name: trimmedName,
        value: editModal.value,
        kind: 'command',
        checked: true,
        expanded: false,
        children: [],
      };
      onChangeTree(addChildToTreeNode(command.tree, editModal.targetNodeId, newNode));
    }
    setEditModal(null);
  };

  const renderNodeIcon = (node: WorkflowTreeNode, isExpanded: boolean) => {
    if (node.kind === 'data_node') {
      return (
        <button
          type='button'
          onClick={(e) => {
            e.stopPropagation();
            if (node.dataConfig) {
              setDataInspector({
                nodeId: node.id,
                nodeName: node.name,
                config: node.dataConfig,
              });
            }
          }}
          title='Cliquer sur l’icône pour afficher / éditer les Variables et Restrictions'
          className='flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] cursor-pointer transition-colors'
        >
          <WorkflowDataIcon iconKey={node.dataConfig?.iconKey || 'database'} className='h-3 w-3' />
        </button>
      );
    }
    if (node.kind === 'doc_collection') {
      return <Layers className='h-3.5 w-3.5 shrink-0 text-violet-500' />;
    }
    if (node.kind === 'folder_group') {
      return isExpanded ? <FolderOpen className='h-3.5 w-3.5 shrink-0 text-amber-500' /> : <Folder className='h-3.5 w-3.5 shrink-0 text-amber-500' />;
    }
    if (node.kind === 'document_item') {
      return <Paperclip className='h-3.5 w-3.5 shrink-0 text-[var(--cp-accent-bg)]' />;
    }
    if (node.kind === 'example_item') {
      return <Sparkles className='h-3.5 w-3.5 shrink-0 text-amber-500' />;
    }
    if (node.kind === 'command' && node.children.length === 0) {
      return <FileText className='h-3.5 w-3.5 shrink-0 text-[var(--cp-text-muted)]' />;
    }
    return isExpanded ? <FolderOpen className='h-3.5 w-3.5 shrink-0 text-[var(--cp-accent-bg)]' /> : <Folder className='h-3.5 w-3.5 shrink-0 text-[var(--cp-text-secondary)]' />;
  };

  const renderTreeNode = (node: WorkflowTreeNode, isRoot = false): React.ReactNode => {
    const hasChildren = node.children.length > 0;
    const isExpanded = node.expanded ?? true;
    const isDocOrExample = node.kind === 'document_item' || node.kind === 'example_item';
    const isUploading = uploadingNodeId === node.id;
    const isSelectedTarget = selectedNodeId === node.id;

    return (
      <div key={node.id} className='select-none'>
        <div onClick={() => onSelectNode?.(node.id)} onContextMenu={(e) => handleOpenContextMenu(e, node, isRoot)} className={`group flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors cursor-context-menu ${isSelectedTarget ? 'bg-[var(--cp-accent-soft-bg)]/60 ring-1 ring-[var(--cp-accent-bg)]/50' : 'hover:bg-[var(--cp-sidebar-hover)]'} ${node.checked ? 'text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-muted)] opacity-60'}`}>
          {/* Expand / Collapse caret or bullet */}
          {hasChildren ? (
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                handleToggleExpand(node.id);
              }}
              className='flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-[var(--cp-surface-bg)] cursor-pointer text-[var(--cp-text-muted)]'
              aria-label={isExpanded ? 'Replier' : 'Déplier'}
            >
              {isExpanded ? <ChevronDown className='h-3.5 w-3.5' /> : <ChevronRight className='h-3.5 w-3.5' />}
            </button>
          ) : (
            <span className='flex h-4 w-4 shrink-0 items-center justify-center text-[10px] text-[var(--cp-text-muted)]'>•</span>
          )}

          {/* Checkbox */}
          <button
            type='button'
            onClick={(e) => {
              e.stopPropagation();
              handleToggleCheck(node.id);
            }}
            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer ${node.checked ? 'border-[var(--cp-accent-bg)] cp-accent-btn' : 'border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)]'}`}
            aria-label={`Activer ou désactiver ${node.name}`}
          >
            {node.checked && <Check className='h-2.5 w-2.5' />}
          </button>

          {/* Icon (clickable for DATA nodes) */}
          {renderNodeIcon(node, isExpanded)}

          {/* Node Name */}
          <span className={`${isRoot || node.kind === 'phase' || node.kind === 'etape' || node.kind === 'documents_group' || node.kind === 'examples_group' || node.kind === 'folder_group' || node.kind === 'doc_collection' || node.kind === 'data_node' ? 'font-semibold' : 'font-medium'} truncate max-w-[260px]`} title={node.name}>
            {node.name}
          </span>

          {/* Node Value */}
          {node.value && (
            <span className='font-mono text-[11px] text-[var(--cp-text-secondary)] bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)] rounded px-1.5 py-0.5 truncate max-w-[260px]' title={node.value}>
              {node.kind === 'data_node' ? node.value : `= ${node.value}`}
            </span>
          )}

          {/* DATA Node quick Variables & Restriction pill-free button */}
          {node.kind === 'data_node' && node.dataConfig && (
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                if (node.dataConfig) {
                  setDataInspector({
                    nodeId: node.id,
                    nodeName: node.name,
                    config: node.dataConfig,
                  });
                }
              }}
              className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--cp-accent-bg)] hover:border-[var(--cp-accent-bg)] cursor-pointer'
              title='Variables & Restrictions'
            >
              <SlidersHorizontal className='h-2.5 w-2.5' />
              <span>Variables</span>
            </button>
          )}

          {/* Multi-file bundle upload for Collection documentaire */}
          {node.kind === 'doc_collection' && (
            <button
              type='button'
              disabled={isUploading}
              onClick={(e) => {
                e.stopPropagation();
                handleTriggerCollectionUpload(node.id);
              }}
              className='inline-flex items-center gap-1 rounded-md border border-violet-500/35 bg-violet-500/10 px-2 py-0.5 text-[10.5px] font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 cursor-pointer transition-colors'
              title='Importer plusieurs documents dans cette collection documentaire'
            >
              <Upload className='h-2.5 w-2.5' />
              <span>{isUploading ? 'Import…' : 'Importer lot'}</span>
            </button>
          )}

          {/* Add child document quickly in Folder */}
          {node.kind === 'folder_group' && (
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                onChangeTree(
                  addChildToTreeNode(command.tree, node.id, {
                    id: nextWorkflowNodeId('doc'),
                    name: `Document ${node.children.length + 1}`,
                    value: '',
                    kind: 'document_item',
                    checked: true,
                    expanded: false,
                    attachment: null,
                    children: [],
                  })
                );
              }}
              className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer'
              title='Ajouter un emplacement de document dans ce dossier'
            >
              <Plus className='h-2.5 w-2.5' />
              <span>Pièce</span>
            </button>
          )}

          {/* Attachment Controls for Document 1..3 & Exemple de reference 1..3 */}
          {isDocOrExample && (
            <div className='flex items-center gap-1.5 ml-1' onClick={(e) => e.stopPropagation()}>
              {node.attachment ? (
                <span className='inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300'>
                  <Paperclip className='h-2.5 w-2.5 shrink-0' />
                  <span className='max-w-[140px] truncate'>{node.attachment.name}</span>
                  <button type='button' onClick={() => handleRemoveAttachment(node.id)} title='Retirer le document persistant' className='ml-0.5 rounded hover:bg-red-500/20 hover:text-red-500 cursor-pointer p-0.5'>
                    <X className='h-2.5 w-2.5' />
                  </button>
                </span>
              ) : (
                <button type='button' disabled={isUploading} onClick={() => handleTriggerFileUpload(node.id)} className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] hover:border-[var(--cp-accent-bg)] cursor-pointer transition-colors' title={node.kind === 'document_item' ? 'Joindre un document persistant à cette commande' : 'Charger un document exemple de référence'}>
                  <Upload className='h-2.5 w-2.5' />
                  <span>{isUploading ? 'Extraction…' : 'Joindre fichier'}</span>
                </button>
              )}
            </div>
          )}

          {/* Hover quick actions */}
          <div className='ml-auto flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity' onClick={(e) => e.stopPropagation()}>
            <button
              type='button'
              onClick={() =>
                setEditModal({
                  mode: 'edit',
                  targetNodeId: node.id,
                  name: node.name,
                  value: node.value,
                })
              }
              className='rounded p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-surface-bg)] hover:text-[var(--cp-text-primary)] cursor-pointer'
              title='Modifier le nœud (ou clic droit)'
            >
              <Pencil className='h-3 w-3' />
            </button>
            <button
              type='button'
              onClick={() =>
                setEditModal({
                  mode: 'add',
                  targetNodeId: node.id,
                  name: '',
                  value: '',
                })
              }
              className='rounded p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-surface-bg)] hover:text-[var(--cp-text-primary)] cursor-pointer'
              title='Ajouter un sous-nœud'
            >
              <Plus className='h-3 w-3' />
            </button>
          </div>
        </div>

        {/* Recursive Children with crisp vertical TreeView guide lines */}
        {hasChildren && isExpanded && <div className='ml-3.5 border-l border-[var(--cp-border-subtle)] pl-3 mt-0.5 space-y-0.5'>{node.children.map((child) => renderTreeNode(child, false))}</div>}
      </div>
    );
  };

  return (
    <div className='space-y-2'>
      <input ref={fileInputRef} type='file' accept='.pdf,.doc,.docx,.xls,.xlsx,.xlsm,.csv,.txt,.json,.md' onChange={(e) => void handleFilePicked(e)} className='hidden' />
      <input ref={collectionFileInputRef} type='file' multiple accept='.pdf,.doc,.docx,.xls,.xlsx,.xlsm,.csv,.txt,.json,.md' onChange={(e) => void handleCollectionFilesPicked(e)} className='hidden' />

      <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-3 overflow-x-auto'>
        <div className='mb-2 flex items-center justify-between gap-2 text-[11px] text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)] pb-2'>
          <span>Clic droit : Ajouter [DATA], Dossier, Collection documentaire, Modifier, Dupliquer…</span>
          <span className='font-mono text-[10px] opacity-80'>Route 52 · [DATA]</span>
        </div>
        {uploadError && <div className='mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-600 dark:text-red-400'>{uploadError}</div>}
        {renderTreeNode(command.tree, true)}
      </div>

      {/* Right-Click Context Menu Portal */}
      {contextMenu &&
        ReactDOM.createPortal(
          <div ref={contextMenuRef} style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, zIndex: 9999 }} className='w-72 max-h-[75vh] overflow-y-auto rounded-xl cp-popover py-1.5 text-xs text-[var(--cp-text-primary)] shadow-xl'>
            <div className='px-3 py-1.5 text-[10.5px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)] truncate'>{contextMenu.node.name}</div>

            <button
              type='button'
              onClick={() => {
                const target = contextMenu.node;
                setContextMenu(null);
                setEditModal({
                  mode: 'edit',
                  targetNodeId: target.id,
                  name: target.name,
                  value: target.value,
                });
              }}
              className='w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
            >
              <Pencil className='h-3.5 w-3.5 text-[var(--cp-accent-bg)]' />
              <span>Modifier</span>
            </button>

            <button
              type='button'
              onClick={() => {
                const target = contextMenu.node;
                setContextMenu(null);
                setEditModal({
                  mode: 'add',
                  targetNodeId: target.id,
                  name: '',
                  value: '',
                });
              }}
              className='w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
            >
              <Plus className='h-3.5 w-3.5 text-emerald-500' />
              <span>Ajouter node</span>
            </button>

            <button
              type='button'
              onClick={() => {
                const target = contextMenu.node;
                setContextMenu(null);
                onChangeTree(addChildToTreeNode(command.tree, target.id, createFolderTreeNode('Dossier pièces audit')));
              }}
              className='w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
            >
              <FolderPlus className='h-3.5 w-3.5 text-amber-500' />
              <span>Ajouter Dossier</span>
            </button>

            <button
              type='button'
              onClick={() => {
                const target = contextMenu.node;
                setContextMenu(null);
                onChangeTree(addChildToTreeNode(command.tree, target.id, createCollectionTreeNode('Collection documentaire')));
              }}
              className='w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
            >
              <Layers className='h-3.5 w-3.5 text-violet-500' />
              <span>Ajouter Collection documentaire</span>
            </button>

            {/* Expandable [DATA] Category Selector right inside Right-Click Context Menu */}
            {contextMenu.node.kind !== 'data_node' && (
              <>
                <div className='my-1 border-t border-[var(--cp-border-subtle)]' />
                <button type='button' onClick={() => setCtxDataOpen((v) => !v)} className='w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left font-semibold text-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                  <span className='flex items-center gap-2'>
                    <Database className='h-3.5 w-3.5' />
                    <span>Ajouter [DATA] par catégorie</span>
                  </span>
                  {ctxDataOpen ? <ChevronDown className='h-3.5 w-3.5' /> : <ChevronRight className='h-3.5 w-3.5' />}
                </button>

                {ctxDataOpen && (
                  <div className='mx-2 my-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/70 divide-y divide-[var(--cp-border-subtle)]/70 max-h-60 overflow-y-auto'>
                    {WORKFLOW_DATA_CATEGORIES.map((cat) => {
                      const catItems = WORKFLOW_DATA_CATALOG.filter((i) => i.categoryId === cat.id);
                      const isCatOpen = ctxOpenCatId === cat.id;
                      return (
                        <div key={cat.id}>
                          <button type='button' onClick={() => setCtxOpenCatId((prev) => (prev === cat.id ? null : cat.id))} className='w-full px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-left text-[11px] font-semibold hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                            <span className='truncate'>
                              {cat.code}. {cat.label}
                            </span>
                            {isCatOpen ? <ChevronDown className='h-3 w-3 shrink-0' /> : <ChevronRight className='h-3 w-3 shrink-0' />}
                          </button>

                          {isCatOpen && (
                            <div className='bg-[var(--cp-surface-bg)]/70 divide-y divide-[var(--cp-border-subtle)]/50'>
                              {catItems.map((item) => {
                                const alreadyAttached = (contextMenu.node.children || []).some((c) => c.kind === 'data_node' && c.dataConfig?.catalogId === item.catalogId);
                                const compat = checkDataNodeCompatibility(item, contextMenu.node);
                                return (
                                  <div key={item.catalogId} className='flex items-center gap-1.5 px-2.5 py-1.5 hover:bg-[var(--cp-sidebar-hover)]'>
                                    <button type='button' onClick={() => handleAttachDataFromContextMenu(contextMenu.node, item)} className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border cursor-pointer ${alreadyAttached ? 'border-[var(--cp-accent-bg)] cp-accent-btn' : !compat.compatible ? 'border-red-400/70 bg-red-500/10' : 'border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)]'}`} title={alreadyAttached ? 'Retirer' : 'Attacher au nœud'}>
                                      {alreadyAttached && <Check className='h-2.5 w-2.5' />}
                                    </button>
                                    <button
                                      type='button'
                                      onClick={() => {
                                        const target = contextMenu.node;
                                        setContextMenu(null);
                                        setDataInspector({
                                          nodeName: item.name,
                                          targetNodeId: target.id,
                                          targetLabel: target.attachment?.name ? `${target.name} (${target.attachment.name})` : target.name,
                                          catalogItem: item,
                                          config: {
                                            catalogId: item.catalogId,
                                            categoryId: item.categoryId,
                                            iconKey: item.iconKey,
                                            description: item.description,
                                            restriction: item.restriction,
                                            executionStrategy: item.executionStrategy,
                                            variables: item.defaultVariables.map((v) => ({ ...v })),
                                            jsonEntries: item.defaultJsonEntries?.map((e) => ({ ...e })),
                                          },
                                        });
                                      }}
                                      title='Voir Variables & Restrictions'
                                      className='p-0.5 rounded hover:bg-[var(--cp-canvas-bg)] cursor-pointer shrink-0'
                                    >
                                      <WorkflowDataIcon iconKey={item.iconKey} className='h-3 w-3' />
                                    </button>
                                    <button type='button' onClick={() => handleAttachDataFromContextMenu(contextMenu.node, item)} className='flex-1 text-left text-[11px] truncate cursor-pointer'>
                                      {item.shortLabel}
                                      {!compat.compatible && <span className='ml-1 text-[9.5px] text-red-500'>(incompatible)</span>}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            <div className='my-1 border-t border-[var(--cp-border-subtle)]' />

            <button
              type='button'
              disabled={contextMenu.isRoot}
              onClick={() => {
                const id = contextMenu.node.id;
                setContextMenu(null);
                if (!contextMenu.isRoot) {
                  onChangeTree(duplicateTreeNodeById(command.tree, id));
                }
              }}
              className='w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
            >
              <Copy className='h-3.5 w-3.5 text-sky-500' />
              <span>Dupliquer node</span>
            </button>

            <button
              type='button'
              disabled={contextMenu.isRoot}
              onClick={() => {
                const id = contextMenu.node.id;
                setContextMenu(null);
                if (!contextMenu.isRoot) {
                  onChangeTree(moveTreeNodeById(command.tree, id, 'up'));
                }
              }}
              className='w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
            >
              <ArrowUp className='h-3.5 w-3.5 text-[var(--cp-text-secondary)]' />
              <span>Monter</span>
            </button>

            <button
              type='button'
              disabled={contextMenu.isRoot}
              onClick={() => {
                const id = contextMenu.node.id;
                setContextMenu(null);
                if (!contextMenu.isRoot) {
                  onChangeTree(moveTreeNodeById(command.tree, id, 'down'));
                }
              }}
              className='w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
            >
              <ArrowDown className='h-3.5 w-3.5 text-[var(--cp-text-secondary)]' />
              <span>Descendre</span>
            </button>

            <div className='my-1 border-t border-[var(--cp-border-subtle)]' />

            <button
              type='button'
              disabled={contextMenu.isRoot}
              onClick={() => {
                const id = contextMenu.node.id;
                setContextMenu(null);
                if (!contextMenu.isRoot) {
                  onChangeTree(deleteTreeNodeById(command.tree, id));
                }
              }}
              className='w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
            >
              <Trash2 className='h-3.5 w-3.5' />
              <span>Supprimer node</span>
            </button>
          </div>,
          document.body
        )}

      {/* Edit / Add Node Modal */}
      {editModal &&
        ReactDOM.createPortal(
          <div className='fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 px-4'>
            <form onSubmit={handleSaveEditModal} className='w-full max-w-md rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-5 shadow-xl space-y-4'>
              <div className='flex items-center justify-between'>
                <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>{editModal.mode === 'edit' ? 'Modifier le nœud' : 'Ajouter un nouveau nœud'}</h3>
                <button type='button' onClick={() => setEditModal(null)} className='rounded-lg p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                  <X className='h-4 w-4' />
                </button>
              </div>

              <div className='space-y-3'>
                <div>
                  <label className='block text-xs font-medium text-[var(--cp-text-secondary)] mb-1'>Nom du node</label>
                  <input type='text' autoFocus required value={editModal.name} onChange={(e) => setEditModal((prev) => (prev ? { ...prev, name: e.target.value } : null))} placeholder='Ex. : [Directive] ou Commande A' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>

                <div>
                  <label className='block text-xs font-medium text-[var(--cp-text-secondary)] mb-1'>Valeur (référence / contenu)</label>
                  <textarea rows={3} value={editModal.value} onChange={(e) => setEditModal((prev) => (prev ? { ...prev, value: e.target.value } : null))} placeholder='Valeur de référence pour la commande ou exemple LLM...' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 font-mono text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>
              </div>

              <div className='flex items-center justify-end gap-2 pt-1'>
                <button type='button' onClick={() => setEditModal(null)} className='rounded-lg border border-[var(--cp-border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                  Annuler
                </button>
                <button type='submit' className='rounded-lg cp-accent-btn px-4 py-1.5 text-xs font-semibold cursor-pointer'>
                  Enregistrer
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* DATA Variables & Restrictions Inspector Modal */}
      <DataNodeInspectorModal open={Boolean(dataInspector)} nodeName={dataInspector?.nodeName || ''} config={dataInspector?.config || null} targetLabel={dataInspector?.targetLabel} onClose={() => setDataInspector(null)} onSave={handleSaveDataInspector} />

      {/* Incompatibility Alert Modal */}
      <DataIncompatibilityAlertModal alert={incompatibilityAlert} onClose={() => setIncompatibilityAlert(null)} />
    </div>
  );
};

export default CommandIntegrationTreeView;
