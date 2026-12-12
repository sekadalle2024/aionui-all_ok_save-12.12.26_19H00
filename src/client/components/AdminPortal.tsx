import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, GitBranch, KeyRound, Lock, Maximize2, Minimize2, Pencil, Plus, RefreshCw, Search, Shield, Trash2, UserPlus, Users, X } from 'lucide-react';
import { adminApi } from '../api';
import type { AdminClientEntry, ClientStatus, RegistrationMode, SaasSoftwareInfo } from '../types';
import AdminOnboardingRoutingTab from './AdminOnboardingRoutingTab';

interface AdminPortalProps {
  onBackToChat: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void | Promise<void>;
}

const STATUS_BADGE: Record<ClientStatus, { label: string; cls: string }> = {
  autorise: { label: 'Autorisé', cls: 'text-emerald-700 font-semibold' },
  en_attente: { label: 'En attente', cls: 'text-amber-700 font-semibold' },
  suspendu: { label: 'Suspendu', cls: 'text-orange-700 font-semibold' },
  bloque: { label: 'Bloqué', cls: 'text-red-700 font-semibold' },
};

const AdminPortal: React.FC<AdminPortalProps> = ({ onBackToChat, isFullscreen, onToggleFullscreen }) => {
  const [clients, setClients] = useState<AdminClientEntry[]>([]);
  const [softwares, setSoftwares] = useState<SaasSoftwareInfo[]>([]);
  const [registrationMode, setRegistrationMode] = useState<RegistrationMode>('cas1');
  const [activeAdminTab, setActiveAdminTab] = useState<'clients' | 'onboarding_scenario'>('clients');
  const [loading, setLoading] = useState(true);
  const [needsUnlock, setNeedsUnlock] = useState(false);
  const [unlockPasscode, setUnlockPasscode] = useState('');
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ClientStatus>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [showNewClient, setShowNewClient] = useState(false);
  const [newClientForm, setNewClientForm] = useState({ nom: '', prenom: '', email: '', username: '', password: '', status: 'autorise' as ClientStatus });

  const [editTarget, setEditTarget] = useState<AdminClientEntry | null>(null);
  const [editClientForm, setEditClientForm] = useState({ nom: '', prenom: '', email: '', username: '', password: '', status: 'autorise' as ClientStatus });
  const [editModalError, setEditModalError] = useState('');

  const [passwordTarget, setPasswordTarget] = useState<AdminClientEntry | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [subTarget, setSubTarget] = useState<{ userId: string; clientName: string } | null>(null);
  const [bulkSubOpen, setBulkSubOpen] = useState(false);
  const [subForm, setSubForm] = useState({
    softwareId: 'e-audit-pro',
    debutAbonnement: new Date().toISOString().slice(0, 10),
    finAbonnement: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
    apiKey: '',
  });

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getOverview();
      setClients(res.clients);
      setSoftwares(res.softwares);
      setRegistrationMode(res.registrationMode);
      setNeedsUnlock(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur';
      if (msg.toLowerCase().includes('administrateur')) {
        setNeedsUnlock(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return c.username.toLowerCase().includes(q) || c.nom.toLowerCase().includes(q) || c.prenom.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
    });
  }, [clients, search, statusFilter]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminApi.unlock(unlockPasscode);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code invalide');
    }
  };

  const handleRegistrationModeChange = async (mode: RegistrationMode) => {
    try {
      await adminApi.updateSettings(mode);
      setRegistrationMode(mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur mise à jour mode');
    }
  };

  const handleStatusChange = async (userId: string, status: ClientStatus) => {
    try {
      await adminApi.updateClientStatus(userId, status);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur mise à jour statut');
    }
  };

  const handleBulkStatus = async (status: ClientStatus) => {
    if (selectedIds.length === 0) return;
    try {
      await adminApi.bulkUpdateStatus(selectedIds, status);
      setSelectedIds([]);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur action groupée');
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createClient(newClientForm);
      setShowNewClient(false);
      setNewClientForm({ nom: '', prenom: '', email: '', username: '', password: '', status: 'autorise' });
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur création client');
    }
  };

  const openEditClient = (client: AdminClientEntry) => {
    setEditModalError('');
    setEditTarget(client);
    setEditClientForm({
      nom: client.nom || '',
      prenom: client.prenom || '',
      email: client.email || '',
      username: client.username || '',
      password: '',
      status: client.status,
    });
  };

  const handleUpdateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditModalError('');
    try {
      await adminApi.updateClient(editTarget.id, {
        nom: editClientForm.nom,
        prenom: editClientForm.prenom,
        email: editClientForm.email,
        username: editClientForm.username,
        status: editClientForm.status,
        ...(editClientForm.password.trim() ? { password: editClientForm.password } : {}),
      });
      setEditTarget(null);
      await loadOverview();
    } catch (err) {
      setEditModalError(err instanceof Error ? err.message : 'Erreur modification client');
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    try {
      await adminApi.updateClientPassword(passwordTarget.id, newPassword);
      setPasswordTarget(null);
      setNewPassword('');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur modification mot de passe');
    }
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (bulkSubOpen) {
        await adminApi.bulkAddSubscriptions({ userIds: selectedIds, ...subForm });
        setBulkSubOpen(false);
        setSelectedIds([]);
      } else if (subTarget) {
        await adminApi.addSubscription(subTarget.userId, subForm);
        setSubTarget(null);
      }
      setSubForm((prev) => ({ ...prev, apiKey: '' }));
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur abonnement');
    }
  };

  const handleDeleteSubscription = async (userId: string, subId: string) => {
    try {
      await adminApi.deleteSubscription(userId, subId);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur suppression');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  if (needsUnlock) {
    return (
      <div data-demo-id='page-admin' className='flex-1 flex items-center justify-center p-6 cp-canvas'>
        <form onSubmit={handleUnlock} className='w-full max-w-sm cp-surface p-6 rounded-[24px] border space-y-4'>
          <div className='flex items-center gap-2 text-[var(--cp-accent-bg)] font-semibold text-base'>
            <Lock className='w-5 h-5' />
            <span>Déverrouiller le Portail Admin</span>
          </div>
          {error && <div className='text-xs text-red-700'>{error}</div>}
          <input type='password' value={unlockPasscode} onChange={(e) => setUnlockPasscode(e.target.value)} placeholder='Code administrateur' required className='w-full px-3.5 py-2.5 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-sm text-[var(--cp-text-primary)]' />
          <div className='flex gap-2 justify-end'>
            <button type='button' onClick={onBackToChat} className='px-3.5 py-2 rounded-xl border border-[var(--cp-border-subtle)] text-sm text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
              Retour
            </button>
            <button type='submit' className='px-4 py-2 rounded-xl cp-accent-btn text-sm font-semibold cursor-pointer'>
              Déverrouiller
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div data-demo-id='page-admin' className='flex-1 flex flex-col min-w-0 cp-canvas overflow-hidden'>
      {/* Topbar */}
      <header className='h-14 px-5 bg-[var(--cp-topbar-bg)] border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-3 shrink-0'>
        <div className='flex items-center gap-2.5 min-w-0'>
          <img src='/logo.png' alt='E-audit' className='w-7 h-7 rounded object-contain shrink-0' />
          <span className='font-semibold text-[var(--cp-text-primary)] text-sm shrink-0'>E-audit</span>
          <span className='text-[var(--cp-text-muted)]'>/</span>
          <span className='text-sm text-[var(--cp-text-secondary)] font-medium truncate'>Administration SaaS &amp; Onboarding</span>
        </div>
        <div className='flex items-center gap-2 shrink-0'>
          {onToggleFullscreen && (
            <button
              type='button'
              onClick={() => void onToggleFullscreen()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${isFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'}`}
              title={isFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'}
            >
              {isFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
              <span className='hidden sm:inline'>{isFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
            </button>
          )}
          <button type='button' onClick={onBackToChat} className='inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer shrink-0'>
            <ArrowLeft className='w-3.5 h-3.5' />
            <span>Revenir au chat</span>
          </button>
        </div>
      </header>

      {/* Admin Sub-tabs */}
      <div className='px-5 py-2.5 bg-[var(--cp-surface-bg)] border-b border-[var(--cp-border-subtle)] flex items-center gap-2 shrink-0'>
        <button
          type='button'
          onClick={() => setActiveAdminTab('clients')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${activeAdminTab === 'clients' ? 'cp-accent-btn' : 'border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
        >
          <Users className='w-3.5 h-3.5' />
          <span>Clients &amp; Abonnements SaaS</span>
        </button>
        <button
          type='button'
          onClick={() => setActiveAdminTab('onboarding_scenario')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${activeAdminTab === 'onboarding_scenario' ? 'cp-accent-btn' : 'border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
        >
          <GitBranch className='w-3.5 h-3.5' />
          <span>Scénario Onboarding</span>
        </button>
      </div>

      <div className='flex-1 overflow-y-auto p-5 space-y-5 max-w-6xl w-full mx-auto'>
        {activeAdminTab === 'onboarding_scenario' ? (
          <AdminOnboardingRoutingTab />
        ) : (
          <>
            {error && <div className='p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700'>{error}</div>}

        {/* Registration policy */}
        <section className='cp-surface rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4'>
          <div className='flex items-start gap-2.5'>
            <Shield className='w-5 h-5 text-[var(--cp-accent-bg)] mt-0.5 shrink-0' />
            <div>
              <h2 className='text-sm font-semibold text-[var(--cp-text-primary)]'>Politique d&apos;inscription et d&apos;activation SaaS</h2>
              <p className='text-xs text-[var(--cp-text-muted)]'>Définit le comportement lors de la création de compte par un nouvel auditeur client.</p>
            </div>
          </div>

          <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[var(--cp-sidebar-bg)] p-1 rounded-xl border border-[var(--cp-border-subtle)]'>
            <button type='button' onClick={() => handleRegistrationModeChange('cas1')} className={`px-3.5 py-2 rounded-lg text-left transition-all cursor-pointer ${registrationMode === 'cas1' ? 'bg-[var(--cp-surface-bg)] shadow-xs text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-secondary)]'}`}>
              <div className='text-xs font-semibold'>Cas 1 : Autoriser sans restriction</div>
              <div className='text-[11px] text-[var(--cp-text-muted)]'>Compte autorisé dès l&apos;inscription si clé API valide</div>
            </button>
            <button type='button' onClick={() => handleRegistrationModeChange('cas2')} className={`px-3.5 py-2 rounded-lg text-left transition-all cursor-pointer ${registrationMode === 'cas2' ? 'bg-[var(--cp-surface-bg)] shadow-xs text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-secondary)]'}`}>
              <div className='text-xs font-semibold'>Cas 2 : Valider avant activation</div>
              <div className='text-[11px] text-[var(--cp-text-muted)]'>Nouveau compte en attente / suspens par défaut</div>
            </button>
          </div>
        </section>

        {/* Controls Bar */}
        <section className='flex flex-col md:flex-row md:items-center justify-between gap-3'>
          <div>
            <h2 className='text-base font-semibold text-[var(--cp-text-primary)]'>Clients inscrits &amp; Abonnements par logiciel</h2>
            <p className='text-xs text-[var(--cp-text-muted)]'>{clients.length} client(s) enregistré(s) · Format clé API : 4 lettres alphabétiques + 4 chiffres (ex : ZRAT-3427)</p>
          </div>

          <div className='flex items-center gap-2 flex-wrap'>
            <div className='relative'>
              <Search className='w-3.5 h-3.5 text-[var(--cp-text-muted)] absolute left-3 top-1/2 -translate-y-1/2' />
              <input type='text' value={search} onChange={(e) => setSearch(e.target.value)} placeholder='Rechercher un client...' className='pl-8 pr-3 py-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-border-strong)]' />
            </div>

            <div className='flex items-center bg-[var(--cp-surface-bg)] border border-[var(--cp-border-subtle)] rounded-xl p-0.5 text-xs'>
              {(
                [
                  ['all', 'Tous'],
                  ['autorise', 'Autorisé'],
                  ['en_attente', 'En attente'],
                  ['suspendu', 'Suspendu'],
                  ['bloque', 'Bloqué'],
                ] as const
              ).map(([key, label]) => (
                <button key={key} type='button' onClick={() => setStatusFilter(key)} className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors ${statusFilter === key ? 'cp-accent-btn' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'}`}>
                  {label}
                </button>
              ))}
            </div>

            <button type='button' onClick={() => setShowNewClient(true)} className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer'>
              <UserPlus className='w-3.5 h-3.5' />
              <span>Nouveau client</span>
            </button>
          </div>
        </section>

        {/* Bulk Actions */}
        {selectedIds.length > 0 && (
          <div className='p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between flex-wrap gap-2'>
            <span className='text-xs font-semibold text-amber-900'>{selectedIds.length} client(s) sélectionné(s)</span>
            <div className='flex items-center gap-2 flex-wrap'>
              <button type='button' onClick={() => handleBulkStatus('autorise')} className='px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium cursor-pointer'>
                Autoriser
              </button>
              <button type='button' onClick={() => handleBulkStatus('suspendu')} className='px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs font-medium cursor-pointer'>
                Suspendre
              </button>
              <button type='button' onClick={() => handleBulkStatus('bloque')} className='px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-medium cursor-pointer'>
                Bloquer
              </button>
              <button type='button' onClick={() => setBulkSubOpen(true)} className='px-2.5 py-1 rounded-lg cp-accent-btn text-xs font-medium cursor-pointer'>
                + Abonnement groupé
              </button>
            </div>
          </div>
        )}

        {/* Clients List */}
        {loading ? (
          <div className='py-12 flex items-center justify-center gap-2 text-sm text-[var(--cp-text-muted)]'>
            <RefreshCw className='w-4 h-4 animate-spin' />
            <span>Chargement des clients...</span>
          </div>
        ) : (
          <div className='space-y-4'>
            {filteredClients.map((client) => {
              const badge = STATUS_BADGE[client.status];
              return (
                <div key={client.id} className='cp-surface rounded-2xl border overflow-hidden'>
                  <div className='p-4 bg-[var(--cp-canvas-bg)] border-b border-[var(--cp-border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-4'>
                    <div className='grid grid-cols-2 sm:grid-cols-6 gap-3 items-center flex-1 text-xs'>
                      <label className='flex items-center gap-2 cursor-pointer'>
                        <input type='checkbox' checked={selectedIds.includes(client.id)} onChange={() => toggleSelect(client.id)} className='rounded border-[var(--cp-border-strong)]' />
                        <div>
                          <div className='text-[11px] text-[var(--cp-text-muted)]'>No</div>
                          <div className='font-semibold text-[var(--cp-text-primary)]'>Client {client.no}</div>
                        </div>
                      </label>
                      <div>
                        <div className='text-[11px] text-[var(--cp-text-muted)]'>Nom</div>
                        <div className='font-medium text-[var(--cp-text-primary)]'>{client.nom || '—'}</div>
                      </div>
                      <div>
                        <div className='text-[11px] text-[var(--cp-text-muted)]'>Prénom</div>
                        <div className='font-medium text-[var(--cp-text-primary)]'>{client.prenom || '—'}</div>
                      </div>
                      <div>
                        <div className='text-[11px] text-[var(--cp-text-muted)]'>Email / Login</div>
                        <div className='font-semibold text-[var(--cp-text-primary)] truncate'>{client.username}</div>
                        {client.email && client.email !== client.username && <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>{client.email}</div>}
                      </div>
                      <div>
                        <div className='text-[11px] text-[var(--cp-text-muted)]'>Mot de passe login</div>
                        <button
                          type='button'
                          onClick={() => {
                            setPasswordTarget(client);
                            setNewPassword('');
                          }}
                          className='inline-flex items-center gap-1 text-[var(--cp-text-secondary)] hover:text-[var(--cp-accent-bg)] cursor-pointer'
                        >
                          <KeyRound className='w-3 h-3' />
                          <span>Modifier</span>
                        </button>
                      </div>
                      <div>
                        <div className='text-[11px] text-[var(--cp-text-muted)]'>Statut</div>
                        <div className={badge.cls}>{badge.label}</div>
                      </div>
                    </div>

                    <div className='flex items-center gap-2 flex-wrap'>
                      <button type='button' onClick={() => openEditClient(client)} className='inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] text-xs font-medium hover:bg-[var(--cp-sidebar-hover)] cursor-pointer' title='Modifier les informations du client'>
                        <Pencil className='w-3 h-3' />
                        <span>Modifier</span>
                      </button>
                      {client.status !== 'autorise' && (
                        <button type='button' onClick={() => handleStatusChange(client.id, 'autorise')} className='px-2.5 py-1 rounded-lg border border-emerald-500 text-emerald-700 text-xs font-medium hover:bg-emerald-50 cursor-pointer'>
                          Autoriser
                        </button>
                      )}
                      {client.status !== 'suspendu' && (
                        <button type='button' onClick={() => handleStatusChange(client.id, 'suspendu')} className='px-2.5 py-1 rounded-lg border border-amber-500 text-amber-700 text-xs font-medium hover:bg-amber-50 cursor-pointer'>
                          Suspendre
                        </button>
                      )}
                      {client.status !== 'bloque' && (
                        <button type='button' onClick={() => handleStatusChange(client.id, 'bloque')} className='px-2.5 py-1 rounded-lg border border-red-500 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer'>
                          Bloquer
                        </button>
                      )}
                      <button type='button' onClick={() => setSubTarget({ userId: client.id, clientName: client.username })} className='inline-flex items-center gap-1 px-3 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer'>
                        <Plus className='w-3.5 h-3.5' />
                        <span>Logiciel</span>
                      </button>
                    </div>
                  </div>

                  {/* Subscriptions Table */}
                  <div className='overflow-x-auto'>
                    <table className='w-full text-left text-xs'>
                      <thead className='bg-[var(--cp-sidebar-bg)] text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>
                        <tr>
                          <th className='px-4 py-2 font-medium'>No</th>
                          <th className='px-4 py-2 font-medium'>Logiciel</th>
                          <th className='px-4 py-2 font-medium'>Début abonnement</th>
                          <th className='px-4 py-2 font-medium'>Fin abonnement</th>
                          <th className='px-4 py-2 font-medium'>Clé API (Back-end)</th>
                          <th className='px-4 py-2 font-medium'>Conformité Client</th>
                          <th className='px-4 py-2 font-medium text-right'>Actions</th>
                        </tr>
                      </thead>
                      <tbody className='divide-y divide-[var(--cp-border-subtle)]'>
                        {client.subscriptions.length === 0 ? (
                          <tr>
                            <td colSpan={7} className='px-4 py-3 text-[var(--cp-text-muted)] italic'>
                              0 abonnement logiciel attribué à ce client.
                            </td>
                          </tr>
                        ) : (
                          client.subscriptions.map((sub) => (
                            <tr key={sub.id} className='hover:bg-[var(--cp-canvas-bg)]'>
                              <td className='px-4 py-2.5'>{sub.no}</td>
                              <td className='px-4 py-2.5 font-semibold text-[var(--cp-text-primary)]'>{sub.softwareName}</td>
                              <td className='px-4 py-2.5'>{sub.debutAbonnement}</td>
                              <td className='px-4 py-2.5'>
                                {sub.finAbonnement} <span className='text-[var(--cp-text-muted)]'>({sub.daysRemaining}j)</span>
                              </td>
                              <td className='px-4 py-2.5 font-mono font-bold text-[var(--cp-accent-bg)]'>{sub.apiKey}</td>
                              <td className='px-4 py-2.5'>
                                {sub.isActive ? (
                                  <span className='inline-flex items-center gap-1 text-emerald-700 font-semibold'>
                                    <Check className='w-3.5 h-3.5' /> Actif &amp; Conforme
                                  </span>
                                ) : (
                                  <span className='text-amber-700 font-medium'>{sub.apiKeyConform ? 'Période expirée / Statut bloqué' : 'En attente clé client'}</span>
                                )}
                              </td>
                              <td className='px-4 py-2.5 text-right'>
                                <button type='button' onClick={() => handleDeleteSubscription(client.id, sub.id)} className='p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer' title='Supprimer abonnement'>
                                  <Trash2 className='w-3.5 h-3.5' />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>

      {/* Modal: Nouveau Client */}
      {showNewClient && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4'>
          <form onSubmit={handleCreateClient} className='w-full max-w-md bg-[var(--cp-surface-bg)] rounded-2xl p-5 border border-[var(--cp-border-subtle)] space-y-3 shadow-2xl'>
            <div className='flex items-center justify-between'>
              <h3 className='font-semibold text-sm text-[var(--cp-text-primary)]'>Créer un nouveau client</h3>
              <button type='button' onClick={() => setShowNewClient(false)} className='p-1 cursor-pointer'>
                <X className='w-4 h-4' />
              </button>
            </div>
            <div className='grid grid-cols-2 gap-2'>
              <input type='text' placeholder='Nom' value={newClientForm.nom} onChange={(e) => setNewClientForm((p) => ({ ...p, nom: e.target.value }))} className='px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs' />
              <input type='text' placeholder='Prénom' value={newClientForm.prenom} onChange={(e) => setNewClientForm((p) => ({ ...p, prenom: e.target.value }))} className='px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs' />
            </div>
            <input type='text' required placeholder='Identifiant / Login' value={newClientForm.username} onChange={(e) => setNewClientForm((p) => ({ ...p, username: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs' />
            <input type='email' placeholder='Email' value={newClientForm.email} onChange={(e) => setNewClientForm((p) => ({ ...p, email: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs' />
            <input type='password' required minLength={6} placeholder='Mot de passe (min 6 car.)' value={newClientForm.password} onChange={(e) => setNewClientForm((p) => ({ ...p, password: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs' />
            <select value={newClientForm.status} onChange={(e) => setNewClientForm((p) => ({ ...p, status: e.target.value as ClientStatus }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs'>
              <option value='autorise'>Autorisé</option>
              <option value='en_attente'>En attente</option>
              <option value='suspendu'>Suspendu</option>
              <option value='bloque'>Bloqué</option>
            </select>
            <div className='flex justify-end gap-2 pt-2'>
              <button type='button' onClick={() => setShowNewClient(false)} className='px-3 py-1.5 rounded-xl border border-[var(--cp-border-subtle)] text-xs cursor-pointer'>
                Annuler
              </button>
              <button type='submit' className='px-4 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer'>
                Créer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Modifier Client */}
      {editTarget && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4'>
          <form onSubmit={handleUpdateClient} className='w-full max-w-md bg-[var(--cp-surface-bg)] rounded-2xl p-5 border border-[var(--cp-border-subtle)] space-y-3 shadow-2xl'>
            <div className='flex items-center justify-between'>
              <h3 className='font-semibold text-sm text-[var(--cp-text-primary)]'>Modifier le client (Client {editTarget.no})</h3>
              <button type='button' onClick={() => setEditTarget(null)} className='p-1 cursor-pointer'>
                <X className='w-4 h-4' />
              </button>
            </div>
            {editModalError && <div className='p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700'>{editModalError}</div>}
            <div className='grid grid-cols-2 gap-2'>
              <div>
                <label className='block text-[11px] font-medium text-[var(--cp-text-muted)] mb-1'>Nom</label>
                <input type='text' placeholder='Nom' value={editClientForm.nom} onChange={(e) => setEditClientForm((p) => ({ ...p, nom: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs text-[var(--cp-text-primary)]' />
              </div>
              <div>
                <label className='block text-[11px] font-medium text-[var(--cp-text-muted)] mb-1'>Prénom</label>
                <input type='text' placeholder='Prénom' value={editClientForm.prenom} onChange={(e) => setEditClientForm((p) => ({ ...p, prenom: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs text-[var(--cp-text-primary)]' />
              </div>
            </div>
            <div>
              <label className='block text-[11px] font-medium text-[var(--cp-text-muted)] mb-1'>Identifiant / Login</label>
              <input type='text' required minLength={3} placeholder='Identifiant / Login' value={editClientForm.username} onChange={(e) => setEditClientForm((p) => ({ ...p, username: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs text-[var(--cp-text-primary)]' />
            </div>
            <div>
              <label className='block text-[11px] font-medium text-[var(--cp-text-muted)] mb-1'>Email</label>
              <input type='email' placeholder='Email' value={editClientForm.email} onChange={(e) => setEditClientForm((p) => ({ ...p, email: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs text-[var(--cp-text-primary)]' />
            </div>
            <div>
              <label className='block text-[11px] font-medium text-[var(--cp-text-muted)] mb-1'>Nouveau mot de passe (optionnel)</label>
              <input type='password' minLength={6} placeholder='Laisser vide pour conserver l’actuel' value={editClientForm.password} onChange={(e) => setEditClientForm((p) => ({ ...p, password: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs text-[var(--cp-text-primary)]' />
            </div>
            <div>
              <label className='block text-[11px] font-medium text-[var(--cp-text-muted)] mb-1'>Statut</label>
              <select value={editClientForm.status} onChange={(e) => setEditClientForm((p) => ({ ...p, status: e.target.value as ClientStatus }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs text-[var(--cp-text-primary)]'>
                <option value='autorise'>Autorisé</option>
                <option value='en_attente'>En attente</option>
                <option value='suspendu'>Suspendu</option>
                <option value='bloque'>Bloqué</option>
              </select>
            </div>
            <div className='flex justify-end gap-2 pt-2'>
              <button type='button' onClick={() => setEditTarget(null)} className='px-3 py-1.5 rounded-xl border border-[var(--cp-border-subtle)] text-xs cursor-pointer'>
                Annuler
              </button>
              <button type='submit' className='px-4 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer'>
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Modifier mot de passe */}
      {passwordTarget && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4'>
          <form onSubmit={handleUpdatePassword} className='w-full max-w-sm bg-[var(--cp-surface-bg)] rounded-2xl p-5 border border-[var(--cp-border-subtle)] space-y-3 shadow-2xl'>
            <div className='flex items-center justify-between'>
              <h3 className='font-semibold text-sm text-[var(--cp-text-primary)]'>Mot de passe : {passwordTarget.username}</h3>
              <button type='button' onClick={() => setPasswordTarget(null)} className='p-1 cursor-pointer'>
                <X className='w-4 h-4' />
              </button>
            </div>
            <input type='password' required minLength={6} placeholder='Nouveau mot de passe (min 6 car.)' value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs' />
            <div className='flex justify-end gap-2'>
              <button type='button' onClick={() => setPasswordTarget(null)} className='px-3 py-1.5 rounded-xl border border-[var(--cp-border-subtle)] text-xs cursor-pointer'>
                Annuler
              </button>
              <button type='submit' className='px-4 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer'>
                Mettre à jour
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Attribuer abonnement logiciel */}
      {(subTarget || bulkSubOpen) && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4'>
          <form onSubmit={handleSaveSubscription} className='w-full max-w-md bg-[var(--cp-surface-bg)] rounded-2xl p-5 border border-[var(--cp-border-subtle)] space-y-3 shadow-2xl'>
            <div className='flex items-center justify-between'>
              <h3 className='font-semibold text-sm text-[var(--cp-text-primary)]'>{bulkSubOpen ? `Abonnement groupé (${selectedIds.length} clients)` : `Attribuer logiciel à ${subTarget?.clientName}`}</h3>
              <button
                type='button'
                onClick={() => {
                  setSubTarget(null);
                  setBulkSubOpen(false);
                }}
                className='p-1 cursor-pointer'
              >
                <X className='w-4 h-4' />
              </button>
            </div>
            <div>
              <label className='block text-xs font-medium mb-1'>Logiciel</label>
              <select value={subForm.softwareId} onChange={(e) => setSubForm((p) => ({ ...p, softwareId: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs'>
                {softwares.map((sw) => (
                  <option key={sw.id} value={sw.id}>
                    {sw.name}
                  </option>
                ))}
              </select>
            </div>
            <div className='grid grid-cols-2 gap-2'>
              <div>
                <label className='block text-xs font-medium mb-1'>Début</label>
                <input type='date' required value={subForm.debutAbonnement} onChange={(e) => setSubForm((p) => ({ ...p, debutAbonnement: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs' />
              </div>
              <div>
                <label className='block text-xs font-medium mb-1'>Fin</label>
                <input type='date' required value={subForm.finAbonnement} onChange={(e) => setSubForm((p) => ({ ...p, finAbonnement: e.target.value }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs' />
              </div>
            </div>
            <div>
              <label className='block text-xs font-medium mb-1'>Clé API (laisser vide pour génération auto)</label>
              <input type='text' placeholder='Ex: ZRAT-3427' value={subForm.apiKey} onChange={(e) => setSubForm((p) => ({ ...p, apiKey: e.target.value.toUpperCase() }))} className='w-full px-3 py-2 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-xs font-mono uppercase' />
            </div>
            <div className='flex justify-end gap-2 pt-2'>
              <button
                type='button'
                onClick={() => {
                  setSubTarget(null);
                  setBulkSubOpen(false);
                }}
                className='px-3 py-1.5 rounded-xl border border-[var(--cp-border-subtle)] text-xs cursor-pointer'
              >
                Annuler
              </button>
              <button type='submit' className='px-4 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer'>
                Valider
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AdminPortal;
