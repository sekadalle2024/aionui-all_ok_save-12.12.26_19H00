import React, { useState } from 'react';

interface CiaItem {
  [itemKey: string]: string;
}

interface CiaSubItem {
  [subItemKey: string]: string | CiaItem[];
}

export interface CiaSection {
  'Sous-section': string;
  'Sub-items': CiaSubItem[];
}

interface CiaAccordionRendererProps {
  data: CiaSection[];
  isDark?: boolean;
  variant?: 'cia' | 'methodo' | 'guide';
}

const RUBRIC_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  'acteurs clés': { bg: '#dbeafe', text: '#1d4ed8', border: '#3b82f6' },
  'a retenir': { bg: '#d1fae5', text: '#065f46', border: '#10b981' },
  erreur: { bg: '#fee2e2', text: '#991b1b', border: '#ef4444' },
  "astuces pour l'examen": { bg: '#ede9fe', text: '#5b21b6', border: '#8b5cf6' },
  exemple: { bg: '#fef9c3', text: '#854d0e', border: '#eab308' },
  definition: { bg: '#f0fdf4', text: '#166534', border: '#22c55e' },
  quoi: { bg: '#e0f2fe', text: '#0369a1', border: '#38bdf8' },
  pourquoi: { bg: '#fae8ff', text: '#86198f', border: '#c084fc' },
  'action logique': { bg: '#ffedd5', text: '#c2410c', border: '#fb923c' },
  "données d'entrée": { bg: '#f3f4f6', text: '#4b5563', border: '#9ca3af' },
  'données de sortie': { bg: '#ecfdf5', text: '#059669', border: '#34d399' },
  'technique utilisée': { bg: '#fef2f2', text: '#dc2626', border: '#f87171' },
  'erreurs courantes': { bg: '#fff1f2', text: '#be123c', border: '#fb7185' },
};

function getRubricStyle(rubrique: string): { bg: string; text: string; border: string } {
  const key = (rubrique || '').toLowerCase().trim();
  return RUBRIC_COLORS[key] ?? { bg: '#f1f5f9', text: '#475569', border: '#94a3b8' };
}

const AccordionPanel: React.FC<{
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  isDark: boolean;
  index: number;
  totalPanels: number;
  variant: 'cia' | 'methodo' | 'guide';
}> = ({ title, children, defaultOpen = false, isDark, index, totalPanels, variant }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const isFirst = index === 0;
  const isLast = index === totalPanels - 1;

  const activeGradient = variant === 'methodo' ? 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)' : variant === 'guide' ? 'linear-gradient(135deg, #6b1102 0%, #991b1b 100%)' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';

  return (
    <div>
      <button
        type='button'
        onClick={() => setIsOpen((prev) => !prev)}
        style={{
          background: isOpen ? activeGradient : isDark ? '#1e293b' : '#f1f5f9',
          color: isOpen ? '#ffffff' : isDark ? '#e2e8f0' : '#1e3a8a',
          cursor: 'pointer',
          padding: '14px 20px',
          width: '100%',
          textAlign: 'left',
          border: 'none',
          borderTop: isFirst ? 'none' : `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
          outline: 'none',
          fontSize: '15px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderRadius: isFirst ? '8px 8px 0 0' : isLast && !isOpen ? '0 0 8px 8px' : '0',
        }}
        aria-expanded={isOpen}
      >
        <span>{title}</span>
        <span style={{ fontSize: '20px', fontWeight: 400, lineHeight: 1, minWidth: '20px', textAlign: 'center' }}>{isOpen ? '−' : '+'}</span>
      </button>

      {isOpen && (
        <div
          style={{
            background: isDark ? '#0f172a' : '#ffffff',
            borderRadius: isLast ? '0 0 8px 8px' : '0',
            borderTop: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
};

const CiaAccordionRenderer: React.FC<CiaAccordionRendererProps> = ({ data, isDark = false, variant = 'cia' }) => {
  const coverGradient = variant === 'methodo' ? 'linear-gradient(135deg, rgba(249,115,22,0.92) 0%, rgba(234,88,12,0.92) 100%)' : variant === 'guide' ? 'linear-gradient(135deg, rgba(107,17,2,0.95) 0%, rgba(153,27,27,0.92) 100%)' : 'linear-gradient(135deg, rgba(102,126,234,0.92) 0%, rgba(118,75,162,0.92) 100%)';

  const subtitle = variant === 'methodo' ? 'Méthodologie & Révision' : variant === 'guide' ? 'Guide des Commandes E-audit' : 'CIA — Formation Audit Interne';

  return (
    <div style={{ margin: '12px 0' }}>
      {data.map((section, sectionIdx) => {
        const sousSection = section['Sous-section'] || `Section ${sectionIdx + 1}`;
        const subItems = Array.isArray(section['Sub-items']) ? section['Sub-items'] : [];
        const totalPanels = 1 + subItems.length;

        return (
          <div
            key={sectionIdx}
            style={{
              marginBottom: data.length > 1 ? '20px' : '0',
              borderRadius: '8px',
              border: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
              overflow: 'hidden',
              boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.4)' : '0 4px 20px rgba(0,0,0,0.08)',
            }}
          >
            <AccordionPanel title='📋 Couverture' defaultOpen={true} isDark={isDark} index={0} totalPanels={totalPanels} variant={variant}>
              <div
                style={{
                  background: coverGradient,
                  color: '#ffffff',
                  padding: '36px 28px',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '12px',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', opacity: 0.85 }}>
                  {subtitle}
                  {data.length > 1 ? ` · Section ${sectionIdx + 1}/${data.length}` : ''}
                </div>
                <div style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.35, maxWidth: '720px' }}>{sousSection}</div>
              </div>
            </AccordionPanel>

            {subItems.map((subItem, subIdx) => {
              const subItemKey = Object.keys(subItem).find((k) => k.toLowerCase().startsWith('sub-item'));
              const panelTitle = subItemKey ? String(subItem[subItemKey]) : `Thème ${subIdx + 1}`;
              const items = (Array.isArray(subItem['Items']) ? subItem['Items'] : []) as CiaItem[];

              return (
                <AccordionPanel key={subIdx} title={`📚 ${panelTitle}`} defaultOpen={false} isDark={isDark} index={subIdx + 1} totalPanels={totalPanels} variant={variant}>
                  <div style={{ padding: '12px 16px' }}>
                    {items.map((item, idx) => {
                      const itemKey = Object.keys(item).find((k) => k !== 'Rubrique' && k !== 'Contenu');
                      const itemLabel = itemKey ? String(item[itemKey] || itemKey) : `Item ${idx + 1}`;
                      const rubrique = String(item['Rubrique'] || '');
                      const contenu = String(item['Contenu'] || '');
                      const rubricStyle = getRubricStyle(rubrique);

                      return (
                        <div
                          key={idx}
                          style={{
                            marginBottom: '12px',
                            borderRadius: '8px',
                            border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                            background: isDark ? '#1e293b' : '#f8fafc',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 14px',
                              borderBottom: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                              background: isDark ? '#0f172a' : '#f1f5f9',
                              gap: '10px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span style={{ fontWeight: 700, fontSize: '13px', color: isDark ? '#93c5fd' : '#1e40af' }}>{itemLabel}</span>
                            {rubrique && (
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '2px 10px',
                                  borderRadius: '12px',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  textTransform: 'uppercase',
                                  background: rubricStyle.bg,
                                  color: rubricStyle.text,
                                  border: `1px solid ${rubricStyle.border}`,
                                }}
                              >
                                {rubrique}
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              padding: '14px',
                              fontSize: '14px',
                              lineHeight: 1.7,
                              color: isDark ? '#cbd5e1' : '#374151',
                              whiteSpace: 'pre-line',
                            }}
                          >
                            {contenu}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </AccordionPanel>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

export default CiaAccordionRenderer;
