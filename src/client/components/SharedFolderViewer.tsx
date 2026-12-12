import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Copy, Download, FileJson, FileText, FolderOpen, Lock, Mail, Maximize2, Minimize2, RefreshCw, Upload } from 'lucide-react';
import { sharedFolderApi } from '../api';
import type { SharedFolderFileItem, SharedFolderItem } from '../types';
import LogoShootingStar from './LogoShootingStar';

export interface SharedFolderViewerProps {
  folderToken: string;
  onExit: () => void;
}

const SHARED_FOLDER_EMAIL_KEY = 'eaudit_shared_folder_email';

export const SharedFolderViewer: React.FC<SharedFolderViewerProps> = ({ folderToken, onExit }) => {
  const [emailInput, setEmailInput] = useState<string>(() => {
    try {
      return localStorage.getItem(SHARED_FOLDER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [verifiedEmail, setVerifiedEmail] = useState<string>('');
  const [folder, setFolder] = useState<SharedFolderItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<SharedFolderFileItem | null>(null);

  // External upload / document drop state
  const [uploadName, setUploadName] = useState('');
  const [uploadText, setUploadText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  }, []);

  const loadFolder = useCallback(
    async (candidateEmail: string) => {
      const clean = candidateEmail.trim().toLowerCase();
      if (!clean) {
        setError('Veuillez saisir votre adresse email autorisée.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await sharedFolderApi.getPublicFolder(folderToken, clean);
        setFolder(res.folder);
        setVerifiedEmail(clean);
        try {
          localStorage.setItem(SHARED_FOLDER_EMAIL_KEY, clean);
        } catch {
          // ignore
        }
        if (res.folder.files.length > 0 && !selectedFile) {
          setSelectedFile(res.folder.files[res.folder.files.length - 1]);
        }
      } catch (err) {
        setFolder(null);
        setError(err instanceof Error ? err.message : 'Accès refusé.');
      } finally {
        setLoading(false);
      }
    },
    [folderToken, selectedFile]
  );

  useEffect(() => {
    if (emailInput.trim()) {
      void loadFolder(emailInput);
    }
  }, [folderToken]);

  const handleDownloadFile = (file: SharedFolderFileItem) => {
    const body = file.contentText ?? (file.jsonContent !== undefined ? JSON.stringify(file.jsonContent, null, 2) : '');
    const blob = new Blob([body], { type: file.mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name || 'document.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePickLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadName(file.name);
    const text = await file.text();
    setUploadText(text.slice(0, 200_000));
    e.target.value = '';
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folder || !verifiedEmail || uploading) return;
    const name = uploadName.trim() || `document_recu_${Date.now()}.txt`;
    if (!uploadText.trim()) {
      setError('Veuillez saisir ou importer un contenu de document.');
      return;
    }
    setUploading(true);
    setError(null);
    setUploadFeedback(null);
    try {
      const res = await sharedFolderApi.uploadPublicFile(folderToken, {
        email: verifiedEmail,
        name,
        contentText: uploadText,
      });
      setFolder(res.folder);
      setSelectedFile(res.file);
      setUploadName('');
      setUploadText('');
      setUploadFeedback(`Document « ${res.file.name} » déposé avec succès dans le dossier partagé.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du dépôt.');
    } finally {
      setUploading(false);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className='min-h-screen bg-[var(--cp-canvas-bg)] text-[var(--cp-text-primary)] flex flex-col'>
      <header className='shrink-0 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-3 min-w-0'>
          <LogoShootingStar size='sm' />
          <div className='min-w-0'>
            <div className='flex items-center gap-2'>
              <FolderOpen className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
              <h1 className='text-sm font-semibold truncate'>{folder ? folder.name : 'Dossier partagé E-audit (Drive)'}</h1>
            </div>
            <p className='text-[11px] text-[var(--cp-text-muted)] truncate'>Espace collaboratif protégé par liste d’emails autorisés · Consultation &amp; réception de documents</p>
          </div>
        </div>

        <div className='flex items-center gap-2'>
          <button type='button' onClick={() => void handleCopyShareLink()} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
            <Copy className='w-3.5 h-3.5' />
            <span>{copiedLink ? 'Lien copié' : 'Copier le lien'}</span>
          </button>
          <button type='button' onClick={() => void handleToggleFullscreen()} className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${isFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)]'}`}>
            {isFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
            <span className='hidden sm:inline'>{isFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
          </button>
          <button type='button' onClick={onExit} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
            <ArrowLeft className='w-3.5 h-3.5' />
            <span>Revenir au chat</span>
          </button>
        </div>
      </header>

      <main className='flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-5'>
        {/* Email Access Verification */}
        {!folder && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadFolder(emailInput);
            }}
            className='max-w-lg mx-auto mt-10 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-6 shadow-xl space-y-4'
          >
            <div className='flex items-center gap-3'>
              <div className='w-10 h-10 rounded-xl bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] flex items-center justify-center shrink-0'>
                <Lock className='w-5 h-5' />
              </div>
              <div>
                <h2 className='text-sm font-semibold'>Accès sécurisé au dossier partagé</h2>
                <p className='text-xs text-[var(--cp-text-muted)]'>Entrez votre adresse email autorisée pour consulter et/ou déposer des documents.</p>
              </div>
            </div>

            {error && (
              <div className='rounded-xl border border-red-500/35 bg-red-500/10 p-3 flex items-start gap-2 text-xs text-red-600 dark:text-red-300'>
                <AlertCircle className='w-4 h-4 shrink-0 mt-0.5' />
                <span>{error}</span>
              </div>
            )}

            <div className='space-y-1.5'>
              <label className='block text-xs font-medium text-[var(--cp-text-secondary)]'>Adresse email autorisée</label>
              <div className='flex items-center gap-2'>
                <div className='relative flex-1'>
                  <Mail className='w-4 h-4 text-[var(--cp-text-muted)] absolute left-3 top-1/2 -translate-y-1/2' />
                  <input type='email' required value={emailInput} onChange={(e) => setEmailInput(e.target.value)} placeholder='prenom.nom@entreprise.com' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>
                <button type='submit' disabled={loading} className='rounded-xl cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50'>
                  {loading ? 'Vérification…' : 'Accéder'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Authorized Drive View */}
        {folder && (
          <>
            <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-4 flex flex-wrap items-center justify-between gap-3'>
              <div className='space-y-1'>
                <div className='flex items-center gap-2 text-xs'>
                  <CheckCircle2 className='w-4 h-4 text-emerald-500' />
                  <span>
                    Connecté en tant que <strong>{verifiedEmail}</strong> · Propriétaire : <strong>{folder.ownerDisplayName}</strong>
                  </span>
                </div>
                <div className='text-[11px] text-[var(--cp-text-muted)]'>
                  Emails autorisés : {folder.authorizedEmails.length > 0 ? folder.authorizedEmails.join(', ') : 'Propriétaire uniquement'}
                </div>
              </div>
              <button type='button' onClick={() => void loadFolder(verifiedEmail)} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                <RefreshCw className='w-3.5 h-3.5' />
                <span>Actualiser</span>
              </button>
            </div>

            {error && (
              <div className='rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300'>{error}</div>
            )}
            {uploadFeedback && (
              <div className='rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300'>{uploadFeedback}</div>
            )}

            <div className='grid grid-cols-1 lg:grid-cols-12 gap-5'>
              {/* File List */}
              <div className='lg:col-span-5 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden flex flex-col'>
                <div className='px-4 py-3 border-b border-[var(--cp-border-subtle)] flex items-center justify-between'>
                  <h2 className='text-xs font-semibold'>Fichiers du dossier ({folder.files.length})</h2>
                </div>
                <div className='divide-y divide-[var(--cp-border-subtle)] max-h-[420px] overflow-y-auto'>
                  {folder.files.length === 0 ? (
                    <div className='p-6 text-center text-xs text-[var(--cp-text-muted)]'>Aucun document déposé dans ce dossier.</div>
                  ) : (
                    folder.files.map((f) => {
                      const active = selectedFile?.id === f.id;
                      return (
                        <div key={f.id} onClick={() => setSelectedFile(f)} className={`p-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${active ? 'bg-[var(--cp-accent-soft-bg)]/45' : 'hover:bg-[var(--cp-sidebar-hover)]'}`}>
                          <div className='flex items-center gap-2.5 min-w-0'>
                            {f.name.endsWith('.json') ? <FileJson className='w-4 h-4 text-amber-500 shrink-0' /> : <FileText className='w-4 h-4 text-sky-500 shrink-0' />}
                            <div className='min-w-0'>
                              <div className='text-xs font-medium truncate'>{f.name}</div>
                              <div className='text-[10.5px] text-[var(--cp-text-muted)] truncate'>
                                {f.direction === 'received' ? 'Reçu externe' : 'Output workflow'} · {f.uploadedByEmail} · {f.sizeBytes} o
                              </div>
                            </div>
                          </div>
                          <button
                            type='button'
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownloadFile(f);
                            }}
                            title='Télécharger'
                            className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer shrink-0'
                          >
                            <Download className='w-3.5 h-3.5' />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Preview + Receive Upload Box */}
              <div className='lg:col-span-7 space-y-4'>
                {selectedFile && (
                  <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden'>
                    <div className='px-4 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
                      <span className='text-xs font-semibold truncate'>Aperçu · {selectedFile.name}</span>
                      <button type='button' onClick={() => handleDownloadFile(selectedFile)} className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold cursor-pointer'>
                        <Download className='w-3 h-3' />
                        <span>Télécharger</span>
                      </button>
                    </div>
                    <pre className='p-4 text-[11px] font-mono leading-relaxed overflow-auto max-h-[280px] whitespace-pre-wrap bg-[var(--cp-canvas-bg)]/50'>
                      {selectedFile.contentText || (selectedFile.jsonContent !== undefined ? JSON.stringify(selectedFile.jsonContent, null, 2) : '(Fichier vide)')}
                    </pre>
                  </div>
                )}

                {folder.allowExternalUpload && (
                  <form onSubmit={(e) => void handleUploadDocument(e)} className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-4 space-y-3'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <div>
                        <h3 className='text-xs font-semibold flex items-center gap-1.5'>
                          <Upload className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                          <span>Déposer / Envoyer un document dans ce dossier</span>
                        </h3>
                        <p className='text-[11px] text-[var(--cp-text-muted)]'>Le document reçu sera immédiatement disponible en mode Input dans le workflow.</p>
                      </div>
                      <label className='inline-flex items-center gap-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--cp-sidebar-hover)]'>
                        <Upload className='w-3 h-3' />
                        <span>Importer un fichier</span>
                        <input type='file' accept='.json,.txt,.md,.csv' onChange={(e) => void handlePickLocalFile(e)} className='hidden' />
                      </label>
                    </div>

                    <input type='text' value={uploadName} onChange={(e) => setUploadName(e.target.value)} placeholder='Nom du fichier (ex. : reponse_audite.json ou justificatif.txt)' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--cp-accent-bg)]' />

                    <textarea rows={4} value={uploadText} onChange={(e) => setUploadText(e.target.value)} placeholder='Collez ici le contenu JSON ou texte du document à transmettre...' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 font-mono text-xs focus:outline-none focus:border-[var(--cp-accent-bg)]' />

                    <div className='flex justify-end'>
                      <button type='submit' disabled={uploading} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50'>
                        <Upload className='w-3.5 h-3.5' />
                        <span>{uploading ? 'Envoi…' : 'Envoyer dans le dossier'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default SharedFolderViewer;
