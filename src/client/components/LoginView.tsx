import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, LogOut, Mail, Shield, UserPlus, X } from 'lucide-react';
import { authApi } from '../api';
import type { ClientUser } from '../types';
import LogoShootingStar from './LogoShootingStar';

export interface LoginViewProps {
  onAuthenticated: (user: ClientUser, goToAdmin?: boolean) => void;
  isModal?: boolean;
  currentUser?: ClientUser | null;
  onCloseModal?: () => void;
}

const SAVED_ACCOUNT_STORAGE_KEY = 'eaudit_recent_account_v1';

const LOGIN_BACKGROUND_VIDEOS = ['/assets/login-videos/login_bg_01.mp4'];

interface SavedAccountHint {
  displayName: string;
  identifier: string;
  initials: string;
}

function loadSavedAccountHint(): SavedAccountHint | null {
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedAccountHint>;
    if (parsed && parsed.identifier) {
      return {
        displayName: parsed.displayName || parsed.identifier,
        identifier: parsed.identifier,
        initials: parsed.initials || parsed.identifier.slice(0, 2).toUpperCase(),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function saveAccountHint(user: ClientUser): void {
  try {
    const fullName = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username;
    const parts = fullName.split(/\s+/).filter(Boolean);
    const initials = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : fullName.slice(0, 2).toUpperCase();
    window.localStorage.setItem(
      SAVED_ACCOUNT_STORAGE_KEY,
      JSON.stringify({
        displayName: fullName,
        identifier: user.email || user.username,
        initials,
      })
    );
  } catch {
    // ignore
  }
}

const GoogleLogoSvg: React.FC = () => (
  <svg className='w-4 h-4 shrink-0' viewBox='0 0 24 24' aria-hidden='true'>
    <path fill='#4285F4' d='M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z' />
    <path fill='#34A853' d='M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z' />
    <path fill='#FBBC05' d='M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z' />
    <path fill='#EA4335' d='M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z' />
  </svg>
);

const LoginView: React.FC<LoginViewProps> = ({ onAuthenticated, isModal = false, currentUser = null, onCloseModal }) => {
  const [step, setStep] = useState<'chooser' | 'email-login' | 'email-register' | 'google-account' | 'google-password' | 'admin'>('chooser');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(true);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [googleSelectedEmail, setGoogleSelectedEmail] = useState('');
  const [googleDisplayName, setGoogleDisplayName] = useState('');
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [videoErrorCount, setVideoErrorCount] = useState(0);
  const [exitedSite, setExitedSite] = useState(false);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (isModal || exitedSite) return;
    const el = bgVideoRef.current;
    if (!el) return;
    el.muted = true;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay may be deferred until browser readiness
      });
    }
  }, [activeVideoIndex, isModal, exitedSite]);

  useEffect(() => {
    if (isModal || exitedSite) return;

    const tryEnterFullscreen = () => {
      if (document.fullscreenElement) return;
      const rootEl = document.documentElement;
      if (typeof rootEl.requestFullscreen === 'function') {
        void rootEl.requestFullscreen().catch(() => {
          // Browsers may require a user gesture before allowing fullscreen
        });
      }
    };

    tryEnterFullscreen();

    const handleFirstGesture = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-exit-site-btn="true"]')) return;
      tryEnterFullscreen();
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true, capture: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true, capture: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    };
  }, [isModal, exitedSite]);

  const handleExitSite = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }

    if (isModal && onCloseModal) {
      onCloseModal();
      return;
    }

    try {
      window.close();
    } catch {
      // Ignore if window.close is blocked by browser
    }

    setExitedSite(true);
  }, [isModal, onCloseModal]);

  const savedHint = loadSavedAccountHint();
  const activeHint: SavedAccountHint | null = currentUser
    ? {
        displayName: `${currentUser.prenom || ''} ${currentUser.nom || ''}`.trim() || currentUser.username,
        identifier: currentUser.email || currentUser.username,
        initials: (`${currentUser.prenom?.[0] || ''}${currentUser.nom?.[0] || ''}` || currentUser.username.slice(0, 2)).toUpperCase(),
      }
    : savedHint;

  const completeAuth = (loggedUser: ClientUser, goToAdmin = false) => {
    saveAccountHint(loggedUser);
    onAuthenticated(loggedUser, goToAdmin);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (step === 'email-login' || step === 'google-password') {
        const identifier = step === 'google-password' ? googleSelectedEmail || username : username;
        const res = await authApi.login({ username: identifier, password, remember });
        completeAuth(res.user);
      } else if (step === 'email-register') {
        const res = await authApi.register({ username, password, nom, prenom, email });
        completeAuth(res.user);
      } else if (step === 'admin') {
        const res = await authApi.adminAccess(adminPasscode);
        completeAuth(res.user, true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion');
    } finally {
      setLoading(false);
    }
  };

  const openGoogleFlowWithAccount = (identifier: string, displayName: string) => {
    setError('');
    setGoogleSelectedEmail(identifier);
    setGoogleDisplayName(displayName);
    setPassword('');
    setStep('google-password');
  };

  const cardContent = (
    <div className='w-full max-w-[440px] bg-white rounded-[28px] shadow-[0_24px_64px_rgba(0,0,0,0.35)] border border-[#8B2412]/35 overflow-hidden text-[#1B1A19] relative'>
      {/* Burgundy Top Header Bar */}
      <div className='px-7 pt-6 pb-5 text-center bg-[#6B1102] text-white border-b border-[#8B2412] relative'>
        {isModal && onCloseModal && (
          <button type='button' onClick={onCloseModal} className='absolute top-4 right-4 p-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer' title='Fermer' aria-label='Fermer'>
            <X className='w-4 h-4' />
          </button>
        )}

        <LogoShootingStar size='md' className='mx-auto mb-3' />
        <h1 className='text-[22px] sm:text-[24px] font-semibold tracking-tight text-white leading-tight'>
          {step === 'chooser' && (isModal ? 'Choisir un compte' : 'E-audit')}
          {step === 'email-login' && 'Connexion par identifiant'}
          {step === 'email-register' && 'Créer un compte E-audit'}
          {step === 'google-account' && 'Sélectionnez un compte'}
          {step === 'google-password' && 'Confirmer votre identité'}
          {step === 'admin' && 'Accès Éditeur / Admin'}
        </h1>
        <p className='text-[12.5px] text-white/80 mt-1.5'>{step === 'google-account' || step === 'google-password' ? "Accéder à l'application E-audit avec Google" : "Automatisez vos activités d'audit, risques et contrôles"}</p>
      </div>

      {/* Body */}
      <div className='px-7 py-6'>
        {error && <div className='mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700'>{error}</div>}

        {step === 'chooser' && (
          <div className='space-y-4'>
            {activeHint && (
              <>
                <button
                  type='button'
                  onClick={() => {
                    setUsername(activeHint.identifier);
                    setError('');
                    setStep('email-login');
                  }}
                  className='w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-[#E5E3DF] hover:border-[#C8C5BE] hover:bg-[#FAF9F8] transition-all text-left cursor-pointer group'
                >
                  <div className='w-10 h-10 rounded-full bg-[#3F3F46] text-white text-sm font-semibold flex items-center justify-center shrink-0'>{activeHint.initials}</div>
                  <div className='min-w-0 flex-1'>
                    <div className='text-[14px] font-semibold text-[#1B1A19] truncate'>{activeHint.displayName}</div>
                    <div className='text-[12px] text-[#61605E] truncate'>{activeHint.identifier}</div>
                  </div>
                  <span className='text-xs font-medium text-[#61605E] group-hover:text-[#1B1A19]'>Continuer</span>
                </button>

                <div className='flex items-center gap-3 text-[12px] text-[#72706C]'>
                  <div className='h-px flex-1 bg-[#E5E3DF]' />
                  <span>Utilisez un autre compte ou créez-en un</span>
                  <div className='h-px flex-1 bg-[#E5E3DF]' />
                </div>
              </>
            )}

            <div className='space-y-2.5'>
              <button
                type='button'
                onClick={() => {
                  setError('');
                  setStep('google-account');
                }}
                className='w-full h-11 px-4 rounded-xl border border-[#DCDAD5] bg-white hover:bg-[#F8F7F6] text-[14px] font-medium text-[#1B1A19] flex items-center justify-center gap-2.5 transition-colors cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
              >
                <GoogleLogoSvg />
                <span>Continuer avec Google</span>
              </button>

              <button
                type='button'
                onClick={() => {
                  setError('');
                  setStep('email-login');
                }}
                className='w-full h-11 px-4 rounded-xl border border-[#DCDAD5] bg-white hover:bg-[#F8F7F6] text-[14px] font-medium text-[#1B1A19] flex items-center justify-center gap-2.5 transition-colors cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
              >
                <Mail className='w-4 h-4 text-[#4B4A47]' />
                <span>Continuer avec Email / Identifiant</span>
              </button>

              <button type='button' data-exit-site-btn='true' onClick={() => void handleExitSite()} className='w-full h-11 px-4 rounded-xl border border-[#E5C9C9] bg-[#FDF8F8] hover:bg-[#F7EBEB] text-[14px] font-medium text-[#6B1102] flex items-center justify-center gap-2.5 transition-colors cursor-pointer'>
                <LogOut className='w-4 h-4 text-[#6B1102]' />
                <span>Sortir du site</span>
              </button>
            </div>

            <div className='pt-2 flex items-center justify-between text-[12px] text-[#61605E] border-t border-[#EFECE8]'>
              <button
                type='button'
                onClick={() => {
                  setError('');
                  setStep('email-register');
                }}
                className='inline-flex items-center gap-1.5 hover:text-[#1B1A19] font-medium py-1.5 cursor-pointer'
              >
                <UserPlus className='w-3.5 h-3.5' />
                <span>Créer un compte</span>
              </button>
              <button
                type='button'
                onClick={() => {
                  setError('');
                  setStep('admin');
                }}
                className='inline-flex items-center gap-1.5 hover:text-[#1B1A19] font-medium py-1.5 cursor-pointer'
              >
                <Shield className='w-3.5 h-3.5' />
                <span>Admin / Éditeur</span>
              </button>
            </div>
          </div>
        )}

        {step === 'google-account' && (
          <div className='space-y-3'>
            <div className='rounded-2xl border border-[#E5E3DF] overflow-hidden divide-y divide-[#EFECE8]'>
              {activeHint && (
                <button type='button' onClick={() => openGoogleFlowWithAccount(activeHint.identifier, activeHint.displayName)} className='w-full px-4 py-3.5 flex items-center gap-3 hover:bg-[#F8F7F6] text-left transition-colors cursor-pointer'>
                  <div className='w-9 h-9 rounded-full bg-[#1F1F1F] text-white text-xs font-semibold flex items-center justify-center shrink-0'>{activeHint.initials}</div>
                  <div className='min-w-0 flex-1'>
                    <div className='text-[13px] font-semibold text-[#1B1A19] truncate'>{activeHint.displayName}</div>
                    <div className='text-[12px] text-[#61605E] truncate'>{activeHint.identifier}</div>
                  </div>
                </button>
              )}

              <div className='p-4 bg-[#FAF9F8] space-y-2.5'>
                <label className='block text-xs font-medium text-[#4B4A47]'>Utiliser un autre compte Google</label>
                <div className='flex gap-2'>
                  <input type='email' value={googleSelectedEmail} onChange={(e) => setGoogleSelectedEmail(e.target.value)} placeholder='nom@gmail.com' className='flex-1 px-3 py-2 rounded-xl border border-[#D3D0CA] bg-white text-sm text-[#1B1A19] focus:outline-none focus:border-[#1F1F1F]' />
                  <button
                    type='button'
                    onClick={() => {
                      if (!googleSelectedEmail.trim()) {
                        setError('Saisissez votre adresse email Google.');
                        return;
                      }
                      openGoogleFlowWithAccount(googleSelectedEmail.trim(), googleSelectedEmail.trim().split('@')[0]);
                    }}
                    className='px-4 py-2 rounded-xl bg-[#1F1F1F] hover:bg-[#363636] text-white text-xs font-semibold cursor-pointer'
                  >
                    Suivant
                  </button>
                </div>
              </div>
            </div>

            <button
              type='button'
              onClick={() => {
                setError('');
                setStep('chooser');
              }}
              className='inline-flex items-center gap-1.5 text-xs font-medium text-[#61605E] hover:text-[#1B1A19] cursor-pointer'
            >
              <ArrowLeft className='w-3.5 h-3.5' />
              <span>Retour aux options de connexion</span>
            </button>
          </div>
        )}

        {(step === 'email-login' || step === 'email-register' || step === 'google-password' || step === 'admin') && (
          <form onSubmit={handleEmailSubmit} className='space-y-3.5'>
            {step === 'google-password' && (
              <div className='flex items-center gap-3 p-3 rounded-xl bg-[#F8F7F6] border border-[#E5E3DF]'>
                <GoogleLogoSvg />
                <div className='min-w-0 flex-1'>
                  <div className='text-[13px] font-semibold text-[#1B1A19] truncate'>{googleDisplayName}</div>
                  <div className='text-[12px] text-[#61605E] truncate'>{googleSelectedEmail}</div>
                </div>
              </div>
            )}

            {step === 'admin' ? (
              <div>
                <label className='block text-xs font-semibold text-[#4B4A47] mb-1.5'>Code d&apos;accès Portail Administrateur</label>
                <div className='relative'>
                  <Lock className='w-4 h-4 text-[#72706C] absolute left-3.5 top-1/2 -translate-y-1/2' />
                  <input type='password' value={adminPasscode} onChange={(e) => setAdminPasscode(e.target.value)} placeholder='Code administrateur' required className='w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#D3D0CA] bg-white text-sm text-[#1B1A19] focus:outline-none focus:border-[#1F1F1F]' />
                </div>
              </div>
            ) : (
              <>
                {step === 'email-register' && (
                  <div className='grid grid-cols-2 gap-2.5'>
                    <div>
                      <label className='block text-xs font-semibold text-[#4B4A47] mb-1'>Nom</label>
                      <input type='text' value={nom} onChange={(e) => setNom(e.target.value)} placeholder='Nom' className='w-full px-3 py-2 rounded-xl border border-[#D3D0CA] bg-white text-sm text-[#1B1A19] focus:outline-none focus:border-[#1F1F1F]' />
                    </div>
                    <div>
                      <label className='block text-xs font-semibold text-[#4B4A47] mb-1'>Prénom</label>
                      <input type='text' value={prenom} onChange={(e) => setPrenom(e.target.value)} placeholder='Prénom' className='w-full px-3 py-2 rounded-xl border border-[#D3D0CA] bg-white text-sm text-[#1B1A19] focus:outline-none focus:border-[#1F1F1F]' />
                    </div>
                  </div>
                )}

                {step !== 'google-password' && (
                  <div>
                    <label className='block text-xs font-semibold text-[#4B4A47] mb-1'>Identifiant ou Email</label>
                    <input type='text' value={username} onChange={(e) => setUsername(e.target.value)} placeholder='Ex: AUDIT ou nom@entreprise.com' required className='w-full px-3.5 py-2.5 rounded-xl border border-[#D3D0CA] bg-white text-sm text-[#1B1A19] focus:outline-none focus:border-[#1F1F1F]' />
                  </div>
                )}

                {step === 'email-register' && (
                  <div>
                    <label className='block text-xs font-semibold text-[#4B4A47] mb-1'>Email professionnel (optionnel)</label>
                    <input type='email' value={email} onChange={(e) => setEmail(e.target.value)} placeholder='auditeur@cabinet.com' className='w-full px-3.5 py-2.5 rounded-xl border border-[#D3D0CA] bg-white text-sm text-[#1B1A19] focus:outline-none focus:border-[#1F1F1F]' />
                  </div>
                )}

                <div>
                  <label className='block text-xs font-semibold text-[#4B4A47] mb-1'>Mot de passe</label>
                  <div className='relative'>
                    <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder='••••••••' required minLength={step === 'email-register' ? 6 : 1} className='w-full px-3.5 pr-10 py-2.5 rounded-xl border border-[#D3D0CA] bg-white text-sm text-[#1B1A19] focus:outline-none focus:border-[#1F1F1F]' />
                    <button type='button' onClick={() => setShowPassword((v) => !v)} className='absolute right-3 top-1/2 -translate-y-1/2 text-[#72706C] hover:text-[#1B1A19] cursor-pointer' aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
                      {showPassword ? <EyeOff className='w-4 h-4' /> : <Eye className='w-4 h-4' />}
                    </button>
                  </div>
                </div>

                {(step === 'email-login' || step === 'google-password') && (
                  <label className='flex items-center gap-2 text-xs text-[#61605E] cursor-pointer'>
                    <input type='checkbox' checked={remember} onChange={(e) => setRemember(e.target.checked)} className='rounded border-[#D3D0CA]' />
                    <span>Rester connecté (30 jours)</span>
                  </label>
                )}
              </>
            )}

            <button type='submit' disabled={loading} className='w-full h-11 rounded-xl bg-[#1F1F1F] hover:bg-[#363636] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer'>
              {loading ? 'Traitement...' : step === 'email-register' ? 'Créer mon compte' : step === 'admin' ? 'Accéder à l’administration' : 'Suivant'}
            </button>

            <div className='flex items-center justify-between pt-1 text-xs text-[#61605E]'>
              <button
                type='button'
                onClick={() => {
                  setError('');
                  setStep('chooser');
                }}
                className='inline-flex items-center gap-1 hover:text-[#1B1A19] font-medium cursor-pointer'
              >
                <ArrowLeft className='w-3.5 h-3.5' />
                <span>Autres options</span>
              </button>

              {step === 'email-login' && (
                <button
                  type='button'
                  onClick={() => {
                    setError('');
                    setStep('email-register');
                  }}
                  className='hover:text-[#1B1A19] font-medium cursor-pointer'
                >
                  Créer un compte
                </button>
              )}
              {step === 'email-register' && (
                <button
                  type='button'
                  onClick={() => {
                    setError('');
                    setStep('email-login');
                  }}
                  className='hover:text-[#1B1A19] font-medium cursor-pointer'
                >
                  Déjà inscrit ? Connexion
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Burgundy Bottom Footer Bar */}
      <div className='px-7 py-3 bg-[#6B1102] text-white border-t border-[#8B2412] flex items-center justify-between gap-3 text-xs'>
        {step !== 'chooser' ? (
          <button
            type='button'
            onClick={() => {
              setError('');
              setStep('chooser');
            }}
            className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-white font-medium transition-colors cursor-pointer whitespace-nowrap'
          >
            <ArrowLeft className='w-3.5 h-3.5' />
            <span>Retour</span>
          </button>
        ) : (
          <span className='text-white/85 font-medium truncate'>E-audit</span>
        )}

        <button type='button' data-exit-site-btn='true' onClick={() => void handleExitSite()} className='px-3 py-1 rounded-lg border border-white/25 bg-white/15 hover:bg-white/25 text-white font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0'>
          {isModal ? 'Fermer' : 'Sortir'}
        </button>
      </div>
    </div>
  );

  if (isModal) {
    return <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4'>{cardContent}</div>;
  }

  if (exitedSite) {
    return (
      <div className='fixed inset-0 w-screen h-screen flex flex-col items-center justify-center p-4 bg-[#1B1A19] text-white'>
        <div className='w-full max-w-[400px] bg-white text-[#1B1A19] rounded-[24px] overflow-hidden text-center shadow-2xl border border-[#8B2412]/35'>
          <div className='px-7 py-6 bg-[#6B1102] text-white border-b border-[#8B2412]'>
            <LogoShootingStar size='md' className='mx-auto mb-2.5' />
            <h1 className='text-xl font-semibold tracking-tight text-white'>Vous avez quitté E-audit</h1>
          </div>
          <div className='p-7 space-y-4'>
            <p className='text-[13px] text-[#61605E] leading-relaxed'>Le mode plein écran a été fermé. Vous pouvez fermer cet onglet ou revenir à la connexion.</p>
            <button type='button' onClick={() => setExitedSite(false)} className='w-full h-11 px-4 rounded-xl bg-[#6B1102] hover:bg-[#821807] text-white text-[14px] font-medium transition-colors cursor-pointer'>
              Revenir à la page de connexion
            </button>
          </div>
          <div className='px-7 py-2.5 bg-[#6B1102] text-white/85 text-xs border-t border-[#8B2412]'>E-audit · Session fermée</div>
        </div>
      </div>
    );
  }

  const allVideosFailed = videoErrorCount >= LOGIN_BACKGROUND_VIDEOS.length;

  return (
    <div data-demo-id='comp-login' className='fixed inset-0 w-screen h-screen flex flex-col items-center justify-center p-4 overflow-y-auto overflow-x-hidden bg-[#1B1A19]'>
      {/* Immediate fallback image backdrop */}
      <img src='/assets/personna.jpg' alt='' aria-hidden='true' className='absolute inset-0 w-full h-full object-cover object-top scale-105 select-none pointer-events-none' />

      {/* Rotating 9-video background playlist */}
      {!allVideosFailed && (
        <video
          ref={bgVideoRef}
          key={LOGIN_BACKGROUND_VIDEOS[activeVideoIndex]}
          src={LOGIN_BACKGROUND_VIDEOS[activeVideoIndex]}
          poster='/assets/personna.jpg'
          autoPlay
          loop={LOGIN_BACKGROUND_VIDEOS.length === 1}
          muted
          playsInline
          preload='auto'
          aria-hidden='true'
          onCanPlay={() => {
            setVideoReady(true);
            setVideoErrorCount(0);
          }}
          onEnded={() => {
            setVideoReady(false);
            setActiveVideoIndex((prev) => (prev + 1) % LOGIN_BACKGROUND_VIDEOS.length);
          }}
          onError={() => {
            setVideoReady(false);
            setVideoErrorCount((c) => c + 1);
            setActiveVideoIndex((prev) => (prev + 1) % LOGIN_BACKGROUND_VIDEOS.length);
          }}
          className={`absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none transition-opacity duration-500 ${videoReady ? 'opacity-100' : 'opacity-0'}`}
        />
      )}

      <div className='absolute inset-0 bg-gradient-to-br from-[#2A0602]/68 via-[#6B1102]/58 to-[#821807]/52 pointer-events-none' />

      {/* Centered Card */}
      <div className='relative z-10 w-full flex justify-center'>{cardContent}</div>

      {/* Copilot-style subtle bottom links */}
      <footer className='relative z-10 mt-6 flex items-center gap-6 text-xs text-white/90 font-medium'>
        <button type='button' onClick={() => setInfoNote('Contact Mobile / WhatsApp : +225 05 44 13 07 98')} className='hover:underline cursor-pointer'>
          Nous contacter
        </button>
        <button type='button' onClick={() => setInfoNote("Conditions d'utilisation E-audit : accès réservé aux collaborateurs et abonnés autorisés.")} className='hover:underline cursor-pointer'>
          Conditions d&apos;utilisation
        </button>
        <button type='button' onClick={() => setInfoNote('Confidentialité : vos dossiers et travaux sont isolés par utilisateur et session.')} className='hover:underline cursor-pointer'>
          Confidentialité
        </button>
      </footer>

      {infoNote && (
        <div className='fixed bottom-5 right-5 z-20 max-w-sm bg-white text-[#1B1A19] px-4 py-3 rounded-2xl shadow-xl border border-black/10 text-xs flex items-start gap-3'>
          <span className='flex-1 leading-relaxed'>{infoNote}</span>
          <button type='button' onClick={() => setInfoNote(null)} className='text-[#72706C] hover:text-[#1B1A19] cursor-pointer'>
            <X className='w-3.5 h-3.5' />
          </button>
        </div>
      )}
    </div>
  );
};

export default LoginView;
