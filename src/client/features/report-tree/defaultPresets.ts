import { createFromLibrary, makeReportNode } from './treeOps';
import type { CoverConfig, LibraryItem, ManualPipelineGroup, ReportModelerPreset, ReportTree } from './types';

export const DASHBOARD_LIBRARY: LibraryItem[] = [
  { ref: 'PLN-01', kind: 'component', title: 'Bandeau KPI de pilotage du plan annuel', tag: 'Indicateurs clés · vue exécutive' },
  { ref: 'PLN-02', kind: 'component', title: 'Répartition par statut planning', tag: 'Répartition statistique' },
  { ref: 'PLN-03', kind: 'component', title: 'Matrice criticité × statut planning', tag: 'Croisement des risques' },
  { ref: 'PLN-04', kind: 'component', title: 'Budget vs heures pointées par mission', tag: 'Performance budgétaire' },
  { ref: 'PLN-05', kind: 'component', title: 'Charge & performance des auditeurs (08 h/j)', tag: 'Ressources humaines' },
  { ref: 'PLN-06', kind: 'component', title: 'Avancement par direction auditée', tag: 'Ventilation organisationnelle' },
  { ref: 'PLN-07', kind: 'component', title: 'Gantt planning et états d’avancement', tag: 'Frise temporelle' },
  {
    ref: 'COM-SYN',
    kind: 'comment',
    title: 'Synthèse exécutive',
    text: '12 missions planifiées couvrant 9 directions, dont 4 classées à risque Critique et 4 en retard calendaire.',
  },
  {
    ref: 'COM-POS',
    kind: 'comment',
    title: 'Signaux positifs',
    text: 'Avancement global pondéré robuste à 70 % sur l’ensemble des 12 missions.',
  },
  {
    ref: 'COM-VIG',
    kind: 'comment',
    title: 'Points de vigilance',
    text: 'Écart moyen de planning à +0,25 jour traduisant un glissement calendaire généralisé.',
  },
  {
    ref: 'COM-ALE',
    kind: 'comment',
    title: 'Alertes critiques',
    text: '4 missions en retard avéré, dont IND-26-05 (+4 j) et IND-26-03 (+3 j).',
  },
  {
    ref: 'COM-DEC',
    kind: 'comment',
    title: 'Décisions & actions',
    text: 'Mettre sous surveillance rapprochée la mission IND-26-05 pour résorber l’écart de 4 jours.',
  },
];

export function createDefaultDashboardTree(): ReportTree {
  const libByRef = (ref: string) => {
    const item = DASHBOARD_LIBRARY.find((l) => l.ref === ref);
    if (!item) return makeReportNode('comment', ref);
    return createFromLibrary(item);
  };

  const c1 = makeReportNode('chapter', 'Pilotage stratégique, risques et calendrier');
  const g1 = makeReportNode('group', 'Vue d’ensemble du portefeuille', {
    children: ['PLN-01', 'PLN-02', 'PLN-03'].map(libByRef),
  });
  c1.children = [
    libByRef('COM-SYN'),
    g1,
    libByRef('PLN-06'),
    libByRef('PLN-07'),
    libByRef('COM-POS'),
    libByRef('COM-ALE'),
  ];

  const c2 = makeReportNode('chapter', 'Consommation budgétaire et capacité des auditeurs');
  const g2 = makeReportNode('group', 'Budget et charge', {
    children: ['PLN-04', 'PLN-05'].map(libByRef),
  });
  c2.children = [g2, libByRef('COM-VIG'), libByRef('COM-DEC')];

  return [c1, c2];
}

export function createDefaultDashboardCover(): CoverConfig {
  return {
    blocks: ['conf', 'entite', 'titre', 'sous', 'ligne', 'table'].map((k) => ({
      k: k as CoverConfig['blocks'][number]['k'],
      on: true,
    })),
    conf: 'Strictement confidentiel – réservé à la Direction Générale',
    entite: 'Direction de l’Audit Interne',
    titre: 'Note Flash Direction Générale — Pilotage du Plan Annuel d’Audit 2026',
    sous: 'Analyse exécutive de la performance, des charges et des dérives calendaires',
    ligne: 'Tableau de bord de pilotage du plan d’audit — 12 missions, 9 directions auditées',
    rows: [
      ['Entité émettrice', 'Direction de l’Audit Interne'],
      ['Tableau de bord', 'plan-audit · Template Note Flash Direction Générale'],
      ['Périmètre', 'Plan Annuel d’Audit 2026 — 12 missions, 9 directions, 5 auditeurs'],
      ['Source', 'Rapport automatisé n8n — 7 composants'],
      ['Date du document', '11 décembre 2026'],
      ['Statut', 'NOTE FLASH POUR DÉCISION DE LA DIRECTION GÉNÉRALE'],
    ],
    opts: { fiche: true, sommaire: true },
  };
}

export const DASHBOARD_REPORT_PRESET: ReportModelerPreset = {
  id: 'dashboard',
  headerTitle: 'Modélisateur de rapport',
  headerSubtitle: 'Note Flash Direction Générale · Plan annuel d’audit 2026',
  footerLabel: 'Note Flash Direction Générale',
  storageKeyPrefix: 'reportTree:plan-audit:dashboard_v1',
  library: DASHBOARD_LIBRARY,
  createDefaultTree: createDefaultDashboardTree,
  createDefaultCover: createDefaultDashboardCover,
};

export const AUDIT_FRAP_LIBRARY: LibraryItem[] = [
  { ref: 'FRAP-01', kind: 'component', title: 'Tableau de synthèse des FRAP par criticité', tag: 'Constats · Critique / Majeur / Mineur' },
  { ref: 'FRAP-02', kind: 'component', title: 'Fiche FRAP détaillée (Fait, Cause, Conséquence, Recommandation)', tag: 'Norme 14.3 · Évaluation des constats' },
  { ref: 'FRAP-03', kind: 'component', title: 'Plan d’actions & engagement de la Direction', tag: 'Responsables · Échéances · Statut' },
  { ref: 'FRAP-04', kind: 'component', title: 'Cartographie des risques & contrôles clés testés', tag: 'Couverture des assertions' },
  { ref: 'PLN-01', kind: 'component', title: 'Bandeau KPI d’exécution de la mission d’audit', tag: 'Indicateurs clés · mission' },
  { ref: 'PLN-03', kind: 'component', title: 'Matrice criticité × statut des recommandations', tag: 'Croisement des risques' },
  { ref: 'PLN-07', kind: 'component', title: 'Calendrier de mise en œuvre des actions correctives', tag: 'Frise temporelle' },
  {
    ref: 'COM-AUD-SYN',
    kind: 'comment',
    title: 'Synthèse générale pour le Comité d’Audit',
    text: 'La mission a permis d’identifier 6 constats formalisés en FRAP, dont 2 de criticité élevée portant sur la validation des rapprochements bancaires et la séparation des tâches.',
  },
  {
    ref: 'COM-AUD-OBJ',
    kind: 'comment',
    title: 'Objectifs, périmètre et méthodologie',
    text: 'Travaux menés conformément aux normes IIA (14.2 & 14.3) sur le cycle Trésorerie & Rapprochements bancaires couvrant la période de juin à décembre.',
  },
  {
    ref: 'COM-AUD-F1',
    kind: 'comment',
    title: 'FRAP n° 01 — Absence de revue formalisée des rapprochements bancaires',
    text: 'Fait : inexistence de rapprochements bancaires signés par le DAF de juin à décembre. Cause : absence de circuit de validation périodique. Conséquence : risque d’anomalies non détectées en trésorerie. Recommandation : instaurer une revue mensuelle datée et signée sous 5 jours ouvrés.',
  },
  {
    ref: 'COM-AUD-F2',
    kind: 'comment',
    title: 'FRAP n° 02 — Piste d’audit incomplète sur les écritures d’ajustement',
    text: 'Fait : 18 % des écritures manuelles ne comportent pas de pièce justificative indexée. Recommandation : rendre obligatoire la pièce jointe avant validation comptable.',
  },
  {
    ref: 'COM-AUD-REC',
    kind: 'comment',
    title: 'Suivi des recommandations & prochaines étapes',
    text: 'Un point de suivi trimestriel sera présenté au Comité d’Audit afin de vérifier la clôture des actions prioritaires.',
  },
];

export function createDefaultAuditFrapTree(): ReportTree {
  const libByRef = (ref: string) => {
    const item = AUDIT_FRAP_LIBRARY.find((l) => l.ref === ref);
    if (!item) return makeReportNode('comment', ref);
    return createFromLibrary(item);
  };

  const c1 = makeReportNode('chapter', 'Synthèse exécutive de la mission & périmètre');
  const g1 = makeReportNode('group', 'Indicateurs & couverture des risques', {
    children: ['PLN-01', 'FRAP-01', 'FRAP-04'].map(libByRef),
  });
  c1.children = [libByRef('COM-AUD-SYN'), libByRef('COM-AUD-OBJ'), g1];

  const c2 = makeReportNode('chapter', 'Dossier des FRAP (Fait · Cause · Conséquence · Recommandation)');
  const g2 = makeReportNode('group', 'Blocs structurés FRAP', {
    children: ['FRAP-02', 'PLN-03'].map(libByRef),
  });
  c2.children = [g2, libByRef('COM-AUD-F1'), libByRef('COM-AUD-F2')];

  const c3 = makeReportNode('chapter', 'Plan d’actions & suivi Comité d’Audit');
  c3.children = [libByRef('FRAP-03'), libByRef('PLN-07'), libByRef('COM-AUD-REC')];

  return [c1, c2, c3];
}

export function createDefaultAuditFrapCover(): CoverConfig {
  return {
    blocks: ['conf', 'entite', 'titre', 'sous', 'ligne', 'table'].map((k) => ({
      k: k as CoverConfig['blocks'][number]['k'],
      on: true,
    })),
    conf: 'Confidentiel – Comité d’Audit & Direction Générale',
    entite: 'Direction de l’Audit Interne',
    titre: 'Rapport d’Audit Interne — Synthèse des FRAP & Plan de Recommandations',
    sous: 'Consolidation des Feuilles de Révélation et d’Analyse de Problème (FRAP)',
    ligne: 'Mission Cycle Trésorerie & Contrôles Comptables · Référentiel IIA / OHADA',
    rows: [
      ['Entité émettrice', 'Direction de l’Audit Interne'],
      ['Type de rapport', 'Rapport d’audit & Dossier FRAP'],
      ['Normes appliquées', 'IIA 14.2 Analyses · 14.3 Constats (FRAP) · 14.5 Conclusions'],
      ['Processus audité', 'Rapprochements bancaires & Trésorerie'],
      ['Date du document', '12 décembre 2026'],
      ['Statut', 'RAPPORT PROVISOIRE POUR VALIDATION'],
    ],
    opts: { fiche: true, sommaire: true },
  };
}

export const AUDIT_MANUAL_PIPELINE_GROUPS: ManualPipelineGroup[] = [
  {
    id: 'grp_frap_nodes',
    label: '01. Nodes FRAP & Synthèse Audit',
    subtitle: 'Commandes métier E-audit Pro (Phase de conclusion)',
    items: [
      {
        id: 'mp_frap_detail',
        label: 'Frap — Feuille de Révélation et d’Analyse de Problème',
        description: 'Génère une FRAP complète (Fait, Cause, Conséquence, Recommandation)',
        kind: 'frap_command',
        ref: 'FRAP',
        norme: '14.3 Évaluation des constats',
        commandText: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025`,
      },
      {
        id: 'mp_frap_synthese',
        label: 'Synthèse des Frap',
        description: 'Consolide l’ensemble des FRAP de la mission dans un tableau de synthèse',
        kind: 'frap_command',
        ref: 'SYN-FRAP',
        norme: '14.2 Analyses et constats potentiels',
        commandText: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Pièces jointes] = Frap de la mission`,
      },
      {
        id: 'mp_rapport_provisoire',
        label: 'Rapport provisoire d’audit',
        description: 'Produit le projet de rapport provisoire à partir de la synthèse des FRAP',
        kind: 'frap_command',
        ref: 'RAPP-PROV',
        norme: '14.5 Conclusions de la mission',
        commandText: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Pièces jointes] = Synthèse des Frap`,
      },
      {
        id: 'mp_template_table_frap',
        label: 'Template table Frap',
        description: 'Structure tabulaire normalisée pour export Word / Excel des FRAP',
        kind: 'frap_command',
        ref: 'TPL-FRAP',
        norme: '14.3 Évaluation des constats',
        commandText: `[Command] = Table_Template
[Node] = Frap`,
      },
    ],
  },
  {
    id: 'grp_modeler_components',
    label: '02. Nodes du modélisateur de rapport',
    subtitle: 'Blocs graphiques & tableaux intégrables au rapport',
    items: AUDIT_FRAP_LIBRARY.filter((l) => l.kind === 'component').map((item) => ({
      id: `mp_comp_${item.ref}`,
      label: `${item.ref} · ${item.title}`,
      description: item.tag || 'Composant graphique du modélisateur',
      kind: 'report_component' as const,
      ref: item.ref,
      commandText: `[Command] = /Modeliseur_Rapport
[Composant] = ${item.ref}
[Titre] = ${item.title}
[Description] = ${item.tag || 'Composant analytique'}`,
    })),
  },
  {
    id: 'grp_modeler_comments',
    label: '03. Blocs rédactionnels & chapitres FRAP',
    subtitle: 'Commentaires analytiques et chapitres prêts à insérer',
    items: [
      {
        id: 'mp_chap_frap',
        label: 'Chapitre · Dossier des FRAP validées',
        description: 'Crée un chapitre numéroté dédié aux FRAP validées en clôture',
        kind: 'report_chapter',
        ref: 'CHAP-FRAP',
      },
      ...AUDIT_FRAP_LIBRARY.filter((l) => l.kind === 'comment').map((item) => ({
        id: `mp_com_${item.ref}`,
        label: item.title,
        description: item.text || 'Bloc commentaire d’audit',
        kind: 'report_comment' as const,
        ref: item.ref,
        defaultText: item.text,
      })),
    ],
  },
];

export const AUDIT_FRAP_REPORT_PRESET: ReportModelerPreset = {
  id: 'audit-frap',
  headerTitle: 'Modélisateur Rapport d’Audit',
  headerSubtitle: 'Version Doc des FRAP · Synthèse des constats & recommandations',
  footerLabel: 'Rapport d’Audit Interne · Dossier FRAP',
  storageKeyPrefix: 'reportTree:audit-frap:doc_v1',
  library: AUDIT_FRAP_LIBRARY,
  createDefaultTree: createDefaultAuditFrapTree,
  createDefaultCover: createDefaultAuditFrapCover,
  manualPipelineGroups: AUDIT_MANUAL_PIPELINE_GROUPS,
};
