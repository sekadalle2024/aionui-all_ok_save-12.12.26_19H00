import React from 'react';
import { computeReportSummary } from '../treeOps';
import type { CoverConfig, ReportNode, ReportTree } from '../types';

export interface ReportLivePreviewProps {
  tree: ReportTree;
  cover: CoverConfig;
  numbering: Map<string, string>;
  selectedId: string | null;
  footerLabel: string;
  onSelectNode: (id: string) => void;
}

export const ReportLivePreview: React.FC<ReportLivePreviewProps> = ({
  tree,
  cover,
  numbering,
  selectedId,
  footerLabel,
  onSelectNode,
}) => {
  const summary = computeReportSummary(tree, numbering);

  const renderPreviewNode = (node: ReportNode, depth: number): React.ReactNode => {
    const hl = selectedId === node.id ? 'outline outline-2 outline-[#7b1e3a] outline-offset-1 rounded-sm' : '';

    if (node.type === 'comment') {
      return (
        <p
          key={node.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelectNode(node.id);
          }}
          className={`mb-1.5 text-[9px] leading-[1.4] cursor-pointer ${
            node.text ? 'text-[#3a2a30]' : 'text-[#999999] italic'
          } ${hl}`}
        >
          <strong className='font-bold text-[#241a1e]'>{node.title}</strong>
          {node.text ? ` — ${node.text}` : ' (commentaire à saisir)'}
        </p>
      );
    }

    if (node.type === 'component') {
      return (
        <div
          key={node.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelectNode(node.id);
          }}
          className={`flex items-center gap-2 border border-[#d9bfc8] bg-[#f2e6ea] rounded px-2 py-1.5 mb-1.5 text-[9px] cursor-pointer ${hl}`}
        >
          <span className='inline-flex items-end gap-[2px] h-[20px] shrink-0' aria-hidden='true'>
            <i className='block w-[4px] bg-[#7b1e3a] rounded-[1px] h-[45%]' />
            <i className='block w-[4px] bg-[#7b1e3a] rounded-[1px] h-[90%]' />
            <i className='block w-[4px] bg-[#7b1e3a] rounded-[1px] h-[65%]' />
            <i className='block w-[4px] bg-[#7b1e3a] rounded-[1px] h-[100%]' />
          </span>
          <div className='min-w-0'>
            <strong className='text-[#7b1e3a] mr-1'>{node.ref || 'Graphique'}</strong>
            <span className='text-[#241a1e]'>{node.title}</span>
          </div>
        </div>
      );
    }

    if (node.type === 'group') {
      return (
        <div
          key={node.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelectNode(node.id);
          }}
          className={`border-[1.5px] border-dashed border-[#b26a00] rounded-md px-2 py-1.5 mb-1.5 cursor-pointer ${hl}`}
        >
          <div className='text-[8px] font-bold text-[#b26a00] mb-1'>Groupe · {node.title}</div>
          <div className='grid grid-cols-2 gap-1.5'>
            {node.children.length > 0 ? (
              node.children.map((child) => renderPreviewNode(child, depth))
            ) : (
              <p className='text-[8.5px] text-[#999999] italic col-span-full'>Groupe vide</p>
            )}
          </div>
        </div>
      );
    }

    const num = numbering.get(node.id) || '';
    const headingClass =
      depth <= 1
        ? 'text-[14px] font-bold text-[#7b1e3a] border-b-[1.5px] border-[#7b1e3a] pb-0.5 mb-2'
        : depth === 2
          ? 'text-[11px] font-bold text-[#7b1e3a] mt-2 mb-1'
          : 'text-[10px] font-bold text-[#7b1e3a] mt-1.5 mb-0.5';

    return (
      <div key={node.id}>
        <div
          onClick={(e) => {
            e.stopPropagation();
            onSelectNode(node.id);
          }}
          className={`cursor-pointer ${headingClass} ${hl}`}
        >
          {num} {node.title}
        </div>
        {node.children.map((child) => renderPreviewNode(child, depth + 1))}
      </div>
    );
  };

  const pages: Array<{ key: string; content: React.ReactNode }> = [];

  // 1. Cover page
  const activeCoverBlocks = cover.blocks.filter((b) => b.on);
  pages.push({
    key: 'cover',
    content: (
      <div className='text-center flex flex-col justify-center min-h-full'>
        {activeCoverBlocks.length === 0 ? (
          <p className='text-[9px] text-[#999999] italic'>Aucun bloc de couverture activé</p>
        ) : (
          activeCoverBlocks.map((b) => {
            if (b.k === 'conf') {
              return (
                <div key={b.k} className='text-[#c00000] tracking-[0.2em] font-bold text-[7px] uppercase my-2'>
                  {cover.conf}
                </div>
              );
            }
            if (b.k === 'entite') {
              return (
                <div key={b.k} className='font-bold text-[9px] text-[#241a1e] mb-3'>
                  {cover.entite}
                </div>
              );
            }
            if (b.k === 'titre') {
              return (
                <div
                  key={b.k}
                  className='text-left text-[18px] leading-[1.15] font-bold text-[#7b1e3a] border-b-[1.5px] border-[#7b1e3a] pb-1.5 mb-3'
                >
                  {cover.titre}
                </div>
              );
            }
            if (b.k === 'sous') {
              return (
                <div key={b.k} className='font-bold text-[10px] text-[#241a1e] mb-1'>
                  {cover.sous}
                </div>
              );
            }
            if (b.k === 'ligne') {
              return (
                <div key={b.k} className='italic text-[8.5px] text-[#666666] mb-3'>
                  {cover.ligne}
                </div>
              );
            }
            return (
              <table key={b.k} className='mx-auto border-collapse w-[82%] text-[8px] text-left text-[#241a1e]'>
                <tbody>
                  {cover.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className='border border-[#c98fa0] bg-[#f2e6ea] font-bold px-1.5 py-0.5 w-[32%]'>
                        {row[0]}
                      </td>
                      <td className='border border-[#c98fa0] px-1.5 py-0.5'>{row[1]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          })
        )}
      </div>
    ),
  });

  // 2. Optional Fiche d'identité & synthèse exécutive
  if (cover.opts.fiche) {
    pages.push({
      key: 'fiche',
      content: (
        <div>
          <div className='text-[14px] font-bold text-[#7b1e3a] border-b-[1.5px] border-[#7b1e3a] pb-0.5 mb-2.5'>
            Fiche d’identité et synthèse exécutive
          </div>
          <div className='flex items-center gap-2 border border-[#d9bfc8] bg-[#f2e6ea] rounded px-2.5 py-2 text-[9px]'>
            <span className='inline-flex items-end gap-[2px] h-[20px] shrink-0' aria-hidden='true'>
              <i className='block w-[4px] bg-[#7b1e3a] rounded-[1px] h-[100%]' />
              <i className='block w-[4px] bg-[#7b1e3a] rounded-[1px] h-[60%]' />
            </span>
            <div>
              <strong className='text-[#7b1e3a]'>Verdict global</strong> et tuiles de chiffres clés (générés)
            </div>
          </div>
        </div>
      ),
    });
  }

  // 3. Optional Sommaire
  if (cover.opts.sommaire) {
    pages.push({
      key: 'sommaire',
      content: (
        <div>
          <div className='text-[14px] font-bold text-[#7b1e3a] border-b-[1.5px] border-[#7b1e3a] pb-0.5 mb-2'>
            Sommaire
          </div>
          <div className='space-y-1 text-[9px]'>
            {summary.length === 0 ? (
              <p className='text-[#999999] italic'>Aucun chapitre dans le sommaire</p>
            ) : (
              summary.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onSelectNode(item.id)}
                  style={{ marginLeft: `${item.depth * 12}px` }}
                  className='flex items-baseline gap-1.5 cursor-pointer hover:underline'
                >
                  <strong className='text-[#7b1e3a] tabular-nums'>{item.numero}</strong>
                  <span className='text-[#241a1e]'>{item.title}</span>
                </div>
              ))
            )}
          </div>
        </div>
      ),
    });
  }

  // 4. Chapters + loose root nodes
  let loose: ReportNode[] = [];
  let looseIndex = 0;
  tree.forEach((node) => {
    if (node.type === 'chapter') {
      if (loose.length > 0) {
        const snapshot = [...loose];
        loose = [];
        looseIndex += 1;
        pages.push({
          key: `loose_${looseIndex}`,
          content: <div>{snapshot.map((x) => renderPreviewNode(x, 1))}</div>,
        });
      }
      pages.push({
        key: `ch_${node.id}`,
        content: <div>{renderPreviewNode(node, 1)}</div>,
      });
    } else {
      loose.push(node);
    }
  });

  if (loose.length > 0) {
    looseIndex += 1;
    pages.push({
      key: `loose_end_${looseIndex}`,
      content: <div>{loose.map((x) => renderPreviewNode(x, 1))}</div>,
    });
  }

  return (
    <div className='flex flex-col flex-1 min-h-0 overflow-hidden'>
      <div className='px-3 py-2 border-b border-[var(--cp-border-subtle)] text-[11.5px] text-[var(--cp-text-muted)] shrink-0'>
        <span className='inline-block w-2 h-2 rounded-full bg-[#2e7d32] dark:bg-[#5fbf65] mr-1.5 animate-pulse motion-reduce:animate-none' />
        Brouillon synchronisé en temps réel ·{' '}
        <strong className='text-[var(--cp-text-primary)] tabular-nums'>
          {pages.length} page{pages.length > 1 ? 's' : ''}
        </strong>{' '}
        · cliquez un bloc pour le retrouver dans l’arbre
      </div>

      <div className='flex-1 overflow-y-auto p-3 bg-[var(--cp-canvas-bg)] space-y-3'>
        {pages.map((page, idx) => (
          <div
            key={page.key}
            className='bg-white text-[#241a1e] border border-[var(--cp-border-subtle)] rounded aspect-[297/210] px-[7%] pt-[6%] pb-[7%] relative shadow-md'
          >
            {page.content}
            <span className='absolute left-2.5 bottom-1.5 text-[7px] text-[#999999]'>{footerLabel}</span>
            <span className='absolute right-2.5 bottom-1.5 text-[7px] text-[#999999] tabular-nums'>
              Page {idx + 1}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ReportLivePreview;
