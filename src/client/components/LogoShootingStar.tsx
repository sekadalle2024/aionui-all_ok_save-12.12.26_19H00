import React, { useId } from 'react';

interface LogoShootingStarProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const LogoShootingStar: React.FC<LogoShootingStarProps> = ({ size = 'sm', className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `eaudit-comet-${uid}`;
  const isXl = size === 'xl';
  const isLg = size === 'lg';
  const isMd = size === 'md';
  const boxSizeClass = isXl ? 'w-36 h-36' : isLg ? 'w-24 h-24' : isMd ? 'w-16 h-16' : 'w-10 h-10';
  const ringWidth = isXl ? '1.3' : isLg ? '1.5' : isMd ? '1.8' : '2';
  const arcWidth = isXl ? '2.8' : isLg ? '3' : isMd ? '3.5' : '4';

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${boxSizeClass} ${className}`}>
      <svg viewBox='0 0 100 100' aria-hidden='true' className='pointer-events-none absolute inset-0 w-full h-full eaudit-comet-orbit' style={{ filter: 'drop-shadow(0 0 4px rgba(245, 158, 11, 0.6))' }}>
        <defs>
          <linearGradient id={gradId} x1='5' y1='50' x2='50' y2='5' gradientUnits='userSpaceOnUse'>
            <stop offset='0%' stopColor='#ea580c' stopOpacity='0' />
            <stop offset='50%' stopColor='#f59e0b' stopOpacity='0.45' />
            <stop offset='88%' stopColor='#fde047' stopOpacity='0.95' />
            <stop offset='100%' stopColor='#ffffff' stopOpacity='1' />
          </linearGradient>
        </defs>
        <circle cx='50' cy='50' r='45' fill='none' stroke='#f59e0b' strokeOpacity='0.22' strokeWidth={ringWidth} />
        <path d='M 5 50 A 45 45 0 0 1 50 5' fill='none' stroke={`url(#${gradId})`} strokeWidth={arcWidth} strokeLinecap='round' />
        <circle cx='50' cy='5' r={isXl ? '4.2' : isLg ? '4.8' : isMd ? '5.4' : '6'} fill='#fbbf24' fillOpacity='0.45' />
        <circle cx='50' cy='5' r={isXl ? '2.1' : isLg ? '2.4' : isMd ? '2.8' : '3.2'} fill='#fffbeb' />
      </svg>

      {isXl ? (
        <img src='/logo.png' alt='E-audit' className='relative z-10 w-24 h-24 rounded-full shadow-lg object-cover bg-white p-1.5 border border-[var(--cp-border-subtle)]' />
      ) : isLg ? (
        <img src='/logo.png' alt='E-audit' className='relative z-10 w-16 h-16 rounded-full shadow-sm object-cover bg-white p-1 border border-[var(--cp-border-subtle)]' />
      ) : isMd ? (
        <img src='/logo.png' alt='E-audit' className='relative z-10 w-11 h-11 rounded-full shadow-sm object-cover bg-white p-0.5 border border-white/80' />
      ) : (
        <img src='/logo.png' alt='E-audit' className='relative z-10 w-7 h-7 rounded-full object-cover border border-[var(--cp-border-subtle)] bg-white p-0.5' />
      )}
    </div>
  );
};

export default LogoShootingStar;
