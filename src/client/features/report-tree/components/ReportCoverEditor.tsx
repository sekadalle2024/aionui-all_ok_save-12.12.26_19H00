import React from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import type { CoverBlockKey, CoverConfig } from '../types';

export interface ReportCoverEditorProps {
  cover: CoverConfig;
  onChange: (updater: (prev: CoverConfig) => CoverConfig) => void;
  onResetDefault: () => void;
}

const BLOCK_LABELS: Record<CoverBlockKey, string> = {
  conf: 'Mention de confidentialité',
  entite: 'Entité émettrice',
  titre: 'Titre du rapport',
  sous: 'Sous-titre',
  ligne: 'Ligne descriptive',
  table: 'Tableau d’identité',
};

export const ReportCoverEditor: React.FC<ReportCoverEditorProps> = ({ cover, onChange, onResetDefault }) => {
  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= cover.blocks.length) return;
    onChange((prev) => {
      const next = [...prev.blocks];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, blocks: next };
    });
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= cover.rows.length) return;
    onChange((prev) => {
      const nextRows = [...prev.rows];
      [nextRows[index], nextRows[target]] = [nextRows[target], nextRows[index]];
      return { ...prev, rows: nextRows };
    });
  };

  return (
    <div className='flex-1 overflow-y-auto p-3 space-y-2.5'>
      <p className='text-[11.5px] text-[var(--cp-text-muted)] leading-snug'>
        Structure de la page de couverture : activez, réordonnez et renseignez chaque bloc. L’aperçu se met à jour en direct.
      </p>

      {cover.blocks.map((block, index) => (
        <div
          key={block.k}
          className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-2.5 space-y-2'
        >
          <div className='flex items-center gap-1.5'>
            <label className='flex items-center gap-2 flex-1 min-w-0 cursor-pointer'>
              <input
                type='checkbox'
                checked={block.on}
                onChange={(e) => {
                  const checked = e.target.checked;
                  onChange((prev) => ({
                    ...prev,
                    blocks: prev.blocks.map((b, i) => (i === index ? { ...b, on: checked } : b)),
                  }));
                }}
                className='rounded cursor-pointer'
              />
              <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
                {BLOCK_LABELS[block.k]}
              </span>
            </label>

            <button
              type='button'
              disabled={index === 0}
              onClick={() => moveBlock(index, -1)}
              aria-label={`Monter : ${BLOCK_LABELS[block.k]}`}
              className='w-6 h-6 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] disabled:opacity-30 flex items-center justify-center cursor-pointer'
            >
              <ArrowUp className='w-3 h-3' />
            </button>
            <button
              type='button'
              disabled={index === cover.blocks.length - 1}
              onClick={() => moveBlock(index, 1)}
              aria-label={`Descendre : ${BLOCK_LABELS[block.k]}`}
              className='w-6 h-6 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] disabled:opacity-30 flex items-center justify-center cursor-pointer'
            >
              <ArrowDown className='w-3 h-3' />
            </button>
          </div>

          {block.k === 'table' ? (
            <div className='space-y-1.5'>
              {cover.rows.map((row, rowIdx) => (
                <div key={rowIdx} className='flex items-center gap-1'>
                  <input
                    type='text'
                    value={row[0]}
                    aria-label={`Rubrique ${rowIdx + 1}`}
                    onChange={(e) => {
                      const val = e.target.value;
                      onChange((prev) => ({
                        ...prev,
                        rows: prev.rows.map((r, j) => (j === rowIdx ? [val, r[1]] : r)),
                      }));
                    }}
                    className='w-[40%] min-w-0 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-1 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                  />
                  <input
                    type='text'
                    value={row[1]}
                    aria-label={`Valeur ${rowIdx + 1}`}
                    onChange={(e) => {
                      const val = e.target.value;
                      onChange((prev) => ({
                        ...prev,
                        rows: prev.rows.map((r, j) => (j === rowIdx ? [r[0], val] : r)),
                      }));
                    }}
                    className='flex-1 min-w-0 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-1 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                  />
                  <button
                    type='button'
                    disabled={rowIdx === 0}
                    onClick={() => moveRow(rowIdx, -1)}
                    aria-label='Monter la ligne'
                    className='w-6 h-6 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] disabled:opacity-30 flex items-center justify-center cursor-pointer shrink-0'
                  >
                    <ArrowUp className='w-3 h-3' />
                  </button>
                  <button
                    type='button'
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        rows: prev.rows.filter((_, j) => j !== rowIdx),
                      }))
                    }
                    aria-label='Supprimer la ligne'
                    className='w-6 h-6 rounded hover:bg-red-500/15 text-[var(--cp-text-muted)] hover:text-red-500 flex items-center justify-center cursor-pointer shrink-0'
                  >
                    <X className='w-3 h-3' />
                  </button>
                </div>
              ))}

              <button
                type='button'
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    rows: [...prev.rows, ['Rubrique', 'Valeur']],
                  }))
                }
                className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer'
              >
                <Plus className='w-3 h-3' />
                <span>Ligne</span>
              </button>
            </div>
          ) : (
            <input
              type='text'
              aria-label={BLOCK_LABELS[block.k]}
              value={cover[block.k]}
              onChange={(e) => {
                const val = e.target.value;
                const key = block.k as Exclude<CoverBlockKey, 'table'>;
                onChange((prev) => ({ ...prev, [key]: val }));
              }}
              className='w-full rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
            />
          )}
        </div>
      ))}

      <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-2.5 space-y-1.5'>
        <div className='text-xs font-semibold text-[var(--cp-text-primary)]'>Pages après la couverture</div>
        <label className='flex items-center gap-2 text-xs text-[var(--cp-text-secondary)] cursor-pointer'>
          <input
            type='checkbox'
            checked={cover.opts.fiche}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, opts: { ...prev.opts, fiche: e.target.checked } }))
            }
            className='rounded cursor-pointer'
          />
          <span>Fiche d’identité et synthèse exécutive</span>
        </label>
        <label className='flex items-center gap-2 text-xs text-[var(--cp-text-secondary)] cursor-pointer'>
          <input
            type='checkbox'
            checked={cover.opts.sommaire}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, opts: { ...prev.opts, sommaire: e.target.checked } }))
            }
            className='rounded cursor-pointer'
          />
          <span>Sommaire</span>
        </label>
      </div>

      <button
        type='button'
        onClick={onResetDefault}
        className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer'
      >
        Couverture par défaut
      </button>
    </div>
  );
};

export default ReportCoverEditor;
