import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, ChevronRight, Code2, Copy, FileText, Folder, FolderOpen, Hash, Layers, ListChecks, Maximize2, Minimize2, MoveHorizontal, Paperclip, Pencil, Plus, Search, Sparkles, Terminal, Trash2, Upload, X } from 'lucide-react';
import { clientApi } from '../api';
import type { ClientUser } from '../types';
import type { ClientIntegratedCommand, WorkflowTreeNode, WorkflowTreeNodeKind } from '../types/clientWorkflow';
import { claraAttachmentService } from '../utils/claraAttachmentService';
import { addChildToTreeNode, appendThreeEmptyVariableLines, CLIENT_WORKFLOWS_UPDATED_EVENT, cloneTreeNodeWithNewIds, createEmptyClientCommand, deleteTreeNodeById, duplicateTreeNodeById, extractCommandLinesAndResources, generateAllModesFromCommand, generateCollaborativeReference, loadClientWorkflowsLocal, moveTreeNodeById, nextWorkflowNodeId, saveClientWorkflowsLocal, syncTreeHierarchyLabels, updateTreeNodeById } from '../utils/clientWorkflowEngine';

export interface CommandUpdateViewProps {
  user: ClientUser;
  onBackToChat: () => void;
  onOpenBuilder: () => void;
  embedded?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void | Promise<void>;
}

type RubriqueKey = 'code' | 'categorie' | 'etape' | 'commandes' | 'documents' | 'exemples' | 'modes';

interface ContextMenuState {
  x: number;
  y: number;
  commandId: string;
  node: WorkflowTreeNode;
  isRoot: boolean;
}

interface NodeModalState {
  mode: 'edit' | 'add';
  commandId: string;
  targetNodeId: string;
  name: string;
  value: string;
  kind: WorkflowTreeNodeKind;
}

function findNodeById(node: WorkflowTreeNode, id: string | null): WorkflowTreeNode | null {
  if (!id) return null;
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

function countCheckedNodes(node: WorkflowTreeNode): number {
  let count = node.checked ? 1 : 0;
  for (const child of node.children) {
    count += countCheckedNodes(child);
  }
  return count;
}

function nodeMatchesSearch(node: WorkflowTreeNode, q: string): boolean {
  if (!q) return true;
  if (node.name.toLowerCase().includes(q) || node.value.toLowerCase().includes(q)) return true;
  if (node.attachment?.name.toLowerCase().includes(q)) return true;
  return node.children.some((c) => nodeMatchesSearch(c, q));
}

function setTreeAllExpanded(node: WorkflowTreeNode, expanded: boolean): WorkflowTreeNode {
  return {
    ...node,
    expanded: node.children.length > 0 ? expanded : node.expanded,
    children: node.children.map((c) => setTreeAllExpanded(c, expanded)),
  };
}

function mapNodeKindToRubrique(kind: WorkflowTreeNodeKind): RubriqueKey {
  if (kind === 'documents_group' || kind === 'document_item') return 'documents';
  if (kind === 'examples_group' || kind === 'example_item') return 'exemples';
  if (kind === 'phase' || kind === 'etape') return 'etape';
  return 'commandes';
}

export const CommandUpdateView: React.FC<CommandUpdateViewProps> = ({ user, onBackToChat, onOpenBuilder, embedded = false, isFullscreen, onToggleFullscreen }) => {
  const [commands, setCommands] = useState<ClientIntegratedCommand[]>(() => loadClientWorkflowsLocal(user.id));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [selectedCommandId, setSelectedCommandId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [activeRubrique, setActiveRubrique] = useState<RubriqueKey>('commandes');

  const [openRubriques, setOpenRubriques] = useState<Record<RubriqueKey, boolean>>({
    code: false,
    categorie: true,
    etape: true,
    commandes: true,
    documents: false,
    exemples: false,
    modes: false,
  });

  // Inline rubrique edit state
  const [editingRubrique, setEditingRubrique] = useState<RubriqueKey | null>(null);
  const [draftCode, setDraftCode] = useState('');
  const [draftNorme, setDraftNorme] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftActivite, setDraftActivite] = useState('');
  const [draftProcessus, setDraftProcessus] = useState('');
  const [draftEtape, setDraftEtape] = useState('');
  const [draftPhase, setDraftPhase] = useState('');
  const [draftEtapeDesc, setDraftEtapeDesc] = useState('');

  // Inline single-node edit state inside Left Pane
  const [inlineNodeId, setInlineNodeId] = useState<string | null>(null);
  const [inlineNodeName, setInlineNodeName] = useState('');
  const [inlineNodeValue, setInlineNodeValue] = useState('');

  // Preview tab inside Modes rubrique
  const [previewMode, setPreviewMode] = useState<'normal' | 'demo' | 'avance' | 'guideCommandes'>('normal');
  const [copiedPreview, setCopiedPreview] = useState(false);

  // Split pane state (left width percentage)
  const [splitPct, setSplitPct] = useState(55);
  const [isDesktop, setIsDesktop] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true));
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const isResizingRef = useRef(false);

  // Right TreeView explorer state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(true);
  const [rootExpanded, setRootExpanded] = useState(true);
  const [subSectionExpanded, setSubSectionExpanded] = useState(true);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [expandedCommands, setExpandedCommands] = useState<Record<string, boolean>>({});

  // Context menu & modal
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [nodeModal, setNodeModal] = useState<NodeModalState | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  // File upload for document_item / example_item
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadRef = useRef<{ commandId: string; nodeId: string } | null>(null);
  const [uploadingNodeId, setUploadingNodeId] = useState<string | null>(null);

  const loadWorkflows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await clientApi.getCustomWorkflows();
      if (res.success && Array.isArray(res.workflows)) {
        const list = res.workflows;
        setCommands(list);
        saveClientWorkflowsLocal(user.id, list);
        setSelectedCommandId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0]?.id || null));
      } else {
        const local = loadClientWorkflowsLocal(user.id);
        setCommands(local);
        setSelectedCommandId((prev) => (prev && local.some((c) => c.id === prev) ? prev : local[0]?.id || null));
      }
    } catch {
      const local = loadClientWorkflowsLocal(user.id);
      setCommands(local);
      setSelectedCommandId((prev) => (prev && local.some((c) => c.id === prev) ? prev : local[0]?.id || null));
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void loadWorkflows();
  }, [loadWorkflows]);

  // Keep synchronized when WorkflowCommandBuilderView updates custom workflows
  useEffect(() => {
    const onExternalUpdate = (event: Event) => {
      const customEvent = event as CustomEvent<{ workflows?: ClientIntegratedCommand[] }>;
      const next = customEvent.detail?.workflows;
      if (Array.isArray(next)) {
        setCommands(next);
        setSelectedCommandId((prev) => (prev && next.some((c) => c.id === prev) ? prev : next[0]?.id || null));
      }
    };
    window.addEventListener(CLIENT_WORKFLOWS_UPDATED_EVENT, onExternalUpdate);
    return () => window.removeEventListener(CLIENT_WORKFLOWS_UPDATED_EVENT, onExternalUpdate);
  }, []);

  // Global mouse handlers for context menu close & split resizing
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        setNodeModal(null);
        setEditingRubrique(null);
        setInlineNodeId(null);
      }
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.min(72, Math.max(32, pct)));
    };
    const onMouseUp = () => {
      if (isResizingRef.current) {
        isResizingRef.current = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };
    const mq = window.matchMedia('(min-width: 1024px)');
    const onMqChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onMqChange);
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      mq.removeEventListener('change', onMqChange);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const selectedCommand = useMemo(() => {
    if (!commands.length) return null;
    return commands.find((c) => c.id === selectedCommandId) || commands[0];
  }, [commands, selectedCommandId]);

  const selectedTreeNode = useMemo(() => {
    if (!selectedCommand || !selectedNodeId) return null;
    return findNodeById(selectedCommand.tree, selectedNodeId);
  }, [selectedCommand, selectedNodeId]);

  const allExpandedInLeft = useMemo(() => {
    return Object.values(openRubriques).every(Boolean);
  }, [openRubriques]);

  const handleToggleAllRubriques = useCallback(() => {
    const nextState = !allExpandedInLeft;
    setOpenRubriques({
      code: nextState,
      categorie: nextState,
      etape: nextState,
      commandes: nextState,
      documents: nextState,
      exemples: nextState,
      modes: nextState,
    });
  }, [allExpandedInLeft]);

  const mutateCommand = useCallback((cmdId: string, updater: (cmd: ClientIntegratedCommand) => ClientIntegratedCommand) => {
    setCommands((prev) => prev.map((c) => (c.id === cmdId ? { ...updater(c), updatedAt: Date.now() } : c)));
    setHasUnsavedChanges(true);
    setFeedback(null);
  }, []);

  const persistCommands = useCallback(
    async (nextCommands: ClientIntegratedCommand[], feedbackLabel?: string) => {
      setSaving(true);
      setFeedback(null);
      const stamped = nextCommands.map((c) => ({ ...c, applied: true, updatedAt: Date.now() }));
      setCommands(stamped);
      saveClientWorkflowsLocal(user.id, stamped);
      try {
        const res = await clientApi.saveCustomWorkflows(stamped);
        if (res.success && Array.isArray(res.workflows)) {
          setCommands(res.workflows);
          saveClientWorkflowsLocal(user.id, res.workflows);
        }
        setHasUnsavedChanges(false);
        setFeedback({
          type: 'success',
          message: feedbackLabel || `${stamped.length} commande(s) personnalisée(s) enregistrée(s) et synchronisée(s) avec Démarrer & Route 52.`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erreur réseau';
        setHasUnsavedChanges(false);
        setFeedback({
          type: 'error',
          message: `Sauvegardé localement (${msg}).`,
        });
      } finally {
        setSaving(false);
      }
    },
    [user.id]
  );

  const handleCreateCommand = useCallback(
    (categoryOverride?: string) => {
      const created = createEmptyClientCommand(commands.length, categoryOverride || 'Catégorie Client');
      const next = [...commands, created];
      setCommands(next);
      setSelectedCommandId(created.id);
      setSelectedNodeId(created.tree.id);
      setExpandedCategories((prev) => ({ ...prev, [created.categoryName]: true }));
      setExpandedCommands((prev) => ({ ...prev, [created.id]: true }));
      setOpenRubriques((prev) => ({ ...prev, categorie: true, etape: true, commandes: true }));
      setHasUnsavedChanges(true);
      setFeedback({ type: 'success', message: `Nouvelle commande « ${created.etapeName} » créée. Cliquez sur Appliquer pour la publier.` });
    },
    [commands]
  );

  const handleDuplicateCommand = useCallback(
    (cmdId: string) => {
      const source = commands.find((c) => c.id === cmdId);
      if (!source) return;
      const genRef = generateCollaborativeReference();
      const copy: ClientIntegratedCommand = {
        ...source,
        id: `client_cmd_copy_${Date.now().toString(36)}`,
        referenceCode: genRef.reference,
        etapeName: `${source.etapeName} (copie)`,
        nom: `${source.etapeName} (copie)`,
        tree: cloneTreeNodeWithNewIds(source.tree),
        createdAt: genRef.dateHeure,
        updatedAt: Date.now(),
        applied: false,
      };
      const syncedTree = syncTreeHierarchyLabels(copy.tree, copy.phaseName, copy.etapeName);
      copy.tree = syncedTree;
      const next = [...commands, copy];
      setCommands(next);
      setSelectedCommandId(copy.id);
      setSelectedNodeId(copy.tree.id);
      setExpandedCommands((prev) => ({ ...prev, [copy.id]: true }));
      setHasUnsavedChanges(true);
    },
    [commands]
  );

  const handleDeleteCommand = useCallback(
    (cmdId: string) => {
      const next = commands.filter((c) => c.id !== cmdId);
      setCommands(next);
      if (selectedCommandId === cmdId) {
        setSelectedCommandId(next[0]?.id || null);
        setSelectedNodeId(null);
      }
      setHasUnsavedChanges(true);
      setFeedback({ type: 'success', message: 'Commande retirée. Cliquez sur Appliquer pour valider la suppression.' });
    },
    [commands, selectedCommandId]
  );

  // Select a node in the right TreeView -> sync left detail pane + expand rubrique
  const handleSelectTreeNode = useCallback((cmd: ClientIntegratedCommand, node: WorkflowTreeNode) => {
    setSelectedCommandId(cmd.id);
    setSelectedNodeId(node.id);
    setInlineNodeId(null);
    setEditingRubrique(null);
    const targetRubrique = mapNodeKindToRubrique(node.kind);
    setActiveRubrique(targetRubrique);
    setOpenRubriques((prev) => ({ ...prev, [targetRubrique]: true }));
  }, []);

  // Start editing a Left Pane rubrique
  const handleStartEditRubrique = useCallback(
    (rubrique: RubriqueKey, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      if (!selectedCommand) return;
      setActiveRubrique(rubrique);
      setOpenRubriques((prev) => ({ ...prev, [rubrique]: true }));
      setInlineNodeId(null);
      if (rubrique === 'code') {
        setDraftCode(selectedCommand.referenceCode);
        setDraftNorme(selectedCommand.norme || 'Workflow interne client (Route 52)');
        setEditingRubrique('code');
      } else if (rubrique === 'categorie') {
        setDraftCategory(selectedCommand.categoryName);
        setDraftActivite(selectedCommand.activite || '');
        setDraftProcessus(selectedCommand.processus);
        setEditingRubrique('categorie');
      } else if (rubrique === 'etape') {
        const etapeNode = selectedCommand.tree.children[0]?.children.find((n) => n.kind === 'etape');
        setDraftEtape(selectedCommand.etapeName);
        setDraftPhase(selectedCommand.phaseName);
        setDraftEtapeDesc(etapeNode?.value || '');
        setEditingRubrique('etape');
      } else if (rubrique === 'commandes') {
        // Focus first or currently selected command node
        const etapeNode = selectedCommand.tree.children[0]?.children.find((n) => n.kind === 'etape');
        const firstCmdNode = etapeNode?.children.find((n) => n.kind === 'command');
        const target = selectedTreeNode && selectedTreeNode.kind === 'command' ? selectedTreeNode : firstCmdNode;
        if (target) {
          setInlineNodeId(target.id);
          setInlineNodeName(target.name);
          setInlineNodeValue(target.value);
        }
      }
    },
    [selectedCommand, selectedTreeNode]
  );

  const handleSaveRubriqueEdit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedCommand || !editingRubrique) return;

      if (editingRubrique === 'code') {
        mutateCommand(selectedCommand.id, (c) => ({
          ...c,
          referenceCode: draftCode.trim() || c.referenceCode,
          norme: draftNorme.trim(),
        }));
      } else if (editingRubrique === 'categorie') {
        const nextCat = draftCategory.trim() || 'Catégorie Client';
        const nextActivite = draftActivite.trim();
        const nextProc = draftProcessus.trim() || cDefaultProcess(selectedCommand);
        mutateCommand(selectedCommand.id, (c) => {
          let updatedTree = c.tree;
          const procNode = findCommandLineNode(c.tree, '[processus]');
          if (procNode) {
            updatedTree = updateTreeNodeById(c.tree, procNode.id, (n) => ({ ...n, value: nextProc }));
          }
          return {
            ...c,
            categoryName: nextCat,
            activite: nextActivite,
            processus: nextProc,
            tree: updatedTree,
          };
        });
      } else if (editingRubrique === 'etape') {
        const nextEtape = draftEtape.trim() || selectedCommand.etapeName;
        const nextPhase = draftPhase.trim() || selectedCommand.phaseName;
        mutateCommand(selectedCommand.id, (c) => {
          let updatedTree = syncTreeHierarchyLabels(c.tree, nextPhase, nextEtape);
          const etapeNode = updatedTree.children[0]?.children.find((n) => n.kind === 'etape');
          if (etapeNode) {
            updatedTree = updateTreeNodeById(updatedTree, etapeNode.id, (n) => ({ ...n, value: draftEtapeDesc }));
          }
          const etapeParamNode = findCommandLineNode(updatedTree, '[etape de mission]');
          if (etapeParamNode) {
            updatedTree = updateTreeNodeById(updatedTree, etapeParamNode.id, (n) => ({ ...n, value: nextEtape }));
          }
          return {
            ...c,
            etapeName: nextEtape,
            phaseName: nextPhase,
            tree: updatedTree,
          };
        });
      }
      setEditingRubrique(null);
    },
    [draftActivite, draftCategory, draftCode, draftEtape, draftEtapeDesc, draftNorme, draftPhase, draftProcessus, editingRubrique, mutateCommand, selectedCommand]
  );

  const handleSaveInlineNode = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedCommand || !inlineNodeId) return;
      const cleanName = inlineNodeName.trim();
      if (!cleanName) return;
      mutateCommand(selectedCommand.id, (c) => ({
        ...c,
        tree: updateTreeNodeById(c.tree, inlineNodeId, (n) => ({
          ...n,
          name: cleanName,
          value: inlineNodeValue,
        })),
      }));
      setInlineNodeId(null);
    },
    [inlineNodeId, inlineNodeName, inlineNodeValue, mutateCommand, selectedCommand]
  );

  // Trigger file picker for persistent documents / reference example upload
  const handleTriggerUpload = useCallback((commandId: string, nodeId: string) => {
    pendingUploadRef.current = { commandId, nodeId };
    fileInputRef.current?.click();
  }, []);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const pending = pendingUploadRef.current;
    pendingUploadRef.current = null;
    if (!pending || files.length === 0) return;

    setUploadingNodeId(pending.nodeId);
    try {
      const { attachments, errors } = await claraAttachmentService.processFileAttachments([files[0]]);
      if (attachments.length > 0) {
        const doc = attachments[0];
        mutateCommand(pending.commandId, (c) => ({
          ...c,
          tree: updateTreeNodeById(c.tree, pending.nodeId, (n) => ({
            ...n,
            checked: true,
            attachment: doc,
            value: n.kind === 'example_item' && !n.value.trim() ? doc.extractedText.slice(0, 600) : n.value || doc.name,
          })),
        }));
      }
      if (errors.length > 0) {
        setFeedback({ type: 'error', message: errors.join(' | ') });
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Erreur lors du chargement du fichier' });
    } finally {
      setUploadingNodeId(null);
    }
  };

  const handleSaveNodeModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nodeModal) return;
    const trimmed = nodeModal.name.trim();
    if (!trimmed) return;

    mutateCommand(nodeModal.commandId, (c) => {
      if (nodeModal.mode === 'edit') {
        return {
          ...c,
          tree: updateTreeNodeById(c.tree, nodeModal.targetNodeId, (n) => ({
            ...n,
            name: trimmed,
            value: nodeModal.value,
          })),
        };
      }
      const newChild: WorkflowTreeNode = {
        id: nextWorkflowNodeId('custom'),
        name: trimmed,
        value: nodeModal.value,
        kind: nodeModal.kind,
        checked: true,
        expanded: false,
        children: [],
      };
      return {
        ...c,
        tree: addChildToTreeNode(c.tree, nodeModal.targetNodeId, newChild),
      };
    });
    setNodeModal(null);
  };

  const handleOpenContextMenu = (e: React.MouseEvent, commandId: string, node: WorkflowTreeNode, isRoot: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    const menuW = 224;
    const menuH = 264;
    setContextMenu({
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - menuW - 12)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - menuH - 12)),
      commandId,
      node,
      isRoot,
    });
  };

  // Filtered commands grouped by Catégorie X
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, ClientIntegratedCommand[]>();
    for (const cmd of commands) {
      const cat = cmd.categoryName.trim() || 'Catégorie Client';
      const matchesCmd = !normalizedSearch || cmd.categoryName.toLowerCase().includes(normalizedSearch) || cmd.etapeName.toLowerCase().includes(normalizedSearch) || cmd.referenceCode.toLowerCase().includes(normalizedSearch) || cmd.processus.toLowerCase().includes(normalizedSearch) || nodeMatchesSearch(cmd.tree, normalizedSearch);
      if (!matchesCmd) continue;
      const list = map.get(cat) || [];
      list.push(cmd);
      map.set(cat, list);
    }
    return Array.from(map.entries());
  }, [commands, normalizedSearch]);

  const totalCheckedCount = useMemo(() => {
    return commands.reduce((acc, cmd) => acc + countCheckedNodes(cmd.tree), 0);
  }, [commands]);

  const existingCategories = useMemo(() => {
    return Array.from(new Set(commands.map((c) => c.categoryName.trim()).filter(Boolean)));
  }, [commands]);

  // Derived nodes for the selected command's Left Pane rubriques
  const selectedEtapeNode = useMemo(() => {
    if (!selectedCommand) return null;
    const phase = selectedCommand.tree.children.find((c) => c.kind === 'phase') || selectedCommand.tree.children[0];
    return phase?.children.find((c) => c.kind === 'etape') || null;
  }, [selectedCommand]);

  const selectedCommandParamNodes = useMemo(() => {
    if (!selectedEtapeNode) return [];
    return selectedEtapeNode.children.filter((n) => n.kind === 'command' || (n.kind !== 'documents_group' && n.kind !== 'examples_group'));
  }, [selectedEtapeNode]);

  const selectedDocumentsGroup = useMemo(() => {
    return selectedEtapeNode?.children.find((n) => n.kind === 'documents_group') || null;
  }, [selectedEtapeNode]);

  const selectedExamplesGroup = useMemo(() => {
    return selectedEtapeNode?.children.find((n) => n.kind === 'examples_group') || null;
  }, [selectedEtapeNode]);

  const selectedModes = useMemo(() => {
    if (!selectedCommand) return null;
    return generateAllModesFromCommand(selectedCommand);
  }, [selectedCommand]);

  const selectedResources = useMemo(() => {
    if (!selectedCommand) return { commandLines: [], attachedDocuments: [], referenceExamples: [] };
    return extractCommandLinesAndResources(selectedCommand.tree);
  }, [selectedCommand]);

  // Recursive TreeView renderer inside Right Pane
  const renderTreeNode = (cmd: ClientIntegratedCommand, node: WorkflowTreeNode, isRoot = false): React.ReactNode => {
    if (normalizedSearch && !nodeMatchesSearch(node, normalizedSearch) && !cmd.etapeName.toLowerCase().includes(normalizedSearch) && !cmd.categoryName.toLowerCase().includes(normalizedSearch)) {
      return null;
    }

    const hasChildren = node.children.length > 0;
    const isExpanded = normalizedSearch ? true : (node.expanded ?? true);
    const isSelected = selectedCommand?.id === cmd.id && selectedNodeId === node.id;

    const icon = node.kind === 'document_item' ? <Paperclip className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' /> : node.kind === 'example_item' ? <Sparkles className='w-3.5 h-3.5 shrink-0 text-amber-500' /> : node.kind === 'command' && !hasChildren ? <FileText className='w-3.5 h-3.5 shrink-0 text-[var(--cp-text-muted)]' /> : isExpanded ? <FolderOpen className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' /> : <Folder className='w-3.5 h-3.5 shrink-0 text-[var(--cp-text-secondary)]' />;

    return (
      <div key={node.id} className='select-none'>
        <div onClick={() => handleSelectTreeNode(cmd, node)} onContextMenu={(e) => handleOpenContextMenu(e, cmd.id, node, isRoot)} className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors cursor-pointer ${isSelected ? 'bg-[var(--cp-sidebar-active)] border border-[var(--cp-border-strong)] text-[var(--cp-text-primary)] font-semibold' : 'border border-transparent hover:bg-[var(--cp-sidebar-hover)]'} ${node.checked ? 'text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-muted)] opacity-60'}`}>
          {hasChildren ? (
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                mutateCommand(cmd.id, (c) => ({
                  ...c,
                  tree: updateTreeNodeById(c.tree, node.id, (n) => ({ ...n, expanded: !isExpanded })),
                }));
              }}
              className='flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-[var(--cp-surface-bg)] text-[var(--cp-text-muted)] cursor-pointer'
              aria-label={isExpanded ? 'Replier' : 'Déplier'}
            >
              {isExpanded ? <ChevronDown className='w-3.5 h-3.5' /> : <ChevronRight className='w-3.5 h-3.5' />}
            </button>
          ) : (
            <span className='flex h-4 w-4 shrink-0 items-center justify-center text-[10px] text-[var(--cp-text-muted)]'>•</span>
          )}

          <button
            type='button'
            onClick={(e) => {
              e.stopPropagation();
              mutateCommand(cmd.id, (c) => ({
                ...c,
                tree: updateTreeNodeById(c.tree, node.id, (n) => ({ ...n, checked: !n.checked })),
              }));
            }}
            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer ${node.checked ? 'border-[var(--cp-accent-bg)] cp-accent-btn' : 'border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)]'}`}
            aria-label={`Activer ou désactiver ${node.name}`}
          >
            {node.checked && <Check className='w-2.5 h-2.5' />}
          </button>

          {icon}

          <span className='truncate min-w-0 flex-1' title={node.value ? `${node.name} = ${node.value}` : node.name}>
            <span>{node.name}</span>
            {node.value && <span className='ml-1.5 font-mono text-[11px] font-normal text-[var(--cp-text-muted)]'>= {node.value}</span>}
          </span>

          {node.attachment && <span className='shrink-0 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 truncate max-w-[90px]'>{node.attachment.name}</span>}

          {hasChildren && <span className='shrink-0 font-mono text-[11px] text-[var(--cp-text-muted)] tabular-nums'>{node.children.length}</span>}

          <button
            type='button'
            onClick={(e) => {
              e.stopPropagation();
              setNodeModal({
                mode: 'edit',
                commandId: cmd.id,
                targetNodeId: node.id,
                name: node.name,
                value: node.value,
                kind: node.kind,
              });
            }}
            className='opacity-0 group-hover:opacity-100 rounded p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-surface-bg)] hover:text-[var(--cp-text-primary)] transition-opacity cursor-pointer shrink-0'
            title='Modifier ce nœud'
          >
            <Pencil className='w-3 h-3' />
          </button>
        </div>

        {hasChildren && isExpanded && <div className='ml-3.5 border-l border-[var(--cp-border-subtle)] pl-2.5 mt-0.5 space-y-0.5'>{node.children.map((child) => renderTreeNode(cmd, child, false))}</div>}
      </div>
    );
  };

  return (
    <main data-demo-id='page-command-update' className='flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[var(--cp-canvas-bg)]'>
      <input ref={fileInputRef} type='file' accept='.pdf,.doc,.docx,.xls,.xlsx,.xlsm,.csv,.txt,.json,.md' onChange={(e) => void handleFilePicked(e)} className='hidden' />

      <datalist id='update-view-categories'>
        {existingCategories.map((cat) => (
          <option key={cat} value={cat} />
        ))}
      </datalist>

      {/* Top Bar Contract */}
      <header className={`${embedded ? 'h-12 px-4 sm:px-5' : 'h-14 px-4 sm:px-5'} bg-[var(--cp-topbar-bg)] border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-4 shrink-0 z-20`}>
        <div className='flex items-center gap-3 min-w-0'>
          {!embedded && (
            <div className='flex items-center gap-2 shrink-0'>
              <img src='/logo.png' alt='E-audit' className='w-6 h-6 rounded object-contain shrink-0' />
              <span className='font-semibold text-[14px] text-[var(--cp-text-primary)] hidden md:inline whitespace-nowrap'>E-audit</span>
            </div>
          )}
          {!embedded && (
            <button type='button' onClick={onBackToChat} className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0'>
              <ArrowLeft className='w-3.5 h-3.5' />
              <span className='hidden sm:inline'>Revenir au chat</span>
            </button>
          )}
          <div className='flex items-center gap-2 min-w-0'>
            <h1 className='font-semibold text-[14px] text-[var(--cp-text-primary)] truncate whitespace-nowrap'>Workflow builder - update des commandes</h1>
          </div>
        </div>

        <div className='flex items-center gap-2 shrink-0'>
          {onToggleFullscreen && !embedded && (
            <button
              type='button'
              onClick={() => void onToggleFullscreen()}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${isFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'}`}
              title={isFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'}
            >
              {isFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
              <span className='hidden lg:inline'>{isFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
            </button>
          )}

          <button type='button' onClick={onOpenBuilder} className='hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0'>
            <Terminal className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
            <span>Workflow builder - modélisation des commande</span>
          </button>

          <button type='button' onClick={() => handleCreateCommand()} className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0'>
            <Plus className='w-3.5 h-3.5' />
            <span className='hidden sm:inline'>Nouvelle commande</span>
          </button>

          <button type='button' disabled={saving} onClick={() => void persistCommands(commands)} className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0'>
            <Check className='w-3.5 h-3.5' />
            <span>{saving ? 'Sauvegarde…' : hasUnsavedChanges ? 'Appliquer les modifications' : 'Appliquer'}</span>
          </button>
        </div>
      </header>

      {/* Feedback Notification */}
      {feedback && (
        <div className={`shrink-0 px-5 py-2 border-b text-xs font-medium flex items-center justify-between gap-3 ${feedback.type === 'success' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'}`}>
          <span>{feedback.message}</span>
          <button type='button' onClick={() => setFeedback(null)} className='p-0.5 rounded hover:bg-black/10 cursor-pointer'>
            <X className='w-3.5 h-3.5' />
          </button>
        </div>
      )}

      {/* Main Split View (Left Accordion Details + Resizer + Right TreeView Explorer) */}
      {loading && commands.length === 0 ? (
        <div className='flex-1 flex items-center justify-center p-8 text-xs text-[var(--cp-text-muted)]'>Chargement des commandes personnalisées client…</div>
      ) : commands.length === 0 ? (
        <div className='flex-1 flex items-center justify-center p-6'>
          <div className='max-w-md w-full rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-8 text-center space-y-4'>
            <div className='mx-auto w-11 h-11 rounded-xl bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] flex items-center justify-center'>
              <Layers className='w-5 h-5' />
            </div>
            <div className='space-y-1.5'>
              <h2 className='text-base font-semibold text-[var(--cp-text-primary)]'>Aucune commande personnalisée</h2>
              <p className='text-xs text-[var(--cp-text-muted)] leading-relaxed'>Créez une nouvelle commande directement ici ou utilisez le parcours Workflow builder - modélisation des commande pour générer vos workflows client.</p>
            </div>
            <div className='flex flex-wrap items-center justify-center gap-2 pt-1'>
              <button type='button' onClick={() => handleCreateCommand()} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap'>
                <Plus className='w-3.5 h-3.5' />
                <span>Créer une commande</span>
              </button>
              <button type='button' onClick={onOpenBuilder} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-4 py-2 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'>
                <Terminal className='w-3.5 h-3.5' />
                <span>Ouvrir Workflow builder - modélisation des commande</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div ref={splitContainerRef} className='flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden'>
          {/* LEFT PANE: Selected Command / Node Details with Collapsible Rubrique Accordions */}
          <section style={isDesktop ? { width: `${splitPct}%` } : undefined} className='flex-1 lg:flex-none flex flex-col min-w-0 min-h-0 border-b lg:border-b-0 border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]'>
            {selectedCommand && (
              <>
                {/* Left Header & Mission/Command Selector matching COMMAND_UPDATE_5244402e.png */}
                <div className='shrink-0 px-5 pt-4 pb-3 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] space-y-3'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='min-w-0 space-y-0.5'>
                      <div className='flex items-center gap-2 text-[11px] text-[var(--cp-text-muted)]'>
                        <span>Modélisation client</span>
                        <span aria-hidden='true'>·</span>
                        <span>Workflow client</span>
                        <span aria-hidden='true'>·</span>
                        <span className='tabular-nums'>{commands.length} commande(s)</span>
                        <span aria-hidden='true'>·</span>
                        <span>{hasUnsavedChanges ? 'Modifications en attente' : selectedCommand.applied ? 'Synchronisée' : 'Brouillon'}</span>
                      </div>
                      <h2 className='text-base font-bold text-[var(--cp-text-primary)] truncate'>
                        Détail de la commande — {selectedCommand.referenceCode} · {selectedCommand.etapeName}
                      </h2>
                    </div>

                    <div className='flex items-center gap-1.5 shrink-0'>
                      <button type='button' onClick={() => handleDuplicateCommand(selectedCommand.id)} className='inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap' title='Dupliquer cette commande'>
                        <Copy className='w-3.5 h-3.5' />
                        <span className='hidden sm:inline'>Dupliquer</span>
                      </button>
                      <button type='button' onClick={() => handleDeleteCommand(selectedCommand.id)} className='inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-red-500/10 hover:text-red-500 hover:border-red-500/30 text-xs font-medium text-[var(--cp-text-secondary)] cursor-pointer whitespace-nowrap' title='Supprimer cette commande'>
                        <Trash2 className='w-3.5 h-3.5' />
                        <span className='hidden sm:inline'>Supprimer</span>
                      </button>
                    </div>
                  </div>

                  {/* Selector Row: Commande : [dropdown]  +  Tout déplier */}
                  <div className='flex items-center gap-2.5'>
                    <label htmlFor='command-update-selector' className='text-xs font-medium text-[var(--cp-text-muted)] shrink-0'>
                      Commande :
                    </label>
                    <select
                      id='command-update-selector'
                      value={selectedCommand.id}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedCommandId(nextId);
                        setSelectedNodeId(null);
                        setEditingRubrique(null);
                        setInlineNodeId(null);
                      }}
                      className='flex-1 min-w-0 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                    >
                      {commands.map((cmd) => (
                        <option key={cmd.id} value={cmd.id}>
                          {cmd.referenceCode} · {cmd.categoryName} → {cmd.etapeName}
                        </option>
                      ))}
                    </select>

                    <button type='button' onClick={handleToggleAllRubriques} className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0'>
                      {allExpandedInLeft ? 'Tout replier' : 'Tout déplier'}
                    </button>
                  </div>

                  {/* Selected TreeView Node Context Bar if a specific node was clicked */}
                  {selectedTreeNode && (
                    <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs'>
                      <div className='flex items-center gap-2 min-w-0'>
                        <span className='text-[var(--cp-text-muted)] shrink-0'>Nœud sélectionné :</span>
                        <span className='font-semibold text-[var(--cp-text-primary)] truncate'>{selectedTreeNode.name}</span>
                        {selectedTreeNode.value && <span className='font-mono text-[11px] text-[var(--cp-text-secondary)] truncate max-w-[220px]'>= {selectedTreeNode.value}</span>}
                      </div>
                      <button
                        type='button'
                        onClick={() =>
                          setNodeModal({
                            mode: 'edit',
                            commandId: selectedCommand.id,
                            targetNodeId: selectedTreeNode.id,
                            name: selectedTreeNode.name,
                            value: selectedTreeNode.value,
                            kind: selectedTreeNode.kind,
                          })
                        }
                        className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer shrink-0'
                      >
                        <Pencil className='w-3 h-3' />
                        <span>Modifier le nœud</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Collapsible Rubriques List matching COMMAND_UPDATE_5244402e.png */}
                <div className='flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5'>
                  {/* 1. Code & Référence */}
                  <RubriqueCard
                    num='1'
                    title='Code & Référence'
                    icon={<Hash className='w-4 h-4 text-[var(--cp-text-muted)]' />}
                    summary={`${selectedCommand.referenceCode} · ${selectedCommand.norme || 'Route 52'}`}
                    isOpen={openRubriques.code}
                    isFocused={activeRubrique === 'code'}
                    onToggle={() => {
                      setActiveRubrique('code');
                      setOpenRubriques((prev) => ({ ...prev, code: !prev.code }));
                    }}
                    onEdit={(e) => handleStartEditRubrique('code', e)}
                  >
                    {editingRubrique === 'code' ? (
                      <form onSubmit={handleSaveRubriqueEdit} className='space-y-3 pt-1'>
                        <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                          <div>
                            <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Code référence</label>
                            <input type='text' value={draftCode} onChange={(e) => setDraftCode(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-mono text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                          </div>
                          <div>
                            <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Norme / Route workflow</label>
                            <input type='text' value={draftNorme} onChange={(e) => setDraftNorme(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                          </div>
                        </div>
                        <div className='flex items-center justify-end gap-2'>
                          <button type='button' onClick={() => setEditingRubrique(null)} className='rounded-lg border border-[var(--cp-border-subtle)] px-3 py-1 text-xs text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                            Annuler
                          </button>
                          <button type='submit' className='rounded-lg cp-accent-btn px-3.5 py-1 text-xs font-semibold cursor-pointer'>
                            Enregistrer
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className='text-xs space-y-1 text-[var(--cp-text-primary)]'>
                        <p className='font-mono font-semibold tabular-nums'>{selectedCommand.referenceCode}</p>
                        <p className='text-[var(--cp-text-secondary)]'>{selectedCommand.norme || 'Workflow interne client (Route 52)'}</p>
                      </div>
                    )}
                  </RubriqueCard>

                  {/* 2. Catégorie X, Activité & Processus client */}
                  <RubriqueCard
                    num='2'
                    title='Catégorie, Activité & Processus client'
                    icon={<Folder className='w-4 h-4 text-[var(--cp-text-muted)]' />}
                    summary={`${selectedCommand.categoryName}${selectedCommand.activite?.trim() ? ` · ${selectedCommand.activite.trim()}` : ''} · ${selectedCommand.processus}`}
                    isOpen={openRubriques.categorie}
                    isFocused={activeRubrique === 'categorie'}
                    onToggle={() => {
                      setActiveRubrique('categorie');
                      setOpenRubriques((prev) => ({ ...prev, categorie: !prev.categorie }));
                    }}
                    onEdit={(e) => handleStartEditRubrique('categorie', e)}
                  >
                    {editingRubrique === 'categorie' ? (
                      <form onSubmit={handleSaveRubriqueEdit} className='space-y-3 pt-1'>
                        <div className='grid grid-cols-1 sm:grid-cols-3 gap-3'>
                          <div>
                            <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Catégorie X (Menu Démarrer)</label>
                            <input type='text' list='update-view-categories' value={draftCategory} onChange={(e) => setDraftCategory(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                          </div>
                          <div>
                            <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Activité</label>
                            <input type='text' value={draftActivite} onChange={(e) => setDraftActivite(e.target.value)} placeholder='Ex. : Contrôle fournisseurs' className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                          </div>
                          <div>
                            <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Processus cible</label>
                            <input type='text' value={draftProcessus} onChange={(e) => setDraftProcessus(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                          </div>
                        </div>
                        <div className='flex items-center justify-end gap-2'>
                          <button type='button' onClick={() => setEditingRubrique(null)} className='rounded-lg border border-[var(--cp-border-subtle)] px-3 py-1 text-xs text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                            Annuler
                          </button>
                          <button type='submit' className='rounded-lg cp-accent-btn px-3.5 py-1 text-xs font-semibold cursor-pointer'>
                            Enregistrer
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className='text-xs space-y-1'>
                        <p className='font-semibold text-[var(--cp-text-primary)]'>
                          {selectedCommand.categoryName}
                          {selectedCommand.activite?.trim() ? ` · Activité : ${selectedCommand.activite.trim()}` : ''}
                        </p>
                        <p className='text-[var(--cp-text-secondary)]'>
                          Modélisation client · Workflow client · Processus : <span className='font-medium text-[var(--cp-text-primary)]'>{selectedCommand.processus}</span>
                        </p>
                      </div>
                    )}
                  </RubriqueCard>

                  {/* 3. Étape de mission & Phase X */}
                  <RubriqueCard
                    num='3'
                    title='Étape de mission & Phase'
                    icon={<Layers className='w-4 h-4 text-[var(--cp-text-muted)]' />}
                    summary={`${selectedCommand.phaseName} → ${selectedCommand.etapeName}`}
                    isOpen={openRubriques.etape}
                    isFocused={activeRubrique === 'etape'}
                    onToggle={() => {
                      setActiveRubrique('etape');
                      setOpenRubriques((prev) => ({ ...prev, etape: !prev.etape }));
                    }}
                    onEdit={(e) => handleStartEditRubrique('etape', e)}
                  >
                    {editingRubrique === 'etape' ? (
                      <form onSubmit={handleSaveRubriqueEdit} className='space-y-3 pt-1'>
                        <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                          <div>
                            <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Nom de l’étape de mission (Étape Y)</label>
                            <input type='text' value={draftEtape} onChange={(e) => setDraftEtape(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                          </div>
                          <div>
                            <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Phase X (TreeView)</label>
                            <input type='text' value={draftPhase} onChange={(e) => setDraftPhase(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                          </div>
                        </div>
                        <div>
                          <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Description / Objectif de l’étape</label>
                          <textarea rows={2} value={draftEtapeDesc} onChange={(e) => setDraftEtapeDesc(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                        </div>
                        <div className='flex items-center justify-end gap-2'>
                          <button type='button' onClick={() => setEditingRubrique(null)} className='rounded-lg border border-[var(--cp-border-subtle)] px-3 py-1 text-xs text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                            Annuler
                          </button>
                          <button type='submit' className='rounded-lg cp-accent-btn px-3.5 py-1 text-xs font-semibold cursor-pointer'>
                            Enregistrer
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className='text-xs space-y-1'>
                        <p className='font-semibold text-[var(--cp-text-primary)]'>
                          {selectedCommand.phaseName} → {selectedCommand.etapeName}
                        </p>
                        <p className='text-[var(--cp-text-secondary)]'>{selectedEtapeNode?.value || 'Aucune description renseignée — cliquez sur Modifier pour détailler cette étape.'}</p>
                      </div>
                    )}
                  </RubriqueCard>

                  {/* 4. Commandes & Paramètres (CRUD complet par nœud) */}
                  <RubriqueCard
                    num='4'
                    title='Commandes & Paramètres (Integration mode normal)'
                    icon={<ListChecks className='w-4 h-4 text-[var(--cp-text-muted)]' />}
                    summary={`${selectedCommandParamNodes.length} paramètre(s)`}
                    isOpen={openRubriques.commandes}
                    isFocused={activeRubrique === 'commandes'}
                    onToggle={() => {
                      setActiveRubrique('commandes');
                      setOpenRubriques((prev) => ({ ...prev, commandes: !prev.commandes }));
                    }}
                    onEdit={(e) => handleStartEditRubrique('commandes', e)}
                  >
                    <div className='space-y-2 pt-1'>
                      {selectedCommandParamNodes.map((paramNode) => {
                        const isInlineEditing = inlineNodeId === paramNode.id;
                        const isHighlighted = selectedNodeId === paramNode.id;
                        return (
                          <div key={paramNode.id} className={`rounded-lg border px-3 py-2 transition-colors ${isHighlighted ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)]/35' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]'}`}>
                            {isInlineEditing ? (
                              <form onSubmit={handleSaveInlineNode} className='space-y-2'>
                                <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
                                  <input type='text' value={inlineNodeName} onChange={(e) => setInlineNodeName(e.target.value)} placeholder='Nom du paramètre (ex. [Command])' className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs font-mono text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                                  <input type='text' value={inlineNodeValue} onChange={(e) => setInlineNodeValue(e.target.value)} placeholder='Valeur associée' className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs font-mono text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                                </div>
                                <div className='flex items-center justify-end gap-2'>
                                  <button type='button' onClick={() => setInlineNodeId(null)} className='rounded-lg border border-[var(--cp-border-subtle)] px-2.5 py-1 text-[11px] text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                                    Annuler
                                  </button>
                                  <button type='submit' className='rounded-lg cp-accent-btn px-3 py-1 text-[11px] font-semibold cursor-pointer'>
                                    Enregistrer
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className='flex flex-wrap items-center justify-between gap-2'>
                                <div className='flex items-center gap-2 min-w-0 flex-1'>
                                  <button
                                    type='button'
                                    onClick={() =>
                                      mutateCommand(selectedCommand.id, (c) => ({
                                        ...c,
                                        tree: updateTreeNodeById(c.tree, paramNode.id, (n) => ({ ...n, checked: !n.checked })),
                                      }))
                                    }
                                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border cursor-pointer ${paramNode.checked ? 'border-[var(--cp-accent-bg)] cp-accent-btn' : 'border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)]'}`}
                                    aria-label={`Activer ou désactiver ${paramNode.name}`}
                                  >
                                    {paramNode.checked && <Check className='w-2.5 h-2.5' />}
                                  </button>
                                  <span className={`font-mono text-xs font-semibold truncate ${paramNode.checked ? 'text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-muted)] line-through'}`}>{paramNode.name}</span>
                                  <span className='font-mono text-xs text-[var(--cp-text-secondary)] truncate'>= {paramNode.value || '—'}</span>
                                </div>

                                <div className='flex items-center gap-1 shrink-0'>
                                  <button
                                    type='button'
                                    onClick={() => {
                                      setInlineNodeId(paramNode.id);
                                      setInlineNodeName(paramNode.name);
                                      setInlineNodeValue(paramNode.value);
                                    }}
                                    className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                                    title='Modifier ce paramètre'
                                  >
                                    <Pencil className='w-3 h-3' />
                                    <span>Modifier</span>
                                  </button>
                                  <button type='button' onClick={() => mutateCommand(selectedCommand.id, (c) => ({ ...c, tree: moveTreeNodeById(c.tree, paramNode.id, 'up') }))} className='rounded-md p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-surface-bg)] hover:text-[var(--cp-text-primary)] cursor-pointer' title='Monter'>
                                    <ArrowUp className='w-3.5 h-3.5' />
                                  </button>
                                  <button type='button' onClick={() => mutateCommand(selectedCommand.id, (c) => ({ ...c, tree: moveTreeNodeById(c.tree, paramNode.id, 'down') }))} className='rounded-md p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-surface-bg)] hover:text-[var(--cp-text-primary)] cursor-pointer' title='Descendre'>
                                    <ArrowDown className='w-3.5 h-3.5' />
                                  </button>
                                  <button type='button' onClick={() => mutateCommand(selectedCommand.id, (c) => ({ ...c, tree: duplicateTreeNodeById(c.tree, paramNode.id) }))} className='rounded-md p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-surface-bg)] hover:text-[var(--cp-text-primary)] cursor-pointer' title='Dupliquer'>
                                    <Copy className='w-3.5 h-3.5' />
                                  </button>
                                  <button type='button' onClick={() => mutateCommand(selectedCommand.id, (c) => ({ ...c, tree: deleteTreeNodeById(c.tree, paramNode.id) }))} className='rounded-md p-1 text-[var(--cp-text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer' title='Supprimer'>
                                    <Trash2 className='w-3.5 h-3.5' />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {selectedEtapeNode && (
                        <button
                          type='button'
                          onClick={() =>
                            setNodeModal({
                              mode: 'add',
                              commandId: selectedCommand.id,
                              targetNodeId: selectedEtapeNode.id,
                              name: '[Directive]',
                              value: '',
                              kind: 'command',
                            })
                          }
                          className='inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--cp-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] hover:border-[var(--cp-accent-bg)] cursor-pointer transition-colors'
                        >
                          <Plus className='w-3.5 h-3.5' />
                          <span>Ajouter un paramètre de commande</span>
                        </button>
                      )}
                    </div>
                  </RubriqueCard>

                  {/* 5. Documents joints */}
                  <RubriqueCard
                    num='5'
                    title='Documents joints (Persistants)'
                    icon={<Paperclip className='w-4 h-4 text-[var(--cp-text-muted)]' />}
                    summary={`${selectedResources.attachedDocuments.length} document(s) joint(s)`}
                    isOpen={openRubriques.documents}
                    isFocused={activeRubrique === 'documents'}
                    onToggle={() => {
                      setActiveRubrique('documents');
                      setOpenRubriques((prev) => ({ ...prev, documents: !prev.documents }));
                    }}
                    onEdit={(e) => {
                      e.stopPropagation();
                      setActiveRubrique('documents');
                      setOpenRubriques((prev) => ({ ...prev, documents: true }));
                      const firstDoc = selectedDocumentsGroup?.children[0];
                      if (firstDoc) {
                        handleTriggerUpload(selectedCommand.id, firstDoc.id);
                      }
                    }}
                  >
                    <div className='space-y-2 pt-1'>
                      {(selectedDocumentsGroup?.children || []).map((docNode) => {
                        const isUploading = uploadingNodeId === docNode.id;
                        const isHighlighted = selectedNodeId === docNode.id;
                        return (
                          <div key={docNode.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${isHighlighted ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)]/35' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]'}`}>
                            <div className='flex items-center gap-2 min-w-0 flex-1'>
                              <Paperclip className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                              <span className='font-medium text-[var(--cp-text-primary)]'>{docNode.name}</span>
                              {docNode.attachment ? <span className='truncate text-emerald-700 dark:text-emerald-300 font-medium'>· {docNode.attachment.name}</span> : <span className='text-[var(--cp-text-muted)]'>· Aucun fichier joint</span>}
                            </div>
                            <div className='flex items-center gap-1.5 shrink-0'>
                              <button type='button' disabled={isUploading} onClick={() => handleTriggerUpload(selectedCommand.id, docNode.id)} className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'>
                                <Upload className='w-3 h-3' />
                                <span>{isUploading ? 'Chargement…' : docNode.attachment ? 'Remplacer' : 'Joindre fichier'}</span>
                              </button>
                              {docNode.attachment && (
                                <button
                                  type='button'
                                  onClick={() =>
                                    mutateCommand(selectedCommand.id, (c) => ({
                                      ...c,
                                      tree: updateTreeNodeById(c.tree, docNode.id, (n) => ({ ...n, attachment: null, value: '' })),
                                    }))
                                  }
                                  className='rounded-md p-1 text-[var(--cp-text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer'
                                  title='Retirer ce document'
                                >
                                  <Trash2 className='w-3.5 h-3.5' />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </RubriqueCard>

                  {/* 6. Exemples de référence LLM */}
                  <RubriqueCard
                    num='6'
                    title='Exemples de référence LLM'
                    icon={<Sparkles className='w-4 h-4 text-[var(--cp-text-muted)]' />}
                    summary={`${selectedResources.referenceExamples.length} exemple(s) actif(s)`}
                    isOpen={openRubriques.exemples}
                    isFocused={activeRubrique === 'exemples'}
                    onToggle={() => {
                      setActiveRubrique('exemples');
                      setOpenRubriques((prev) => ({ ...prev, exemples: !prev.exemples }));
                    }}
                    onEdit={(e) => {
                      e.stopPropagation();
                      setActiveRubrique('exemples');
                      setOpenRubriques((prev) => ({ ...prev, exemples: true }));
                      const firstEx = selectedExamplesGroup?.children[0];
                      if (firstEx) {
                        setInlineNodeId(firstEx.id);
                        setInlineNodeName(firstEx.name);
                        setInlineNodeValue(firstEx.value);
                      }
                    }}
                  >
                    <div className='space-y-2 pt-1'>
                      {(selectedExamplesGroup?.children || []).map((exNode) => {
                        const isInlineEditing = inlineNodeId === exNode.id;
                        const isHighlighted = selectedNodeId === exNode.id;
                        const isUploading = uploadingNodeId === exNode.id;
                        return (
                          <div key={exNode.id} className={`rounded-lg border px-3 py-2 text-xs ${isHighlighted ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)]/35' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]'}`}>
                            {isInlineEditing ? (
                              <form onSubmit={handleSaveInlineNode} className='space-y-2'>
                                <input type='text' value={inlineNodeName} onChange={(e) => setInlineNodeName(e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                                <textarea rows={3} value={inlineNodeValue} onChange={(e) => setInlineNodeValue(e.target.value)} placeholder='Contenu exemple de référence pour guider le LLM...' className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                                <div className='flex items-center justify-end gap-2'>
                                  <button type='button' onClick={() => setInlineNodeId(null)} className='rounded-lg border border-[var(--cp-border-subtle)] px-2.5 py-1 text-[11px] text-[var(--cp-text-secondary)] cursor-pointer'>
                                    Annuler
                                  </button>
                                  <button type='submit' className='rounded-lg cp-accent-btn px-3 py-1 text-[11px] font-semibold cursor-pointer'>
                                    Enregistrer
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className='flex flex-wrap items-start justify-between gap-2'>
                                <div className='min-w-0 flex-1 space-y-0.5'>
                                  <div className='font-medium text-[var(--cp-text-primary)]'>{exNode.name}</div>
                                  <div className='text-[11px] text-[var(--cp-text-secondary)] break-words'>{exNode.value || exNode.attachment?.name || 'Aucun exemple renseigné'}</div>
                                </div>
                                <div className='flex items-center gap-1 shrink-0'>
                                  <button
                                    type='button'
                                    onClick={() => {
                                      setInlineNodeId(exNode.id);
                                      setInlineNodeName(exNode.name);
                                      setInlineNodeValue(exNode.value);
                                    }}
                                    className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                                  >
                                    <Pencil className='w-3 h-3' />
                                    <span>Modifier</span>
                                  </button>
                                  <button type='button' disabled={isUploading} onClick={() => handleTriggerUpload(selectedCommand.id, exNode.id)} className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'>
                                    <Upload className='w-3 h-3' />
                                    <span>{isUploading ? 'Extraction…' : 'Fichier'}</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </RubriqueCard>

                  {/* 7. Aperçu & Modes auto-générés */}
                  <RubriqueCard
                    num='7'
                    title='Aperçu des 4 modes générés (Normal · Demo · Avancé · Guide)'
                    icon={<Code2 className='w-4 h-4 text-[var(--cp-text-muted)]' />}
                    summary='Génération automatique pour Démarrer'
                    isOpen={openRubriques.modes}
                    isFocused={activeRubrique === 'modes'}
                    onToggle={() => {
                      setActiveRubrique('modes');
                      setOpenRubriques((prev) => ({ ...prev, modes: !prev.modes }));
                    }}
                  >
                    {selectedModes && (
                      <div className='space-y-2.5 pt-1'>
                        <div className='flex flex-wrap items-center justify-between gap-2'>
                          <div className='flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)]'>
                            {(
                              [
                                { key: 'normal', label: 'Normal' },
                                { key: 'demo', label: 'Demo' },
                                { key: 'avance', label: 'Avancé' },
                                { key: 'guideCommandes', label: 'Guide des commandes' },
                              ] as const
                            ).map((tab) => (
                              <button key={tab.key} type='button' onClick={() => setPreviewMode(tab.key)} className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${previewMode === tab.key ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}>
                                {tab.label}
                              </button>
                            ))}
                          </div>

                          <button
                            type='button'
                            onClick={() => {
                              const txt = appendThreeEmptyVariableLines(selectedModes[previewMode]);
                              void navigator.clipboard.writeText(txt);
                              setCopiedPreview(true);
                              window.setTimeout(() => setCopiedPreview(false), 1500);
                            }}
                            className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                          >
                            {copiedPreview ? <Check className='w-3 h-3 text-emerald-500' /> : <Copy className='w-3 h-3' />}
                            <span>{copiedPreview ? 'Copié' : 'Copier'}</span>
                          </button>
                        </div>

                        <pre className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap overflow-x-auto'>{appendThreeEmptyVariableLines(selectedModes[previewMode])}</pre>
                      </div>
                    )}
                  </RubriqueCard>
                </div>
              </>
            )}
          </section>

          {/* DRAGGABLE SPLIT HANDLE matching COMMAND_UPDATE_5244402e.png */}
          <div
            role='separator'
            aria-orientation='vertical'
            aria-label='Redimensionner les panneaux'
            onMouseDown={(e) => {
              e.preventDefault();
              isResizingRef.current = true;
              document.body.style.cursor = 'col-resize';
              document.body.style.userSelect = 'none';
            }}
            onDoubleClick={() => setSplitPct(55)}
            className='hidden lg:flex w-3 shrink-0 items-center justify-center bg-[var(--cp-border-subtle)]/40 hover:bg-[var(--cp-accent-bg)]/20 cursor-col-resize relative select-none transition-colors'
            title='Glisser pour redimensionner (double-clic pour réinitialiser)'
          >
            <div className='w-5 h-8 rounded-full border border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-secondary)] shadow-sm flex items-center justify-center'>
              <MoveHorizontal className='w-3 h-3' />
            </div>
          </div>

          {/* RIGHT PANE: TreeView Explorer (Menu & Recherche + Hierarchical Nodes + Right-Click CRUD) */}
          <section className='flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--cp-surface-bg)]'>
            {/* Right Header matching COMMAND_UPDATE_5244402e.png */}
            <div className='shrink-0 px-4 py-3 border-b border-[var(--cp-border-subtle)] space-y-2.5 bg-[var(--cp-topbar-bg)]'>
              <div className='flex items-center justify-between gap-2'>
                <button type='button' onClick={() => setSearchOpen((v) => !v)} className='inline-flex items-center gap-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3 py-1.5 text-xs font-semibold text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'>
                  <span>Menu &amp; Recherche</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-[var(--cp-text-muted)] transition-transform ${searchOpen ? 'rotate-180' : ''}`} />
                </button>

                <div className='flex items-center gap-2 shrink-0'>
                  <span className='text-xs text-[var(--cp-text-muted)] tabular-nums'>{totalCheckedCount} coché(s)</span>
                  <button
                    type='button'
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedNodeId(null);
                    }}
                    className='flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'
                    title='Réinitialiser filtre et sélection'
                    aria-label='Réinitialiser'
                  >
                    <X className='w-3.5 h-3.5' />
                  </button>
                </div>
              </div>

              {searchOpen && (
                <div className='flex items-center gap-2'>
                  <div className='relative flex-1'>
                    <Search className='w-3.5 h-3.5 text-[var(--cp-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none' />
                    <input type='text' value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder='Filtrer par catégorie, étape, commande ou valeur…' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] pl-8 pr-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                  </div>
                  <button
                    type='button'
                    onClick={() => {
                      if (!selectedCommand) return;
                      const anyCollapsed = selectedCommand.tree.children.some((c) => c.expanded === false);
                      mutateCommand(selectedCommand.id, (c) => ({
                        ...c,
                        tree: setTreeAllExpanded(c.tree, anyCollapsed),
                      }));
                    }}
                    className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
                  >
                    Déplier / Replier arbre
                  </button>
                </div>
              )}
            </div>

            {/* TreeView Content */}
            <div className='flex-1 overflow-y-auto p-3.5 space-y-1 text-xs'>
              {/* Root: Modélisation client */}
              <div>
                <div onClick={() => setRootExpanded((v) => !v)} className='flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer font-semibold text-[var(--cp-text-primary)]'>
                  {rootExpanded ? <ChevronDown className='w-3.5 h-3.5 text-[var(--cp-text-muted)]' /> : <ChevronRight className='w-3.5 h-3.5 text-[var(--cp-text-muted)]' />}
                  {rootExpanded ? <FolderOpen className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' /> : <Folder className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' />}
                  <span className='truncate flex-1'>Modélisation client</span>
                  <span className='font-mono text-[11px] text-[var(--cp-text-muted)] tabular-nums'>{groupedByCategory.length}</span>
                </div>

                {rootExpanded && (
                  <div className='ml-3.5 border-l border-[var(--cp-border-subtle)] pl-2.5 mt-0.5 space-y-0.5'>
                    {/* Sub-section: Workflow client */}
                    <div>
                      <div onClick={() => setSubSectionExpanded((v) => !v)} className='flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer font-semibold text-[var(--cp-text-primary)]'>
                        {subSectionExpanded ? <ChevronDown className='w-3.5 h-3.5 text-[var(--cp-text-muted)]' /> : <ChevronRight className='w-3.5 h-3.5 text-[var(--cp-text-muted)]' />}
                        {subSectionExpanded ? <FolderOpen className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' /> : <Folder className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' />}
                        <span className='truncate flex-1'>Workflow client</span>
                        <span className='font-mono text-[11px] text-[var(--cp-text-muted)] tabular-nums'>{commands.length}</span>
                      </div>

                      {subSectionExpanded && (
                        <div className='ml-3.5 border-l border-[var(--cp-border-subtle)] pl-2.5 mt-0.5 space-y-1'>
                          {groupedByCategory.length === 0 ? (
                            <div className='px-3 py-4 text-xs text-[var(--cp-text-muted)]'>Aucune commande ne correspond à « {searchQuery} ».</div>
                          ) : (
                            groupedByCategory.map(([catName, catCommands]) => {
                              const isCatExpanded = normalizedSearch ? true : (expandedCategories[catName] ?? true);
                              return (
                                <div key={catName}>
                                  <div className='group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer font-semibold text-[var(--cp-text-primary)]'>
                                    <button type='button' onClick={() => setExpandedCategories((prev) => ({ ...prev, [catName]: !isCatExpanded }))} className='flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-[var(--cp-surface-bg)] text-[var(--cp-text-muted)] cursor-pointer'>
                                      {isCatExpanded ? <ChevronDown className='w-3.5 h-3.5' /> : <ChevronRight className='w-3.5 h-3.5' />}
                                    </button>
                                    {isCatExpanded ? <FolderOpen className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <Folder className='w-3.5 h-3.5 text-[var(--cp-text-secondary)] shrink-0' />}
                                    <span onClick={() => setExpandedCategories((prev) => ({ ...prev, [catName]: !isCatExpanded }))} className='truncate flex-1'>
                                      {catName}
                                    </span>
                                    <button type='button' onClick={() => handleCreateCommand(catName)} className='opacity-0 group-hover:opacity-100 rounded p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-surface-bg)] hover:text-[var(--cp-text-primary)] cursor-pointer' title={`Ajouter une commande dans ${catName}`}>
                                      <Plus className='w-3 h-3' />
                                    </button>
                                    <span className='font-mono text-[11px] text-[var(--cp-text-muted)] tabular-nums'>{catCommands.length}</span>
                                  </div>

                                  {isCatExpanded && (
                                    <div className='ml-3.5 border-l border-[var(--cp-border-subtle)] pl-2.5 mt-0.5 space-y-1'>
                                      {catCommands.map((cmd) => {
                                        const isCmdExpanded = normalizedSearch ? true : (expandedCommands[cmd.id] ?? cmd.id === selectedCommand?.id);
                                        const isCmdActive = selectedCommand?.id === cmd.id;
                                        return (
                                          <div key={cmd.id}>
                                            <div
                                              onClick={() => {
                                                setSelectedCommandId(cmd.id);
                                                setSelectedNodeId(cmd.tree.id);
                                                setExpandedCommands((prev) => ({ ...prev, [cmd.id]: true }));
                                              }}
                                              className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 cursor-pointer transition-colors ${isCmdActive && (!selectedNodeId || selectedNodeId === cmd.tree.id) ? 'bg-[var(--cp-sidebar-active)] border border-[var(--cp-border-strong)] font-semibold text-[var(--cp-text-primary)]' : 'border border-transparent hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-primary)]'}`}
                                            >
                                              <button
                                                type='button'
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setExpandedCommands((prev) => ({ ...prev, [cmd.id]: !isCmdExpanded }));
                                                }}
                                                className='flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-[var(--cp-surface-bg)] text-[var(--cp-text-muted)] cursor-pointer'
                                              >
                                                {isCmdExpanded ? <ChevronDown className='w-3.5 h-3.5' /> : <ChevronRight className='w-3.5 h-3.5' />}
                                              </button>
                                              <span className='font-mono text-[11px] font-semibold text-[var(--cp-accent-bg)] shrink-0 tabular-nums'>{cmd.referenceCode}</span>
                                              <span className='truncate flex-1 font-medium'>{cmd.etapeName}</span>
                                              <span className='text-[10.5px] text-[var(--cp-text-muted)] shrink-0'>{cmd.applied ? 'Active' : 'Brouillon'}</span>
                                              <button
                                                type='button'
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleDuplicateCommand(cmd.id);
                                                }}
                                                className='opacity-0 group-hover:opacity-100 rounded p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-surface-bg)] hover:text-[var(--cp-text-primary)] cursor-pointer'
                                                title='Dupliquer cette commande'
                                              >
                                                <Copy className='w-3 h-3' />
                                              </button>
                                              <button
                                                type='button'
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleDeleteCommand(cmd.id);
                                                }}
                                                className='opacity-0 group-hover:opacity-100 rounded p-1 text-[var(--cp-text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer'
                                                title='Supprimer cette commande'
                                              >
                                                <Trash2 className='w-3 h-3' />
                                              </button>
                                            </div>

                                            {isCmdExpanded && <div className='ml-3.5 border-l border-[var(--cp-border-subtle)] pl-2.5 mt-0.5 space-y-0.5'>{renderTreeNode(cmd, cmd.tree, true)}</div>}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Subtle TreeView instruction hint */}
            <div className='shrink-0 border-t border-[var(--cp-border-subtle)] px-4 py-2 text-[11px] text-[var(--cp-text-muted)] flex items-center justify-between gap-2 bg-[var(--cp-topbar-bg)]'>
              <span>Clic gauche : afficher &amp; éditer à gauche · Clic droit : CRUD complet</span>
              <span className='font-mono tabular-nums'>Route 52</span>
            </div>
          </section>
        </div>
      )}

      {/* Right-Click Context Menu Portal */}
      {contextMenu &&
        ReactDOM.createPortal(
          <div ref={contextMenuRef} style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, zIndex: 9999 }} className='w-56 rounded-xl cp-popover py-1.5 text-xs text-[var(--cp-text-primary)] shadow-lg'>
            <div className='px-3 py-1.5 text-[10.5px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)] truncate'>{contextMenu.node.name}</div>

            <button
              type='button'
              onClick={() => {
                const target = contextMenu;
                setContextMenu(null);
                setNodeModal({
                  mode: 'edit',
                  commandId: target.commandId,
                  targetNodeId: target.node.id,
                  name: target.node.name,
                  value: target.node.value,
                  kind: target.node.kind,
                });
              }}
              className='w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
            >
              <Pencil className='h-3.5 w-3.5 text-[var(--cp-accent-bg)]' />
              <span>Modifier</span>
            </button>

            <button
              type='button'
              onClick={() => {
                const target = contextMenu;
                setContextMenu(null);
                setNodeModal({
                  mode: 'add',
                  commandId: target.commandId,
                  targetNodeId: target.node.id,
                  name: '',
                  value: '',
                  kind: 'command',
                });
              }}
              className='w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
            >
              <Plus className='h-3.5 w-3.5 text-emerald-500' />
              <span>Ajouter node</span>
            </button>

            <button
              type='button'
              disabled={contextMenu.isRoot}
              onClick={() => {
                const { commandId, node, isRoot } = contextMenu;
                setContextMenu(null);
                if (!isRoot) {
                  mutateCommand(commandId, (c) => ({ ...c, tree: duplicateTreeNodeById(c.tree, node.id) }));
                }
              }}
              className='w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
            >
              <Copy className='h-3.5 w-3.5 text-sky-500' />
              <span>Dupliquer node</span>
            </button>

            <div className='my-1 border-t border-[var(--cp-border-subtle)]' />

            <button
              type='button'
              disabled={contextMenu.isRoot}
              onClick={() => {
                const { commandId, node, isRoot } = contextMenu;
                setContextMenu(null);
                if (!isRoot) {
                  mutateCommand(commandId, (c) => ({ ...c, tree: moveTreeNodeById(c.tree, node.id, 'up') }));
                }
              }}
              className='w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
            >
              <ArrowUp className='h-3.5 w-3.5 text-[var(--cp-text-secondary)]' />
              <span>Monter</span>
            </button>

            <button
              type='button'
              disabled={contextMenu.isRoot}
              onClick={() => {
                const { commandId, node, isRoot } = contextMenu;
                setContextMenu(null);
                if (!isRoot) {
                  mutateCommand(commandId, (c) => ({ ...c, tree: moveTreeNodeById(c.tree, node.id, 'down') }));
                }
              }}
              className='w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
            >
              <ArrowDown className='h-3.5 w-3.5 text-[var(--cp-text-secondary)]' />
              <span>Descendre</span>
            </button>

            <div className='my-1 border-t border-[var(--cp-border-subtle)]' />

            <button
              type='button'
              disabled={contextMenu.isRoot}
              onClick={() => {
                const { commandId, node, isRoot } = contextMenu;
                setContextMenu(null);
                if (!isRoot) {
                  mutateCommand(commandId, (c) => ({ ...c, tree: deleteTreeNodeById(c.tree, node.id) }));
                }
              }}
              className='w-full flex items-center gap-2.5 px-3 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer'
            >
              <Trash2 className='h-3.5 w-3.5' />
              <span>Supprimer node</span>
            </button>
          </div>,
          document.body
        )}

      {/* Node Edit / Add Modal */}
      {nodeModal &&
        ReactDOM.createPortal(
          <div className='fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 px-4'>
            <form onSubmit={handleSaveNodeModal} className='w-full max-w-md rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-5 shadow-xl space-y-4'>
              <div className='flex items-center justify-between'>
                <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>{nodeModal.mode === 'edit' ? 'Modifier le nœud' : 'Ajouter un nouveau nœud'}</h3>
                <button type='button' onClick={() => setNodeModal(null)} className='rounded-lg p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                  <X className='h-4 w-4' />
                </button>
              </div>

              <div className='space-y-3'>
                <div>
                  <label className='block text-xs font-medium text-[var(--cp-text-secondary)] mb-1'>Nom du node</label>
                  <input type='text' autoFocus required value={nodeModal.name} onChange={(e) => setNodeModal((prev) => (prev ? { ...prev, name: e.target.value } : null))} placeholder='Ex. : [Directive] ou Commande A' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>

                <div>
                  <label className='block text-xs font-medium text-[var(--cp-text-secondary)] mb-1'>Valeur (référence / contenu)</label>
                  <textarea rows={3} value={nodeModal.value} onChange={(e) => setNodeModal((prev) => (prev ? { ...prev, value: e.target.value } : null))} placeholder='Valeur de référence pour la commande ou exemple LLM...' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 font-mono text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>
              </div>

              <div className='flex items-center justify-end gap-2 pt-1'>
                <button type='button' onClick={() => setNodeModal(null)} className='rounded-lg border border-[var(--cp-border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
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
    </main>
  );
};

interface RubriqueCardProps {
  num: string;
  title: string;
  icon: React.ReactNode;
  summary: string;
  isOpen: boolean;
  isFocused: boolean;
  onToggle: () => void;
  onEdit?: (e: React.MouseEvent) => void;
  children: React.ReactNode;
}

const RubriqueCard: React.FC<RubriqueCardProps> = ({ num, title, icon, summary, isOpen, isFocused, onToggle, onEdit, children }) => {
  return (
    <div className={`rounded-xl border transition-colors overflow-hidden ${isFocused ? 'border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]'}`}>
      <div onClick={onToggle} className={`flex items-center justify-between gap-3 px-4 py-3 cursor-pointer transition-colors ${isFocused ? 'bg-[var(--cp-sidebar-active)]/80' : 'hover:bg-[var(--cp-sidebar-hover)]'}`}>
        <div className='flex items-center gap-2.5 min-w-0 flex-1'>
          {isOpen ? <ChevronDown className='w-4 h-4 text-[var(--cp-text-muted)] shrink-0' /> : <ChevronRight className='w-4 h-4 text-[var(--cp-text-muted)] shrink-0' />}
          {icon}
          <span className='text-[13px] font-semibold text-[var(--cp-text-primary)] truncate'>
            {num}. {title}
          </span>
          {!isOpen && summary && <span className='hidden sm:inline text-xs text-[var(--cp-text-muted)] truncate'>· {summary}</span>}
        </div>

        {onEdit && (
          <button type='button' onClick={onEdit} className='inline-flex items-center gap-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-surface-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer shrink-0 whitespace-nowrap'>
            <Pencil className='w-3.5 h-3.5' />
            <span>Modifier</span>
          </button>
        )}
      </div>

      {isOpen && <div className='px-4 pb-4 pt-2 border-t border-[var(--cp-border-subtle)]'>{children}</div>}
    </div>
  );
};

function findCommandLineNode(tree: WorkflowTreeNode, nameLower: string): WorkflowTreeNode | null {
  if (tree.kind === 'command' && tree.name.toLowerCase() === nameLower) {
    return tree;
  }
  for (const child of tree.children) {
    const found = findCommandLineNode(child, nameLower);
    if (found) return found;
  }
  return null;
}

function cDefaultProcess(cmd: ClientIntegratedCommand): string {
  return cmd.processus || 'Processus client';
}

export default CommandUpdateView;
