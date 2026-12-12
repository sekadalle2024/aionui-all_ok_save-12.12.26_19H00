import type { ClaraAttachmentPayload } from '../types';
import type { DataNodeCategoryId, DataNodeVariable, WorkflowDataChecklistItem, WorkflowDataJsonEntry, WorkflowDataNodeConfig, WorkflowTreeNode } from '../types/clientWorkflow';
import { nextWorkflowNodeId } from './clientWorkflowEngine';

export interface WorkflowDataCategoryMeta {
  id: DataNodeCategoryId;
  code: string;
  label: string;
  summary: string;
}

export interface WorkflowDataCatalogItem {
  catalogId: string;
  categoryId: DataNodeCategoryId;
  name: string;
  shortLabel: string;
  iconKey: string;
  description: string;
  executionStrategy: string;
  restriction: string;
  requiresTabularData?: boolean;
  incompatibleWithWordProcedures?: boolean;
  availableInPipelineA?: boolean;
  defaultVariables: DataNodeVariable[];
  defaultJsonEntries?: WorkflowDataJsonEntry[];
  defaultChecklistItems?: WorkflowDataChecklistItem[];
}

export interface DataCompatibilityResult {
  compatible: boolean;
  severity: 'ok' | 'warning' | 'blocked';
  title: string;
  reason: string;
  suggestion: string;
}

export const WORKFLOW_DATA_CATEGORIES: WorkflowDataCategoryMeta[] = [
  {
    id: 'data_manipulation',
    code: 'A',
    label: 'Data manipulation',
    summary: 'Filter, Limit, Aggregate, Loop, Merge, Code JS et SQL / Top-N adaptés aux données d’audit.',
  },
  {
    id: 'data_extraction',
    code: 'B',
    label: 'Data extraction',
    summary: 'Extraction structurée de [Rubrique audit] depuis documents, procédures ou tableaux.',
  },
  {
    id: 'data_manuel',
    code: 'C',
    label: 'Data manuel',
    summary: 'Import manuel depuis le poste (Document, Dossier ou Collection documentaire) à une étape donnée.',
  },
  {
    id: 'data_analyst',
    code: 'D',
    label: 'DATA ANALYST',
    summary: 'Agent analytique et statistique avec exécution REPL JavaScript sur jeux de données comptables.',
  },
  {
    id: 'data_prompt',
    code: 'E',
    label: 'DATA PROMPT',
    summary: 'Envoi d’une variable [Tache] libre vers endpoint n8n ou moteur LLM serveur.',
  },
  {
    id: 'data_rag',
    code: 'F',
    label: 'DATA RAG',
    summary: 'Recherche sémantique RAG sur cycle, processus, sous-processus ou collection documentaire.',
  },
  {
    id: 'data_langgraph',
    code: 'G',
    label: 'DATA LANGGRAPH JS REPLAY',
    summary: 'Graphe d’état JavaScript avec points de reprise, branchements conditionnels et replay.',
  },
  {
    id: 'data_websearch',
    code: 'H',
    label: 'DATA WEBSEARCH',
    summary: 'Recherche documentaire web ciblée sur normes IIA/ISA, réglementation ou benchmarks.',
  },
  {
    id: 'data_skill',
    code: 'I',
    label: 'DATA SKILL',
    summary: 'Compétences de mise en forme cowork (Corporate Branding Design, Word/Excel/PPTX audit).',
  },
  {
    id: 'data_reviewer',
    code: 'J',
    label: 'DATA REVIEWER',
    summary: 'Revue manager sur exhaustivité, pistes probantes, conformité et qualité des livrables.',
  },
  {
    id: 'data_desktop',
    code: 'K',
    label: 'DATA DESKTOP ACTION',
    summary: 'Actions livrables : brouillon email, export dossier structuré ou bundle de mission.',
  },
  {
    id: 'data_architecture',
    code: 'L',
    label: 'DATA ARCHITECTURE MODELISATION',
    summary: 'Prompt dédié [Architecture modélisation design] (Case 52 / Case 51).',
  },
  {
    id: 'data_json',
    code: 'M',
    label: 'DATA JSON',
    summary: 'Modélisateur TreeView clé/valeur supportant [Rubrique audit] et transformateur JSON.',
  },
  {
    id: 'orchestration_agents',
    code: 'N',
    label: 'Agents, Triggers & Revue',
    summary: 'Trigger, LLM Google AI Studio, Agent Python REPL, Websearch, Schedule, Relance, Email & Revue Manager avec checklist.',
  },
];

export const WORKFLOW_DATA_CATALOG: WorkflowDataCatalogItem[] = [
  // A. Data manipulation
  {
    catalogId: 'data_filter',
    categoryId: 'data_manipulation',
    name: '[DATA Filter]',
    shortLabel: 'Filter',
    iconKey: 'filter',
    description: 'Filtre les lignes d’un tableau (Grand livre, Fichier des ventes) ou les sections ciblées d’un document selon un critère d’audit.',
    executionStrategy: 'Exécution JS déterministe côté serveur/client sur lignes structurées (.xlsx/.csv/.json) ou filtrage lexical sur sections.',
    restriction: 'Les filtres numériques (> / < / entre seuils) sont interdits sur documents Word narratifs purs (Manuel des procédures, Fiche de poste).',
    incompatibleWithWordProcedures: false,
    defaultVariables: [
      { key: 'Source_document', label: 'Source documentaire', value: 'Grand livre / Fichier des ventes', placeholder: 'Nom du document ou collection' },
      { key: 'Colonne_ou_Rubrique', label: 'Colonne / Rubrique audit', value: 'Montant_TTC', placeholder: 'Ex. : Montant, Compte, Risque' },
      { key: 'Operateur', label: 'Opérateur', value: '>', type: 'select', options: ['>', '>=', '<', '<=', '=', '!=', 'contient', 'ne_contient_pas'] },
      { key: 'Valeur_cible', label: 'Valeur / Seuil cible', value: '500000', placeholder: 'Ex. : 500000 ou Non conforme' },
    ],
  },
  {
    catalogId: 'data_limit',
    categoryId: 'data_manipulation',
    name: '[DATA Limit]',
    shortLabel: 'Limit',
    iconKey: 'list_filter',
    description: 'Limite le volume de lignes, d’écritures ou de passages injectés dans le contexte LLM (prévention surcharge de tokens).',
    executionStrategy: 'Troncature déterministe avant envoi au routeur n8n (/api/workflow/execute-node).',
    restriction: 'Limiter à moins de 5 éléments sur une Cartographie des risques complète peut masquer des risques critiques P1.',
    defaultVariables: [
      { key: 'Nb_max', label: 'Nombre max d’éléments', value: '200', type: 'number', placeholder: 'Ex. : 50, 200' },
      { key: 'Mode_selection', label: 'Sens de sélection', value: 'Premiers éléments (Top)', type: 'select', options: ['Premiers éléments (Top)', 'Derniers éléments (Bottom)', 'Échantillon aléatoire'] },
      { key: 'Perimetre', label: 'Périmètre appliqué', value: 'Écritures / Lignes extraites', placeholder: 'Tableaux ou passages' },
    ],
  },
  {
    catalogId: 'data_aggregate',
    categoryId: 'data_manipulation',
    name: '[DATA Aggregate]',
    shortLabel: 'Aggregate',
    iconKey: 'sigma',
    description: 'Regroupe et agrège des données quantitatives d’audit (somme par compte, comptage anomalies par cycle, moyenne délais).',
    executionStrategy: 'Agrégation JS déterministe sur tableaux Excel/CSV/JSON ; synthèse transmise en variable contextuelle.',
    restriction: 'INTERDIT sur documents Word non tabulaires (Manuel des procédures, Fiche de poste, note narrative sans tableau).',
    requiresTabularData: true,
    incompatibleWithWordProcedures: true,
    defaultVariables: [
      { key: 'Cle_regroupement', label: 'Clé de regroupement (Group By)', value: 'Compte_comptable / Fournisseur', placeholder: 'Colonne de regroupement' },
      { key: 'Fonction', label: 'Fonction d’agrégation', value: 'SUM', type: 'select', options: ['SUM', 'COUNT', 'AVG', 'MIN', 'MAX', 'DISTINCT_COUNT'] },
      { key: 'Champ_calcul', label: 'Champ numérique cible', value: 'Montant_net', placeholder: 'Colonne à agréger' },
      { key: 'Libelle_synthese', label: 'Libellé de sortie', value: 'Total cumulé par tiers', placeholder: 'Nom du champ résultat' },
    ],
  },
  {
    catalogId: 'data_loop',
    categoryId: 'data_manipulation',
    name: '[DATA Loop]',
    shortLabel: 'Loop',
    iconKey: 'repeat',
    description: 'Itère par lots sur une collection documentaire, une liste de fiches de poste ou des cycles pour exécuter un sous-traitement homogène.',
    executionStrategy: 'Boucle orchestrée via Sequential Engine / server.ts avec passage de contexte d’itération.',
    restriction: 'Plafonné à 25 itérations par lot pour éviter les timeouts n8n ; nécessite un Dossier ou une Collection documentaire.',
    defaultVariables: [
      { key: 'Collection_cible', label: 'Collection / Liste itérée', value: 'Documents du dossier', placeholder: 'Dossier, collection ou liste d’étapes' },
      { key: 'Taille_lot', label: 'Taille du lot (Batch Size)', value: '3', type: 'number', placeholder: '1 à 10' },
      { key: 'Variable_iteration', label: 'Variable d’itération', value: '{{item_courant}}', placeholder: 'Nom du jeton courant' },
      { key: 'Action_lot', label: 'Traitement par élément', value: 'Analyser contrôles clés et écarts', placeholder: 'Directive appliquée à chaque item' },
    ],
  },
  {
    catalogId: 'data_merge',
    categoryId: 'data_manipulation',
    name: '[DATA Merge]',
    shortLabel: 'Merge',
    iconKey: 'git_merge',
    description: 'Rapproche et fusionne deux sources d’audit (ex. Grand livre + Fichier des ventes, ou Manuel des procédures + Cartographie des risques).',
    executionStrategy: 'Jointure JS sur clé commune (sources tabulaires) ou fusion structurée multi-sources avant prompt Case 52.',
    restriction: 'Une jointure SQL/clé stricte exige des identifiants homogènes entre Source A et Source B ; mode Append requis pour documents Word.',
    defaultVariables: [
      { key: 'Source_A', label: 'Source A', value: 'Grand livre', placeholder: 'Nom document / sortie précédente' },
      { key: 'Source_B', label: 'Source B', value: 'Fichier des ventes', placeholder: 'Second document à rapprocher' },
      { key: 'Cle_jointure', label: 'Clé de rapprochement', value: 'Numero_facture / Reference_piece', placeholder: 'Clé ou rubrique commune' },
      { key: 'Mode_fusion', label: 'Mode de fusion', value: 'Left Join (Rapprochement)', type: 'select', options: ['Left Join (Rapprochement)', 'Inner Join (Correspondances)', 'Append (Consolidation contextuelle)', 'Différence (Écarts uniquement)'] },
    ],
  },
  {
    catalogId: 'data_code_js',
    categoryId: 'data_manipulation',
    name: '[DATA Code JS]',
    shortLabel: 'Code JS',
    iconKey: 'code_2',
    description: 'Exécute un script JavaScript de transformation avancée (normalisation dates, calcul ratios, détection doublons, formatage JSON).',
    executionStrategy: 'Exécution isolée côté client/serveur sans accès système fichier ; sortie injectée dans le workflow.',
    restriction: 'Interdit tout appel réseau externe non autorisé ou manipulation DOM directe ; limité aux données en mémoire du node.',
    defaultVariables: [
      { key: 'Entree', label: 'Entrée contextuelle', value: 'rows_or_text', placeholder: 'Variable source' },
      { key: 'Script_JS', label: 'Script JavaScript', value: 'return items.slice(0, 200).map((r, i) => ({ index: i + 1, ...r }));', type: 'textarea', placeholder: 'Code JS de transformation...' },
      { key: 'Format_sortie', label: 'Format de sortie', value: 'JSON structuré', type: 'select', options: ['JSON structuré', 'Tableau Markdown', 'Texte synthétique'] },
    ],
  },
  {
    catalogId: 'data_sql',
    categoryId: 'data_manipulation',
    name: '[DATA SQL]',
    shortLabel: 'SQL / Top-N',
    iconKey: 'database',
    description: 'Exécute un filtrage, tri ou Top-N façon SQL sur jeux de données tabulaires (ex. Top 200 des transactions du Grand livre ou Fichier des ventes).',
    executionStrategy: 'Moteur de requête tabulaire déterministe sur Excel (.xlsx/.xlsm), CSV et JSON ; résultats formatés en tableau probant.',
    restriction: 'STRICTEMENT INTERDIT sur les fichiers Word (.doc/.docx), le Manuel des procédures, les Fiches de poste ou documents textuels non tabulaires.',
    requiresTabularData: true,
    incompatibleWithWordProcedures: true,
    defaultVariables: [
      { key: 'Table_source', label: 'Table / Fichier source', value: 'Grand_livre', placeholder: 'Ex. : Grand_livre, Fichier_ventes' },
      { key: 'Requete_SQL', label: 'Requête SQL / Critère Top-N', value: 'SELECT * FROM dataset ORDER BY Montant DESC LIMIT 200', type: 'textarea', placeholder: 'SELECT ... WHERE ... ORDER BY ... LIMIT ...' },
      { key: 'Tri_principal', label: 'Tri (ORDER BY)', value: 'Montant DESC', placeholder: 'Colonne ASC/DESC' },
      { key: 'Limite_TopN', label: 'Limite Top-N', value: '200', type: 'number', placeholder: 'Ex. : 200' },
    ],
  },

  // B. Data extraction
  {
    catalogId: 'data_extraction',
    categoryId: 'data_extraction',
    name: '[DATA Extraction]',
    shortLabel: 'Extraction',
    iconKey: 'file_search',
    description: 'Extrait une ou plusieurs [Rubrique audit] ciblées (risques, contrôles, seuils, intervenants, procédures) depuis un document ou dossier.',
    executionStrategy: 'Extraction structurée via parseurs Mammoth/PDF.js/XLSX + structuration Case 9 / Case 52.',
    restriction: 'Nécessite au moins un document joint, dossier ou collection documentaire ; les PDF scannés sans texte OCR requièrent une conversion préalable.',
    defaultVariables: [
      { key: 'Rubrique_audit', label: '[Rubrique audit] à extraire', value: 'Risques, Contrôles clés, Acteurs, Anomalies', placeholder: 'Ex. : Risques, Contrôles, Seuils' },
      { key: 'Mode_extraction', label: 'Mode d’extraction', value: 'Risques & Contrôles', type: 'select', options: ['Standard', 'Tableaux structurés', 'Risques & Contrôles', 'Verbatims & Citations'] },
      { key: 'Document_cible', label: 'Document cible', value: 'Document attaché au nœud', placeholder: 'Manuel des procédures, Fiche de poste...' },
      { key: 'Format_sortie', label: 'Format de restitution', value: 'Tableau structuré Markdown + JSON', type: 'select', options: ['Tableau structuré Markdown + JSON', 'Liste à puces audit', 'JSON clé/valeur'] },
    ],
  },

  // C. Data manuel
  {
    catalogId: 'data_manuel',
    categoryId: 'data_manuel',
    name: '[DATA Manuel]',
    shortLabel: 'Import manuel',
    iconKey: 'upload_cloud',
    description: 'Import manuel depuis l’ordinateur à une étape de mission : fichier unique, Dossier ou Collection documentaire complète.',
    executionStrategy: 'Chargement local via extracteur /api/attachments/extract avec conservation dans le TreeView persistant.',
    restriction: 'Formats acceptés : .pdf, .doc, .docx, .xls, .xlsx, .xlsm, .csv, .txt, .json, .md ; taille max 25 Mo par pièce.',
    defaultVariables: [
      { key: 'Type_import', label: 'Nature de l’import manuel', value: 'Collection documentaire (Bundle)', type: 'select', options: ['Document unique', 'Dossier thématique', 'Collection documentaire (Bundle)'] },
      { key: 'Etape_rattachement', label: 'Étape / Cycle de mission', value: 'Collecte documentaire', placeholder: 'Nom de l’étape' },
      { key: 'Piece_attendue', label: 'Pièce justificative attendue', value: 'Manuel des procédures / Grand livre / Fiches de poste', placeholder: 'Description des pièces' },
      { key: 'Validation_requise', label: 'Contrôle présence avant run', value: 'Oui (bloquant si vide)', type: 'select', options: ['Oui (bloquant si vide)', 'Non (optionnel)'] },
    ],
  },

  // D. DATA ANALYST
  {
    catalogId: 'data_analyst',
    categoryId: 'data_analyst',
    name: '[DATA Analyst]',
    shortLabel: 'Data Analyst',
    iconKey: 'bar_chart_3',
    description: 'Agent Data Analyst d’audit avec exécution REPL JavaScript : loi de Benford, doublons, concentrations, écarts statistiques.',
    executionStrategy: 'Routage vers Case 50 (data_analyst_aleatoire_simple) couplé à un pré-traitement JS REPL sur données tabulaires.',
    restriction: 'INCOMPATIBLE avec les documents narratifs purs sans données quantitatives (Manuel des procédures Word, Fiche de poste).',
    requiresTabularData: true,
    incompatibleWithWordProcedures: true,
    defaultVariables: [
      { key: 'Analyse_statistique', label: 'Type d’analyse statistique', value: 'Détection anomalies, doublons et Top-N', type: 'select', options: ['Détection anomalies, doublons et Top-N', 'Loi de Benford (1er chiffre)', 'Échantillonnage statistique MUS', 'Analyse de concentration Pareto 80/20'] },
      { key: 'Seuil_materialite', label: 'Seuil de matérialité', value: '100000', placeholder: 'Montant seuil' },
      { key: 'Repl_JS', label: 'Expression REPL JavaScript', value: 'stats.summarize(rows, "Montant")', type: 'textarea', placeholder: 'Expression JS analytique' },
    ],
  },

  // E. DATA PROMPT
  {
    catalogId: 'data_prompt',
    categoryId: 'data_prompt',
    name: '[DATA Prompt]',
    shortLabel: 'Prompt [Tache]',
    iconKey: 'message_square_plus',
    description: 'Envoie une instruction libre via la variable [Tache] vers l’endpoint n8n approprié ou directement vers un modèle LLM serveur.',
    executionStrategy: 'Routage intelligent via server.ts (/api/workflow/execute-node -> Case 52 / Case 1) ou fournisseur LLM serveur si configuré.',
    restriction: 'La variable [Tache] ne doit pas être vide ; éviter les prompts génériques sans ancrage à un document ou objectif d’audit.',
    defaultVariables: [
      { key: 'Tache', label: '[Tache] (Prompt exécuté)', value: 'Analyser les zones de risque et proposer 5 tests d’audit opérationnels.', type: 'textarea', placeholder: 'Décrivez précisément la tâche à exécuter...' },
      { key: 'Fournisseur_cible', label: 'Moteur d’exécution', value: 'Routeur n8n server.ts (Auto)', type: 'select', options: ['Routeur n8n server.ts (Auto)', 'Case 52 Architecture Design', 'LLM Direct Serveur (si clé configurée)'] },
      { key: 'Format_reponse', label: 'Format de réponse attendu', value: 'Tableau audit + synthèse structurée', placeholder: 'Ex. : FRAP, tableau, JSON' },
    ],
  },

  // F. DATA RAG
  {
    catalogId: 'data_rag',
    categoryId: 'data_rag',
    name: '[DATA RAG]',
    shortLabel: 'RAG Sémantique',
    iconKey: 'book_open_check',
    description: 'Recherche sémantique RAG sur un cycle, processus, sous-processus ou collection documentaire multi-fichiers.',
    executionStrategy: 'Indexation contextuelle des extraits de documents joints / collection + requête sémantique vers n8n Case 9 / Case 52.',
    restriction: 'Pertinence réduite si le corpus contient moins de 2 documents ou si aucun cycle/processus cible n’est précisé.',
    defaultVariables: [
      { key: 'Requete_RAG', label: 'Requête sémantique', value: 'Identifier les règles de séparation des tâches et seuils de validation', placeholder: 'Question ou concept recherché' },
      { key: 'Cycle_processus', label: 'Cycle / Processus / Sous-processus', value: 'Achats - Fournisseurs / Validation paiements', placeholder: 'Cycle ou sous-processus' },
      { key: 'Corpus_cible', label: 'Collection documentaire cible', value: 'Collection complète du nœud', placeholder: 'Documents / dossier indexés' },
      { key: 'Top_K', label: 'Nombre de passages (Top-K)', value: '8', type: 'number', placeholder: 'Ex. : 5, 8, 12' },
    ],
  },

  // G. DATA LANGGRAPH JS REPLAY
  {
    catalogId: 'data_langgraph',
    categoryId: 'data_langgraph',
    name: '[DATA LangGraph JS Replay]',
    shortLabel: 'LangGraph Replay',
    iconKey: 'git_branch',
    description: 'Orchestre un graphe d’état JavaScript multi-étapes avec checkpoints, branchements conditionnels et rejeu (Replay) depuis un nœud.',
    executionStrategy: 'Machine à états JS sérialisable côté client/serveur pilotant le chaînage entre nodes séquentiels.',
    restriction: 'Nombre maximal de boucles de reprise borné à 5 pour éviter les cycles infinis dans les séquences.',
    defaultVariables: [
      { key: 'Noeud_reprise', label: 'Point de reprise (Checkpoint)', value: 'step_validation_risques', placeholder: 'Identifiant du checkpoint' },
      { key: 'Condition_branchement', label: 'Condition de branchement', value: 'si anomalies_critiques > 0 alors escalade_FRAP', placeholder: 'Règle de routage conditionnel' },
      { key: 'Max_iterations', label: 'Max itérations graphe', value: '3', type: 'number', placeholder: '1 à 5' },
    ],
  },

  // H. DATA WEBSEARCH
  {
    catalogId: 'data_websearch',
    categoryId: 'data_websearch',
    name: '[DATA Websearch]',
    shortLabel: 'Websearch',
    iconKey: 'globe',
    description: 'Recherche web structurée sur un processus d’audit, une norme professionnelle (IIA, ISA, COSO, OHADA) ou un benchmark sectoriel.',
    executionStrategy: 'Enrichissement via endpoint n8n / recherche documentaire structurée transmise en contexte.',
    restriction: 'Ne jamais envoyer de données confidentielles clients (noms réels, montants nominatifs) dans la requête de recherche web.',
    defaultVariables: [
      { key: 'Requete_web', label: 'Requête / Processus recherché', value: 'Bonnes pratiques audit interne contrôle séparation des tâches achats', placeholder: 'Thème de recherche anonymisé' },
      { key: 'Referentiel', label: 'Référentiel / Juridiction', value: 'IIA IPPF / COSO / OHADA', placeholder: 'Norme ou pays' },
      { key: 'Profondeur', label: 'Profondeur', value: 'Synthèse normes + points de contrôle', type: 'select', options: ['Rapide (3 sources)', 'Synthèse normes + points de contrôle', 'Approfondie benchmark'] },
    ],
  },

  // I. DATA SKILL
  {
    catalogId: 'data_skill',
    categoryId: 'data_skill',
    name: '[DATA Skill]',
    shortLabel: 'Cowork Skill',
    iconKey: 'sparkles',
    description: 'Applique un skill métier de présentation ou de rédaction (Corporate Branding Design, Microsoft Word/Excel/PPTX audit).',
    executionStrategy: 'Injection de directives de style et de gabarit dans le pipeline Slide C / export HTML & Word.',
    restriction: 'Doit être combiné avec un nœud producteur de contenu (Command builder, Extraction ou Prompt) pour produire un livrable.',
    defaultVariables: [
      { key: 'Skill_actif', label: 'Skill Cowork sélectionné', value: 'Corporate Branding Design (Cabinet Audit)', type: 'select', options: ['Corporate Branding Design (Cabinet Audit)', 'Mise en page Word FRAP / Rapport', 'Modèle Excel Feuille de couverture', 'Synthèse Executive PPTX Direction'] },
      { key: 'Charte_couleurs', label: 'Palette / Charte', value: 'Bleu institutionnel & Slate sobre', placeholder: 'Charte graphique' },
      { key: 'Format_livrable', label: 'Gabarit cible', value: 'Rapport structuré prêt diffusion', placeholder: 'Type de document' },
    ],
  },

  // J. DATA REVIEWER
  {
    catalogId: 'data_reviewer',
    categoryId: 'data_reviewer',
    name: '[DATA Reviewer]',
    shortLabel: 'Reviewer',
    iconKey: 'shield_check',
    description: 'Évalue un livrable ou des données selon les critères de revue manager : exhaustivité, piste d’audit, précision et conformité.',
    executionStrategy: 'Routage vers Case 20 (Revue manager) ou injection de grille de contrôle qualité en étape terminale.',
    restriction: 'Nécessite un contenu ou document source à auditer ; ne crée pas de données comptables manquantes.',
    defaultVariables: [
      { key: 'Criteres_revue', label: 'Critères de revue manager', value: 'Exhaustivité preuves, clarté constat FRAP, chiffrage enjeu, faisabilité reco', type: 'textarea', placeholder: 'Critères d’évaluation...' },
      { key: 'Niveau_exigence', label: 'Niveau d’exigence', value: 'Strict (Directeur Audit / CAC)', type: 'select', options: ['Standard (Chef de mission)', 'Strict (Directeur Audit / CAC)', 'Pré-comité d’audit'] },
      { key: 'Sortie_revue', label: 'Livrable de revue', value: 'Score + Liste points bloquants + Corrections', placeholder: 'Format attendu' },
    ],
  },

  // K. DATA DESKTOP ACTION
  {
    catalogId: 'data_desktop',
    categoryId: 'data_desktop',
    name: '[DATA Desktop Action]',
    shortLabel: 'Desktop Action',
    iconKey: 'send',
    description: 'Prépare une action de sortie bureautique : brouillon d’email d’audit, package de dossier ou export structuré de livrables.',
    executionStrategy: 'Génération côté client d’un brouillon structuré / téléchargement JSON-Markdown sans exécution système non autorisée.',
    restriction: 'Par sécurité navigateur, aucune écriture directe sur le disque ni envoi SMTP automatique sans validation explicite utilisateur.',
    defaultVariables: [
      { key: 'Action_cible', label: 'Type d’action bureautique', value: 'Préparer brouillon email de demande de pièces', type: 'select', options: ['Préparer brouillon email de demande de pièces', 'Exporter package dossier JSON + Markdown', 'Générer synthèse prête à copier Word'] },
      { key: 'Destinataire', label: 'Destinataire / Dossier cible', value: 'Direction Financière / Audité', placeholder: 'Contact ou nom de dossier' },
      { key: 'Objet_action', label: 'Objet / Nom du bundle', value: 'Transmission dossier audit & points en suspens', placeholder: 'Objet du message ou archive' },
    ],
  },

  // L. DATA ARCHITECTURE MODELISATION DESIGN
  {
    catalogId: 'data_architecture',
    categoryId: 'data_architecture',
    name: '[DATA Architecture Modélisation Design]',
    shortLabel: 'Architecture Design',
    iconKey: 'layers',
    description: 'Exécute le prompt dédié [Architecture modélisation design] pour structurer des tableaux hiérarchiques multi-niveaux (Case 52 / Case 51).',
    executionStrategy: 'Injection directe des marqueurs [Nature de [Etape de mission]] / [Modelisation design] vers Case 52 ou Case 51.',
    restriction: 'Réservé aux workflows nécessitant une restitution en tableaux hiérarchiques ou menu accordéon multi-niveaux.',
    defaultVariables: [
      { key: 'Architecture_cible', label: 'Architecture demandée', value: 'Tableau hiérarchique 3 niveaux (Processus > Risque > Contrôle)', placeholder: 'Structure attendue' },
      { key: 'Route_case', label: 'Route serveur cible', value: 'Case 52 (Architecture conception design)', type: 'select', options: ['Case 52 (Architecture conception design)', 'Case 51 (Modélisation design)'] },
      { key: 'Nb_lignes', label: 'Profondeur lignes', value: '25', type: 'number', placeholder: 'Ex. : 25' },
    ],
  },

  // M. DATA JSON
  {
    catalogId: 'data_json',
    categoryId: 'data_json',
    name: '[DATA JSON]',
    shortLabel: 'JSON Modeler',
    iconKey: 'braces',
    description: 'Modélisateur TreeView clé/valeur supportant [Rubrique audit] et transformateur de réponse structurée JSON.',
    executionStrategy: 'Sérialisation stricte du schéma clé/valeur + validation JSON côté client/serveur pour interopérabilité n8n.',
    restriction: 'Chaque clé doit être unique et non vide ; les valeurs complexes imbriquées doivent respecter la syntaxe JSON valide.',
    defaultVariables: [
      { key: 'Rubrique_audit', label: '[Rubrique audit] principale', value: 'Risque_identifie', placeholder: 'Nom de la rubrique audit' },
      { key: 'Mode_transformation', label: 'Mode de transformation', value: 'Schéma clé/valeur strict -> Sortie JSON', type: 'select', options: ['Schéma clé/valeur strict -> Sortie JSON', 'Normaliser réponse LLM en JSON', 'Extraire tableau JSON plat'] },
    ],
    defaultJsonEntries: [
      { id: 'json_1', key: 'processus', value: 'Achats & Fournisseurs', rubriqueAudit: 'Périmètre' },
      { id: 'json_2', key: 'risque_majeur', value: 'Validation commande sans bon de réception', rubriqueAudit: 'Risque clé' },
      { id: 'json_3', key: 'controle_attendu', value: 'Rapprochement 3-voies obligatoire (BC / BR / Facture)', rubriqueAudit: 'Contrôle' },
    ],
  },

  // N. Agents, Triggers & Revue (8 nodes utilisables en Pipeline A & TreeView)
  {
    catalogId: 'node_trigger',
    categoryId: 'orchestration_agents',
    name: '[Node Trigger]',
    shortLabel: 'Trigger',
    iconKey: 'zap',
    availableInPipelineA: true,
    description: 'Déclencheur d’entrée du workflow séquentiel : lancement manuel, webhook entrant, dépôt de pièce ou démarrage d’étape de mission.',
    executionStrategy: 'Initialise le contexte d’exécution et transmet la charge utile [Payload_initial] aux nodes suivants.',
    restriction: 'Doit être placé en tête de séquence ou au début d’une sous-branche logique ; vérifiez la structure JSON du payload si Webhook.',
    defaultVariables: [
      { key: 'Type_declencheur', label: 'Type de déclencheur', value: 'Manuel / Lancement séquence', type: 'select', options: ['Manuel / Lancement séquence', 'Webhook HTTP entrant', 'Dépôt de document mission', 'Changement statut étape E-audit'] },
      { key: 'Evenement_source', label: 'Événement / Source', value: 'Ouverture dossier de mission', placeholder: 'Nom de l’événement déclencheur' },
      { key: 'Payload_initial', label: 'Contexte / Charge utile transmise', value: 'Initialiser la chaîne d’audit avec les documents joints et paramètres de mission.', type: 'textarea', placeholder: 'Données initiales transmises...' },
    ],
  },
  {
    catalogId: 'node_llm_google',
    categoryId: 'orchestration_agents',
    name: '[Node LLM Google]',
    shortLabel: 'LLM Google AI Studio',
    iconKey: 'sparkles',
    availableInPipelineA: true,
    description: 'Exécute une tâche de rédaction ou d’analyse [Tache] via le SDK serveur Google GenAI (clé Google AI Studio configurée côté serveur).',
    executionStrategy: 'Appel serveur @google/genai (modèle Gemini) via /api/workflow/execute-node avec le contexte précédent et les documents joints.',
    restriction: 'Requiert GEMINI_API_KEY configurée côté serveur dans Paramètres > Secrets (jamais saisie ni exposée dans le navigateur).',
    defaultVariables: [
      { key: 'Tache', label: '[Tache] (Prompt transmis au LLM)', value: 'Analyser les documents et le contexte d’audit ci-joints, identifier les zones de risque majeures et structurer un livrable prêt pour export Word (.doc).', type: 'textarea', placeholder: 'Décrivez la tâche exacte pour le LLM...' },
      { key: 'Modele_Gemini', label: 'Modèle Google AI Studio', value: 'gemini-4-hydrogen', type: 'select', options: ['gemini-4-hydrogen', 'gemini-4.5-pro'] },
      { key: 'Format_sortie', label: 'Format de restitution', value: 'Rapport Markdown structuré + Tableaux (.doc)', type: 'select', options: ['Rapport Markdown structuré + Tableaux (.doc)', 'Tableau d’audit synthétique', 'Note FRAP complète', 'JSON structuré'] },
    ],
  },
  {
    catalogId: 'node_python_repl',
    categoryId: 'orchestration_agents',
    name: '[Node Agent Python REPL]',
    shortLabel: 'Agent Python REPL',
    iconKey: 'terminal_code',
    availableInPipelineA: true,
    description: 'Agent de calcul et d’analyse de données capable de concevoir et d’exécuter des traitements Python/pandas pour répondre à une variable [Tache].',
    executionStrategy: 'Exécute l’analyse quantitative demandée dans [Tache] sur les données/pièces jointes via serveur (Gemini / analyseur structuré) en produisant le script Python et les résultats chiffrés.',
    restriction: 'Exécution analytique confinée (aucun accès réseau ou système arbitraire). Précisez les colonnes et règles de calcul dans [Tache].',
    defaultVariables: [
      { key: 'Tache', label: '[Tache] (Analyse pouvant nécessiter du code Python)', value: 'Écrire un script Python (pandas) pour analyser les écarts, détecter les doublons et calculer les agrégats clés des données fournies.', type: 'textarea', placeholder: 'Ex. : Calculer le Top 20 des factures et les doublons par fournisseur en Python...' },
      { key: 'Librairies_cibles', label: 'Librairies Python prévues', value: 'pandas, numpy, scipy, statistics', placeholder: 'pandas, numpy...' },
      { key: 'Script_optionnel', label: 'Script Python d’amorce (optionnel)', value: '# Laisser libre pour génération automatique par l’agent selon [Tache]\nimport pandas as pd', type: 'textarea', placeholder: 'Code Python optionnel...' },
      { key: 'Sortie_attendue', label: 'Restitution attendue', value: 'Tableau de résultats + Code Python commenté', type: 'select', options: ['Tableau de résultats + Code Python commenté', 'Synthèse anomalies chiffrées', 'Script Python reproductible'] },
    ],
  },
  {
    catalogId: 'node_agent_websearch',
    categoryId: 'orchestration_agents',
    name: '[Node Agent Websearch]',
    shortLabel: 'Agent Websearch',
    iconKey: 'globe',
    availableInPipelineA: true,
    description: 'Agent de recherche web autonome avec ancrage Google Search et citations de sources officielles (normes IIA, ISA, COSO, SYSCOHADA, réglementation).',
    executionStrategy: 'Appel serveur Google GenAI avec outil googleSearch activé (grounding) et restitution des URLs sourcées.',
    restriction: 'Anonymisez systématiquement la requête : ne jamais inclure de noms de clients, montants réels ou données confidentielles.',
    defaultVariables: [
      { key: 'Tache', label: '[Tache / Requête Websearch]', value: 'Rechercher les exigences récentes des normes IIA IPPF / COSO concernant le contrôle interne du cycle Achats-Fournisseurs.', type: 'textarea', placeholder: 'Sujet réglementaire ou normatif à rechercher...' },
      { key: 'Referentiel', label: 'Référentiel / Domaine', value: 'IIA IPPF / COSO / ISA / SYSCOHADA', placeholder: 'Norme ou secteur' },
      { key: 'Profondeur', label: 'Profondeur des citations', value: 'Synthèse sourcée avec liens vérifiés', type: 'select', options: ['Rapide (3 sources clés)', 'Synthèse sourcée avec liens vérifiés', 'Veille réglementaire détaillée'] },
    ],
  },
  {
    catalogId: 'node_schedule',
    categoryId: 'orchestration_agents',
    name: '[Node Schedule]',
    shortLabel: 'Schedule Node',
    iconKey: 'calendar_clock',
    availableInPipelineA: true,
    description: 'Planifie l’exécution périodique d’une étape ou d’une chaîne complète d’audit (revue continue, contrôle mensuel, suivi des recommandations).',
    executionStrategy: 'Génère le planning d’automatisation (expression CRON + calendrier de contrôle) et prépare la récurrence serveur/n8n.',
    restriction: 'Les fréquences inférieures à 1 heure sont déconseillées pour les workflows multi-étapes lourds.',
    defaultVariables: [
      { key: 'Frequence', label: 'Fréquence d’exécution', value: 'Hebdomadaire (Lundi 08:00)', type: 'select', options: ['Quotidien (07:30)', 'Hebdomadaire (Lundi 08:00)', 'Mensuel (1er du mois à 08:00)', 'Trimestriel (Clôture)', 'Personnalisé (CRON)'] },
      { key: 'Expression_CRON', label: 'Expression CRON', value: '0 8 * * 1', placeholder: 'Ex. : 0 8 * * 1' },
      { key: 'Fuseau_horaire', label: 'Fuseau horaire', value: 'Africa/Abidjan (UTC+0)', placeholder: 'Europe/Paris ou UTC' },
      { key: 'Tache_planifiee', label: 'Objet de la planification', value: 'Contrôle périodique des écarts et archivage automatique .doc dans Slide Menu D.', type: 'textarea', placeholder: 'Action exécutée à chaque échéance...' },
    ],
  },
  {
    catalogId: 'node_relance_audite',
    categoryId: 'orchestration_agents',
    name: '[Node Relance Audité]',
    shortLabel: 'Relance Audité',
    iconKey: 'bell_ring',
    availableInPipelineA: true,
    description: 'Prépare automatiquement une relance structurée (tableau de suivi des demandes en souffrance + courrier de relance) à destination de l’audité.',
    executionStrategy: 'Consolide les points ouverts issus des étapes précédentes et produit un document de relance modélisable en Word (.doc).',
    restriction: 'Vérifiez l’identité de l’audité et l’échéance avant diffusion officielle hors plateforme.',
    defaultVariables: [
      { key: 'Audite_cible', label: 'Audité / Direction ciblée', value: 'Direction Financière & Comptable', placeholder: 'Service ou responsable audité' },
      { key: 'Niveau_relance', label: 'Niveau de relance', value: 'Relance 1 · Rappel courtois (J+7)', type: 'select', options: ['Relance 1 · Rappel courtois (J+7)', 'Relance 2 · Relance ferme (J+15)', 'Relance 3 · Escalade Comité / DG (J+30)'] },
      { key: 'Echeance', label: 'Nouvelle date limite', value: 'Sous 5 jours ouvrés', placeholder: 'Ex. : 30/06/2026' },
      { key: 'Tache', label: 'Précisions sur les pièces / actions attendues', value: 'Lister les justificatifs manquants et plans d’action en retard avec niveau d’urgence.', type: 'textarea', placeholder: 'Détail des éléments à relancer...' },
    ],
  },
  {
    catalogId: 'node_email',
    categoryId: 'orchestration_agents',
    name: '[Node Email]',
    shortLabel: 'Email',
    iconKey: 'mail',
    availableInPipelineA: true,
    description: 'Rédige et structure un email professionnel prêt à l’envoi (destinataires, objet, synthèse des constats ou transmission de livrable Office).',
    executionStrategy: 'Génère un brouillon d’email d’audit complet aligné avec les résultats des étapes précédentes (exportable en .doc dans Slide D).',
    restriction: 'Aucun envoi SMTP automatique sans validation humaine préalable du contenu et des destinataires.',
    defaultVariables: [
      { key: 'Destinataire', label: 'Destinataire (À)', value: 'direction.auditee@entreprise.com', placeholder: 'email@entreprise.com' },
      { key: 'Copie_CC', label: 'Copie (CC)', value: 'supervision.audit@cabinet.com', placeholder: 'cc@cabinet.com' },
      { key: 'Objet', label: 'Objet de l’email', value: '[E-Audit] Transmission des travaux et points à valider', placeholder: 'Objet du courriel' },
      { key: 'Ton', label: 'Ton rédactionnel', value: 'Institutionnel & Constructif', type: 'select', options: ['Institutionnel & Constructif', 'Formel / Direction Générale', 'Synthétique / Opérationnel'] },
      { key: 'Tache', label: 'Instructions de rédaction', value: 'Synthétiser les points clés de la séquence en un message clair avec appel à action.', type: 'textarea', placeholder: 'Points à couvrir dans l’email...' },
    ],
  },
  {
    catalogId: 'node_revue_manager',
    categoryId: 'orchestration_agents',
    name: '[Node Agent Revue Manager]',
    shortLabel: 'Agent Revue Manager',
    iconKey: 'clipboard_check',
    availableInPipelineA: true,
    description: 'Agent de revue qualité Manager évaluant les livrables de la séquence selon une checklist d’audit explicite et personnalisable.',
    executionStrategy: 'Contrôle chaque critère de la Checklist à respecter (via Gemini serveur ou routeur Case 20 Revue manager) et attribue un avis Conforme / À corriger.',
    restriction: 'Tous les points marqués « Obligatoire » doivent être satisfaits pour prononcer la validation sans réserve.',
    defaultVariables: [
      { key: 'Role_superviseur', label: 'Rôle du réviseur', value: 'Manager Audit / Directeur de mission', type: 'select', options: ['Chef de mission', 'Manager Audit / Directeur de mission', 'Associé Signataire / CAC'] },
      { key: 'Politique_validation', label: 'Politique d’acceptation', value: 'Strict : 100% des points obligatoires requis', type: 'select', options: ['Strict : 100% des points obligatoires requis', 'Conditionnel : réserves mineures admises'] },
      { key: 'Tache', label: 'Consigne complémentaire de revue', value: 'Vérifier chaque critère de la checklist, relever les lacunes de preuve et proposer des actions correctives précises.', type: 'textarea', placeholder: 'Instructions pour le réviseur...' },
    ],
    defaultChecklistItems: [
      { id: 'chk_1', label: 'Exhaustivité du périmètre et adéquation avec l’objectif de l’étape', checked: true, required: true },
      { id: 'chk_2', label: 'Traçabilité des sources et pièces probantes citées (Grand livre, procédures, entretiens)', checked: true, required: true },
      { id: 'chk_3', label: 'Qualification factuelle des constats (Fait · Cause · Conséquence · Risque · Recommandation)', checked: true, required: true },
      { id: 'chk_4', label: 'Chiffrage ou évaluation cohérente de la criticité et de l’impact financier', checked: true, required: true },
      { id: 'chk_5', label: 'Recommandations réalistes, assignées à un responsable et assorties d’une échéance', checked: true, required: false },
      { id: 'chk_6', label: 'Mise en forme conforme aux standards Word (.doc) / Excel du cabinet', checked: true, required: false },
    ],
  },
  {
    catalogId: 'node_agent_skill_office',
    categoryId: 'orchestration_agents',
    name: '[Node Agent Skill Office]',
    shortLabel: 'Agent Skill Office (Anthropic)',
    iconKey: 'wand_2',
    availableInPipelineA: true,
    description: 'Agent Skill exploitant les skills Office Anthropic du projet (skills/docx/SKILL.md & skills Cowork xlsx/pptx/pdf) : prend en entrée les données JSON de l’étape précédente, analyse le document format exemple joint et modélise les données selon ce gabarit.',
    executionStrategy: 'Charge côté serveur les instructions officielles depuis skills/docx/SKILL.md et assistant/cowork/cowork-skills.md, fusionne l’input JSON de l’étape précédente, le document exemple joint et le contexte additionnel utilisateur, puis modélise le livrable fidèle au format exemple (exportable en .doc/.xlsx dans Slide D).',
    restriction: 'Joignez un document représentant le format exemple dans Documents joints (ou Exemples de référence) du node, et activez le chaînage de l’étape précédente (ou renseignez Input_json_precedent). Requiert GEMINI_API_KEY côté serveur.',
    defaultVariables: [
      {
        key: 'Skill_office_anthropic',
        label: 'Skill Office Anthropic (dossier skills/)',
        value: 'Auto (détecté selon le document exemple)',
        type: 'select',
        options: [
          'Auto (détecté selon le document exemple)',
          'docx — Anthropic Word (skills/docx/SKILL.md)',
          'xlsx — Excel Tableaux & Modèles (cowork-skills/xlsx)',
          'pptx — PowerPoint Présentation (cowork-skills/pptx)',
          'pdf — Document PDF Structuré (cowork-skills/pdf)',
        ],
      },
      {
        key: 'Input_json_precedent',
        label: 'Input : Données JSON de l’étape précédente',
        value: '{{etape_precedente_json}}',
        type: 'textarea',
        placeholder: 'Laissez {{etape_precedente_json}} pour injecter automatiquement les données JSON de l’étape précédente, ou collez un JSON personnalisé...',
      },
      {
        key: 'Document_format_exemple',
        label: 'Contexte : Document représentant le format exemple',
        value: '{{document_exemple_joint}}',
        placeholder: 'Nom du document exemple joint dans TreeView > Documents joints (ex. : modele_frap.docx, tableau_exemple.xlsx)...',
      },
      {
        key: 'Contexte_additionnel_utilisateur',
        label: 'Contexte additionnel utilisateur (optionnel)',
        value: '',
        type: 'textarea',
        placeholder: 'Consignes facultatives : adaptations, rubriques à prioriser, ton rédactionnel, règles métier ou langue cible...',
      },
      {
        key: 'Mode_modelisation_skill',
        label: 'Mode de modélisation selon le document exemple',
        value: 'Modéliser les données JSON selon la structure exacte du document exemple',
        type: 'select',
        options: [
          'Modéliser les données JSON selon la structure exacte du document exemple',
          'Modéliser + générer le script docx-js / ExcelJS prêt à exécuter',
          'Mapping JSON strict vers sections et tableaux du gabarit exemple',
        ],
      },
      {
        key: 'Modele_Gemini',
        label: 'Modèle Google AI Studio',
        value: 'gemini-4-hydrogen',
        type: 'select',
        options: ['gemini-4-hydrogen', 'gemini-4-neon'],
      },
    ],
  },
  {
    catalogId: 'node_agent_dashboard',
    categoryId: 'orchestration_agents',
    name: '[Node Agent Dashboard]',
    shortLabel: 'Agent Dashboard (Recharts / D3)',
    iconKey: 'pie_chart',
    availableInPipelineA: true,
    description: 'Agent de data visualisation : analyse les données JSON de l’étape précédente et élabore automatiquement un tableau de bord interactif React (Recharts + D3.js) avec KPI, graphiques multi-vues, insights et export CSV.',
    executionStrategy: 'Analyse côté serveur (Gemini ou moteur statistique JSON déterministe) la structure du JSON précédent et produit un livrable __DASHBOARD_VIZ__ rendu avec Recharts (Bar/Line/Area/Pie) et D3.js (Échelles/Donut/Treemap).',
    restriction: 'Nécessite des données JSON structurées ou tabulaires issues d’un node précédent (n8n, HTTP Request, Code JS ou Contexte Data).',
    defaultVariables: [
      {
        key: 'Librairie_viz',
        label: 'Librairie React de visualisation',
        value: 'Mixte Recharts + D3.js (Recommandé)',
        type: 'select',
        options: ['Mixte Recharts + D3.js (Recommandé)', 'Recharts (Bar, Line, Area, Pie)', 'D3.js (Échelles, Donut, Treemap)'],
      },
      {
        key: 'Types_graphiques',
        label: 'Graphiques souhaités',
        value: 'Barres comparatives, Courbe d’évolution, Répartition Donut & Treemap D3',
        placeholder: 'Ex. : Barres par catégorie, courbe temporelle, treemap des montants...',
      },
      {
        key: 'Nombre_graphiques',
        label: 'Nombre de graphiques',
        value: '2 graphiques complémentaires',
        type: 'select',
        options: ['2 graphiques complémentaires', '3 graphiques complémentaires', '4 graphiques (Dashboard complet)'],
      },
      {
        key: 'Tache',
        label: 'Consigne analytique Dashboard',
        value: 'Extraire les indicateurs clés et construire des graphiques Recharts et D3.js fidèles aux valeurs du JSON précédent sans inventer de chiffres.',
        type: 'textarea',
        placeholder: 'Précisez les axes, KPI ou regroupements prioritaires...',
      },
      {
        key: 'Modele_Gemini',
        label: 'Modèle Google AI Studio',
        value: 'gemini-4-hydrogen',
        type: 'select',
        options: ['gemini-4-hydrogen', 'gemini-4-neon'],
      },
    ],
  },
  {
    catalogId: 'node_dossier_partage',
    categoryId: 'orchestration_agents',
    name: '[Node Dossier Partagé]',
    shortLabel: 'Dossier partagé (Drive)',
    iconKey: 'folder_key',
    availableInPipelineA: true,
    description: 'Dossier partagé collaboratif (type Google Drive) : stocke les livrables (Output) ou lit/reçoit des documents (Input) dans un espace protégé par emails autorisés, avec lien de consultation et dépôt externe.',
    executionStrategy: 'Persiste le dossier et ses fichiers côté serveur (/api/shared-folders), génère un lien Drive vérifié par email autorisé (?sharedFolder=...) et permet aussi de recevoir des pièces déposées par les destinataires.',
    restriction: 'Renseignez le nom du dossier, le nom du fichier et au moins un email autorisé (séparés par virgule). En mode Input, le node lit les fichiers stockés et reçus dans ce dossier.',
    defaultVariables: [
      {
        key: 'Direction',
        label: 'Input / Output',
        value: 'Output — Stocker dans le dossier partagé',
        type: 'select',
        options: ['Output — Stocker dans le dossier partagé', 'Input — Lire / Recevoir depuis le dossier partagé'],
      },
      {
        key: 'Nom_dossier',
        label: 'Nom du dossier partagé',
        value: 'Dossier Mission Audit Partagé',
        placeholder: 'Ex. : Dossier Client XYZ — Pièces & Livrables',
      },
      {
        key: 'Nom_fichier',
        label: 'Nom fichier',
        value: 'livrable_etape.json',
        placeholder: 'Ex. : synthese_audit.json ou rapport_etape.md',
      },
      {
        key: 'Emails_autorises',
        label: 'Emails autorisés (consultation & dépôt)',
        value: '',
        type: 'textarea',
        placeholder: 'auditeur@cabinet.com, daf@client.com (séparés par des virgules)',
      },
      {
        key: 'Autoriser_depot_externe',
        label: 'Réception de documents depuis le lien partagé',
        value: 'Oui — Les emails autorisés peuvent consulter et déposer des documents',
        type: 'select',
        options: [
          'Oui — Les emails autorisés peuvent consulter et déposer des documents',
          'Non — Consultation seule (lecture uniquement)',
        ],
      },
      {
        key: 'Contenu_source',
        label: 'Format stocké en Output',
        value: 'Auto (JSON brut si disponible, sinon Markdown)',
        type: 'select',
        options: ['Auto (JSON brut si disponible, sinon Markdown)', 'JSON structuré uniquement', 'Markdown / Texte uniquement'],
      },
    ],
  },
  {
    catalogId: 'node_code_js',
    categoryId: 'orchestration_agents',
    name: '[Node Code JS]',
    shortLabel: 'Code JavaScript',
    iconKey: 'code_2',
    availableInPipelineA: true,
    description: 'Exécute un script JavaScript modifiable (copier-coller) directement sur les données JSON reçues du node précédent (réponse brute n8n, HTTP Request ou Contexte Data).',
    executionStrategy: 'Exécution isolée côté serveur (Node vm sandboxé avec timeout) exposant les variables `json` ($json), `items` ($input.all()), `context` et retournant la nouvelle structure JSON aux nodes suivants.',
    restriction: 'Sandbox sécurisé sans accès système (`fs`, `process`, `require` désactivés). Le script doit retourner un objet ou un tableau JSON (`return ...`).',
    defaultVariables: [
      {
        key: 'Script_JS',
        label: 'Script JavaScript (exécuté sur le JSON du node précédent)',
        value: `// Variables disponibles : json ($json), items ($input.all()), rawContext
const source = Array.isArray(json) ? json : (json && typeof json === 'object' ? json : { raw: json });
const rows = Array.isArray(source) ? source : (Array.isArray(source.data) ? source.data : [source]);

return {
  processedAt: new Date().toISOString(),
  totalItems: rows.length,
  sample: rows.slice(0, 20),
  original: source,
};`,
        type: 'textarea',
        placeholder: '// Écrivez ou collez votre script JS ici...\nreturn json;',
      },
      {
        key: 'Timeout_ms',
        label: 'Timeout d’exécution (ms)',
        value: '3000',
        type: 'number',
        placeholder: '3000',
      },
      {
        key: 'Format_sortie',
        label: 'Restitution Slide C',
        value: 'JSON structuré + Aperçu lisible',
        type: 'select',
        options: ['JSON structuré + Aperçu lisible', 'JSON brut uniquement', 'Tableau Markdown si liste d’objets'],
      },
    ],
  },
  {
    catalogId: 'node_contexte_data',
    categoryId: 'orchestration_agents',
    name: '[Node Contexte Data]',
    shortLabel: 'Contexte Data (Cumul JSON)',
    iconKey: 'layers',
    availableInPipelineA: true,
    description: 'Agrège et injecte en contexte du flux les données JSON cumulées de tous les nodes précédents ou uniquement d’une sélection ciblée de nodes antérieurs.',
    executionStrategy: 'Collecte en mémoire les JSON bruts (`rawN8nJson`) produits par les étapes précédentes cochées et génère un JSON cumulé structuré transmis aux nodes suivants (Agent Dashboard, Code JS, Skill Office, LLM).',
    restriction: 'Placez ce node après au moins un node producteur de données dans le pipeline séquentiel. Configurez la sélection des nodes sources via Configurer.',
    defaultVariables: [
      {
        key: 'Mode_cumul',
        label: 'Périmètre des nodes précédents à cumuler',
        value: 'Tous les nœuds précédents',
        type: 'select',
        options: ['Tous les nœuds précédents', 'Nœuds précédents sélectionnés uniquement'],
      },
      {
        key: 'Noeuds_selectionnes',
        label: 'IDs des nodes sélectionnés (si sélection ciblée)',
        value: '',
        placeholder: 'Géré automatiquement par les cases à cocher dans Configurer...',
      },
      {
        key: 'Cle_enveloppe',
        label: 'Clé racine du cumul JSON',
        value: 'cumulativeSteps',
        placeholder: 'cumulativeSteps',
      },
      {
        key: 'Inclure_resume_markdown',
        label: 'Inclure aussi le résumé texte/Markdown',
        value: 'Oui (JSON brut + résumé Markdown)',
        type: 'select',
        options: ['Oui (JSON brut + résumé Markdown)', 'JSON brut uniquement'],
      },
    ],
  },
  {
    catalogId: 'node_http_request',
    categoryId: 'orchestration_agents',
    name: '[Node HTTP Request]',
    shortLabel: 'HTTP Request (n8n / cURL)',
    iconKey: 'link_2',
    availableInPipelineA: true,
    description: 'Client HTTP complet de style n8n (Méthode, URL, Query Params, Headers, Auth, Body JSON/Raw) avec importateur cURL intégré pour remplir automatiquement toutes les variables.',
    executionStrategy: 'Exécute la requête HTTP/HTTPS côté serveur avec validation anti-SSRF, préserve le JSON exact retourné par l’API dans `rawN8nJson` et le transmet aux nodes suivants.',
    restriction: 'Les adresses locales/privées (localhost, 127.0.0.1, 169.254.x.x, réseaux internes) sont bloquées. Collez votre commande cURL dans Configurer > Importer cURL.',
    defaultVariables: [
      {
        key: 'Curl_source',
        label: 'Import rapide depuis cURL (coller puis cliquer sur Importer cURL)',
        value: '',
        type: 'textarea',
        placeholder: 'curl -X POST "https://api.exemple.com/v1/items" -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" -d \'{"status":"open"}\'',
      },
      {
        key: 'Methode',
        label: 'Méthode HTTP',
        value: 'GET',
        type: 'select',
        options: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'],
      },
      {
        key: 'Url',
        label: 'URL de l’endpoint',
        value: '',
        placeholder: 'https://api.exemple.com/v1/resource',
      },
      {
        key: 'Query_params',
        label: 'Query Parameters (JSON)',
        value: '{}',
        type: 'textarea',
        placeholder: '{"page": "1", "limit": "50"}',
      },
      {
        key: 'Headers',
        label: 'Headers HTTP (JSON)',
        value: '{"Accept": "application/json"}',
        type: 'textarea',
        placeholder: '{"Content-Type": "application/json", "Authorization": "Bearer ..."}',
      },
      {
        key: 'Auth_type',
        label: 'Authentication',
        value: 'Aucun',
        type: 'select',
        options: ['Aucun', 'Bearer Token', 'Basic Auth (user:password)', 'Header API Key (X-API-Key)'],
      },
      {
        key: 'Auth_valeur',
        label: 'Credential / Token Auth',
        value: '',
        placeholder: 'Jeton Bearer, user:password ou clé API',
      },
      {
        key: 'Body_type',
        label: 'Body Content Type',
        value: 'none',
        type: 'select',
        options: ['none', 'json', 'raw', 'form-urlencoded'],
      },
      {
        key: 'Body',
        label: 'Body Payload (supporte {{etape_precedente_json}})',
        value: '',
        type: 'textarea',
        placeholder: '{"data": {{etape_precedente_json}}}',
      },
      {
        key: 'Timeout_ms',
        label: 'Timeout requête (ms)',
        value: '30000',
        type: 'number',
        placeholder: '30000',
      },
    ],
  },
];

export function getDataCatalogItem(catalogId: string): WorkflowDataCatalogItem | undefined {
  return WORKFLOW_DATA_CATALOG.find((item) => item.catalogId === catalogId);
}

export function getDataCategoryMeta(categoryId: DataNodeCategoryId): WorkflowDataCategoryMeta | undefined {
  return WORKFLOW_DATA_CATEGORIES.find((cat) => cat.id === categoryId);
}

function collectAttachmentsAndLabels(node: WorkflowTreeNode): {
  attachments: ClaraAttachmentPayload[];
  labels: string[];
} {
  const attachments: ClaraAttachmentPayload[] = [];
  const labels: string[] = [node.name, node.value];

  if (node.attachment) {
    attachments.push(node.attachment);
    labels.push(node.attachment.name);
  }
  for (const child of node.children || []) {
    const sub = collectAttachmentsAndLabels(child);
    attachments.push(...sub.attachments);
    labels.push(...sub.labels);
  }
  return { attachments, labels };
}

function isWordOrProcedureTextDocument(node: WorkflowTreeNode): { matched: boolean; detectedReason: string } {
  const { attachments, labels } = collectAttachmentsAndLabels(node);
  const combinedText = labels
    .join(' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const procedureMatches = ['manuel des procedures', 'manuel de procedures', 'fiche de poste', 'fiches de poste', 'note de procedure', 'reglement interieur', 'organigramme narratif'].filter((kw) => combinedText.includes(kw));

  const wordAttachments = attachments.filter((att) => att.type === 'word' || /\.(docx?|rtf|odt)$/i.test(att.name || ''));
  const tabularAttachments = attachments.filter((att) => att.type === 'excel' || att.type === 'json' || /\.(xlsx?|xlsm|xlsb|csv|json|ods)$/i.test(att.name || ''));

  // If the target is a collection/folder that contains at least one tabular dataset AND it's not purely Word procedures, allow tabular ops
  if (tabularAttachments.length > 0 && wordAttachments.length === 0 && procedureMatches.length === 0) {
    return { matched: false, detectedReason: '' };
  }

  if (wordAttachments.length > 0 && tabularAttachments.length === 0) {
    return {
      matched: true,
      detectedReason: `Document Word détecté (« ${wordAttachments.map((a) => a.name).join(', ')} »)`,
    };
  }

  if (procedureMatches.length > 0 && tabularAttachments.length === 0) {
    return {
      matched: true,
      detectedReason: `Document narratif / procédure détecté (« ${procedureMatches[0]} »)`,
    };
  }

  return { matched: false, detectedReason: '' };
}

export function checkDataNodeCompatibility(item: WorkflowDataCatalogItem, targetNode: WorkflowTreeNode): DataCompatibilityResult {
  if (targetNode.kind === 'data_node') {
    return {
      compatible: false,
      severity: 'blocked',
      title: 'Cible invalide pour imbrication [DATA]',
      reason: `Un nœud [DATA] (${targetNode.name}) ne peut pas contenir directement un autre nœud [DATA].`,
      suggestion: 'Sélectionnez un Document, un Dossier, une Collection documentaire ou une Étape / Workflow parent.',
    };
  }

  const wordCheck = isWordOrProcedureTextDocument(targetNode);
  if (item.incompatibleWithWordProcedures && wordCheck.matched) {
    return {
      compatible: false,
      severity: 'blocked',
      title: `Opération ${item.name} incompatible`,
      reason: `${wordCheck.detectedReason} : l’opération ${item.name} exige des données tabulaires structurées (lignes/colonnes chiffrées) et ne peut pas s’appliquer à un document Word, un Manuel des procédures ou une Fiche de poste.`,
      suggestion: 'Utilisez plutôt [DATA Extraction], [DATA RAG] ou [DATA Prompt] pour ce document, ou appliquez [DATA SQL] / [DATA Aggregate] / [DATA Analyst] sur un fichier Excel/CSV (Grand livre, Fichier des ventes).',
    };
  }

  if (item.requiresTabularData && (targetNode.kind === 'document_item' || targetNode.kind === 'folder_group' || targetNode.kind === 'doc_collection')) {
    const { attachments } = collectAttachmentsAndLabels(targetNode);
    const hasPdfOnly = attachments.length > 0 && attachments.every((a) => a.type === 'pdf' || /\.pdf$/i.test(a.name || ''));
    if (hasPdfOnly) {
      return {
        compatible: false,
        severity: 'blocked',
        title: `Opération ${item.name} incompatible avec un PDF non structuré`,
        reason: `Le document PDF attaché (« ${attachments.map((a) => a.name).join(', ')} ») ne fournit pas de table relationnelle directe pour ${item.name}.`,
        suggestion: 'Appliquez d’abord [DATA Extraction] (mode Tableaux structurés) ou joignez un export Excel / CSV (.xlsx, .csv).',
      };
    }
  }

  return {
    compatible: true,
    severity: 'ok',
    title: 'Compatible',
    reason: item.restriction,
    suggestion: item.executionStrategy,
  };
}

export function cloneDataConfig(config?: WorkflowDataNodeConfig): WorkflowDataNodeConfig | undefined {
  if (!config) return undefined;
  return {
    ...config,
    variables: (config.variables || []).map((v) => ({ ...v })),
    jsonEntries: config.jsonEntries ? config.jsonEntries.map((entry) => ({ ...entry })) : undefined,
    checklistItems: config.checklistItems ? config.checklistItems.map((item) => ({ ...item })) : undefined,
    selectedSourceNodeIds: config.selectedSourceNodeIds ? [...config.selectedSourceNodeIds] : undefined,
  };
}

export function buildDataNodeSummaryValue(config: WorkflowDataNodeConfig): string {
  const firstFilled = (config.variables || []).find((v) => v.value.trim().length > 0);
  if (config.catalogId === 'data_json' && config.jsonEntries && config.jsonEntries.length > 0) {
    return `${config.jsonEntries.length} clé(s) JSON (${config.jsonEntries[0].key})`;
  }
  if (config.checklistItems && config.checklistItems.length > 0) {
    const activeCount = config.checklistItems.filter((c) => c.checked).length;
    return `${activeCount} critère(s) checklist actifs`;
  }
  if (!firstFilled) return 'Paramètres par défaut';
  const compact = firstFilled.value.replace(/\s+/g, ' ').trim();
  return compact.length > 48 ? `${compact.slice(0, 45)}…` : compact;
}

export function createDataTreeNode(item: WorkflowDataCatalogItem): WorkflowTreeNode {
  const dataConfig: WorkflowDataNodeConfig = {
    catalogId: item.catalogId,
    categoryId: item.categoryId,
    iconKey: item.iconKey,
    description: item.description,
    restriction: item.restriction,
    executionStrategy: item.executionStrategy,
    variables: item.defaultVariables.map((v) => ({ ...v })),
    jsonEntries: item.defaultJsonEntries ? item.defaultJsonEntries.map((e) => ({ ...e, id: nextWorkflowNodeId('json') })) : undefined,
    checklistItems: item.defaultChecklistItems ? item.defaultChecklistItems.map((c) => ({ ...c, id: nextWorkflowNodeId('chk') })) : undefined,
    ...(item.catalogId === 'node_contexte_data' ? { includeAllPrecedingNodes: true, selectedSourceNodeIds: [] } : {}),
  };

  return {
    id: nextWorkflowNodeId('data'),
    name: item.name,
    value: buildDataNodeSummaryValue(dataConfig),
    kind: 'data_node',
    checked: true,
    expanded: false,
    dataConfig,
    children: [],
  };
}

export function createFolderTreeNode(name = 'Dossier pièces audit'): WorkflowTreeNode {
  return {
    id: nextWorkflowNodeId('folder'),
    name,
    value: 'Dossier documentaire',
    kind: 'folder_group',
    checked: true,
    expanded: true,
    children: [
      {
        id: nextWorkflowNodeId('doc'),
        name: 'Pièce 1',
        value: '',
        kind: 'document_item',
        checked: true,
        expanded: false,
        attachment: null,
        children: [],
      },
    ],
  };
}

export function createCollectionTreeNode(name = 'Collection documentaire'): WorkflowTreeNode {
  return {
    id: nextWorkflowNodeId('collection'),
    name,
    value: 'Lot multi-documents (Bundle)',
    kind: 'doc_collection',
    checked: true,
    expanded: true,
    children: [
      {
        id: nextWorkflowNodeId('doc'),
        name: 'Document bundle 1',
        value: '',
        kind: 'document_item',
        checked: true,
        expanded: false,
        attachment: null,
        children: [],
      },
      {
        id: nextWorkflowNodeId('doc'),
        name: 'Document bundle 2',
        value: '',
        kind: 'document_item',
        checked: true,
        expanded: false,
        attachment: null,
        children: [],
      },
    ],
  };
}

export function serializeDataNodeToCommandLines(node: WorkflowTreeNode, parentName?: string): Array<{ key: string; value: string }> {
  const cfg = node.dataConfig;
  if (!cfg) {
    return node.name ? [{ key: node.name, value: node.value }] : [];
  }

  const lines: Array<{ key: string; value: string }> = [];
  const cleanNodeKey = node.name.startsWith('[') && node.name.endsWith(']') ? node.name : `[${node.name}]`;
  const targetSuffix = parentName ? ` (Cible: ${parentName})` : '';
  lines.push({
    key: cleanNodeKey,
    value: `${buildDataNodeSummaryValue(cfg)}${targetSuffix}`,
  });

  for (const variable of cfg.variables || []) {
    if (!variable.value.trim()) continue;
    lines.push({
      key: `[${cfg.catalogId.toUpperCase()}_${variable.key}]`,
      value: variable.value.trim(),
    });
  }

  if (cfg.catalogId === 'data_json' && Array.isArray(cfg.jsonEntries) && cfg.jsonEntries.length > 0) {
    const jsonMap = cfg.jsonEntries.reduce<Record<string, { valeur: string; rubriqueAudit?: string }>>((acc, entry) => {
      if (entry.key.trim()) {
        acc[entry.key.trim()] = {
          valeur: entry.value,
          ...(entry.rubriqueAudit?.trim() ? { rubriqueAudit: entry.rubriqueAudit.trim() } : {}),
        };
      }
      return acc;
    }, {});
    lines.push({
      key: '[DATA_JSON_SCHEMA]',
      value: JSON.stringify(jsonMap),
    });
  }

  if (Array.isArray(cfg.checklistItems) && cfg.checklistItems.length > 0) {
    const activeChecklist = cfg.checklistItems.filter((c) => c.checked && c.label.trim());
    if (activeChecklist.length > 0) {
      lines.push({
        key: '[CHECKLIST_REVUE_MANAGER]',
        value: JSON.stringify(
          activeChecklist.map((c, idx) => ({
            ordre: idx + 1,
            critere: c.label.trim(),
            obligatoire: Boolean(c.required),
          }))
        ),
      });
    }
  }

  return lines;
}

export function findTreeNodeById(root: WorkflowTreeNode, targetId: string): WorkflowTreeNode | null {
  if (root.id === targetId) return root;
  for (const child of root.children || []) {
    const found = findTreeNodeById(child, targetId);
    if (found) return found;
  }
  return null;
}

export function collectSelectableTargetNodes(root: WorkflowTreeNode): Array<{ id: string; label: string; kind: WorkflowTreeNode['kind'] }> {
  const list: Array<{ id: string; label: string; kind: WorkflowTreeNode['kind'] }> = [];
  const walk = (node: WorkflowTreeNode) => {
    if (node.kind === 'document_item' || node.kind === 'folder_group' || node.kind === 'doc_collection' || node.kind === 'documents_group' || node.kind === 'etape' || node.kind === 'root') {
      const kindLabel = node.kind === 'document_item' ? 'Document' : node.kind === 'folder_group' ? 'Dossier' : node.kind === 'doc_collection' ? 'Collection' : node.kind === 'documents_group' ? 'Groupe Docs' : node.kind === 'etape' ? 'Étape' : 'Workflow';
      const attachmentSuffix = node.attachment?.name ? ` (${node.attachment.name})` : '';
      list.push({
        id: node.id,
        label: `[${kindLabel}] ${node.name}${attachmentSuffix}`,
        kind: node.kind,
      });
    }
    for (const child of node.children || []) {
      walk(child);
    }
  };
  walk(root);
  return list;
}
