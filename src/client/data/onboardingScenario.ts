export interface ScenarioOption {
  id: string;
  label: string;
  exclusif?: boolean;
}

export interface ScenarioQuestion {
  id: string;
  section: 'besoins' | 'documents' | 'demo';
  titre: string;
  question: string;
  aide?: string;
  multiSelect?: boolean;
  memoire_cle?: string;
  allowOther?: boolean;
  otherPlaceholder?: string;
  options: ScenarioOption[];
}

export interface CommandTemplateLine {
  txt: string;
  si?: 'source';
}

export interface CommandTemplate {
  titre: string;
  rationale: string;
  lignes: CommandTemplateLine[];
}

export interface CaseStudyDialogue {
  speaker: string;
  text: string;
  accent?: 'primary' | 'neutral';
}

export interface CaseStudyScene {
  timeLabel: string;
  locationLabel: string;
  narrationBefore?: string;
  dialogue?: CaseStudyDialogue;
  narrationAfter?: string;
}

export interface CaseStudySpec {
  title: string;
  subtitle: string;
  badge: string;
  introBubble: string;
  scenes: CaseStudyScene[];
}

export interface OnboardingScenario {
  libelles: {
    resume_intro: string;
    resume_suite: string;
  };
  caseStudy: CaseStudySpec;
  questions: ScenarioQuestion[];
  commandes: {
    ordre: string[];
    defaut: string[];
    ligne_demo: string;
    ligne_workflow_builder: string;
    templates: Record<string, CommandTemplate>;
  };
}

export const ONBOARDING_SCENARIO: OnboardingScenario = {
  libelles: {
    resume_intro: 'Vous êtes {fonction} ({secteur}). Voici la chaîne que je vous propose pour « {processus} » :',
    resume_suite: 'Copiez chaque commande dans le chat, dans l’ordre. Vous pouvez revenir en arrière pour ajuster.',
  },
  caseStudy: {
    title: 'Étude de cas · Africa Financial Bank (Plateau)',
    subtitle: 'Pourquoi la note de cadrage et la cartographie des risques sont indispensables avant d’auditer les caisses.',
    badge: 'Cas statique',
    introBubble: 'Avant de collecter vos documents, voici une mise en situation concrète pour illustrer l’enjeu du cadrage et de la cartographie des risques.',
    scenes: [
      {
        timeLabel: 'Lundi, 08h15',
        locationLabel: '5ème étage du siège Africa Financial Bank, Plateau',
        narrationBefore: 'Lundi, 08h15. Au 5ème étage du siège Africa Financial Bank au Plateau, Kouamé Innocent, auditeur senior, aborde le DAI avec ses dossiers sous le bras.',
        dialogue: {
          speaker: 'Auditeur Senior',
          text: '« Bonjour patron ! On descend à l’agence du Plateau ce matin. Avez-vous validé la note de cadrage et la cartographie pour cibler nos tests sur les caisses ? »',
          accent: 'primary',
        },
        narrationAfter: 'Martial confiant balaie la question d’un geste de la main.',
      },
      {
        timeLabel: 'Lundi, 08h20',
        locationLabel: 'Couloir de la Direction de l’Audit Interne',
        dialogue: {
          speaker: 'DAI',
          text: '« Pas de temps à perdre avec du cadrage théorique, Innocent ! Reprenez le programme général de l’an dernier et pointez tous les bordereaux un par un du début à la fin. »',
          accent: 'neutral',
        },
        narrationAfter: 'Innocent repart étonné... l’équipe va devoir tout vérifier à l’aveugle ?',
      },
      {
        timeLabel: 'Abidjan, 21h00',
        locationLabel: 'Bureau du DAI',
        narrationBefore: 'Abidjan, 21h00. Épuisé après douze heures d’analyse, Gnahoré Martial, nouveau DAI en période d’essai, se prend la tête entre les mains.',
        dialogue: {
          speaker: 'Auditeur Senior',
          text: '« Patron, nous avons passé la journée sur des opérations mineures alors qu’un écart critique existait sur les remises de caisse et les plafonds d’autorisation... Sans cartographie préalable, on a manqué l’essentiel. »',
          accent: 'primary',
        },
        narrationAfter: 'Leçon retenue : cadrer la mission, hiérarchiser les risques et structurer les tests ciblés avec E-audit dès le démarrage.',
      },
    ],
  },
  questions: [
    {
      id: 'fonction',
      section: 'besoins',
      titre: 'Fonction',
      question: 'Parlez-moi de vous pour que je vous aide dès le premier jour. Quelle est votre fonction ?',
      memoire_cle: 'fonction',
      allowOther: true,
      otherPlaceholder: 'Autre fonction (ex: Inspecteur général)...',
      options: [
        { id: 'responsable_audit', label: 'Responsable audit / contrôle' },
        { id: 'dae', label: "Directeur de l'audit interne" },
        { id: 'chef_mission', label: 'Chef de mission / Superviseur' },
        { id: 'auditeur_interne', label: 'Auditeur interne / Senior' },
        { id: 'cac', label: 'Commissaire aux comptes' },
      ],
    },
    {
      id: 'secteur',
      section: 'besoins',
      titre: 'Secteur',
      question: 'Dans quel secteur travaillez-vous ?',
      memoire_cle: 'secteur',
      allowOther: true,
      otherPlaceholder: 'Autre secteur (ex: Microfinance, Agro-industrie)...',
      options: [
        { id: 'banque', label: 'Banque' },
        { id: 'assurance', label: 'Assurance' },
        { id: 'industrie', label: 'Industrie & Énergie' },
        { id: 'telecom', label: 'Télécoms & IT' },
        { id: 'commerce', label: 'Commerce & Distribution' },
        { id: 'public', label: 'Secteur public' },
      ],
    },
    {
      id: 'pain_points',
      section: 'besoins',
      titre: 'Priorités',
      question: 'Qu’aimeriez-vous retirer de votre assiette ?',
      aide: 'Plusieurs choix possibles.',
      multiSelect: true,
      memoire_cle: 'pain_points',
      allowOther: true,
      otherPlaceholder: 'Préciser un autre enjeu...',
      options: [
        { id: 'juniors_anomalies', label: "Mes juniors ne détectent pas d'anomalies" },
        { id: 'redaction_lente', label: 'Rédiger les programmes de travail prend trop de temps' },
        { id: 'tracabilite', label: 'Manque de traçabilité & piste d’audit' },
        { id: 'formalisation_frap', label: 'Formaliser les FRAP & rapports rapidement' },
        { id: 'surveillance', label: 'Structurer la surveillance permanente' },
      ],
    },
    {
      id: 'etapes',
      section: 'besoins',
      titre: 'Étapes de mission',
      question: 'Quelles étapes de mission voulez-vous automatiser ?',
      aide: 'Plusieurs choix possibles.',
      multiSelect: true,
      options: [
        { id: 'cartographie', label: 'Cartographie des risques' },
        { id: 'programme', label: 'Programme de travail' },
        { id: 'couverture', label: 'Feuille de couverture' },
        { id: 'frap', label: 'FRAP' },
        { id: 'matrice', label: 'Matrice de surveillance permanente' },
      ],
    },
    {
      id: 'processus',
      section: 'besoins',
      titre: 'Processus',
      question: 'Sur quel processus ?',
      memoire_cle: 'processus',
      allowOther: true,
      otherPlaceholder: 'Saisissez le nom du processus (ex: credit, caisse, achats)...',
      options: [
        { id: 'credit', label: 'Crédit' },
        { id: 'tresorerie', label: 'Trésorerie & Caisse' },
        { id: 'achats', label: 'Achats & Fournisseurs' },
        { id: 'ventes', label: 'Ventes & Clients' },
        { id: 'paie', label: 'Paie & RH' },
        { id: 'stocks', label: 'Stocks & Logistique' },
      ],
    },
    {
      id: 'documents',
      section: 'documents',
      titre: 'Documents',
      question: 'De quels documents disposez-vous ?',
      aide: 'Plusieurs choix possibles.',
      multiSelect: true,
      allowOther: true,
      otherPlaceholder: 'Autre document entrant...',
      options: [
        { id: 'manuel_procedures', label: 'Manuel de procédures' },
        { id: 'fiches_poste', label: 'Fiches de poste' },
        { id: 'cartographie_risques', label: 'Cartographie des risques' },
        { id: 'balance_comptable', label: 'Balance comptable / Grand livre' },
        { id: 'organigramme', label: 'Organigramme & pouvoirs' },
        { id: 'aucun', label: "Aucun pour l'instant", exclusif: true },
      ],
    },
    {
      id: 'demo',
      section: 'demo',
      titre: 'Mode Démo',
      question: 'Souhaitez-vous vous entraîner avec des données fictives ?',
      options: [
        { id: 'oui', label: 'Oui, activer le Mode Démo' },
        { id: 'non', label: 'Non, mode normal' },
      ],
    },
  ],
  commandes: {
    ordre: ['cartographie', 'programme', 'couverture', 'frap', 'matrice'],
    defaut: ['programme'],
    ligne_demo: '[Demo] = Activate',
    ligne_workflow_builder: '[Workflow command builder] = Activate',
    templates: {
      cartographie: {
        titre: 'Cartographie des risques',
        rationale: 'Identifie les risques majeurs, causes racines et cotations de criticité sur le processus.',
        lignes: [{ txt: '[Command] = /Cartographie des risques' }, { txt: '[Processus] = {processus}' }, { txt: '[Nb de lignes] = 30' }],
      },
      programme: {
        titre: 'Programme de travail',
        rationale: 'Définit les objectifs d’audit, contrôles clés et diligences adaptés aux enjeux retenus.',
        lignes: [{ txt: '[Command] = Programme de travail' }, { txt: '[Processus] = {processus}' }, { txt: '[Source] = {source}', si: 'source' }, { txt: '[Directive] = {directive}' }, { txt: '[Nb de lignes] = 25' }],
      },
      couverture: {
        titre: 'Feuille de couverture',
        rationale: 'Formalise les tests de contrôle et critères de validation sur un échantillon ciblé.',
        lignes: [{ txt: '[Command] = Couverture' }, { txt: '[Processus] = {processus}' }, { txt: '[CTR X] = 5' }, { txt: '[Nb de lignes] = 15' }],
      },
      frap: {
        titre: 'FRAP',
        rationale: 'Structure les constats d’audit, causes, conséquences et recommandations.',
        lignes: [{ txt: '[Command] = /Frap' }, { txt: '[Processus] = {processus}' }, { txt: '[Assertion] = {assertion}' }],
      },
      matrice: {
        titre: 'Matrice de surveillance permanente',
        rationale: 'Organise les contrôles permanents récurrents, responsables et indicateurs de suivi.',
        lignes: [{ txt: '[Command] = Etape de mission' }, { txt: '[Processus] = {processus}' }, { txt: '[Etape de mission] = Matrice de surveillance permanente' }, { txt: '[Nb de lignes] = 25' }],
      },
    },
  },
};
