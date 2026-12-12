import React, { useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, Download, FilePlus2, KeyRound, Maximize2, Minimize2, RotateCw, Shield, User as UserIcon, X, XCircle } from 'lucide-react';
import type { ClaraAttachmentPayload, ClientUser } from '../types';
import OfficeFileIcon from './OfficeFileIcon';

export interface RightSlidePanelProps {
  isOpen: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  user: ClientUser;
  activeDocument: ClaraAttachmentPayload | null;
  availableDocuments?: ClaraAttachmentPayload[];
  panelMode: 'account' | 'document';
  onChangeMode: (mode: 'account' | 'document') => void;
  onSelectDocument: (doc: ClaraAttachmentPayload) => void;
  onDownloadDocument: (doc: ClaraAttachmentPayload) => void;
  onAddDocumentToContext: (doc: ClaraAttachmentPayload) => void;
  onClose: () => void;
  onOpenApiKeys: () => void;
  onOpenAdmin: () => void;
  onSwitchAccount: () => void;
  onRefreshUser: () => void;
}

function getDocumentKindLabel(doc: ClaraAttachmentPayload): string {
  const lower = (doc.name || '').toLowerCase();
  if (/\.csv$/i.test(lower)) return 'CSV';
  if (doc.type === 'excel' || /\.(xlsx?|xlsm|xlsb|ods)$/i.test(lower)) return 'Excel';
  if (doc.type === 'word' || /\.(docx?|rtf)$/i.test(lower)) return 'Word';
  if (doc.type === 'pdf' || /\.pdf$/i.test(lower)) return 'PDF';
  if (doc.type === 'json' || /\.json$/i.test(lower)) return 'JSON';
  return 'Texte';
}

function formatDocSize(size?: number): string | null {
  if (!size || size <= 0) return null;
  if (size < 1024) return `${size} o`;
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} Ko`;
  return `${(size / (1024 * 1024)).toFixed(1)} Mo`;
}

function renderRowObjectTable(rows: Record<string, unknown>[], keyPrefix: string) {
  if (rows.length === 0) {
    return <div className='text-xs text-[var(--cp-text-muted)] italic py-2'>Tableau vide</div>;
  }
  const columns = Array.from(
    rows.reduce<Set<string>>((acc, row) => {
      Object.keys(row || {}).forEach((k) => acc.add(k));
      return acc;
    }, new Set<string>())
  );

  return (
    <div className='prose max-w-none w-full overflow-x-auto rounded-[10px]'>
      <table className='slide-doc-table min-w-full'>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={`${keyPrefix}_h_${col}`} className={columns.length > 4 ? 'min-w-[130px]' : ''}>
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 200).map((row, rIdx) => (
            <tr key={`${keyPrefix}_r_${rIdx}`}>
              {columns.map((col) => {
                const rawVal = row[col];
                const cellText = rawVal === null || rawVal === undefined ? '' : typeof rawVal === 'object' ? JSON.stringify(rawVal) : String(rawVal);
                return (
                  <td key={`${keyPrefix}_c_${rIdx}_${col}`} className={columns.length > 4 ? 'min-w-[130px] max-w-[300px]' : ''}>
                    {cellText}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 200 && <div className='mt-2 px-3 py-1.5 text-[11px] text-[var(--cp-text-muted)]'>Affichage limité aux 200 premières lignes ({rows.length} au total).</div>}
    </div>
  );
}

const RightSlidePanel: React.FC<RightSlidePanelProps> = ({ isOpen, expanded, onToggleExpand, user, activeDocument, availableDocuments = [], panelMode, onChangeMode, onSelectDocument, onDownloadDocument, onAddDocumentToContext, onClose, onOpenApiKeys, onOpenAdmin, onSwitchAccount, onRefreshUser }) => {
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);

  if (!isOpen) return null;

  const isDocView = panelMode === 'document' && Boolean(activeDocument);
  const fullName = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username;
  const initials = (`${user.prenom?.[0] || ''}${user.nom?.[0] || ''}` || user.username.slice(0, 2)).toUpperCase();
  const softwareEntries = Object.entries(user.softwareAccess || {});
  const activeCount = softwareEntries.filter(([, s]) => s.isActive).length;

  return (
    <aside data-demo-id='comp-right-slide' aria-label={isDocView && activeDocument ? `Aperçu du document ${activeDocument.name}` : 'Panneau latéral compte et abonnements'} className={`shrink-0 h-full min-w-0 border-l flex flex-col bg-[var(--cp-canvas-bg)] border-[var(--cp-border-subtle)] text-[var(--cp-text-primary)] transition-[width] duration-200 ${expanded ? 'w-full flex-1' : 'w-full sm:w-1/2'}`}>
      {/* Copilot Slide Browser Header ([SLIDE MENU] A.png / B.png style) */}
      <div className='h-14 px-3.5 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-topbar-bg)] flex items-center justify-between gap-2 shrink-0'>
        <div className='flex items-center gap-1.5 min-w-0 flex-1'>
          <button type='button' onClick={() => (isDocView ? onChangeMode('account') : onClose())} className='p-1.5 rounded-lg text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer shrink-0' title={isDocView ? 'Revenir au compte' : 'Fermer le volet'}>
            <ArrowLeft className='w-4 h-4' />
          </button>
          <button type='button' onClick={onRefreshUser} className='p-1.5 rounded-lg text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer shrink-0' title='Actualiser'>
            <RotateCw className='w-3.5 h-3.5' />
          </button>
          <div className='ml-1 flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--cp-surface-bg)] border border-[var(--cp-border-subtle)] text-xs text-[var(--cp-text-secondary)] min-w-0 max-w-[260px]'>
            {isDocView && activeDocument ? (
              <>
                <OfficeFileIcon fileName={activeDocument.name} fileType={activeDocument.type} size={14} />
                <span className='truncate font-medium text-[var(--cp-text-primary)]'>{activeDocument.name}</span>
              </>
            ) : (
              <>
                <img src='/logo.png' alt='E-audit' className='w-3.5 h-3.5 rounded-sm object-contain shrink-0' />
                <span className='truncate font-medium'>compte.e-audit.local</span>
              </>
            )}
          </div>
        </div>

        <div className='flex items-center gap-1.5 shrink-0'>
          {activeDocument && (
            <div className='inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)]'>
              <button type='button' onClick={() => onChangeMode('document')} className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${isDocView ? 'bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] shadow-xs font-semibold' : 'text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]'}`}>
                Document
              </button>
              <button type='button' onClick={() => onChangeMode('account')} className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${!isDocView ? 'bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] shadow-xs font-semibold' : 'text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]'}`}>
                Compte
              </button>
            </div>
          )}
          <button type='button' onClick={onToggleExpand} className='hidden sm:inline-flex p-1.5 rounded-lg text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer' title={expanded ? 'Revenir à 50% / 50%' : 'Agrandir à 100%'} aria-label={expanded ? 'Réduire le volet à 50%' : 'Agrandir le volet à 100%'}>
            {expanded ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
          </button>
          <button type='button' onClick={onClose} className='p-1.5 rounded-lg text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer' title='Fermer le panneau latéral' aria-label='Fermer le panneau latéral'>
            <X className='w-4 h-4' />
          </button>
        </div>
      </div>

      {isDocView && activeDocument ? (
        <>
          {/* Accent Document Banner matching [SLIDE MENU] B.png */}
          <div className='px-4 sm:px-5 py-3 bg-[var(--cp-accent-bg)] text-[var(--cp-accent-text)] flex flex-wrap items-center justify-between gap-2.5 shrink-0'>
            <div className='flex items-center gap-2.5 min-w-0 flex-1'>
              <span className='w-7 h-7 rounded-md bg-white/95 flex items-center justify-center shrink-0 shadow-xs'>
                <OfficeFileIcon fileName={activeDocument.name} fileType={activeDocument.type} size={17} />
              </span>
              <div className='min-w-0'>
                <div className='text-sm font-semibold truncate'>{activeDocument.name}</div>
                <div className='text-[11px] opacity-85 flex items-center gap-1.5 flex-wrap'>
                  <span>{getDocumentKindLabel(activeDocument)}</span>
                  {formatDocSize(activeDocument.size) && <span>· {formatDocSize(activeDocument.size)}</span>}
                  {typeof activeDocument.tableCount === 'number' && activeDocument.tableCount > 0 && <span>· {activeDocument.tableCount} tableau(x)</span>}
                  {typeof activeDocument.pageCount === 'number' && activeDocument.pageCount > 0 && <span>· {activeDocument.pageCount} page(s)</span>}
                </div>
              </div>
            </div>

            <div className='flex items-center gap-1.5 shrink-0'>
              <button
                type='button'
                onClick={() => {
                  onAddDocumentToContext(activeDocument);
                  const docKey = activeDocument.id || activeDocument.name;
                  setAddedFeedbackId(docKey);
                  window.setTimeout(() => setAddedFeedbackId((cur) => (cur === docKey ? null : cur)), 1600);
                }}
                className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap'
                title='Ajouter ce document en contexte dans la zone de saisie'
              >
                {addedFeedbackId === (activeDocument.id || activeDocument.name) ? <Check className='w-3.5 h-3.5' /> : <FilePlus2 className='w-3.5 h-3.5' />}
                <span>{addedFeedbackId === (activeDocument.id || activeDocument.name) ? 'Ajouté' : 'Ajouter en contexte'}</span>
              </button>
              <button type='button' onClick={() => onDownloadDocument(activeDocument)} className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap' title='Télécharger ce fichier'>
                <Download className='w-3.5 h-3.5' />
                <span>Télécharger</span>
              </button>
            </div>
          </div>

          {/* Switcher between multiple attached documents */}
          {availableDocuments.length > 1 && (
            <div className='px-4 py-2 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] flex items-center gap-1.5 overflow-x-auto shrink-0'>
              {availableDocuments.map((doc, idx) => {
                const docKey = doc.id || `${doc.name}_${idx}`;
                const activeKey = activeDocument.id || activeDocument.name;
                const isSelected = docKey === activeKey || doc.name === activeDocument.name;
                return (
                  <button key={docKey} type='button' onClick={() => onSelectDocument(doc)} className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] max-w-[165px] shrink-0 transition-colors cursor-pointer ${isSelected ? 'bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] font-semibold border border-[var(--cp-border-subtle)] shadow-2xs' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'}`}>
                    <OfficeFileIcon fileName={doc.name} fileType={doc.type} size={14} />
                    <span className='truncate'>{doc.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Document Body */}
          <div className='flex-1 min-w-0 overflow-y-auto overflow-x-auto p-5 space-y-4'>
            {activeDocument.type === 'excel' ? (
              <div className='space-y-4'>
                {activeDocument.sheets && Object.keys(activeDocument.sheets).length > 0 ? (
                  Object.entries(activeDocument.sheets).map(([sheetName, rows]) => <div key={sheetName}>{renderRowObjectTable(rows, `sheet_${sheetName}`)}</div>)
                ) : activeDocument.tables && activeDocument.tables.length > 0 ? (
                  activeDocument.tables.map((tblObj, idx) => {
                    const entry = Object.entries(tblObj)[0];
                    if (!entry) return null;
                    const [tblKey, rows] = entry;
                    return <div key={`${tblKey}_${idx}`}>{renderRowObjectTable(rows, `tbl_${idx}`)}</div>;
                  })
                ) : (
                  <div className='p-4 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-xs text-[var(--cp-text-secondary)] whitespace-pre-wrap leading-relaxed'>{activeDocument.extractedText || 'Aucune donnée tabulaire détectée dans ce classeur.'}</div>
                )}
              </div>
            ) : activeDocument.type === 'json' ? (
              <pre className='p-3.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[11.5px] font-mono text-[var(--cp-text-primary)] overflow-x-auto whitespace-pre-wrap break-words leading-relaxed'>{activeDocument.extractedText || JSON.stringify(activeDocument.hierarchicalData || {}, null, 2)}</pre>
            ) : activeDocument.hierarchicalData && Object.keys(activeDocument.hierarchicalData).length > 0 ? (
              <div className='space-y-3.5'>
                {Object.entries(activeDocument.hierarchicalData).map(([sectionKey, val], idx) => {
                  const isParagraphOnly = /^paragraphe_\d+$/i.test(sectionKey);
                  if (Array.isArray(val)) {
                    const rowItems = val.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)));
                    return <div key={`${sectionKey}_${idx}`}>{rowItems.length > 0 ? renderRowObjectTable(rowItems, `doc_tbl_${idx}`) : <pre className='p-3 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[11.5px] font-mono overflow-x-auto'>{JSON.stringify(val, null, 2)}</pre>}</div>;
                  }
                  const textValue = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
                  return (
                    <div key={`${sectionKey}_${idx}`} className='p-3.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] space-y-1.5'>
                      {!isParagraphOnly && <h4 className='text-xs font-semibold text-[var(--cp-text-primary)]'>{sectionKey}</h4>}
                      <p className='text-[12.5px] text-[var(--cp-text-secondary)] whitespace-pre-wrap leading-relaxed'>{textValue}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className='p-4 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[12.5px] text-[var(--cp-text-secondary)] whitespace-pre-wrap leading-relaxed'>{activeDocument.extractedText || 'Aucun contenu textuel extrait pour ce document.'}</div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Blue / Accent Account Banner matching [SLIDE MENU] B.png */}
          <div className='px-5 py-3 bg-[var(--cp-accent-bg)] text-[var(--cp-accent-text)] flex items-center justify-between shrink-0'>
            <div className='flex items-center gap-2 text-sm font-semibold'>
              <UserIcon className='w-4 h-4' />
              <span>Compte E-audit</span>
            </div>
            <div className='w-7 h-7 rounded-full bg-white/20 text-xs font-bold flex items-center justify-center'>{initials}</div>
          </div>

          {/* Account Content */}
          <div className='flex-1 overflow-y-auto p-5 space-y-5'>
            {/* Profile Card */}
            <div className='flex items-center gap-4 pb-4 border-b border-[var(--cp-border-subtle)]'>
              <div className='w-14 h-14 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-lg font-bold flex items-center justify-center shrink-0 border border-[var(--cp-border-subtle)]'>{initials}</div>
              <div className='min-w-0 flex-1'>
                <div className='text-base font-bold text-[var(--cp-text-primary)] truncate'>{fullName}</div>
                <div className='text-xs text-[var(--cp-text-muted)] truncate'>{user.email || user.username}</div>
                <div className='mt-1.5 flex items-center gap-3 text-xs'>
                  <span className='font-medium text-[var(--cp-text-secondary)]'>{user.role === 'admin' ? 'Administrateur' : 'Auditeur client'}</span>
                  <button type='button' onClick={onSwitchAccount} className='text-[var(--cp-accent-bg)] hover:underline font-semibold cursor-pointer'>
                    Changer de compte
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Cards */}
            <div className='grid grid-cols-2 gap-3'>
              <button type='button' onClick={onOpenApiKeys} className={`p-3.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-left transition-colors cursor-pointer ${user.role !== 'admin' ? 'col-span-2' : ''}`}>
                <div className='flex items-center gap-2 text-xs font-semibold text-[var(--cp-text-primary)]'>
                  <KeyRound className='w-4 h-4 text-[var(--cp-accent-bg)]' />
                  <span>Clés API</span>
                </div>
                <div className='text-[11px] text-[var(--cp-text-muted)] mt-1'>
                  {activeCount}/{softwareEntries.length || 11} logiciel(s) actif(s)
                </div>
              </button>

              {user.role === 'admin' && (
                <button type='button' onClick={onOpenAdmin} className='p-3.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-left transition-colors cursor-pointer'>
                  <div className='flex items-center gap-2 text-xs font-semibold text-[var(--cp-text-primary)]'>
                    <Shield className='w-4 h-4 text-[var(--cp-accent-bg)]' />
                    <span>Administration</span>
                  </div>
                  <div className='text-[11px] text-[var(--cp-text-muted)] mt-1'>Gestion clients &amp; accès</div>
                </button>
              )}
            </div>

            {/* Subscriptions List */}
            <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden'>
              <div className='px-4 py-3 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] flex items-center justify-between'>
                <div>
                  <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>Abonnements logiciels</h3>
                  <p className='text-[11px] text-[var(--cp-text-muted)]'>État des licences E-audit associées à votre profil</p>
                </div>
                <button type='button' onClick={onOpenApiKeys} className='px-2.5 py-1 rounded-lg cp-accent-btn text-xs font-semibold cursor-pointer'>
                  Configurer
                </button>
              </div>

              <div className='divide-y divide-[var(--cp-border-subtle)]'>
                {softwareEntries.length === 0 ? (
                  <div className='px-4 py-6 text-center text-xs text-[var(--cp-text-muted)]'>Aucun logiciel configuré pour le moment.</div>
                ) : (
                  softwareEntries.map(([id, sec]) => (
                    <div key={id} className='px-4 py-3 flex items-center justify-between gap-2 text-xs'>
                      <div className='min-w-0'>
                        <div className='font-semibold text-[var(--cp-text-primary)] truncate'>{sec.softwareName || id}</div>
                        {sec.hasSubscription && (
                          <div className='text-[11px] text-[var(--cp-text-muted)]'>
                            {sec.debutAbonnement} → {sec.finAbonnement}
                          </div>
                        )}
                      </div>
                      {user.role === 'admin' || sec.isActive ? (
                        <span className='inline-flex items-center gap-1 text-emerald-700 font-semibold shrink-0'>
                          <CheckCircle2 className='w-3.5 h-3.5' />
                          Actif
                        </span>
                      ) : (
                        <span className='inline-flex items-center gap-1 text-[var(--cp-text-muted)] shrink-0'>
                          <XCircle className='w-3.5 h-3.5' />
                          {sec.hasSubscription ? 'Invalide' : 'Inactif'}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </aside>
  );
};

export default RightSlidePanel;
