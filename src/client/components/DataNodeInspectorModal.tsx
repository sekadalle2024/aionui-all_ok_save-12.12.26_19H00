import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { AlertTriangle, Check, ClipboardCheck, Copy, Download, ExternalLink, FolderOpen, Layers, Plus, RefreshCw, ShieldAlert, Terminal, Trash2, Upload, X } from 'lucide-react';
import { sharedFolderApi } from '../api';
import type { SharedFolderItem } from '../types';
import type { DataNodeVariable, WorkflowDataChecklistItem, WorkflowDataJsonEntry, WorkflowDataNodeConfig } from '../types/clientWorkflow';
import { getDataCategoryMeta } from '../utils/workflowDataNodes';
import { nextWorkflowNodeId } from '../utils/clientWorkflowEngine';
import WorkflowDataIcon from './WorkflowDataIcon';

export interface PrecedingNodeOption {
  id: string;
  label: string;
  stepIndex: number;
}

export interface DataNodeInspectorModalProps {
  open: boolean;
  nodeName: string;
  config: WorkflowDataNodeConfig | null;
  targetLabel?: string;
  readOnly?: boolean;
  precedingNodes?: PrecedingNodeOption[];
  onClose: () => void;
  onSave?: (nextConfig: WorkflowDataNodeConfig) => void;
}

function tokenizeCurlArgs(input: string): string[] {
  const normalized = input.replace(/\\\r?\n/g, ' ').trim();
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < normalized.length) {
        current += normalized[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
        i += 1;
        continue;
      }
      current += ch;
      i += 1;
    } else {
      if (ch === '"' || ch === "'") {
        quote = ch;
        i += 1;
        continue;
      }
      if (/\s/.test(ch)) {
        if (current.length > 0) {
          tokens.push(current);
          current = '';
        }
        i += 1;
        continue;
      }
      if (ch === '\\' && i + 1 < normalized.length) {
        current += normalized[i + 1];
        i += 2;
        continue;
      }
      current += ch;
      i += 1;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

function parseCurlCommandToHttpVars(curlCommand: string): {
  method: string;
  url: string;
  queryParams: Record<string, string>;
  headers: Record<string, string>;
  authType: string;
  authValue: string;
  bodyType: string;
  body: string;
} | null {
  const tokens = tokenizeCurlArgs(curlCommand);
  if (tokens.length === 0) return null;

  let method = '';
  let rawUrl = '';
  const headers: Record<string, string> = {};
  const dataParts: string[] = [];
  let authType = 'Aucun';
  let authValue = '';

  let idx = tokens[0].toLowerCase() === 'curl' ? 1 : 0;
  while (idx < tokens.length) {
    const tok = tokens[idx];
    const next = tokens[idx + 1];

    if ((tok === '-X' || tok === '--request') && next) {
      method = next.toUpperCase();
      idx += 2;
      continue;
    }
    if (tok.startsWith('-X') && tok.length > 2) {
      method = tok.slice(2).toUpperCase();
      idx += 1;
      continue;
    }
    if ((tok === '--url') && next) {
      rawUrl = next;
      idx += 2;
      continue;
    }
    if ((tok === '-H' || tok === '--header') && next) {
      const colonIdx = next.indexOf(':');
      if (colonIdx > 0) {
        const hName = next.slice(0, colonIdx).trim();
        const hVal = next.slice(colonIdx + 1).trim();
        if (hName.toLowerCase() === 'authorization') {
          if (/^bearer\s+/i.test(hVal)) {
            authType = 'Bearer Token';
            authValue = hVal.replace(/^bearer\s+/i, '').trim();
          } else {
            headers[hName] = hVal;
          }
        } else if (hName.toLowerCase() === 'x-api-key') {
          authType = 'Header API Key (X-API-Key)';
          authValue = hVal;
        } else {
          headers[hName] = hVal;
        }
      }
      idx += 2;
      continue;
    }
    if ((tok === '-u' || tok === '--user') && next) {
      authType = 'Basic Auth (user:password)';
      authValue = next;
      idx += 2;
      continue;
    }
    if ((tok === '-d' || tok === '--data' || tok === '--data-raw' || tok === '--data-binary' || tok === '--data-urlencode' || tok === '-F' || tok === '--form') && next) {
      dataParts.push(next);
      idx += 2;
      continue;
    }
    if (tok === '--json' && next) {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
      headers['Accept'] = headers['Accept'] || 'application/json';
      dataParts.push(next);
      idx += 2;
      continue;
    }
    if (!tok.startsWith('-') && !rawUrl && /^https?:\/\//i.test(tok)) {
      rawUrl = tok;
      idx += 1;
      continue;
    }
    if (!tok.startsWith('-') && !rawUrl && tok.includes('.')) {
      rawUrl = `https://${tok}`;
      idx += 1;
      continue;
    }
    idx += 1;
  }

  if (!rawUrl && dataParts.length === 0 && Object.keys(headers).length === 0) {
    return null;
  }

  let cleanUrl = rawUrl;
  const queryParams: Record<string, string> = {};
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      parsed.searchParams.forEach((v, k) => {
        queryParams[k] = v;
      });
      cleanUrl = `${parsed.origin}${parsed.pathname}`;
    } catch {
      const qIdx = rawUrl.indexOf('?');
      if (qIdx >= 0) {
        cleanUrl = rawUrl.slice(0, qIdx);
        const sp = new URLSearchParams(rawUrl.slice(qIdx + 1));
        sp.forEach((v, k) => {
          queryParams[k] = v;
        });
      }
    }
  }

  const body = dataParts.join('&');
  const effectiveMethod = method || (body ? 'POST' : 'GET');
  let bodyType = 'none';
  if (body) {
    const ct = Object.entries(headers).find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '';
    if (ct.includes('application/x-www-form-urlencoded')) {
      bodyType = 'form-urlencoded';
    } else if (ct.includes('json') || body.trim().startsWith('{') || body.trim().startsWith('[')) {
      bodyType = 'json';
    } else {
      bodyType = 'raw';
    }
  }

  return {
    method: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(effectiveMethod) ? effectiveMethod : 'POST',
    url: cleanUrl,
    queryParams,
    headers,
    authType,
    authValue,
    bodyType,
    body,
  };
}

export const DataNodeInspectorModal: React.FC<DataNodeInspectorModalProps> = ({ open, nodeName, config, targetLabel, readOnly = false, precedingNodes = [], onClose, onSave }) => {
  const [variables, setVariables] = useState<DataNodeVariable[]>([]);
  const [jsonEntries, setJsonEntries] = useState<WorkflowDataJsonEntry[]>([]);
  const [checklistItems, setChecklistItems] = useState<WorkflowDataChecklistItem[]>([]);
  const [includeAllPrecedingNodes, setIncludeAllPrecedingNodes] = useState(true);
  const [selectedSourceNodeIds, setSelectedSourceNodeIds] = useState<string[]>([]);
  const [curlFeedback, setCurlFeedback] = useState<string | null>(null);

  // Shared folder Drive quick-panel state
  const [driveFolders, setDriveFolders] = useState<SharedFolderItem[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveStatusMsg, setDriveStatusMsg] = useState<string | null>(null);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const driveUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!config) return;
    const clonedVars = (config.variables || []).map((v) => ({ ...v }));
    setVariables(clonedVars);
    setJsonEntries((config.jsonEntries || []).map((e) => ({ ...e })));
    setChecklistItems((config.checklistItems || []).map((c) => ({ ...c })));
    setCurlFeedback(null);
    setDriveError(null);
    setDriveStatusMsg(null);

    if (config.catalogId === 'node_contexte_data') {
      const modeVar = clonedVars.find((v) => v.key === 'Mode_cumul')?.value || '';
      const idsVar = clonedVars.find((v) => v.key === 'Noeuds_selectionnes')?.value || '';
      const isCustomFromVar = modeVar.toLowerCase().includes('sélection') || modeVar.toLowerCase().includes('selection');
      const includeAll = config.includeAllPrecedingNodes !== undefined ? config.includeAllPrecedingNodes : !isCustomFromVar;
      setIncludeAllPrecedingNodes(includeAll);
      const parsedIds = Array.isArray(config.selectedSourceNodeIds) && config.selectedSourceNodeIds.length > 0
        ? config.selectedSourceNodeIds
        : idsVar
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      setSelectedSourceNodeIds(parsedIds);
    }
  }, [config]);

  const refreshDriveFolders = useCallback(async () => {
    if (!config || config.catalogId !== 'node_dossier_partage') return;
    setDriveLoading(true);
    setDriveError(null);
    try {
      const res = await sharedFolderApi.listFolders();
      setDriveFolders(res.folders || []);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Impossible de charger les dossiers partagés.');
    } finally {
      setDriveLoading(false);
    }
  }, [config]);

  useEffect(() => {
    if (open && config?.catalogId === 'node_dossier_partage') {
      void refreshDriveFolders();
    }
  }, [open, config?.catalogId, refreshDriveFolders]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const matchedDriveFolder = useMemo(() => {
    if (!config || config.catalogId !== 'node_dossier_partage') return null;
    const folderName = (variables.find((v) => v.key === 'Nom_dossier')?.value || '').trim().toLowerCase();
    if (!folderName) return driveFolders[0] || null;
    return driveFolders.find((f) => f.name.trim().toLowerCase() === folderName) || null;
  }, [config, driveFolders, variables]);

  if (!open || !config) return null;

  const categoryMeta = getDataCategoryMeta(config.categoryId);

  const handleVariableChange = (key: string, value: string) => {
    setVariables((prev) => prev.map((v) => (v.key === key ? { ...v, value } : v)));
    if (config.catalogId === 'node_contexte_data' && key === 'Mode_cumul') {
      const isAll = !value.toLowerCase().includes('sélection') && !value.toLowerCase().includes('selection');
      setIncludeAllPrecedingNodes(isAll);
    }
  };

  const handleToggleCumulMode = (useAll: boolean) => {
    setIncludeAllPrecedingNodes(useAll);
    setVariables((prev) =>
      prev.map((v) => {
        if (v.key === 'Mode_cumul') {
          return { ...v, value: useAll ? 'Tous les nœuds précédents' : 'Nœuds précédents sélectionnés uniquement' };
        }
        return v;
      })
    );
  };

  const handleToggleSourceNode = (nodeId: string, checked: boolean) => {
    setSelectedSourceNodeIds((prev) => {
      const next = checked ? Array.from(new Set([...prev, nodeId])) : prev.filter((id) => id !== nodeId);
      setVariables((varsPrev) =>
        varsPrev.map((v) => {
          if (v.key === 'Noeuds_selectionnes') {
            return { ...v, value: next.join(', ') };
          }
          if (v.key === 'Mode_cumul' && next.length > 0 && includeAllPrecedingNodes) {
            return { ...v, value: 'Nœuds précédents sélectionnés uniquement' };
          }
          return v;
        })
      );
      return next;
    });
    if (checked && includeAllPrecedingNodes) {
      setIncludeAllPrecedingNodes(false);
    }
  };

  const handleImportCurl = () => {
    const curlText = variables.find((v) => v.key === 'Curl_source')?.value || '';
    if (!curlText.trim()) {
      setCurlFeedback('Collez d’abord une commande cURL dans le champ « Import rapide depuis cURL ».');
      return;
    }
    const parsed = parseCurlCommandToHttpVars(curlText);
    if (!parsed) {
      setCurlFeedback('Impossible d’analyser la commande cURL : vérifiez que l’URL http(s):// est bien présente.');
      return;
    }
    setVariables((prev) =>
      prev.map((v) => {
        if (v.key === 'Methode') return { ...v, value: parsed.method };
        if (v.key === 'Url') return { ...v, value: parsed.url };
        if (v.key === 'Query_params') return { ...v, value: JSON.stringify(parsed.queryParams, null, 2) };
        if (v.key === 'Headers') return { ...v, value: JSON.stringify(parsed.headers, null, 2) };
        if (v.key === 'Auth_type') return { ...v, value: parsed.authType };
        if (v.key === 'Auth_valeur') return { ...v, value: parsed.authValue };
        if (v.key === 'Body_type') return { ...v, value: parsed.bodyType };
        if (v.key === 'Body') return { ...v, value: parsed.body };
        return v;
      })
    );
    setCurlFeedback(`cURL importé : ${parsed.method} ${parsed.url || '(URL)'} · ${Object.keys(parsed.headers).length} header(s) · ${Object.keys(parsed.queryParams).length} param(s).`);
  };

  const handleSyncDriveFolder = async () => {
    const folderName = (variables.find((v) => v.key === 'Nom_dossier')?.value || 'Dossier Mission Audit Partagé').trim();
    const emailsRaw = variables.find((v) => v.key === 'Emails_autorises')?.value || '';
    const authorizedEmails = emailsRaw
      .split(/[,;\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const allowExternalUpload = !(variables.find((v) => v.key === 'Autoriser_depot_externe')?.value || '').toLowerCase().startsWith('non');
    setDriveLoading(true);
    setDriveError(null);
    setDriveStatusMsg(null);
    try {
      const res = await sharedFolderApi.upsertFolder({
        folderId: matchedDriveFolder?.id,
        name: folderName,
        authorizedEmails,
        allowExternalUpload,
      });
      await refreshDriveFolders();
      setDriveStatusMsg(`Dossier partagé « ${res.folder.name} » synchronisé (${res.folder.authorizedEmails.length} email(s) autorisé(s)).`);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Erreur synchronisation dossier partagé.');
    } finally {
      setDriveLoading(false);
    }
  };

  const handleDriveFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDriveLoading(true);
    setDriveError(null);
    setDriveStatusMsg(null);
    try {
      let targetFolder = matchedDriveFolder;
      if (!targetFolder) {
        const folderName = (variables.find((v) => v.key === 'Nom_dossier')?.value || 'Dossier Mission Audit Partagé').trim();
        const emailsRaw = variables.find((v) => v.key === 'Emails_autorises')?.value || '';
        const authorizedEmails = emailsRaw
          .split(/[,;\n]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const created = await sharedFolderApi.upsertFolder({
          name: folderName,
          authorizedEmails,
          allowExternalUpload: true,
        });
        targetFolder = created.folder;
      }
      const text = await file.text();
      let jsonContent: unknown = undefined;
      if (/\.json$/i.test(file.name)) {
        try {
          jsonContent = JSON.parse(text);
        } catch {
          // keep text
        }
      }
      await sharedFolderApi.uploadFile(targetFolder.id, {
        name: file.name,
        mimeType: file.type || 'text/plain',
        contentText: text,
        jsonContent,
        direction: 'received',
      });
      await refreshDriveFolders();
      setDriveStatusMsg(`Document « ${file.name} » déposé dans le dossier partagé.`);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Échec du dépôt de fichier.');
    } finally {
      setDriveLoading(false);
    }
  };

  const handleDeleteDriveFile = async (folderId: string, fileId: string) => {
    setDriveLoading(true);
    setDriveError(null);
    try {
      await sharedFolderApi.deleteFile(folderId, fileId);
      await refreshDriveFolders();
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Impossible de supprimer le fichier.');
    } finally {
      setDriveLoading(false);
    }
  };

  const handleCopyShareLink = async (token: string) => {
    const shareUrl = `${window.location.origin}/?sharedFolder=${encodeURIComponent(token)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareUrl(true);
      setTimeout(() => setCopiedShareUrl(false), 2000);
    } catch {
      setDriveStatusMsg(`Lien : ${shareUrl}`);
    }
  };

  const handleAddJsonEntry = () => {
    setJsonEntries((prev) => [
      ...prev,
      {
        id: nextWorkflowNodeId('json'),
        key: `rubrique_${prev.length + 1}`,
        value: '',
        rubriqueAudit: 'Critère audit',
      },
    ]);
  };

  const handleUpdateJsonEntry = (id: string, patch: Partial<WorkflowDataJsonEntry>) => {
    setJsonEntries((prev) => prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  };

  const handleDeleteJsonEntry = (id: string) => {
    setJsonEntries((prev) => prev.filter((entry) => entry.id !== id));
  };

  const handleAddChecklistItem = () => {
    setChecklistItems((prev) => [
      ...prev,
      {
        id: nextWorkflowNodeId('chk'),
        label: `Critère qualité ${prev.length + 1}`,
        checked: true,
        required: true,
      },
    ]);
  };

  const handleUpdateChecklistItem = (id: string, patch: Partial<WorkflowDataChecklistItem>) => {
    setChecklistItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleDeleteChecklistItem = (id: string) => {
    setChecklistItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSave || readOnly) {
      onClose();
      return;
    }
    onSave({
      ...config,
      variables,
      jsonEntries: config.catalogId === 'data_json' ? jsonEntries : config.jsonEntries,
      checklistItems: config.checklistItems !== undefined || config.catalogId === 'node_revue_manager' ? checklistItems : config.checklistItems,
      ...(config.catalogId === 'node_contexte_data'
        ? {
            includeAllPrecedingNodes,
            selectedSourceNodeIds,
          }
        : {}),
    });
    onClose();
  };

  const jsonPreviewObj =
    config.catalogId === 'data_json'
      ? jsonEntries.reduce<Record<string, { valeur: string; rubriqueAudit?: string }>>((acc, entry) => {
          if (entry.key.trim()) {
            acc[entry.key.trim()] = {
              valeur: entry.value,
              ...(entry.rubriqueAudit?.trim() ? { rubriqueAudit: entry.rubriqueAudit.trim() } : {}),
            };
          }
          return acc;
        }, {})
      : null;

  return ReactDOM.createPortal(
    <div className='fixed inset-0 z-[10020] flex items-center justify-center bg-black/55 backdrop-blur-[2px] px-4 py-6'>
      <form onSubmit={handleSubmit} className='w-full max-w-2xl max-h-[88vh] rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] shadow-2xl flex flex-col overflow-hidden'>
        {/* Header */}
        <div className='shrink-0 px-5 py-3.5 border-b border-[var(--cp-border-subtle)] flex items-start justify-between gap-3 bg-[var(--cp-canvas-bg)]/60'>
          <div className='flex items-start gap-3 min-w-0'>
            <div className='w-9 h-9 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex items-center justify-center shrink-0'>
              <WorkflowDataIcon iconKey={config.iconKey} className='h-4.5 w-4.5' />
            </div>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-2'>
                <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>{nodeName}</h3>
                {categoryMeta && (
                  <span className='rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] px-2 py-0.5 text-[10.5px] font-semibold'>
                    {categoryMeta.code}. {categoryMeta.label}
                  </span>
                )}
              </div>
              {targetLabel && (
                <p className='text-[11px] text-[var(--cp-text-muted)] truncate mt-0.5'>
                  Cible TreeView : <strong className='text-[var(--cp-text-secondary)]'>{targetLabel}</strong>
                </p>
              )}
            </div>
          </div>
          <button type='button' onClick={onClose} className='rounded-lg p-1.5 text-[var(--cp-text-muted)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
            <X className='h-4 w-4' />
          </button>
        </div>

        {/* Body */}
        <div className='flex-1 overflow-y-auto p-5 space-y-4'>
          {/* Description & Execution Strategy */}
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
            <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 p-3 space-y-1'>
              <div className='text-[10.5px] font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]'>Description</div>
              <p className='text-xs text-[var(--cp-text-primary)] leading-relaxed'>{config.description}</p>
            </div>
            <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 p-3 space-y-1'>
              <div className='text-[10.5px] font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]'>Mise en œuvre technique</div>
              <p className='text-xs text-[var(--cp-text-secondary)] leading-relaxed'>{config.executionStrategy}</p>
            </div>
          </div>

          {/* Restriction Box */}
          <div className='rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex items-start gap-2.5'>
            <ShieldAlert className='h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5' />
            <div className='space-y-0.5'>
              <div className='text-xs font-semibold text-amber-800 dark:text-amber-300'>Restrictions &amp; Règles d’incompatibilité</div>
              <p className='text-xs text-amber-700 dark:text-amber-200/90 leading-relaxed'>{config.restriction}</p>
            </div>
          </div>

          {/* Interactive Preceding Node Multi-Selector for [Node Contexte Data] */}
          {config.catalogId === 'node_contexte_data' && (
            <div className='space-y-3 rounded-xl border border-[var(--cp-accent-bg)]/35 bg-[var(--cp-accent-soft-bg)]/20 p-3.5'>
              <div className='flex items-center justify-between gap-2 flex-wrap'>
                <div className='flex items-center gap-2'>
                  <Layers className='h-4 w-4 text-[var(--cp-accent-bg)] shrink-0' />
                  <div>
                    <h4 className='text-xs font-semibold text-[var(--cp-text-primary)]'>Sources de données JSON cumulées</h4>
                    <p className='text-[11px] text-[var(--cp-text-muted)]'>Choisissez d’injecter tous les nœuds précédents ou uniquement une sélection cochée.</p>
                  </div>
                </div>
              </div>

              <div className='flex flex-wrap gap-2'>
                <button
                  type='button'
                  disabled={readOnly}
                  onClick={() => handleToggleCumulMode(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${includeAllPrecedingNodes ? 'cp-accent-btn' : 'border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-secondary)]'}`}
                >
                  Tous les nœuds précédents ({precedingNodes.length})
                </button>
                <button
                  type='button'
                  disabled={readOnly}
                  onClick={() => handleToggleCumulMode(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${!includeAllPrecedingNodes ? 'cp-accent-btn' : 'border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-secondary)]'}`}
                >
                  Nœuds sélectionnés uniquement ({selectedSourceNodeIds.length})
                </button>
              </div>

              {precedingNodes.length === 0 ? (
                <div className='rounded-lg border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 text-[11px] text-[var(--cp-text-muted)]'>
                  Aucun nœud précédent détecté avant ce nœud dans le pipeline séquentiel. Placez ce nœud après un ou plusieurs nœuds producteurs de données.
                </div>
              ) : (
                <div className='space-y-1.5 max-h-44 overflow-y-auto'>
                  {precedingNodes.map((pn) => {
                    const isChecked = includeAllPrecedingNodes || selectedSourceNodeIds.includes(pn.id);
                    return (
                      <label key={pn.id} className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${isChecked ? 'border-[var(--cp-accent-bg)]/45 bg-[var(--cp-surface-bg)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]/60 opacity-75'} ${readOnly ? '' : 'cursor-pointer'}`}>
                        <div className='flex items-center gap-2 min-w-0'>
                          <input
                            type='checkbox'
                            disabled={readOnly || includeAllPrecedingNodes}
                            checked={isChecked}
                            onChange={(e) => handleToggleSourceNode(pn.id, e.target.checked)}
                            className='rounded cursor-pointer shrink-0'
                          />
                          <span className='font-mono text-[10.5px] text-[var(--cp-text-muted)] shrink-0'>{String(pn.stepIndex).padStart(2, '0')}.</span>
                          <span className='font-medium text-[var(--cp-text-primary)] truncate'>{pn.label}</span>
                        </div>
                        <span className='font-mono text-[10px] text-[var(--cp-text-muted)] shrink-0'>{pn.id}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Shared Folder Drive Panel for [Node Dossier Partagé] */}
          {config.catalogId === 'node_dossier_partage' && (
            <div className='space-y-3 rounded-xl border border-[var(--cp-accent-bg)]/35 bg-[var(--cp-accent-soft-bg)]/15 p-3.5'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <FolderOpen className='h-4 w-4 text-[var(--cp-accent-bg)] shrink-0' />
                  <div>
                    <h4 className='text-xs font-semibold text-[var(--cp-text-primary)]'>Espace Drive Partagé &amp; Réception externe</h4>
                    <p className='text-[11px] text-[var(--cp-text-muted)]'>Gérez le lien d’accès vérifié par email et les fichiers stockés ou reçus.</p>
                  </div>
                </div>
                {!readOnly && (
                  <div className='flex items-center gap-1.5'>
                    <button type='button' onClick={() => void refreshDriveFolders()} disabled={driveLoading} className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-1 text-[11px] text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                      <RefreshCw className={`h-3 w-3 ${driveLoading ? 'animate-spin' : ''}`} />
                      <span>Actualiser</span>
                    </button>
                    <button type='button' onClick={() => void handleSyncDriveFolder()} disabled={driveLoading} className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold cursor-pointer'>
                      <Check className='h-3 w-3' />
                      <span>{matchedDriveFolder ? 'Synchroniser accès' : 'Créer dossier Drive'}</span>
                    </button>
                  </div>
                )}
              </div>

              {driveError && <div className='rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-600 dark:text-red-300'>{driveError}</div>}
              {driveStatusMsg && <div className='rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300'>{driveStatusMsg}</div>}

              {matchedDriveFolder ? (
                <div className='space-y-2.5'>
                  <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 py-2 text-xs'>
                    <div className='min-w-0 flex-1'>
                      <div className='font-semibold text-[var(--cp-text-primary)] truncate'>{matchedDriveFolder.name}</div>
                      <div className='text-[10.5px] text-[var(--cp-text-muted)] truncate'>
                        Emails autorisés : {matchedDriveFolder.authorizedEmails.length > 0 ? matchedDriveFolder.authorizedEmails.join(', ') : 'Propriétaire uniquement'}
                      </div>
                    </div>
                    <div className='flex items-center gap-1.5 shrink-0'>
                      <button type='button' onClick={() => void handleCopyShareLink(matchedDriveFolder.shareToken)} className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                        {copiedShareUrl ? <Check className='h-3 w-3 text-emerald-500' /> : <Copy className='h-3 w-3' />}
                        <span>{copiedShareUrl ? 'Lien copié' : 'Copier lien Drive'}</span>
                      </button>
                      <button
                        type='button'
                        onClick={() => {
                          const target = `${window.location.origin}/?sharedFolder=${encodeURIComponent(matchedDriveFolder.shareToken)}`;
                          window.history.pushState({}, '', `/?sharedFolder=${encodeURIComponent(matchedDriveFolder.shareToken)}`);
                          window.location.assign(target);
                        }}
                        className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-1 text-[11px] font-medium text-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                        title='Ouvrir le portail Drive partagé'
                      >
                        <ExternalLink className='h-3 w-3' />
                        <span>Ouvrir</span>
                      </button>
                    </div>
                  </div>

                  <div className='flex items-center justify-between gap-2'>
                    <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)]'>Fichiers dans le dossier ({matchedDriveFolder.files.length})</span>
                    {!readOnly && (
                      <>
                        <input ref={driveUploadRef} type='file' onChange={(e) => void handleDriveFileUpload(e)} className='hidden' />
                        <button type='button' onClick={() => driveUploadRef.current?.click()} disabled={driveLoading} className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                          <Upload className='h-3 w-3' />
                          <span>Déposer un document</span>
                        </button>
                      </>
                    )}
                  </div>

                  {matchedDriveFolder.files.length === 0 ? (
                    <div className='rounded-lg border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-2.5 text-[11px] text-[var(--cp-text-muted)]'>
                      Aucun fichier enregistré pour le moment. Exécutez ce node en mode Output ou déposez un document ici.
                    </div>
                  ) : (
                    <div className='space-y-1 max-h-40 overflow-y-auto'>
                      {matchedDriveFolder.files.map((f) => (
                        <div key={f.id} className='flex items-center justify-between gap-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs'>
                          <div className='min-w-0 flex-1'>
                            <div className='flex items-center gap-2'>
                              <span className='font-medium text-[var(--cp-text-primary)] truncate'>{f.name}</span>
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${f.direction === 'received' ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'}`}>
                                {f.direction === 'received' ? 'Reçu' : 'Output'}
                              </span>
                            </div>
                            <div className='text-[10px] text-[var(--cp-text-muted)] truncate'>
                              {f.uploadedByEmail || 'Workflow'} · {(f.sizeBytes / 1024).toFixed(1)} Ko
                            </div>
                          </div>
                          <div className='flex items-center gap-1 shrink-0'>
                            <button
                              type='button'
                              onClick={() => {
                                const text = f.jsonContent !== undefined ? JSON.stringify(f.jsonContent, null, 2) : f.contentText || '';
                                const blob = new Blob([text], { type: f.mimeType || 'text/plain;charset=utf-8' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = f.name;
                                a.click();
                                URL.revokeObjectURL(url);
                              }}
                              className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'
                              title='Télécharger ce fichier'
                            >
                              <Download className='h-3.5 w-3.5' />
                            </button>
                            {!readOnly && (
                              <button type='button' onClick={() => void handleDeleteDriveFile(matchedDriveFolder.id, f.id)} className='p-1 rounded hover:bg-red-500/10 text-[var(--cp-text-muted)] hover:text-red-500 cursor-pointer' title='Supprimer'>
                                <Trash2 className='h-3.5 w-3.5' />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className='rounded-lg border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 text-[11px] text-[var(--cp-text-muted)]'>
                  Cliquez sur <strong>Créer dossier Drive</strong> pour initialiser immédiatement le lien partagé avant même la première exécution du workflow.
                </div>
              )}
            </div>
          )}

          {/* Editable Variables */}
          <div className='space-y-2.5'>
            <div className='flex items-center justify-between'>
              <h4 className='text-xs font-semibold text-[var(--cp-text-primary)]'>Variables configurables ({variables.length})</h4>
              {readOnly && <span className='text-[10.5px] text-[var(--cp-text-muted)]'>Aperçu du catalogue (cochez pour attacher et modifier)</span>}
            </div>

            <div className='space-y-2.5'>
              {variables.map((variable) => (
                <div key={variable.key} className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/45 p-3 space-y-1.5'>
                  <div className='flex items-center justify-between gap-2'>
                    <label className='text-xs font-medium text-[var(--cp-text-primary)]'>{variable.label}</label>
                    <span className='font-mono text-[10px] text-[var(--cp-text-muted)]'>[{variable.key}]</span>
                  </div>

                  {variable.type === 'select' && Array.isArray(variable.options) ? (
                    <select disabled={readOnly} value={variable.value} onChange={(e) => handleVariableChange(variable.key, e.target.value)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)] disabled:opacity-70'>
                      {variable.options.map((opt) => (
                        <option key={opt} value={opt} className='bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)]'>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : variable.type === 'textarea' ? (
                    <textarea rows={variable.key === 'Script_JS' ? 8 : 3} readOnly={readOnly} value={variable.value} onChange={(e) => handleVariableChange(variable.key, e.target.value)} placeholder={variable.placeholder} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)] disabled:opacity-70' />
                  ) : (
                    <input type={variable.type === 'number' ? 'number' : 'text'} readOnly={readOnly} value={variable.value} onChange={(e) => handleVariableChange(variable.key, e.target.value)} placeholder={variable.placeholder} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)] disabled:opacity-70' />
                  )}

                  {/* Quick "Importer cURL" bar right under Curl_source */}
                  {config.catalogId === 'node_http_request' && variable.key === 'Curl_source' && !readOnly && (
                    <div className='pt-1 flex flex-wrap items-center justify-between gap-2'>
                      <button type='button' onClick={handleImportCurl} className='inline-flex items-center gap-1.5 rounded-lg cp-accent-btn px-3 py-1 text-[11px] font-semibold cursor-pointer'>
                        <Terminal className='h-3 w-3' />
                        <span>Importer cURL → Remplir les variables HTTP</span>
                      </button>
                      {curlFeedback && <span className='text-[11px] font-medium text-[var(--cp-accent-bg)]'>{curlFeedback}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Interactive TreeView Clé / Valeur + [Rubrique audit] for [DATA JSON] */}
          {config.catalogId === 'data_json' && (
            <div className='space-y-2.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/45 p-3.5'>
              <div className='flex items-center justify-between gap-2'>
                <div>
                  <h4 className='text-xs font-semibold text-[var(--cp-text-primary)]'>Modélisateur TreeView Clé / Valeur &amp; [Rubrique audit]</h4>
                  <p className='text-[11px] text-[var(--cp-text-muted)]'>Structurez la sortie JSON attendue et associez chaque clé à sa rubrique d’audit.</p>
                </div>
                {!readOnly && (
                  <button type='button' onClick={handleAddJsonEntry} className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold cursor-pointer'>
                    <Plus className='h-3 w-3' />
                    <span>Clé JSON</span>
                  </button>
                )}
              </div>

              <div className='space-y-2'>
                {jsonEntries.map((entry) => (
                  <div key={entry.id} className='grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-2'>
                    <input type='text' readOnly={readOnly} value={entry.key} onChange={(e) => handleUpdateJsonEntry(entry.id, { key: e.target.value })} placeholder='Clé JSON' className='sm:col-span-3 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-1 font-mono text-[11px] text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                    <input type='text' readOnly={readOnly} value={entry.rubriqueAudit || ''} onChange={(e) => handleUpdateJsonEntry(entry.id, { rubriqueAudit: e.target.value })} placeholder='[Rubrique audit]' className='sm:col-span-4 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-1 text-[11px] text-[var(--cp-accent-bg)] font-medium focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                    <input type='text' readOnly={readOnly} value={entry.value} onChange={(e) => handleUpdateJsonEntry(entry.id, { value: e.target.value })} placeholder='Valeur / règle' className='sm:col-span-4 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-1 text-[11px] text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                    {!readOnly && (
                      <button type='button' onClick={() => handleDeleteJsonEntry(entry.id)} className='sm:col-span-1 flex items-center justify-center rounded-lg p-1 text-[var(--cp-text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer' title='Supprimer cette clé JSON'>
                        <Trash2 className='h-3.5 w-3.5' />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {jsonPreviewObj && <pre className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-2.5 font-mono text-[11px] text-[var(--cp-text-secondary)] overflow-x-auto'>{JSON.stringify(jsonPreviewObj, null, 2)}</pre>}
            </div>
          )}

          {/* Interactive Checklist Manager for Agent Revue Manager */}
          {(config.checklistItems !== undefined || config.catalogId === 'node_revue_manager') && (
            <div className='space-y-2.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/45 p-3.5'>
              <div className='flex items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <ClipboardCheck className='h-4 w-4 text-emerald-500 shrink-0' />
                  <div>
                    <h4 className='text-xs font-semibold text-[var(--cp-text-primary)]'>Checklist à respecter ({checklistItems.filter((c) => c.checked).length} actif(s))</h4>
                    <p className='text-[11px] text-[var(--cp-text-muted)]'>Chaque point coché sera contrôlé point par point par l’Agent Revue Manager.</p>
                  </div>
                </div>
                {!readOnly && (
                  <button type='button' onClick={handleAddChecklistItem} className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold cursor-pointer shrink-0'>
                    <Plus className='h-3 w-3' />
                    <span>Critère</span>
                  </button>
                )}
              </div>

              <div className='space-y-1.5'>
                {checklistItems.map((item, idx) => (
                  <div key={item.id} className='flex items-center gap-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-2'>
                    <input type='checkbox' disabled={readOnly} checked={item.checked} onChange={(e) => handleUpdateChecklistItem(item.id, { checked: e.target.checked })} title='Activer ce point de contrôle' className='rounded cursor-pointer shrink-0' />
                    <span className='font-mono text-[10.5px] text-[var(--cp-text-muted)] w-5 shrink-0'>{idx + 1}.</span>
                    <input type='text' readOnly={readOnly} value={item.label} onChange={(e) => handleUpdateChecklistItem(item.id, { label: e.target.value })} placeholder='Exigence ou point de revue à contrôler...' className='flex-1 min-w-0 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-1 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                    <label className='inline-flex items-center gap-1 text-[11px] text-[var(--cp-text-secondary)] shrink-0 cursor-pointer'>
                      <input type='checkbox' disabled={readOnly} checked={item.required} onChange={(e) => handleUpdateChecklistItem(item.id, { required: e.target.checked })} className='rounded cursor-pointer' />
                      <span>Obligatoire</span>
                    </label>
                    {!readOnly && (
                      <button type='button' onClick={() => handleDeleteChecklistItem(item.id)} className='p-1 rounded-lg text-[var(--cp-text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer shrink-0' title='Supprimer ce critère'>
                        <Trash2 className='h-3.5 w-3.5' />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className='shrink-0 px-5 py-3 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 flex items-center justify-end gap-2'>
          <button type='button' onClick={onClose} className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
            Fermer
          </button>
          {!readOnly && onSave && (
            <button type='submit' className='inline-flex items-center gap-1.5 rounded-lg cp-accent-btn px-4 py-1.5 text-xs font-semibold cursor-pointer'>
              <Check className='h-3.5 w-3.5' />
              <span>Enregistrer les variables</span>
            </button>
          )}
        </div>
      </form>
    </div>,
    document.body
  );
};

export interface DataIncompatibilityAlertModalProps {
  alert: {
    title: string;
    reason: string;
    suggestion: string;
    nodeLabel?: string;
  } | null;
  onClose: () => void;
}

export const DataIncompatibilityAlertModal: React.FC<DataIncompatibilityAlertModalProps> = ({ alert, onClose }) => {
  if (!alert) return null;

  return ReactDOM.createPortal(
    <div className='fixed inset-0 z-[10030] flex items-center justify-center bg-black/55 backdrop-blur-[2px] px-4'>
      <div className='w-full max-w-lg rounded-2xl border border-red-500/40 bg-[var(--cp-surface-bg)] p-5 shadow-2xl space-y-4'>
        <div className='flex items-start justify-between gap-3'>
          <div className='flex items-start gap-2.5'>
            <div className='w-9 h-9 rounded-xl bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0'>
              <AlertTriangle className='h-5 w-5' />
            </div>
            <div>
              <h3 className='text-sm font-semibold text-red-600 dark:text-red-400'>{alert.title}</h3>
              {alert.nodeLabel && <p className='text-[11px] text-[var(--cp-text-muted)] mt-0.5'>Élément ciblé : {alert.nodeLabel}</p>}
            </div>
          </div>
          <button type='button' onClick={onClose} className='rounded-lg p-1 text-[var(--cp-text-muted)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
            <X className='h-4 w-4' />
          </button>
        </div>

        <div className='rounded-xl border border-red-500/25 bg-red-500/10 p-3.5 text-xs text-[var(--cp-text-primary)] leading-relaxed'>{alert.reason}</div>

        <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-3 text-xs text-[var(--cp-text-secondary)] leading-relaxed'>
          <strong className='text-[var(--cp-text-primary)]'>Alternative recommandée : </strong>
          {alert.suggestion}
        </div>

        <div className='flex justify-end'>
          <button type='button' onClick={onClose} className='rounded-lg cp-accent-btn px-4 py-1.5 text-xs font-semibold cursor-pointer'>
            Compris
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
