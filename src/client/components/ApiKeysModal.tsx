import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, RefreshCw, X, XCircle } from 'lucide-react';
import { clientApi } from '../api';
import type { ClientUser, SaasSoftwareInfo } from '../types';

interface ApiKeysModalProps {
  isOpen: boolean;
  user: ClientUser;
  onClose: () => void;
  onUserUpdated: (user: ClientUser) => void;
}

const ApiKeysModal: React.FC<ApiKeysModalProps> = ({ isOpen, user, onClose, onUserUpdated }) => {
  const [softwares, setSoftwares] = useState<SaasSoftwareInfo[]>([]);
  const [keysDraft, setKeysDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setKeysDraft(user.clientApiKeys || {});
    setMessage('');
    setError('');
    setLoading(true);
    clientApi
      .getSubscriptions()
      .then((res) => {
        setSoftwares(res.softwares);
        setKeysDraft(res.user.clientApiKeys || {});
        onUserUpdated(res.user);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erreur de chargement'))
      .finally(() => setLoading(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await clientApi.updateApiKeys({ apiKeys: keysDraft });
      onUserUpdated(res.user);
      setKeysDraft(res.user.clientApiKeys || {});
      setMessage('Clés API enregistrées avec succès.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4'>
      <div className='w-full max-w-3xl bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] rounded-[24px] shadow-[0_24px_64px_rgba(0,0,0,0.2)] border border-[var(--cp-border-subtle)] overflow-hidden flex flex-col max-h-[88vh]'>
        <div className='px-6 py-4 bg-[var(--cp-accent-bg)] text-[var(--cp-accent-text)] flex items-center justify-between'>
          <div className='flex items-center gap-3'>
            <KeyRound className='w-5 h-5' />
            <div>
              <h2 className='text-base font-semibold'>Clés API &amp; Abonnements SaaS</h2>
              <p className='text-xs opacity-80'>Format attendu : 4 lettres + tiret + 4 chiffres (ex : ZRAT-3427)</p>
            </div>
          </div>
          <button type='button' onClick={onClose} className='p-1.5 rounded-full hover:bg-white/20 cursor-pointer'>
            <X className='w-4 h-4' />
          </button>
        </div>

        <form onSubmit={handleSave} className='flex-1 overflow-y-auto p-5 space-y-4'>
          {error && <div className='p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700'>{error}</div>}
          {message && <div className='p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700'>{message}</div>}

          {loading ? (
            <div className='py-8 flex items-center justify-center gap-2 text-sm text-[var(--cp-text-muted)]'>
              <RefreshCw className='w-4 h-4 animate-spin' />
              <span>Chargement des abonnements...</span>
            </div>
          ) : (
            <div className='divide-y divide-[var(--cp-border-subtle)] border border-[var(--cp-border-subtle)] rounded-2xl overflow-hidden'>
              {(softwares.length > 0 ? softwares : Object.keys(user.softwareAccess || {}).map((id) => ({ id, name: user.softwareAccess[id]?.softwareName || id }))).map((sw) => {
                const sec = user.softwareAccess?.[sw.id];
                return (
                  <div key={sw.id} className='p-3.5 bg-[var(--cp-surface-bg)] flex flex-col sm:flex-row sm:items-center gap-3 justify-between'>
                    <div className='space-y-0.5'>
                      <div className='flex items-center gap-2'>
                        <span className='text-sm font-semibold text-[var(--cp-text-primary)]'>{sw.name}</span>
                        {user.role === 'admin' || sec?.isActive ? (
                          <span className='inline-flex items-center gap-1 text-xs font-medium text-emerald-700'>
                            <CheckCircle2 className='w-3.5 h-3.5' /> Actif {sec?.daysRemaining ? `(${sec.daysRemaining}j)` : ''}
                          </span>
                        ) : (
                          <span className='inline-flex items-center gap-1 text-xs font-medium text-[var(--cp-text-muted)]'>
                            <XCircle className='w-3.5 h-3.5' /> {sec?.hasSubscription ? 'Clé / Période invalide' : 'Non abonné'}
                          </span>
                        )}
                      </div>
                      {sec?.hasSubscription && (
                        <div className='text-xs text-[var(--cp-text-muted)]'>
                          Période : {sec.debutAbonnement} → {sec.finAbonnement}
                        </div>
                      )}
                    </div>

                    <input type='text' value={keysDraft[sw.id] || ''} onChange={(e) => setKeysDraft((prev) => ({ ...prev, [sw.id]: e.target.value.toUpperCase() }))} placeholder='XXXX-0000' maxLength={9} className='w-full sm:w-40 px-3 py-1.5 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-sm font-mono uppercase text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                  </div>
                );
              })}
            </div>
          )}

          <div className='flex items-center justify-end gap-2 pt-2'>
            <button type='button' onClick={onClose} className='px-4 py-2 rounded-xl border border-[var(--cp-border-subtle)] text-sm text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
              Fermer
            </button>
            <button type='submit' disabled={saving} className='px-4 py-2 rounded-xl cp-accent-btn disabled:opacity-60 text-sm font-semibold cursor-pointer'>
              {saving ? 'Enregistrement...' : 'Enregistrer les clés'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ApiKeysModal;
