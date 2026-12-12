import type { CoverBlockKey, CoverConfig, LibraryItem, NodeType, ReportNode, ReportTree } from './types';

export interface FoundNode {
  node: ReportNode;
  list: ReportTree;
  index: number;
  parent: ReportNode | null;
}

export interface SummaryChip {
  label: string;
  isGroup?: boolean;
}

export interface SummaryEntry {
  id: string;
  numero: string;
  title: string;
  depth: number;
  chips: SummaryChip[];
}

export interface ReportStats {
  chapters: number;
  groups: number;
  components: number;
  comments: number;
}

let uidCounter = 0;

export function nextReportNodeId(): string {
  uidCounter += 1;
  const rand = Math.random().toString(36).slice(2, 6);
  return `rn_${Date.now().toString(36)}_${uidCounter}_${rand}`;
}

export function makeReportNode(
  type: NodeType,
  title: string,
  extra: Partial<Omit<ReportNode, 'id' | 'type' | 'title'>> = {}
): ReportNode {
  return {
    id: nextReportNodeId(),
    type,
    title,
    open: extra.open ?? true,
    children: extra.children ? extra.children : [],
    ...(extra.ref ? { ref: extra.ref } : {}),
    ...(extra.text !== undefined ? { text: extra.text } : {}),
    ...(extra.options ? { options: extra.options } : {}),
  };
}

export function createFromLibrary(item: LibraryItem): ReportNode {
  return makeReportNode(item.kind, item.title, {
    ref: item.ref,
    text: item.kind === 'comment' ? item.text || '' : undefined,
  });
}

export function cloneReportTree(tree: ReportTree): ReportTree {
  return tree.map((node) => ({
    ...node,
    children: cloneReportTree(node.children || []),
    options: node.options ? { ...node.options } : undefined,
  }));
}

export function accepts(parent: ReportNode | null, childType: NodeType): boolean {
  if (!parent) return true;
  if (parent.type === 'chapter') return true;
  if (parent.type === 'group') return childType === 'component' || childType === 'comment';
  return false;
}

export function findNode(tree: ReportTree, id: string, parent: ReportNode | null = null): FoundNode | null {
  for (let i = 0; i < tree.length; i += 1) {
    const node = tree[i];
    if (node.id === id) {
      return { node, list: tree, index: i, parent };
    }
    if (node.children && node.children.length > 0) {
      const nested = findNode(node.children, id, node);
      if (nested) return nested;
    }
  }
  return null;
}

export function isDescendant(ancestor: ReportNode, targetId: string): boolean {
  if (!ancestor.children || ancestor.children.length === 0) return false;
  for (const child of ancestor.children) {
    if (child.id === targetId) return true;
    if (isDescendant(child, targetId)) return true;
  }
  return false;
}

export function allNodes(tree: ReportTree): ReportNode[] {
  const result: ReportNode[] = [];
  const walk = (list: ReportTree) => {
    for (const node of list) {
      result.push(node);
      if (node.children && node.children.length > 0) {
        walk(node.children);
      }
    }
  };
  walk(tree);
  return result;
}

function mapTree(tree: ReportTree, fn: (node: ReportNode) => ReportNode): ReportTree {
  return tree.map((node) => {
    const nextChildren = node.children && node.children.length > 0 ? mapTree(node.children, fn) : [];
    const updated = fn({ ...node, children: nextChildren });
    return updated;
  });
}

export function insertAt(
  tree: ReportTree,
  node: ReportNode,
  targetId: string | null,
  pos: 'before' | 'after' | 'inside'
): ReportTree {
  if (!targetId) {
    return [...tree, node];
  }

  const target = findNode(tree, targetId);
  if (!target) return tree;

  if (pos === 'inside') {
    if (!accepts(target.node, node.type)) return tree;
    return mapTree(tree, (curr) =>
      curr.id === targetId
        ? {
            ...curr,
            open: true,
            children: [...curr.children, node],
          }
        : curr
    );
  }

  if (!accepts(target.parent, node.type)) return tree;

  const insertInList = (list: ReportTree): ReportTree => {
    const idx = list.findIndex((item) => item.id === targetId);
    if (idx !== -1) {
      const next = [...list];
      next.splice(idx + (pos === 'after' ? 1 : 0), 0, node);
      return next;
    }
    return list.map((item) =>
      item.children && item.children.length > 0 ? { ...item, children: insertInList(item.children) } : item
    );
  };

  return insertInList(tree);
}

export function removeNode(tree: ReportTree, id: string): ReportTree {
  const filterList = (list: ReportTree): ReportTree => {
    const out: ReportTree = [];
    for (const item of list) {
      if (item.id === id) continue;
      out.push({
        ...item,
        children: item.children && item.children.length > 0 ? filterList(item.children) : [],
      });
    }
    return out;
  };
  return filterList(tree);
}

export function moveNode(
  tree: ReportTree,
  id: string,
  targetId: string | null,
  pos: 'before' | 'after' | 'inside'
): ReportTree {
  const source = findNode(tree, id);
  if (!source) return tree;
  if (id === targetId) return tree;
  if (targetId && isDescendant(source.node, targetId)) return tree;

  if (!targetId) {
    const withoutSource = removeNode(tree, id);
    return [...withoutSource, source.node];
  }

  const target = findNode(tree, targetId);
  if (!target) return tree;

  const allowed = pos === 'inside' ? accepts(target.node, source.node.type) : accepts(target.parent, source.node.type);
  if (!allowed) return tree;

  const withoutSource = removeNode(tree, id);
  return insertAt(withoutSource, source.node, targetId, pos);
}

export function updateNode(
  tree: ReportTree,
  id: string,
  patch: Partial<Omit<ReportNode, 'id' | 'type'>>
): ReportTree {
  return mapTree(tree, (curr) => (curr.id === id ? { ...curr, ...patch } : curr));
}

export function moveUp(tree: ReportTree, id: string): ReportTree {
  const swapInList = (list: ReportTree): { changed: boolean; list: ReportTree } => {
    const idx = list.findIndex((item) => item.id === id);
    if (idx > 0) {
      const next = [...list];
      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      return { changed: true, list: next };
    }
    if (idx === 0) return { changed: false, list };

    let changed = false;
    const nextList = list.map((item) => {
      if (changed || !item.children || item.children.length === 0) return item;
      const res = swapInList(item.children);
      if (res.changed) {
        changed = true;
        return { ...item, children: res.list };
      }
      return item;
    });
    return { changed, list: changed ? nextList : list };
  };

  return swapInList(tree).list;
}

export function moveDown(tree: ReportTree, id: string): ReportTree {
  const swapInList = (list: ReportTree): { changed: boolean; list: ReportTree } => {
    const idx = list.findIndex((item) => item.id === id);
    if (idx !== -1 && idx < list.length - 1) {
      const next = [...list];
      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
      return { changed: true, list: next };
    }
    if (idx !== -1) return { changed: false, list };

    let changed = false;
    const nextList = list.map((item) => {
      if (changed || !item.children || item.children.length === 0) return item;
      const res = swapInList(item.children);
      if (res.changed) {
        changed = true;
        return { ...item, children: res.list };
      }
      return item;
    });
    return { changed, list: changed ? nextList : list };
  };

  return swapInList(tree).list;
}

export function indent(tree: ReportTree, id: string): ReportTree {
  const found = findNode(tree, id);
  if (!found || found.index <= 0) return tree;
  const prevSibling = found.list[found.index - 1];
  if (!prevSibling) return tree;
  if (prevSibling.type !== 'chapter' && prevSibling.type !== 'group') return tree;
  if (!accepts(prevSibling, found.node.type)) return tree;

  return moveNode(tree, id, prevSibling.id, 'inside');
}

export function outdent(tree: ReportTree, id: string): ReportTree {
  const found = findNode(tree, id);
  if (!found || !found.parent) return tree;
  const parentFound = findNode(tree, found.parent.id);
  if (!parentFound) return tree;
  if (!accepts(parentFound.parent, found.node.type)) return tree;

  return moveNode(tree, id, parentFound.node.id, 'after');
}

export function setAllOpen(tree: ReportTree, open: boolean): ReportTree {
  return mapTree(tree, (curr) =>
    curr.type === 'chapter' || curr.type === 'group' ? { ...curr, open } : curr
  );
}

export function resolveContextualTargetId(
  tree: ReportTree,
  selectedId: string | null,
  childType: NodeType
): string | null {
  if (!selectedId) return null;
  const selFound = findNode(tree, selectedId);
  if (!selFound) return null;

  let candidateParent: ReportNode | null =
    selFound.node.type === 'chapter' || selFound.node.type === 'group' ? selFound.node : selFound.parent;

  while (candidateParent) {
    if (accepts(candidateParent, childType)) {
      return candidateParent.id;
    }
    const parentInfo = findNode(tree, candidateParent.id);
    candidateParent = parentInfo?.parent ?? null;
  }
  return null;
}

export function computeNumbering(tree: ReportTree): Map<string, string> {
  const map = new Map<string, string>();
  const walk = (list: ReportTree, prefix: string) => {
    let chapterCounter = 0;
    for (const node of list) {
      if (node.type === 'chapter') {
        chapterCounter += 1;
        const numero = prefix ? `${prefix}.${chapterCounter}` : String(chapterCounter);
        map.set(node.id, numero);
        if (node.children && node.children.length > 0) {
          walk(node.children, numero);
        }
      } else if (node.children && node.children.length > 0) {
        walk(node.children, prefix);
      }
    }
  };
  walk(tree, '');
  return map;
}

export function countReportStats(tree: ReportTree): ReportStats {
  const nodes = allNodes(tree);
  return {
    chapters: nodes.filter((n) => n.type === 'chapter').length,
    groups: nodes.filter((n) => n.type === 'group').length,
    components: nodes.filter((n) => n.type === 'component').length,
    comments: nodes.filter((n) => n.type === 'comment').length,
  };
}

export function computeReportSummary(tree: ReportTree, numbering: Map<string, string>): SummaryEntry[] {
  const entries: SummaryEntry[] = [];
  const walk = (list: ReportTree, depth: number) => {
    for (const node of list) {
      if (node.type !== 'chapter') continue;
      const numero = numbering.get(node.id) || '';
      const nonChapterKids = (node.children || []).filter((c) => c.type !== 'chapter');
      const chips: SummaryChip[] = nonChapterKids.map((child) =>
        child.type === 'group'
          ? { label: `${child.title || 'Groupe'} · ${child.children.length}`, isGroup: true }
          : { label: child.ref || 'Texte', isGroup: false }
      );
      entries.push({
        id: node.id,
        numero,
        title: node.title,
        depth,
        chips,
      });
      if (node.children && node.children.length > 0) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(tree, 0);
  return entries;
}

export interface ExportJsonNode {
  type: NodeType;
  title: string;
  numero?: string;
  ref?: string;
  texte?: string;
  options?: ReportNode['options'];
  enfants?: ExportJsonNode[];
}

export interface ExportReportJson {
  version: 1;
  rapport: string;
  couverture: {
    blocs: Array<{
      id: CoverBlockKey;
      actif: boolean;
      valeur?: string;
      lignes?: Array<{ rubrique: string; valeur: string }>;
    }>;
    pages_suivantes: {
      fiche_identite: boolean;
      sommaire: boolean;
    };
  };
  sommaire: ExportJsonNode[];
}

export function toExportJson(tree: ReportTree, cover: CoverConfig): ExportReportJson {
  const numbering = computeNumbering(tree);

  const clean = (list: ReportTree): ExportJsonNode[] =>
    list.map((node) => {
      const numero = node.type === 'chapter' ? numbering.get(node.id) : undefined;
      const enfants = node.children && node.children.length > 0 ? clean(node.children) : undefined;
      const out: ExportJsonNode = {
        type: node.type,
        title: node.title,
      };
      if (numero) out.numero = numero;
      if (node.ref) out.ref = node.ref;
      if (node.type === 'comment') out.texte = node.text || '';
      if (node.options && (node.options.style || node.options.longueur || node.options.instruction)) {
        out.options = node.options;
      }
      if (enfants && enfants.length > 0) out.enfants = enfants;
      return out;
    });

  return {
    version: 1,
    rapport: cover.titre,
    couverture: {
      blocs: cover.blocks.map((block) =>
        block.k === 'table'
          ? {
              id: block.k,
              actif: block.on,
              lignes: cover.rows.map((r) => ({ rubrique: r[0], valeur: r[1] })),
            }
          : {
              id: block.k,
              actif: block.on,
              valeur: cover[block.k],
            }
      ),
      pages_suivantes: {
        fiche_identite: cover.opts.fiche,
        sommaire: cover.opts.sommaire,
      },
    },
    sommaire: clean(tree),
  };
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function toWordHtmlDocument(tree: ReportTree, cover: CoverConfig, footerLabel = 'E-audit Rapport'): string {
  const numbering = computeNumbering(tree);
  const summary = computeReportSummary(tree, numbering);

  const renderNode = (node: ReportNode, depth: number): string => {
    if (node.type === 'chapter') {
      const tag = depth <= 1 ? 'h1' : depth === 2 ? 'h2' : 'h3';
      const num = numbering.get(node.id) || '';
      return `<${tag} style="color:#7b1e3a;border-bottom:${depth === 1 ? '1.5pt solid #7b1e3a' : 'none'};padding-bottom:3pt;margin-top:14pt;">${escapeHtml(num)} ${escapeHtml(node.title)}</${tag}>${(node.children || []).map((c) => renderNode(c, depth + 1)).join('')}`;
    }
    if (node.type === 'group') {
      return `<div style="border:1pt dashed #b26a00;padding:8pt;margin:8pt 0;border-radius:4pt;"><div style="font-weight:bold;color:#b26a00;margin-bottom:4pt;">Groupe · ${escapeHtml(node.title)}</div>${(node.children || []).map((c) => renderNode(c, depth)).join('')}</div>`;
    }
    if (node.type === 'component') {
      return `<div style="border:1pt solid #d9bfc8;background:#f9f4f6;padding:6pt 9pt;margin:5pt 0;border-radius:4pt;"><strong style="color:#7b1e3a;">${escapeHtml(node.ref || 'Graphique')}</strong> — ${escapeHtml(node.title)}</div>`;
    }
    return `<p style="margin:6pt 0;line-height:1.45;"><strong>${escapeHtml(node.title)}</strong>${node.text ? ` — ${escapeHtml(node.text)}` : ' <em>(commentaire à saisir)</em>'}</p>`;
  };

  const coverBlocksHtml = cover.blocks
    .filter((b) => b.on)
    .map((b) => {
      if (b.k === 'conf') return `<p style="color:#c00000;font-weight:bold;letter-spacing:2px;font-size:9pt;text-transform:uppercase;text-align:center;">${escapeHtml(cover.conf)}</p>`;
      if (b.k === 'entite') return `<p style="font-weight:bold;font-size:11pt;text-align:center;">${escapeHtml(cover.entite)}</p>`;
      if (b.k === 'titre') return `<h1 style="color:#7b1e3a;border-bottom:2pt solid #7b1e3a;padding-bottom:6pt;font-size:20pt;">${escapeHtml(cover.titre)}</h1>`;
      if (b.k === 'sous') return `<p style="font-weight:bold;font-size:12pt;">${escapeHtml(cover.sous)}</p>`;
      if (b.k === 'ligne') return `<p style="font-style:italic;color:#555555;">${escapeHtml(cover.ligne)}</p>`;
      return `<table style="width:100%;border-collapse:collapse;margin-top:12pt;font-size:9.5pt;">${cover.rows
        .map(
          (r) =>
            `<tr><td style="border:1pt solid #c98fa0;background:#f2e6ea;font-weight:bold;padding:4pt 8pt;width:32%;">${escapeHtml(r[0])}</td><td style="border:1pt solid #c98fa0;padding:4pt 8pt;">${escapeHtml(r[1])}</td></tr>`
        )
        .join('')}</table>`;
    })
    .join('');

  const summaryHtml = cover.opts.sommaire
    ? `<div style="page-break-before:always;"><h1 style="color:#7b1e3a;border-bottom:1.5pt solid #7b1e3a;">Sommaire</h1>${summary
        .map(
          (item) =>
            `<p style="margin-left:${item.depth * 14}pt;"><strong style="color:#7b1e3a;">${escapeHtml(item.numero)}</strong> ${escapeHtml(item.title)}</p>`
        )
        .join('')}</div>`
    : '';

  const chaptersHtml = tree.map((node) => `<div style="page-break-before:always;">${renderNode(node, 1)}</div>`).join('');

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(cover.titre)}</title></head><body style="font-family:Calibri,'Segoe UI',sans-serif;color:#241a1e;margin:24pt;">${coverBlocksHtml}${summaryHtml}${chaptersHtml}<p style="margin-top:24pt;font-size:8pt;color:#777777;">${escapeHtml(footerLabel)}</p></body></html>`;
}
