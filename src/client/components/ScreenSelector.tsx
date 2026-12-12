import React, { useState, useEffect } from 'react';
import { Check, Monitor } from 'lucide-react';
import { getCurrentScreenMode, setScreenMode, type ScreenMode } from '../utils/screenManager';

interface ScreenSelectorProps {
  className?: string;
  showLabel?: boolean;
}

const screenModes: { mode: ScreenMode; name: string; description: string }[] = [
  {
    mode: 'wide',
    name: 'Wide screen',
    description: 'Élargit les tables modélisées',
  },
  {
    mode: 'middle',
    name: 'Middle screen',
    description: 'Largeur intermédiaire (-10%)',
  },
  {
    mode: 'normal',
    name: 'Normal screen',
    description: 'Largeur standard des tables',
  },
];

const ScreenSelector: React.FC<ScreenSelectorProps> = ({ className = '', showLabel = false }) => {
  const [currentMode, setCurrentMode] = useState<ScreenMode>(getCurrentScreenMode());
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleScreenModeChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ mode: ScreenMode }>;
      if (customEvent.detail?.mode) {
        setCurrentMode(customEvent.detail.mode);
      }
    };

    window.addEventListener('clara-screen-mode-changed', handleScreenModeChange);
    return () => {
      window.removeEventListener('clara-screen-mode-changed', handleScreenModeChange);
    };
  }, []);

  const handleModeChange = (mode: ScreenMode) => {
    setScreenMode(mode);
    setCurrentMode(mode);
    setIsOpen(false);
  };

  const currentInfo = screenModes.find((s) => s.mode === currentMode) || screenModes[2];

  return (
    <div data-demo-id='btn-screen-selector' className={`relative ${className}`}>
      <button type='button' onClick={() => setIsOpen((prev) => !prev)} className='flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] transition-colors border border-[var(--cp-border-subtle)] cursor-pointer' title="Mode d'affichage écran">
        <Monitor className={`w-4 h-4 ${currentMode === 'wide' ? 'text-blue-600' : currentMode === 'middle' ? 'text-amber-600' : 'text-[var(--cp-text-secondary)]'}`} />
        {showLabel && <span className='text-xs font-medium text-[var(--cp-text-primary)]'>{currentInfo.name}</span>}
      </button>

      {isOpen && (
        <>
          <div className='fixed inset-0 z-40' onClick={() => setIsOpen(false)} />
          <div className='absolute top-full mt-2 right-0 z-50 w-64 cp-popover rounded-2xl overflow-hidden'>
            <div className='px-4 py-2.5 border-b border-[var(--cp-border-subtle)]'>
              <h3 className='text-[11px] font-semibold text-[var(--cp-text-muted)] uppercase tracking-wide'>Mode d&apos;affichage</h3>
            </div>
            <div className='py-1'>
              {screenModes.map((item) => {
                const isActive = item.mode === currentMode;
                return (
                  <button key={item.mode} type='button' onClick={() => handleModeChange(item.mode)} className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer ${isActive ? 'bg-[var(--cp-sidebar-active)]/60' : ''}`}>
                    <Monitor className={`w-4 h-4 shrink-0 ${item.mode === 'wide' ? 'text-blue-600' : item.mode === 'middle' ? 'text-amber-600' : 'text-[var(--cp-text-secondary)]'}`} />
                    <div className='flex-1 min-w-0'>
                      <div className='text-[13px] font-medium text-[var(--cp-text-primary)]'>{item.name}</div>
                      <div className='text-[11px] text-[var(--cp-text-muted)]'>{item.description}</div>
                    </div>
                    {isActive && <Check className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ScreenSelector;
