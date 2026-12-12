import type { OnboardingRoutingConfig, OnboardingScenarioBranchConfig, PeriodicityKind, ScenarioBaseMode, ScenarioWorkflowConfig, ScenarioWorkflowItemConfig } from '../types/clientWorkflow';

export interface BusinessProfileOption {
  id: string;
  label: string;
  shortLabel: string;
  focus: string;
}

export const BUSINESS_PROFILES: BusinessProfileOption[] = [
  {
    id: 'auditeur_interne',
    label: 'Auditeur interne / Senior',
    shortLabel: 'Audit interne',
    focus: 'Cartographie des risques, programmes de travail, tests de couverture, FRAP et suivi des recommandations.',
  },
  {
    id: 'dai',
    label: "Directeur de l'audit interne (DAI)",
    shortLabel: 'DAI / Direction Audit',
    focus: 'Plan annuel d’audit, supervision multi-missions, comités d’audit, KPIs et revue manager.',
  },
  {
    id: 'controle_interne',
    label: 'Responsable Contrôle Interne & Risques',
    shortLabel: 'Contrôle interne',
    focus: 'Surveillance permanente, contrôles de 1er et 2e niveau, matrices RACI, incidents et remédiation.',
  },
  {
    id: 'cac',
    label: 'Commissaire aux comptes (CAC) / Révision',
    shortLabel: 'CAC / Révision',
    focus: 'Lead schedules, revue analytique, circularisation, seuils de signification, contrôles de comptes SYSCOHADA/IFRS.',
  },
  {
    id: 'conformite',
    label: 'Responsable Conformité / LCB-FT / DPO',
    shortLabel: 'Conformité & LCB-FT',
    focus: 'KYC/AML, veille réglementaire, contrôles permanents réglementaires, déclarations et reporting régulateur.',
  },
  {
    id: 'controle_gestion',
    label: 'Contrôleur de gestion / Finance',
    shortLabel: 'Finance & Reporting',
    focus: 'Clôtures périodiques, rapprochements bancaires, contrôle budgétaire, tableaux de bord et synthèses direction.',
  },
];

export const PONCTUEL_PERIODICITIES = [
  { id: 'annuel', label: 'Annuel', description: 'Plan d’audit annuel, rapport annuel, revue de gouvernance, états financiers.' },
  { id: 'mensuel', label: 'Mensuel', description: 'Clôture mensuelle, tableaux de bord, surveillance permanente, rapprochements.' },
  { id: 'hebdomadaire', label: 'Hebdomadaire', description: 'Points hebdo de caisse/trésorerie, anomalies hebdomadaires, relances.' },
  { id: 'journalier', label: 'Journalier', description: 'Contrôle quotidien des caisses, suspens bancaires, alertes fraude/KYC.' },
] as const;

export const MISSION_GRANULARITIES = [
  { id: 'phase', label: 'Par Phase de mission', description: 'Préparation → Réalisation → Conclusion' },
  { id: 'etape_mission', label: 'Par Étape de mission', description: 'Cartographie → Programme de travail → Feuille de couverture → FRAP → Rapport' },
  { id: 'taches_sequentielles', label: 'Par Tâches séquentielles', description: 'Enchaînement granulaire tâche par tâche avec document, résultat et rubrique' },
] as const;

export interface Top100DocumentItem {
  rank: number;
  title: string;
  domain: string;
  profiles: string[];
  periodicity: PeriodicityKind;
  frequencyLabel: string;
  rubrique: string;
  defaultTask: string;
  defaultResult: string;
  suggestedNodeId: string;
}

const RAW_TOP_100_SPECS: Array<[string, string, string[], PeriodicityKind, string, string, string, string]> = [
  ['Plan d’audit interne annuel basé sur les risques', 'Planification & Gouvernance', ['auditeur_interne', 'dai'], 'ponctuel', 'Annuel', 'Planification', 'Prioriser l’univers d’audit selon criticité et couverture', 'Matrice plan annuel scorée'],
  ['Charte d’audit interne (normes IIA 2024)', 'Planification & Gouvernance', ['dai', 'auditeur_interne'], 'ponctuel', 'Annuel', 'Gouvernance', 'Mettre à jour la charte d’audit selon les standards IIA', 'Charte Word prête à signer'],
  ['Cartographie des risques d’entreprise (ERM)', 'Risques & Contrôle', ['auditeur_interne', 'dai', 'controle_interne'], 'ponctuel', 'Annuel', 'Risques majeurs', 'Consolidation des risques bruts/résiduels par processus', 'Heatmap + registre risques'],
  ['Rapport annuel du Comité d’Audit', 'Planification & Gouvernance', ['dai'], 'ponctuel', 'Annuel', 'Synthèse Comité', 'Compiler les constats critiques et taux de mise en œuvre', 'Présentation PPTX/DOCX Comité'],
  ['Plan de contrôle permanent annuel', 'Contrôle Interne', ['controle_interne', 'conformite'], 'ponctuel', 'Annuel', 'Surveillance', 'Définir le calendrier des contrôles de niveau 1 et 2', 'Planning annuel + matrice'],
  ['Lettre de mission CAC & Budget d’heures', 'Révision & CAC', ['cac'], 'mission', 'Par Phase', 'Acceptation mission', 'Formaliser périmètre, honoraires et équipe d’intervention', 'Lettre de mission normalisée'],
  ['Note d’orientation et de cadrage de mission', 'Préparation Mission', ['auditeur_interne', 'dai'], 'mission', 'Par Étape de mission', 'Cadrage', 'Définir objectifs, périmètre, calendrier et interlocuteurs', 'Note de cadrage structurée'],
  ['Questionnaire de prise de connaissance (QPC)', 'Préparation Mission', ['auditeur_interne', 'cac'], 'mission', 'Par Étape de mission', 'Compréhension', 'Collecter les données clés d’organisation et systèmes', 'QPC complété & analysé'],
  ['Analyse du manuel des procédures', 'Préparation Mission', ['auditeur_interne', 'controle_interne'], 'mission', 'Par Étape de mission', 'Procédures', 'Extraire circuits de validation, seuils et incompatibilités', 'Tableau forces/faiblesses'],
  ['Matrice de séparation des tâches (SoD)', 'Risques & Contrôle', ['auditeur_interne', 'controle_interne', 'cac'], 'mission', 'Par Tâches séquentielles', 'Séparation tâches', 'Croiser habilitations ERP et fiches de poste', 'Matrice conflits SoD'],
  ['Programme de travail d’audit (PTA)', 'Préparation Mission', ['auditeur_interne', 'dai'], 'mission', 'Par Étape de mission', 'Programme travail', 'Décliner objectifs de contrôle et diligences de test', 'Programme de travail détaillé'],
  ['Tableau des Forces et Faiblesse Apparentes (TFfA)', 'Préparation Mission', ['auditeur_interne'], 'mission', 'Par Étape de mission', 'Diagnostic initial', 'Synthétiser écarts de conception avant tests terrain', 'Tableau TFfA annoté'],
  ['Feuille de couverture des tests', 'Réalisation Mission', ['auditeur_interne'], 'mission', 'Par Étape de mission', 'Tests d’audit', 'Formaliser échantillon, critères, résultats et conclusion', 'Feuille de couverture signée'],
  ['FRAP (Feuille de Révélation et d’Analyse de Problème)', 'Réalisation Mission', ['auditeur_interne', 'dai'], 'mission', 'Par Étape de mission', 'Constats FRAP', 'Documenter fait, cause, conséquence et recommandation', 'Fiches FRAP structurées'],
  ['Rapport d’audit interne (Projet & Définitif)', 'Conclusion Mission', ['auditeur_interne', 'dai'], 'mission', 'Par Phase', 'Rapport final', 'Consolider synthèse exécutive, FRAP et plans d’action', 'Rapport Word prêt diffusion'],
  ['Matrice de suivi des recommandations', 'Conclusion Mission', ['auditeur_interne', 'dai', 'controle_interne'], 'ponctuel', 'Mensuel', 'Suivi recos', 'Vérifier avancement, preuves et échéances échues', 'Tableau statut recos + relances'],
  ['Tableau de bord mensuel des incidents opérationnels', 'Risques & Contrôle', ['controle_interne', 'dai'], 'ponctuel', 'Mensuel', 'Incidents', 'Agréger pertes, incidents et plans de remédiation', 'Dashboard Recharts & synthèse'],
  ['Contrôle quotidien de caisse & arrêtés de caisse', 'Trésorerie & Banque', ['controle_interne', 'controle_gestion', 'auditeur_interne'], 'ponctuel', 'Journalier', 'Caisse', 'Vérifier solde physique vs brouillard et plafonds autorisés', 'PV d’écart journalier'],
  ['Rapprochement bancaire mensuel & analyse suspens', 'Trésorerie & Banque', ['controle_gestion', 'cac', 'auditeur_interne'], 'ponctuel', 'Mensuel', 'Banque', 'Analyser ancienneté des suspens et écritures non dénouées', 'État rapprochement commenté'],
  ['Revue analytique mensuelle du compte de résultat', 'Finance & Comptabilité', ['controle_gestion', 'cac'], 'ponctuel', 'Mensuel', 'Revue analytique', 'Comparer N vs N-1 et Budget par poste avec explications', 'Analyse des variations + alertes'],
  ['Feuille maîtresse (Lead Schedule) Trésorerie', 'Révision & CAC', ['cac'], 'mission', 'Par Étape de mission', 'Cycle Trésorerie', 'Rapprocher balance N/N-1 et identifier variations significatives', 'Lead Trésorerie annotée'],
  ['Feuille maîtresse (Lead Schedule) Clients & Ventes', 'Révision & CAC', ['cac'], 'mission', 'Par Étape de mission', 'Cycle Clients', 'Analyser balance âgée, créances douteuses et cut-off', 'Lead Clients + provisions'],
  ['Feuille maîtresse (Lead Schedule) Fournisseurs & Achats', 'Révision & CAC', ['cac'], 'mission', 'Par Étape de mission', 'Cycle Achats', 'Vérifier FNP, dettes échues et exhaustivité charges', 'Lead Fournisseurs + tests'],
  ['Feuille maîtresse (Lead Schedule) Immobilisations', 'Révision & CAC', ['cac'], 'mission', 'Par Étape de mission', 'Cycle Immos', 'Recalculer dotations amortissements et cessions', 'Tableau mouvements immos'],
  ['Feuille maîtresse (Lead Schedule) Stocks', 'Révision & CAC', ['cac'], 'mission', 'Par Étape de mission', 'Cycle Stocks', 'Tester valorisation FIFO/CMP et dépréciations rotation lente', 'Lead Stocks + tests'],
  ['Feuille maîtresse (Lead Schedule) Personnel & Paie', 'Révision & CAC', ['cac', 'auditeur_interne'], 'mission', 'Par Étape de mission', 'Cycle Paie', 'Rapprocher livre de paie, DADS/CNPS et comptabilité', 'Lead Paie + écarts'],
  ['Feuille maîtresse (Lead Schedule) Capitaux Propres', 'Révision & CAC', ['cac'], 'mission', 'Par Étape de mission', 'Capitaux propres', 'Vérifier affectation du résultat et PV d’AG', 'Lead Capitaux propres'],
  ['Feuille maîtresse (Lead Schedule) Impôts & Taxes', 'Révision & CAC', ['cac'], 'mission', 'Par Étape de mission', 'Fiscalité', 'Contrôler déclarations TVA, IS et cadrage CA déclaré', 'Cadrage fiscal TVA/IS'],
  ['Calcul du seuil de signification & planification CAC', 'Révision & CAC', ['cac'], 'mission', 'Par Phase', 'Seuil signification', 'Calculer seuil global, planification et remontée d’ajustements', 'Note seuils CAC'],
  ['Lettre de circularisation Clients / Fournisseurs / Banques', 'Révision & CAC', ['cac'], 'mission', 'Par Étape de mission', 'Confirmations directes', 'Sélectionner tiers significatifs et préparer lettres types', 'Lot lettres + suivi réponses'],
  ['Rapport de synthèse du Commissaire aux Comptes', 'Révision & CAC', ['cac'], 'ponctuel', 'Annuel', 'Opinion CAC', 'Synthétiser ajustements, incertitudes et opinion finale', 'Projet rapport général CAC'],
  ['Contrôle hebdomadaire des factures fournisseurs en doublon', 'Achats & Fournisseurs', ['auditeur_interne', 'controle_interne', 'controle_gestion'], 'ponctuel', 'Hebdomadaire', 'Doublons achats', 'Détecter mêmes montants, dates et références fournisseurs', 'Liste anomalies doublons'],
  ['Audit du processus 3-way match (BC / BR / Facture)', 'Achats & Fournisseurs', ['auditeur_interne', 'controle_interne'], 'mission', 'Par Tâches séquentielles', 'Rapprochement 3 voies', 'Contrôler écarts quantités/prix entre commande, réception, facture', 'Tableau exceptions 3-way'],
  ['Revue du référentiel tiers fournisseurs (RIB / KYC)', 'Achats & Fournisseurs', ['controle_interne', 'conformite'], 'ponctuel', 'Mensuel', 'Référentiel tiers', 'Identifier fournisseurs sans NIF, RIB partagés ou employés liés', 'Rapport anomalies tiers'],
  ['Contrôle mensuel des notes de frais & avances', 'Achats & Fournisseurs', ['controle_interne', 'controle_gestion'], 'ponctuel', 'Mensuel', 'Notes de frais', 'Vérifier plafonds, justificatifs et doubles remboursements', 'Synthèse dépassements'],
  ['Contrôle hebdomadaire des journaux comptables manuels (OD)', 'Finance & Comptabilité', ['cac', 'auditeur_interne'], 'ponctuel', 'Hebdomadaire', 'Écritures OD', 'Analyser écritures passées le week-end, montants ronds et libellés', 'Score risque écritures'],
  ['Analyse loi de Benford sur les paiements', 'Data Analytics & Fraude', ['auditeur_interne', 'cac'], 'mission', 'Par Tâches séquentielles', 'Analyse Benford', 'Comparer distribution 1er chiffre vs loi théorique', 'Graphique Benford + écarts'],
  ['Échantillonnage statistique MUS (Unité Monétaire)', 'Data Analytics & Fraude', ['auditeur_interne', 'cac'], 'mission', 'Par Étape de mission', 'Échantillonnage', 'Déterminer taille d’échantillon et sélectionner items à tester', 'Échantillon exporté + intervalle'],
  ['Contrôle journalier des alertes LCB-FT / Sanctions', 'Conformité & LCB-FT', ['conformite'], 'ponctuel', 'Journalier', 'Filtrage sanctions', 'Trier alertes PPE/sanctions et documenter levées de doute', 'Registre journalier conformité'],
  ['Revue mensuelle des dossiers KYC clients à risque élevé', 'Conformité & LCB-FT', ['conformite'], 'ponctuel', 'Mensuel', 'KYC Risque élevé', 'Vérifier pièces d’identité, bénéficiaires effectifs et origine fonds', 'Checklist KYC + relances'],
  ['Déclaration de soupçon (TRACFIN / CENTIF) — Projet', 'Conformité & LCB-FT', ['conformite'], 'ponctuel', 'Hebdomadaire', 'Déclaration soupçon', 'Structurer chronologie des flux atypiques et justificatifs', 'Projet dossier confidentiel'],
  ['Cartographie des risques LCB-FT / Financement terrorisme', 'Conformité & LCB-FT', ['conformite', 'dai'], 'ponctuel', 'Annuel', 'Risques LCB-FT', 'Évaluer exposition par client, produit, canal et géographie', 'Matrice LCB-FT annuelle'],
  ['Audit du processus d’octroi de crédit bancaire', 'Banque & Crédit', ['auditeur_interne'], 'mission', 'Par Phase', 'Octroi crédit', 'Tester respect délégations, ratios et complétude garanties', 'FRAP & tests dossiers crédit'],
  ['Revue mensuelle du portefeuille crédit & créances en souffrance', 'Banque & Crédit', ['controle_interne', 'auditeur_interne'], 'ponctuel', 'Mensuel', 'PAR & Provisions', 'Calculer PAR 30/90j et vérifier règles de déclassement', 'Tableau déclassement & provisions'],
  ['Contrôle journalier des opérations de change & salle de marché', 'Banque & Crédit', ['controle_interne'], 'ponctuel', 'Journalier', 'Limites marché', 'Vérifier respect limites contrepartie et stop-loss', 'Rapport quotidien limites'],
  ['Audit de la conformité des garanties & sûretés', 'Banque & Crédit', ['auditeur_interne', 'conformite'], 'mission', 'Par Étape de mission', 'Garanties', 'Vérifier inscription hypothèque, validité assurances et expertises', 'Tableau lacunes garanties'],
  ['Contrôle mensuel de la paie et des éléments variables', 'RH & Paie', ['controle_interne', 'controle_gestion'], 'ponctuel', 'Mensuel', 'Paie mensuelle', 'Comparer M vs M-1, primes exceptionnelles et salariés sortis', 'Rapport contrôle paie'],
  ['Audit des entrées / sorties personnel & accès SI', 'RH & Paie', ['auditeur_interne', 'controle_interne'], 'ponctuel', 'Mensuel', 'Comptes orphelins', 'Croiser départs RH et comptes Active Directory / ERP actifs', 'Liste comptes à révoquer'],
  ['Revue annuelle des habilitations et droits d’accès IT', 'IT & Cybersécurité', ['auditeur_interne', 'controle_interne'], 'ponctuel', 'Annuel', 'Revue accès IT', 'Valider droits administrateurs, comptes génériques et politiques MDP', 'Rapport conformité accès'],
  ['Audit de sauvegarde et Plan de Reprise d’Activité (PRA/PCA)', 'IT & Cybersécurité', ['auditeur_interne', 'controle_interne'], 'ponctuel', 'Annuel', 'Résilience IT', 'Vérifier résultats tests de restauration, RPO et RTO', 'Rapport test PRA/PCA'],
  ['Contrôle hebdomadaire des logs critiques ERP / Base de données', 'IT & Cybersécurité', ['controle_interne', 'auditeur_interne'], 'ponctuel', 'Hebdomadaire', 'Journaux audit IT', 'Repérer modifications paramétrage et accès hors heures ouvrées', 'Synthèse événements IT'],
  ['Audit conformité RGPD / Protection des données (Registre traitements)', 'Conformité & LCB-FT', ['conformite'], 'ponctuel', 'Annuel', 'RGPD / Données', 'Mettre à jour registre traitements, durées conservation et sous-traitants', 'Registre RGPD + écarts'],
  ['Inventaire physique annuel des stocks & écarts', 'Stocks & Logistique', ['cac', 'auditeur_interne'], 'ponctuel', 'Annuel', 'Inventaire stocks', 'Consolider comptages physiques, écarts et provisions obsolescence', 'PV inventaire chiffré'],
  ['Suivi hebdomadaire des ruptures et surstocks', 'Stocks & Logistique', ['controle_gestion'], 'ponctuel', 'Hebdomadaire', 'Rotation stocks', 'Identifier références dormantes > 180j et ruptures critiques', 'Tableau rotation stocks'],
  ['Contrôle mensuel du cut-off des expéditions et livraisons', 'Stocks & Logistique', ['cac', 'controle_gestion'], 'ponctuel', 'Mensuel', 'Cut-off ventes', 'Vérifier bons de livraison vs facturation autour de la clôture', 'Tests cut-off BL/Factures'],
  ['Tableau de bord mensuel Direction Générale (KPI financiers)', 'Finance & Reporting', ['controle_gestion', 'dai'], 'ponctuel', 'Mensuel', 'Reporting DG', 'Générer graphiques CA, marge, BFR, trésorerie et commentaires', 'Dashboard DG + note'],
  ['Contrôle budgétaire mensuel & analyse des écarts', 'Finance & Reporting', ['controle_gestion'], 'ponctuel', 'Mensuel', 'Budget vs Réel', 'Expliquer écarts > 10% par centre de coût et proposer actions', 'Tableau écarts budgétaires'],
  ['Plan de trésorerie glissant hebdomadaire (13 semaines)', 'Trésorerie & Banque', ['controle_gestion'], 'ponctuel', 'Hebdomadaire', 'Cash forecast', 'Mettre à jour encaissements/décaissements prévisionnels et tension cash', 'Prévisionnel 13 semaines'],
  ['Contrôle journalier des encaissements et impayés clients', 'Ventes & Clients', ['controle_gestion', 'controle_interne'], 'ponctuel', 'Journalier', 'Encaissements', 'Identifier chèques/virements rejetés et déclencher relances', 'Liste impayés + emails'],
  ['Audit de la facturation et des remises commerciales', 'Ventes & Clients', ['auditeur_interne'], 'mission', 'Par Étape de mission', 'Remises & Tarifs', 'Vérifier autorisation des avoirs et remises hors barème', 'FRAP tarification'],
  ['Revue trimestrielle / mensuelle des engagements hors bilan', 'Finance & Comptabilité', ['cac', 'controle_gestion'], 'ponctuel', 'Mensuel', 'Hors bilan', 'Recenser cautions, garanties données/reçues et crédits-baux', 'Annexe engagements'],
  ['Contrôle des comptes d’attente et comptes de passage (47x)', 'Finance & Comptabilité', ['cac', 'controle_interne'], 'ponctuel', 'Mensuel', 'Comptes d’attente', 'Justifier soldes non apurés > 30 jours et proposer régularisation', 'État justification 47x'],
  ['Contrôle fiscal mensuel TVA collectée / déductible', 'Fiscalité', ['controle_gestion', 'cac'], 'ponctuel', 'Mensuel', 'Cadrage TVA', 'Rapprocher CA déclaré sur CA3/TVA vs comptabilité générale', 'Tableau cadrage TVA'],
  ['Audit de conformité des marchés publics / appels d’offres', 'Achats & Fournisseurs', ['auditeur_interne', 'conformite'], 'mission', 'Par Phase', 'Appels d’offres', 'Contrôler mise en concurrence, PV d’attribution et seuils', 'Rapport conformité marchés'],
  ['Contrôle des contrats prestataires & renouvellements tacites', 'Juridique & Conformité', ['controle_interne', 'conformite'], 'ponctuel', 'Mensuel', 'Contrats actifs', 'Alerter 90j avant échéance et vérifier clauses SLA/RGPD', 'Échéancier contrats'],
  ['Audit du cycle de gestion des sinistres (Assurance)', 'Assurance', ['auditeur_interne'], 'mission', 'Par Phase', 'Sinistres', 'Tester délais d’ouverture, expertises, provisions PSAP et règlements', 'Programme & FRAP sinistres'],
  ['Contrôle des primes émises et encaissées (Assurance)', 'Assurance', ['controle_interne', 'cac'], 'ponctuel', 'Mensuel', 'Primes & Cessions', 'Rapprocher émissions techniques vs encaissements et réassurance', 'Cadrage primes mensuel'],
  ['Revue actuarielle des provisions techniques (Assurance)', 'Assurance', ['cac', 'dai'], 'ponctuel', 'Annuel', 'Provisions tech.', 'Analyser suffisance des provisions PPNA/PSAP et sinistres graves', 'Note revue provisions'],
  ['Audit de conformité HSE / Sécurité & Environnement', 'Industrie & Énergie', ['auditeur_interne', 'controle_interne'], 'mission', 'Par Phase', 'Conformité HSE', 'Vérifier permis, formations sécurité, incidents et plans d’urgence', 'Grille audit HSE'],
  ['Contrôle de maintenance préventive & disponibilité actifs', 'Industrie & Énergie', ['controle_interne'], 'ponctuel', 'Mensuel', 'Maintenance actifs', 'Analyser taux de réalisation GMAO et coûts pannes critiques', 'Indicateurs maintenance'],
  ['Audit de la gouvernance des projets IT / Capex', 'Planification & Gouvernance', ['auditeur_interne', 'dai'], 'mission', 'Par Phase', 'Projets & Capex', 'Contrôler business case, jalons, dérives budget et recette', 'Rapport revue projet'],
  ['Veille réglementaire mensuelle (BCEAO / COBAC / OHADA / AMF)', 'Conformité & LCB-FT', ['conformite', 'dai'], 'ponctuel', 'Mensuel', 'Veille normes', 'Synthétiser nouveaux textes applicables et impacts procédures', 'Bulletin veille réglementaire'],
  ['Fiche d’entretien d’audit (Compte-rendu structuré)', 'Réalisation Mission', ['auditeur_interne'], 'mission', 'Par Tâches séquentielles', 'Entretiens audit', 'Transformer notes brutes d’entretien en constats & points à tester', 'CR d’entretien structuré'],
  ['Demande de pièces justificatives (PBC List) & Relance audités', 'Préparation Mission', ['auditeur_interne', 'cac'], 'mission', 'Par Tâches séquentielles', 'Collecte PBC', 'Générer liste pièces attendues et suivre taux de remise', 'Tracker PBC + emails'],
  ['Revue qualité d’un dossier de travail (Supervision Manager)', 'Conclusion Mission', ['dai', 'cac'], 'mission', 'Par Phase', 'Revue qualité', 'Vérifier piste d’audit, références croisées et complétude preuves', 'Note de revue supervision'],
  ['Synthèse des ajustements et anomalies d’audit non corrigées', 'Conclusion Mission', ['cac', 'dai'], 'mission', 'Par Étape de mission', 'Ajustements audit', 'Agréger écarts chiffrés vs seuil de remontée d’ajustements', 'Tableau récap ajustements'],
  ['Évaluation de la maturité du contrôle interne (COSO)', 'Contrôle Interne', ['controle_interne', 'dai'], 'ponctuel', 'Annuel', 'Maturité COSO', 'Évaluer les 5 composantes et 17 principes COSO sur le périmètre', 'Radar maturité COSO'],
  ['Test hebdomadaire des contrôles clés automatisés (KCI)', 'Contrôle Interne', ['controle_interne'], 'ponctuel', 'Hebdomadaire', 'Indicateurs KCI', 'Mesurer taux d’échec des contrôles paramétrés et alerter', 'Tableau KCI hebdo'],
  ['Reporting hebdomadaire des anomalies caisses / agences', 'Trésorerie & Banque', ['controle_interne', 'auditeur_interne'], 'ponctuel', 'Hebdomadaire', 'Réseau agences', 'Classer agences par nombre d’écarts et montant cumulé', 'Classement agences à risque'],
  ['Contrôle journalier des virements urgents / hors seuil', 'Trésorerie & Banque', ['controle_interne', 'controle_gestion'], 'ponctuel', 'Journalier', 'Virements sensibles', 'Vérifier double signature et cohérence bénéficiaire vs facture', 'Journal contrôle virements'],
  ['Audit du processus de clôture comptable (Fast Close)', 'Finance & Comptabilité', ['auditeur_interne', 'controle_gestion'], 'mission', 'Par Phase', 'Clôture rapide', 'Analyser goulots d’étranglement J+1 à J+10 et qualité cut-off', 'Plan amélioration clôture'],
  ['Analyse des marges et remises par client / produit', 'Ventes & Clients', ['controle_gestion', 'auditeur_interne'], 'ponctuel', 'Mensuel', 'Rentabilité', 'Détecter ventes à perte et dérives de remises commerciales', 'Dashboard marges + alertes'],
  ['Contrôle des immobilisations en cours et mises en service', 'Finance & Comptabilité', ['cac', 'controle_gestion'], 'ponctuel', 'Mensuel', 'Immos en cours', 'Identifier projets achevés non transférés en amortissement', 'Liste immos à activer'],
  ['Audit de l’externalisation & prestataires critiques (Sous-traitance)', 'Risques & Contrôle', ['auditeur_interne', 'conformite'], 'ponctuel', 'Annuel', 'Risque tiers', 'Évaluer SLA, continuité d’activité et dépendance prestataire', 'Matrice risques tiers'],
  ['Plan de continuité & gestion de crise (Exercices annuels)', 'Risques & Contrôle', ['controle_interne', 'dai'], 'ponctuel', 'Annuel', 'Gestion crise', 'Documenter scénarios de crise, cellules et retours d’exercice', 'Bilan exercice PCA'],
  ['Contrôle mensuel des cartes affaires & frais dirigeants', 'Achats & Fournisseurs', ['auditeur_interne', 'controle_interne'], 'ponctuel', 'Mensuel', 'Cartes affaires', 'Rapprocher relevés bancaires cartes vs justificatifs et politique', 'État contrôle cartes'],
  ['Vérification hebdomadaire des avoirs et annulations de ventes', 'Ventes & Clients', ['controle_interne', 'auditeur_interne'], 'ponctuel', 'Hebdomadaire', 'Avoirs / Fraude', 'Repérer avoirs émis sans retour marchandise ni validation N+1', 'Liste avoirs atypiques'],
  ['Contrôle journalier de la caisse recette / point de vente (POS)', 'Ventes & Clients', ['controle_gestion', 'controle_interne'], 'ponctuel', 'Journalier', 'Caisse POS', 'Rapprocher Z de caisse, CB, mobile money et dépôts banque', 'Fiche écart Z de caisse'],
  ['Revue du tableau des flux de trésorerie (TFT SYSCOHADA/IFRS)', 'Finance & Comptabilité', ['cac', 'controle_gestion'], 'ponctuel', 'Annuel', 'Flux trésorerie', 'Recalculer variation BFR, flux exploitation/investissement/financement', 'TFT contrôlé & commenté'],
  ['Audit des conventions réglementées (Art. 438 OHADA / CAC)', 'Révision & CAC', ['cac'], 'ponctuel', 'Annuel', 'Conventions régl.', 'Recenser conventions avec dirigeants et vérifier autorisation CA', 'Projet rapport spécial'],
  ['Contrôle de la continuité d’exploitation & ratios financiers', 'Révision & CAC', ['cac', 'controle_gestion'], 'ponctuel', 'Annuel', 'Continuité expl.', 'Calculer BFR, endettement, liquidité et tester alertes', 'Note continuité exploitation'],
  ['Audit du dispositif anti-corruption (Sapin II / ISO 37001)', 'Conformité & LCB-FT', ['conformite', 'auditeur_interne'], 'ponctuel', 'Annuel', 'Anti-corruption', 'Tester cartographie corruption, cadeaux/invitations et lanceurs alerte', 'Rapport maturité anti-corruption'],
  ['Contrôle mensuel des cadeaux, invitations & mécénat', 'Conformité & LCB-FT', ['conformite', 'controle_interne'], 'ponctuel', 'Mensuel', 'Éthique & Cadeaux', 'Vérifier respect seuils déclaration et absence de conflit d’intérêt', 'Registre vérifié'],
  ['Revue des dossiers de subventions et financements publics', 'Secteur Public & Projets', ['auditeur_interne', 'cac'], 'mission', 'Par Phase', 'Subventions', 'Contrôler éligibilité des dépenses, cofinancement et pièces', 'Rapport certification dépenses'],
  ['Audit des marchés de travaux et avenants', 'Secteur Public & Projets', ['auditeur_interne'], 'mission', 'Par Phase', 'Travaux & Avenants', 'Vérifier décomptes, avancement physique et cumul avenants < seuil', 'FRAP marchés travaux'],
  ['Synthèse hebdomadaire des tickets & alertes cybersécurité (SOC)', 'IT & Cybersécurité', ['controle_interne', 'conformite'], 'ponctuel', 'Hebdomadaire', 'Alertes SOC', 'Consolider incidents critiques, temps de remédiation et vulnérabilités', 'Flash hebdo cyber'],
  ['Test mensuel des sauvegardes hors-site et immutabilité', 'IT & Cybersécurité', ['controle_interne'], 'ponctuel', 'Mensuel', 'Backups', 'Vérifier intégrité checksum, chiffrement et succès restauration', 'PV contrôle sauvegardes'],
  ['Contrôle mensuel des frais généraux et abonnements SaaS', 'Finance & Reporting', ['controle_gestion'], 'ponctuel', 'Mensuel', 'Frais généraux', 'Détecter licences inactives, hausses tarifaires et doublons', 'Plan d’économies SaaS'],
  ['Bilan annuel de l’activité d’audit interne (QAIP / KPIs)', 'Planification & Gouvernance', ['dai'], 'ponctuel', 'Annuel', 'Qualité Audit QAIP', 'Mesurer taux réalisation plan, délais rapports et satisfaction audités', 'Rapport annuel QAIP'],
  ['Matrice de surveillance permanente consolidée multi-processus', 'Contrôle Interne', ['controle_interne', 'auditeur_interne', 'dai'], 'ponctuel', 'Mensuel', 'Surveillance 360', 'Agréger tous les contrôles clés récurrents et responsables', 'Matrice surveillance complète'],
];

export const TOP_100_DOCUMENTS: Top100DocumentItem[] = RAW_TOP_100_SPECS.map((entry, idx) => {
  const [title, domain, profiles, periodicity, frequencyLabel, rubrique, defaultTask, defaultResult] = entry;
  const lower = `${title} ${domain} ${defaultTask}`.toLowerCase();
  let suggestedNodeId = 'node_llm_google';
  if (/dashboard|tableau de bord|kpi|graphique/i.test(lower)) suggestedNodeId = 'node_agent_dashboard';
  else if (/benford|statistique|échantillon|doublon|ecart|écarts|ratio|recalcul/i.test(lower)) suggestedNodeId = 'data_analyst';
  else if (/veille|réglementaire|normes|standards/i.test(lower)) suggestedNodeId = 'node_agent_websearch';
  else if (/word|pptx|charte|lettre|rapport|note/i.test(lower)) suggestedNodeId = 'node_agent_skill_office';
  else if (/relance|pbc|demande de pièces/i.test(lower)) suggestedNodeId = 'node_relance_audite';
  else if (/revue qualité|supervision/i.test(lower)) suggestedNodeId = 'node_revue_manager';
  else if (/manuel|procédure|contrat|kyc/i.test(lower)) suggestedNodeId = 'data_extraction';
  return {
    rank: idx + 1,
    title,
    domain,
    profiles,
    periodicity,
    frequencyLabel,
    rubrique,
    defaultTask,
    defaultResult,
    suggestedNodeId,
  };
});

export const DEFAULT_ONBOARDING_BRANCHES: OnboardingScenarioBranchConfig[] = [
  {
    id: 'scenario_1',
    code: 'SC-01',
    title: 'Scénario 1 · Comprendre les commandes du menu Démarrer',
    optionLabel: 'Comprendre et exécuter les commandes du menu Démarrer',
    description: 'Parcours guidé classique pour découvrir l’enchaînement des étapes de mission (Cartographie, PTA, Couverture, FRAP), tester en mode Démo et exécuter dans le chat.',
    conditionExpression: "SI besoin == 'scenario_1' (Comprendre les commandes du menu Démarrer)",
    enabled: true,
    entryTab: 'besoins',
    accentColor: '#0ea5e9',
    baseMode: 'scenario_1',
    subScenarios: [],
    steps: [
      { id: 's1_1', order: 1, title: 'Profil métier & contexte', description: 'Collecter fonction, secteur, priorités, étapes et processus.', targetTab: 'besoins', conditionNote: 'Questions séquentielles standards' },
      { id: 's1_2', order: 2, title: 'Étude de cas terrain', description: 'Mise en situation Africa Financial Bank (Plateau).', targetTab: 'etude', conditionNote: 'Compréhension méthodologique' },
      { id: 's1_3', order: 3, title: 'Documents entrants', description: 'Collecte des manuels, balances et pièces contextuelles.', targetTab: 'documents', conditionNote: 'Documents & [DATA]' },
      { id: 's1_4', order: 4, title: 'Génération & Exécution commandes', description: 'Copier et exécuter les commandes dans l’atelier pratique.', targetTab: 'commandes', conditionNote: 'Mode Démo ou Normal' },
      { id: 's1_5', order: 5, title: 'Intégration Menu Démarrer', description: 'Appliquer les commandes personnalisées dans le menu Démarrer.', targetTab: 'integration', conditionNote: 'Publication client' },
    ],
  },
  {
    id: 'scenario_2',
    code: 'SC-02',
    title: 'Scénario 2 · Automatiser ou améliorer un workflow',
    optionLabel: 'Automatiser un document ou améliorer un workflow existant',
    description: 'Le user définit son profil métier, sa périodicité (ponctuel Annuel/Mensuel/Hebdo/Journalier ou mission Phase/Étape/Tâches), ses tâches séquentielles (Tâche, Document, Résultat, Rubrique + Actions/Sous-actions) puis l’Agent génère le workflow séquentiel vers Workflow Menu.',
    conditionExpression: "SI besoin == 'scenario_2' (Automatiser ou améliorer un workflow)",
    enabled: true,
    entryTab: 'besoins',
    accentColor: '#10b981',
    baseMode: 'scenario_2',
    subScenarios: [],
    steps: [
      { id: 's2_1', order: 1, title: 'Profil métier & Périodicité', description: 'Choisir profil métier + documents ponctuels (A/M/H/J) ou activités de mission.', targetTab: 'besoins', conditionNote: 'Obligatoire avant sélection' },
      { id: 's2_2', order: 2, title: 'Top 100 & Tâches séquentielles', description: 'Définir pour chaque étape : Tâche, Document, Résultat, Rubrique (+ Actions/Sous-actions).', targetTab: 'besoins', conditionNote: 'Aide du Top 100 du domaine' },
      { id: 's2_3', order: 3, title: 'Matching Agent → Nodes standards', description: 'L’agent associe chaque tâche aux nodes de Workflow séquentiel.', targetTab: 'besoins', conditionNote: 'Génération IA / Matching' },
      { id: 's2_4', order: 4, title: 'Transfert vers Workflow Menu', description: 'Dépôt dans « Workflows en attente de validation ».', targetTab: 'menu', conditionNote: 'Statut initial : En attente' },
      { id: 's2_5', order: 5, title: 'Test Séquentiel ou Retour Agent', description: 'Tester dans Workflow séquentiel ou renvoyer à l’agent pour ajuster.', targetTab: 'sequentiel', conditionNote: 'Boucle itérative' },
      { id: 's2_6', order: 6, title: 'Validation finale (Workflow & Nodes)', description: 'Valider pour activer dans la liste des workflows actifs.', targetTab: 'menu', conditionNote: 'Statut final : Validé / Actif' },
    ],
  },
  {
    id: 'scenario_3',
    code: 'SC-03',
    title: 'Scénario 3 · Modéliser un template avec Agent Skill Office Anthropic',
    optionLabel: 'Modéliser un template de mission avec un Agent Skill Office Anthropic',
    description: 'Parcours dédié pour générer un livrable Word (.docx), Excel (.xlsx), PPTX ou PDF modélisé selon un document exemple joint via les skills Anthropic.',
    conditionExpression: "SI besoin == 'scenario_3' (Modéliser un template avec Agent Skill Office Anthropic)",
    enabled: true,
    entryTab: 'besoins',
    accentColor: '#8b5cf6',
    baseMode: 'scenario_3',
    subScenarios: [],
    steps: [
      { id: 's3_1', order: 1, title: 'Choix du Skill Office Anthropic', description: 'Sélectionner docx (skills/docx/SKILL.md), xlsx, pptx ou pdf.', targetTab: 'besoins', conditionNote: 'Dossier skills du projet' },
      { id: 's3_2', order: 2, title: 'Document exemple & Données JSON', description: 'Joindre le document gabarit exemple + données d’entrée + contexte.', targetTab: 'besoins', conditionNote: 'Contexte modèle + inputs' },
      { id: 's3_3', order: 3, title: 'Assemblage Node Skill Office', description: 'Création du workflow équipé du node Agent Skill Office + Contexte.', targetTab: 'menu', conditionNote: 'Transféré dans Workflow Menu' },
      { id: 's3_4', order: 4, title: 'Test & Validation du template', description: 'Exécuter dans Séquentiel puis valider dans Workflow Menu.', targetTab: 'sequentiel', conditionNote: 'Statut Validé / Actif' },
    ],
  },
];

export const DEFAULT_SCENARIO_WORKFLOWS: ScenarioWorkflowConfig[] = [
  {
    id: 'wf_scenario_default',
    code: 'WF-SC-01',
    title: 'Workflow scénario · Enchaînement complet (SC-01 → SC-02 → SC-03)',
    description: 'Enchaîne séquentiellement dans l’ordre les scénarios cochés (par défaut les 3 scénarios existants).',
    enabled: true,
    items: [
      { scenarioId: 'scenario_1', checked: true, order: 1 },
      { scenarioId: 'scenario_2', checked: true, order: 2 },
      { scenarioId: 'scenario_3', checked: true, order: 3 },
    ],
  },
];

export const DEFAULT_ONBOARDING_ROUTING_CONFIG: OnboardingRoutingConfig = {
  version: 2,
  updatedAt: Date.now(),
  entryTab: 'besoins',
  needsQuestionTitle: 'Choix du besoin & Routing intelligent',
  needsQuestionPrompt: 'Que souhaitez-vous faire principalement aujourd’hui ?',
  branches: DEFAULT_ONBOARDING_BRANCHES,
  scenarioWorkflows: DEFAULT_SCENARIO_WORKFLOWS,
};

export function inferScenarioBaseMode(branch?: Partial<OnboardingScenarioBranchConfig> | null): ScenarioBaseMode {
  if (branch?.baseMode) return branch.baseMode;
  if (branch?.id === 'scenario_1' || branch?.id === 'scenario_2' || branch?.id === 'scenario_3') {
    return branch.id;
  }
  return 'custom';
}

export function syncWorkflowItemsWithBranches(
  existingItems: ScenarioWorkflowItemConfig[] | undefined,
  branches: OnboardingScenarioBranchConfig[],
  defaultCheckedNew = false
): ScenarioWorkflowItemConfig[] {
  const byId = new Map<string, ScenarioWorkflowItemConfig>();
  for (const item of existingItems || []) {
    if (item && item.scenarioId) {
      byId.set(item.scenarioId, { ...item });
    }
  }
  const orderedChecked: ScenarioWorkflowItemConfig[] = [];
  const unchecked: ScenarioWorkflowItemConfig[] = [];

  for (const branch of branches) {
    const found = byId.get(branch.id);
    if (found) {
      if (found.checked) orderedChecked.push(found);
      else unchecked.push(found);
    } else {
      const created: ScenarioWorkflowItemConfig = {
        scenarioId: branch.id,
        checked: defaultCheckedNew,
        order: branches.length + 1,
      };
      if (created.checked) orderedChecked.push(created);
      else unchecked.push(created);
    }
  }

  orderedChecked.sort((a, b) => (a.order || 999) - (b.order || 999));
  const combined = [...orderedChecked, ...unchecked];
  return combined.map((item, idx) => ({
    ...item,
    order: idx + 1,
  }));
}

export function normalizeOnboardingRoutingConfig(
  incoming?: Partial<OnboardingRoutingConfig> | null
): OnboardingRoutingConfig {
  const baseBranches =
    Array.isArray(incoming?.branches) && incoming!.branches.length > 0
      ? incoming!.branches
      : DEFAULT_ONBOARDING_BRANCHES;

  const branches: OnboardingScenarioBranchConfig[] = baseBranches.map((b) => ({
    ...b,
    baseMode: inferScenarioBaseMode(b),
    subScenarios: Array.isArray(b.subScenarios) ? b.subScenarios : [],
    steps: Array.isArray(b.steps) ? b.steps : [],
  }));

  const rawWorkflows =
    Array.isArray(incoming?.scenarioWorkflows) && incoming!.scenarioWorkflows.length > 0
      ? incoming!.scenarioWorkflows
      : DEFAULT_SCENARIO_WORKFLOWS;

  const scenarioWorkflows: ScenarioWorkflowConfig[] = rawWorkflows.map((wf) => ({
    ...wf,
    items: syncWorkflowItemsWithBranches(wf.items, branches, false),
  }));

  return {
    version: incoming?.version || 2,
    updatedAt: incoming?.updatedAt || Date.now(),
    entryTab: incoming?.entryTab || 'besoins',
    needsQuestionTitle: incoming?.needsQuestionTitle || DEFAULT_ONBOARDING_ROUTING_CONFIG.needsQuestionTitle,
    needsQuestionPrompt: incoming?.needsQuestionPrompt || DEFAULT_ONBOARDING_ROUTING_CONFIG.needsQuestionPrompt,
    branches,
    scenarioWorkflows,
  };
}

const LOCAL_ROUTING_STORAGE_PREFIX = 'eaudit_onboarding_routing_local_v2_';

export function loadOnboardingRoutingLocal(userId?: string): OnboardingRoutingConfig | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_ROUTING_STORAGE_PREFIX}${userId || 'default'}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingRoutingConfig>;
    return normalizeOnboardingRoutingConfig(parsed);
  } catch {
    return null;
  }
}

export function saveOnboardingRoutingLocal(userId: string | undefined, config: OnboardingRoutingConfig): void {
  try {
    localStorage.setItem(`${LOCAL_ROUTING_STORAGE_PREFIX}${userId || 'default'}`, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}
