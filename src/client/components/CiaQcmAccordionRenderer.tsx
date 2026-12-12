import React, { useMemo, useState } from 'react';

interface CiaQcmOption {
  REF_QUESTION?: string;
  Question: string;
  Option: string;
  'REPONSE CIA': string;
  Remarques: string;
}

interface CiaQcmQuestionGroup {
  questionText: string;
  options: CiaQcmOption[];
  correctAnswer: string;
  remarques: string;
}

function extractQuestionsFromData(data: unknown[]): CiaQcmQuestionGroup[] {
  if (!Array.isArray(data) || data.length === 0) return [];
  const mainObj = data[0] as Record<string, unknown>;
  const etape = mainObj?.['Etape mission - CIA'];
  if (!Array.isArray(etape)) return [];

  const groupsMap = new Map<string, CiaQcmOption[]>();
  etape.forEach((tableObj) => {
    if (!tableObj || typeof tableObj !== 'object') return;
    Object.values(tableObj as Record<string, unknown>).forEach((rows) => {
      if (Array.isArray(rows)) {
        rows.forEach((row) => {
          const r = row as Partial<CiaQcmOption>;
          if (r && r.Question && r.Option) {
            const qStr = String(r.Question).trim();
            if (!groupsMap.has(qStr)) groupsMap.set(qStr, []);
            groupsMap.get(qStr)!.push(r as CiaQcmOption);
          }
        });
      }
    });
  });

  const questions: CiaQcmQuestionGroup[] = [];
  groupsMap.forEach((options, questionText) => {
    const refOption = options.find((o) => o.Remarques && o.Remarques.trim() !== '') || options[0];
    questions.push({
      questionText,
      options,
      correctAnswer: refOption['REPONSE CIA'] || '',
      remarques: refOption.Remarques || '',
    });
  });
  return questions;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const QuestionSection: React.FC<{ group: CiaQcmQuestionGroup; index: number; isDark: boolean }> = ({ group, index, isDark }) => {
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number | null>(null);
  const hasSelected = selectedOptionIdx !== null;

  return (
    <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          fontSize: '15px',
          fontWeight: 600,
          color: isDark ? '#e2e8f0' : '#1e293b',
          lineHeight: 1.6,
          background: isDark ? '#1e293b' : '#f8fafc',
          padding: '14px 18px',
          borderRadius: '8px',
          borderLeft: `4px solid ${isDark ? '#f97316' : '#ea580c'}`,
        }}
      >
        <div style={{ color: isDark ? '#f97316' : '#ea580c', fontSize: '11px', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '1px', marginBottom: '6px' }}>Question {index + 1}</div>
        <div>{group.questionText}</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {group.options.map((opt, optIdx) => {
          const letter = LETTERS[optIdx] || '?';
          const isSelected = selectedOptionIdx === optIdx;
          return (
            <button
              key={optIdx}
              type='button'
              onClick={() => setSelectedOptionIdx(optIdx)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                padding: '14px',
                borderRadius: '8px',
                border: `2px solid ${isSelected ? '#f97316' : isDark ? '#334155' : '#e2e8f0'}`,
                background: isSelected ? (isDark ? 'rgba(249,115,22,0.12)' : '#fff7ed') : isDark ? '#0f172a' : '#ffffff',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  background: isSelected ? '#f97316' : isDark ? '#1e293b' : '#f1f5f9',
                  color: isSelected ? '#ffffff' : isDark ? '#94a3b8' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '13px',
                  flexShrink: 0,
                }}
              >
                {letter}
              </div>
              <div style={{ color: isDark ? '#cbd5e1' : '#334155', fontSize: '14px', lineHeight: 1.5 }}>{opt.Option}</div>
            </button>
          );
        })}
      </div>

      {hasSelected && (
        <div
          style={{
            background: isDark ? '#1e293b' : '#f8fafc',
            border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
            borderRadius: '8px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              background: isDark ? '#0f172a' : '#f1f5f9',
              padding: '10px 14px',
              borderBottom: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
              fontSize: '12px',
              fontWeight: 700,
              color: isDark ? '#818cf8' : '#4f46e5',
              textTransform: 'uppercase',
            }}
          >
            Correction &amp; Remarques
          </div>
          <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: isDark ? '#94a3b8' : '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>Réponse Attendue</div>
              <div
                style={{
                  padding: '10px 12px',
                  background: isDark ? 'rgba(34,197,94,0.12)' : '#f0fdf4',
                  borderLeft: '4px solid #22c55e',
                  color: isDark ? '#e2e8f0' : '#1e293b',
                  fontSize: '14px',
                  borderRadius: '4px',
                }}
              >
                {group.correctAnswer}
              </div>
            </div>
            {group.remarques && (
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: isDark ? '#94a3b8' : '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>Explications</div>
                <div style={{ color: isDark ? '#cbd5e1' : '#475569', fontSize: '14px', lineHeight: 1.6 }}>{group.remarques}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const CiaQcmAccordionRenderer: React.FC<{ data: unknown[]; isDark?: boolean }> = ({ data, isDark = false }) => {
  const questions = useMemo(() => extractQuestionsFromData(data), [data]);
  const [openIndices, setOpenIndices] = useState<Record<number, boolean>>({ 0: true });

  if (questions.length === 0) {
    return <div className='p-4 text-red-600 dark:text-red-400 text-sm'>Aucune question QCM valide n&apos;a pu être extraite.</div>;
  }

  const toggle = (idx: number) => setOpenIndices((prev) => ({ ...prev, [idx]: !prev[idx] }));

  return (
    <div style={{ margin: '12px 0', borderRadius: '8px', border: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`, overflow: 'hidden' }}>
      <div>
        <button
          type='button'
          onClick={() => toggle(0)}
          style={{
            background: openIndices[0] ? 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)' : isDark ? '#1e293b' : '#f1f5f9',
            color: openIndices[0] ? '#ffffff' : isDark ? '#e2e8f0' : '#1e3a8a',
            padding: '14px 20px',
            width: '100%',
            textAlign: 'left',
            border: 'none',
            fontSize: '15px',
            fontWeight: 600,
            display: 'flex',
            justifyContent: 'space-between',
            cursor: 'pointer',
          }}
        >
          <span>📋 Introduction QCM ({questions.length} questions)</span>
          <span>{openIndices[0] ? '−' : '+'}</span>
        </button>
        {openIndices[0] && (
          <div style={{ background: 'linear-gradient(135deg, rgba(234,88,12,0.92) 0%, rgba(194,65,12,0.92) 100%)', color: '#fff', padding: '32px', textAlign: 'center' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', opacity: 0.9 }}>CIA — Formation Audit Interne</div>
            <div style={{ fontSize: '22px', fontWeight: 700, marginTop: '8px' }}>QCM d&apos;Évaluation</div>
          </div>
        )}
      </div>

      {questions.map((group, idx) => {
        const panelIdx = idx + 1;
        const isOpen = Boolean(openIndices[panelIdx]);
        const title = group.questionText.length > 90 ? `${group.questionText.slice(0, 90)}...` : group.questionText;
        return (
          <div key={idx}>
            <button
              type='button'
              onClick={() => toggle(panelIdx)}
              style={{
                background: isOpen ? 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)' : isDark ? '#1e293b' : '#f1f5f9',
                color: isOpen ? '#ffffff' : isDark ? '#e2e8f0' : '#1e3a8a',
                padding: '14px 20px',
                width: '100%',
                textAlign: 'left',
                border: 'none',
                borderTop: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
                fontSize: '14px',
                fontWeight: 600,
                display: 'flex',
                justifyContent: 'space-between',
                cursor: 'pointer',
              }}
            >
              <span>
                ❓ Q{idx + 1} : {title}
              </span>
              <span>{isOpen ? '−' : '+'}</span>
            </button>
            {isOpen && (
              <div style={{ background: isDark ? '#0f172a' : '#ffffff', borderTop: `1px solid ${isDark ? '#334155' : '#e2e8f0'}` }}>
                <QuestionSection group={group} index={idx} isDark={isDark} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default CiaQcmAccordionRenderer;
