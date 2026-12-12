/**
 * DemarrerMenu Component - Version complète avec structure E-revision
 *
 * Menu contextuel hiérarchique pour automatiser les prompts E-audit
 * Design inspiré du menu Claude/ChatGPT avec deux panneaux côte à côte
 */

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import ReactDOM from 'react-dom';
import { Play, ChevronRight, FileText, Shield, ClipboardList, FileCheck, AlertTriangle, Map as MapIcon, BarChart3, Calculator, Briefcase, X, Zap, TrendingUp, User, Package, Building, Users, Truck, UserCheck, PiggyBank, Receipt, Target, FileSearch, CheckSquare, BookOpen, HelpCircle, Settings, GraduationCap, Cog, Ban, GripHorizontal, Move, RotateCcw } from 'lucide-react';
import { clientApi } from '../api';
import type { ClaraAttachmentPayload, EvaluatedSoftwareSecurity } from '../types';
import type { ClientIntegratedCommand, SequentialWorkflowDefinition } from '../types/clientWorkflow';
import { appendThreeEmptyVariableLines, CLIENT_WORKFLOWS_UPDATED_EVENT, extractCommandLinesAndResources, generateAllModesFromCommand, getClientCommandAttachments, loadClientWorkflowsLocal, saveClientWorkflowsLocal } from '../utils/clientWorkflowEngine';
import { extractCommandTextFromTree, loadSequentialWorkflowsLocal, saveSequentialWorkflowsLocal, SEQUENTIAL_WORKFLOWS_UPDATED_EVENT } from '../utils/sequentialWorkflowEngine';

// ============================================================
// TYPES
// ============================================================

interface ModeItem {
  id: string;
  label: string;
  prefix?: string;
  command?: string;
  attachedDocuments?: ClaraAttachmentPayload[];
  isClientWorkflow?: boolean;
}

interface EtapeItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  command?: string;
  modes?: ModeItem[];
  norme?: string; // Norme d'audit associée
  attachedDocuments?: ClaraAttachmentPayload[];
  isClientWorkflow?: boolean;
}

interface TestItem {
  id: string;
  reference: string;
  label: string;
  processus: string;
  command: string;
  modes?: ModeItem[];
  attachedDocuments?: ClaraAttachmentPayload[];
  isClientWorkflow?: boolean;
}

interface CycleComptable {
  id: string;
  label: string;
  icon: React.ReactNode;
  tests: TestItem[];
}

interface PhaseItem {
  id: string;
  label: string;
  etapes?: EtapeItem[];
  cycles?: CycleComptable[];
  modes?: ModeItem[];
}
interface LogicielItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  phases: PhaseItem[];
}

interface DemarrerMenuProps {
  onInsertCommand: (command: string, attachedDocuments?: ClaraAttachmentPayload[]) => void;
  disabled?: boolean;
  softwareAccess?: Record<string, EvaluatedSoftwareSecurity>;
  isAdmin?: boolean;
  userId?: string;
}

// ============================================================
// MODES DISPONIBLES
// ============================================================

const MODES: ModeItem[] = [
  { id: 'normal', label: 'Mode normal', prefix: '' },
  { id: 'demo', label: 'Demo', prefix: '[Demo] = Activate\n' },
  { id: 'avance', label: 'Avancé', prefix: '[Mode] = Avancé\n' },
  { id: 'methodo', label: 'Methodo audit', prefix: '[Mode] = Avancé\n- [Methodo audit] : Activate\n' },
  { id: 'guide-commandes', label: 'Guide des commandes', prefix: '[Mode] = Avancé\n[Guide des commandes] : Activate\n' },
  { id: 'manuel', label: 'Manuel', prefix: '[Mode] = Manuel\n' },
];

const ECIA_MODES: ModeItem[] = [
  { id: 'cours', label: 'Cours', prefix: '' },
  { id: 'qcm', label: 'Question Qcm', prefix: '' },
];

// ============================================================
// CONFIGURATION DU MENU - VERSION COMPLÈTE
// ============================================================

const MENU_DATA: LogicielItem[] = [
  {
    id: 'e-audit-pro',
    label: 'E-audit pro',
    icon: <Briefcase className='w-4 h-4' />,
    phases: [
      {
        id: 'phase-preparation',
        label: 'Phase de préparation',
        etapes: [
          {
            id: 'collecte-documentaire',
            label: 'Collecte documentaire',
            icon: <FileSearch className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Collecte documentaire
[Modele] : Processus, document, Direction, operationnel
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Collecte documentaire
[Modele] : Processus, document, Direction, operationnel
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 30`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Collecte documentaire
[Modele] : Processus, document, Direction, operationnel
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 30`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Collecte documentaire
[Modele] : Processus, document, Direction, operationnel
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 30`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Collecte documentaire
[Modele] : Processus, document, Direction, operationnel
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 30`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Collecte documentaire
[Modele] : Processus, document, Direction, operationnel
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 30`,
              },
            ],
          },
          {
            id: 'questionnaire-prise-connaissance',
            label: 'Questionnaire prise de connaissance',
            icon: <HelpCircle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Collecte documentaire
[Etape de mission] = Questionnaire prise de connaissance
[Modele] : Processus, sous processus, Questionnaire de prise de connaissance
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Collecte documentaire
[Etape de mission] = Questionnaire prise de connaissance
[Modele] : Processus, sous processus, Questionnaire de prise de connaissance
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 30`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Collecte documentaire
[Etape de mission] = Questionnaire prise de connaissance
[Modele] : Processus, sous processus, Questionnaire de prise de connaissance
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 30`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Collecte documentaire
[Etape de mission] = Questionnaire prise de connaissance
[Modele] : Processus, sous processus, Questionnaire de prise de connaissance
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 30`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Collecte documentaire
[Etape de mission] = Questionnaire prise de connaissance
[Modele] : Processus, sous processus, Questionnaire de prise de connaissance
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 30`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Collecte documentaire
[Etape de mission] = Questionnaire prise de connaissance
[Modele] : Processus, sous processus, Questionnaire de prise de connaissance
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 30`,
              },
            ],
          },
          {
            id: 'cartographie-processus',
            label: 'Cartographie des processus',
            icon: <MapIcon className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Questionnaire prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] : Cycle, Processus, sous processus, operations
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Questionnaire prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] : Cycle, Processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 30`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Questionnaire prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] : Cycle, Processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 30`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Questionnaire prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] : Cycle, Processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 30`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Questionnaire prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] : Cycle, Processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 30`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Questionnaire prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] : Cycle, Processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 30`,
              },
            ],
          },
          {
            id: 'cartographie-risques',
            label: 'Cartographie des risques',
            icon: <AlertTriangle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = /Cartographie des risques
[Processus] = Sécurité trésorerie
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Cartographie des risques
[Processus] = Sécurité trésorerie
[Modele] : operationnel, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice numerique - 5 niveau
[Integration] = integration_min
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 40`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Cartographie des risques
[Processus] = Sécurité trésorerie
[Modele] : operationnel, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice numerique - 5 niveau
[Integration] = integration_min
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 40`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Cartographie des risques
[Processus] = Sécurité trésorerie
[Modele] : operationnel, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice numerique - 5 niveau
[Integration] = integration_min
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 40`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Cartographie des risques
[Processus] = Sécurité trésorerie
[Modele] : operationnel, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice numerique - 5 niveau
[Integration] = integration_min
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 40`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Cartographie des risques
[Processus] = Sécurité trésorerie
[Modele] : operationnel, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice numerique - 5 niveau
[Integration] = integration_min
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 40`,
              },
            ],
          },
          {
            id: 'referentiel-ci',
            label: 'Referentiel de controle interne',
            icon: <Shield className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Referentiel de controle interne
[Modele] : Processus, Tache clé, objectif de contrôle, risques, contrôles clé
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Referentiel de controle interne
[Modele] : Processus, Tache clé, objectif de contrôle, risques, contrôles clé
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 30`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Referentiel de controle interne
[Modele] : Processus, Tache clé, objectif de contrôle, risques, contrôles clé
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 30`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Referentiel de controle interne
[Modele] : Processus, Tache clé, objectif de contrôle, risques, contrôles clé
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 30`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Referentiel de controle interne
[Modele] : Processus, Tache clé, objectif de contrôle, risques, contrôles clé
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 30`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Referentiel de controle interne
[Modele] : Processus, Tache clé, objectif de contrôle, risques, contrôles clé
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 30`,
              },
            ],
          },
          {
            id: 'rapport-orientation',
            label: "Rapport d'orientation",
            icon: <Target className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Referentiel de controle interne
[Etape de mission] = Rapport d'orientation
[Modele] : Processus, Objectifs generaux de contrôle interne, Objectifs spécifiques
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Referentiel de controle interne
[Etape de mission] = Rapport d'orientation
[Modele] : Processus, Objectifs generaux de contrôle interne, Objectifs spécifiques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 30`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Referentiel de controle interne
[Etape de mission] = Rapport d'orientation
[Modele] : Processus, Objectifs generaux de contrôle interne, Objectifs spécifiques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 30`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Referentiel de controle interne
[Etape de mission] = Rapport d'orientation
[Modele] : Processus, Objectifs generaux de contrôle interne, Objectifs spécifiques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 30`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Referentiel de controle interne
[Etape de mission] = Rapport d'orientation
[Modele] : Processus, Objectifs generaux de contrôle interne, Objectifs spécifiques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 30`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Referentiel de controle interne
[Etape de mission] = Rapport d'orientation
[Modele] : Processus, Objectifs generaux de contrôle interne, Objectifs spécifiques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 30`,
              },
            ],
          },
          {
            id: 'programme-travail',
            label: 'Programme de travail',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Programme de travail
[Processus] = inventaire de caisse
[Nb de lignes] = 25`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Programme de travail
[Processus] = inventaire de caisse
[Modele] : Point de controle, Risque, assertion, anomalie courantes, document
[Extension] = objectif de controle, document
[Integration] = integration_min
[Directive] = Cibler uniquement les operations d'inventaire de caisse en priorite
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 20`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Programme de travail
[Processus] = inventaire de caisse
[Modele] : Point de controle, Risque, assertion, anomalie courantes, document
[Extension] = objectif de controle, document
[Integration] = integration_min
[Directive] = Cibler uniquement les operations d'inventaire de caisse en priorite
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 20`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Programme de travail
[Processus] = inventaire de caisse
[Modele] : Point de controle, Risque, assertion, anomalie courantes, document
[Extension] = objectif de controle, document
[Integration] = integration_min
[Directive] = Cibler uniquement les operations d'inventaire de caisse en priorite
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 20`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Programme de travail
[Processus] = inventaire de caisse
[Modele] : Point de controle, Risque, assertion, anomalie courantes, document
[Extension] = objectif de controle, document
[Integration] = integration_min
[Directive] = Cibler uniquement les operations d'inventaire de caisse en priorite
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 20`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Programme de travail
[Processus] = inventaire de caisse
[Modele] : Point de controle, Risque, assertion, anomalie courantes, document
[Extension] = objectif de controle, document
[Integration] = integration_min
[Directive] = Cibler uniquement les operations d'inventaire de caisse en priorite
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 20`,
              },
            ],
          },
        ],
      },
      {
        id: 'phase-realisation',
        label: 'Phase de réalisation',
        etapes: [
          {
            id: 'feuille-couverture',
            label: 'Feuille couverture',
            norme: '14.6 Documentation relative à la mission',
            icon: <FileCheck className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Couverture
[Processus] = Sécurité trésorerie
[Contrôle] = Verifier l exhaustivite des inventaires de caisse
[Modele de test] = no, compte, site, libelle, solde BG, Solde Pv inventaire
[Nb de lignes] = 15`,
              },
              {
                id: 'demo',
                label: 'Demo',
                command: `[Command] = Couverture
[Processus] = Sécurité trésorerie
[Contrôle] = Verifier l exhaustivite des inventaires de caisse
[Modele de test] = no, compte, site, libelle, solde BG, Solde Pv inventaire
[Nb de lignes] = 15
[Demo] = Activate`,
              },
            ],
          },
        ],
      },
      {
        id: 'phase-conclusion',
        label: 'Phase de conclusion',
        etapes: [
          {
            id: 'frap',
            label: 'Frap',
            norme: '14.3 Évaluation des constats',
            icon: <AlertTriangle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'synthese-frap',
            label: 'Synthèse des Frap',
            norme: '14.2 Analyses et constats potentiels de la mission',
            icon: <FileSearch className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Table_Template
[Node] = Frap`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'rapport-provisoire',
            label: 'Rapport provisoire',
            norme: '14.5 Conclusions de la mission',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Table_Template
[Node] = Synthèse`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'reunion-cloture',
            label: 'Réunion de clôture',
            norme: '11.3 Communication des résultats',
            icon: <CheckSquare className='w-4 h-4' />,
            command: `[Command] = Réunion de clôture
[Processus] = 
[Objectif] = `,
          },
          {
            id: 'rapport-final',
            label: 'Rapport final',
            norme: '15.1 Communication des résultats définitifs de la mission',
            icon: <FileCheck className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Table_Template
[Node] = Rapport provisoire`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Etape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'suivi-recos',
            label: 'Suivi des recos',
            norme: '15.2 Suivi des recommandations',
            icon: <CheckSquare className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Table_Template
[Node] = Rapport final`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
[Guide des commandes] : Activate`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-revision',
    label: 'E-revision',
    icon: <Calculator className='w-4 h-4' />,
    phases: [
      {
        id: 'planification',
        label: 'Planification',
        etapes: [
          {
            id: 'design',
            label: 'Design',
            icon: <Settings className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[test] : DD155
[Etape précédente] = Prise de connaissance du domaine audite
[Etape de mission] = Design
[Integration] = Design
[Nb de lignes] = 10`,
              },
              {
                id: 'demo',
                label: 'Demo',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[test] : DD155
[Etape précédente] = Prise de connaissance du domaine audite
[Etape de mission] = Design
[Integration] = Design
[Demo] = Activate
[Nb de lignes] = 10`,
              },
              {
                id: 'methodo',
                label: 'Methodo revision',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[test] : DD155
[Etape précédente] = Prise de connaissance du domaine audite
[Etape de mission] = Design
[Modele] : Sous processus, Objectif de contrôle, Taches cle, Questionnaire identification risque, Assertion, Dispositif de maitrises des risques du client, Contrôle cle attendus, references documentaire, Anomalies, Conclusion
[Directive] = Remplir toutes les colonnes en simulant des lignes satisfaisante t des lignes non satisfaisantes
[Integration] = Design
[Methodo revision] : Activate
[Nb de lignes] = 10`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[test] : DD155
[Etape précédente] = Prise de connaissance du domaine audite
[Etape de mission] = Design
[Modele] : Sous processus, Objectif de contrôle, Taches cle, Questionnaire identification risque, Assertion, Dispositif de maitrises des risques du client, Contrôle cle attendus, references documentaire, Anomalies, Conclusion
[Directive] = Remplir toutes les colonnes en simulant des lignes satisfaisante t des lignes non satisfaisantes
[Integration] = Design
[Guide des commandes] : Activate
[Nb de lignes] = 10`,
              },
            ],
          },
          {
            id: 'implementation',
            label: 'Implementation',
            icon: <Cog className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[test] : DD155
[Etape précédente] = Design du contrôle interne
[Etape de mission] = Implementation du contrôle interne
[Integration] = Implementation_modelisation
[Nb de lignes] = 25`,
              },
              {
                id: 'demo',
                label: 'Demo',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[test] : DD155
[Etape précédente] = Design du contrôle interne
[Etape de mission] = Implementation du contrôle interne
[Integration] = Implementation_modelisation
[Demo] = Activate
[Nb de lignes] = 25`,
              },
              {
                id: 'methodo',
                label: 'Methodo revision',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[test] : DD155
[Etape précédente] = Design du contrôle interne
[Etape de mission] = Implementation du contrôle interne
[Contexte de base]
Description de [Contexte de base]
[Contexte de base] contient les resultat des test sur le Design. Notre objectif est de faire des test pour confirmer ou infirmer l implementation des controle cle selon les resultats des test de design
Contenu de [Contexte de base]
{ "Etape mission - Design": [ { "table 1": { "Etape": "Programme de travail / Questionnaire de Contrôle Interne", "Normes": "Norme 2240 - Programme de travail de la mission", "Reference": "PRG-TRESO-002", "Methode": "Méthode des assertions par les objectifs de contrôle" } }, { "table 2": [ { "no": 1, "Sous processus": "Organisation et Séparation des tâches", "Objectif de contrôle": "Garantir l'indépendance de la fonction de rapprochement bancaire.", "Taches cle": "Définition des rôles", "Questionnaire identification risque": "La personne effectuant le rapprochement est-elle indépendante de la tenue de la caisse et de l'émission des paiements ?", "Assertion": "Séparation des exercices", "Dispositif de maitrises des risques du client": "Le comptable fournisseurs effectue les paiements et réalise également le rapprochement bancaire sur le logiciel Sage.", "Contrôle cle attendus": "Le Responsable Administratif et Financier s'assure que l'agent en charge du rapprochement n'a pas accès aux moyens de paiement ni aux écritures de caisse.", "references documentaire": "Fiches de poste, Matrice des droits d'accès SI", "Anomalies": "Cumul de fonctions incompatible créant un risque de dissimulation de fraude.", "Conclusion": "Non-Satisfaisant" } ] } ] }
[Modele] : Objectif de contrôle, Travaux a effectuer, Resultat, Tableau de test , Document de test, Echantillon, Conclusion
[Integration] = Implementation_modelisation
[Methodo revision] : Activate
[Nb de lignes] = 25`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[test] : DD155
[Etape précédente] = Design du contrôle interne
[Etape de mission] = Implementation du contrôle interne
[Contexte de base]
Description de [Contexte de base]
[Contexte de base] contient les resultat des test sur le Design. Notre objectif est de faire des test pour confirmer ou infirmer l implementation des controle cle selon les resultats des test de design
Contenu de [Contexte de base]
{ "Etape mission - Design": [ { "table 1": { "Etape": "Programme de travail / Questionnaire de Contrôle Interne", "Normes": "Norme 2240 - Programme de travail de la mission", "Reference": "PRG-TRESO-002", "Methode": "Méthode des assertions par les objectifs de contrôle" } }, { "table 2": [ { "no": 1, "Sous processus": "Organisation et Séparation des tâches", "Objectif de contrôle": "Garantir l'indépendance de la fonction de rapprochement bancaire.", "Taches cle": "Définition des rôles", "Questionnaire identification risque": "La personne effectuant le rapprochement est-elle indépendante de la tenue de la caisse et de l'émission des paiements ?", "Assertion": "Séparation des exercices", "Dispositif de maitrises des risques du client": "Le comptable fournisseurs effectue les paiements et réalise également le rapprochement bancaire sur le logiciel Sage.", "Contrôle cle attendus": "Le Responsable Administratif et Financier s'assure que l'agent en charge du rapprochement n'a pas accès aux moyens de paiement ni aux écritures de caisse.", "references documentaire": "Fiches de poste, Matrice des droits d'accès SI", "Anomalies": "Cumul de fonctions incompatible créant un risque de dissimulation de fraude.", "Conclusion": "Non-Satisfaisant" } ] } ] }
[Modele] : Objectif de contrôle, Travaux a effectuer, Resultat, Tableau de test , Document de test, Echantillon, Conclusion
[Integration] = Implementation_modelisation
[Guide des commandes] : Activate
[Nb de lignes] = 25`,
              },
            ],
          },
          {
            id: 'evaluation-risque',
            label: 'Evaluation risque',
            icon: <AlertTriangle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Evaluation des risques
[Processus] = Controle des rapprochements bancaires
[Modele] : Sous processus, Taches cle, Assertion, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice alphabetique - 4 niveau
[Contexte de base]
[Modelisation] : les informations des rapprochements bancaires
[Integration] = Implementation_cartographie
[Nb de lignes] = 25`,
              },
              {
                id: 'demo',
                label: 'Demo',
                command: `[Command] = Evaluation des risques
[Processus] = Controle des rapprochements bancaires
[Modele] : Sous processus, Taches cle, Assertion, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice alphabetique - 4 niveau
[Contexte de base]
[Modelisation] : les informations des rapprochements bancaires
[Integration] = Implementation_cartographie
[Demo] = Activate
[Nb de lignes] = 25`,
              },
              {
                id: 'methodo',
                label: 'Methodo revision',
                command: `[Command] = Evaluation des risques
[Processus] = Controle des rapprochements bancaires
[Modele] : Sous processus, Taches cle, Assertion, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice alphabetique - 4 niveau
[Contexte de base]
[Modelisation] : les informations des rapprochements bancaires
[Integration] = Implementation_cartographie
[Methodo revision] : Activate
[Nb de lignes] = 25`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Evaluation des risques
[Processus] = Controle des rapprochements bancaires
[Modele] : Sous processus, Taches cle, Assertion, risque, évaluation risque, probabilité, impact, controle audit
[Matrice de criticite] = Matrice alphabetique - 4 niveau
[Contexte de base]
[Modelisation] : les informations des rapprochements bancaires
[Integration] = Implementation_cartographie
[Guide des commandes] : Activate
[Nb de lignes] = 25`,
              },
            ],
          },
          {
            id: 'feuille-couverture-implementation',
            label: 'Feuille de couverture implementation',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Couverture
[Processus] = Controle des rapprochements bancaires
[Contrôle] = vérifier que les rapprochements bancaires ont été étables et approuvés sur la periode
[Integration] = Implementation_programme_controle
[Nb de lignes] = 25`,
              },
              {
                id: 'demo',
                label: 'Demo',
                command: `[Command] = Couverture
[Processus] = Controle des rapprochements bancaires
[Contrôle] = vérifier que les rapprochements bancaires ont été étables et approuvés sur la periode
[Integration] = Implementation_programme_controle
[Nb de lignes] = 25
[Demo] = Activate`,
              },
            ],
          },
          {
            id: 'matrice-controle-comptes',
            label: 'Matrice de contrôle des comptes',
            icon: <CheckSquare className='w-4 h-4' />,
            modes: [
              {
                id: 'tresorerie-r1',
                label: 'Trésorerie - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : Trésorerie
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'tresorerie-r2',
                label: 'Trésorerie - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : Trésorerie
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'tresorerie-r3',
                label: 'Trésorerie - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : Trésorerie
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Séparation des périodes`,
              },
              {
                id: 'ventes-r1',
                label: 'Ventes - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : Ventes
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'ventes-r2',
                label: 'Ventes - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : Ventes
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'ventes-r3',
                label: 'Ventes - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : Ventes
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Séparation des périodes`,
              },
              {
                id: 'stocks-r1',
                label: 'Stocks - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : Stock
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'stocks-r2',
                label: 'Stocks - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : Stock
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'stocks-r3',
                label: 'Stocks - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : Stock
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Évaluation`,
              },
              {
                id: 'capitaux-propres-r1',
                label: 'Capitaux propres - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : capitaux propres
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'capitaux-propres-r2',
                label: 'Capitaux propres - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : capitaux propres
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'capitaux-propres-r3',
                label: 'Capitaux propres - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : capitaux propres
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Présentation`,
              },
              {
                id: 'achats-r1',
                label: 'Achats - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : fournisseur
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'achats-r2',
                label: 'Achats - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : fournisseur
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'achats-r3',
                label: 'Achats - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : fournisseur
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Séparation des périodes`,
              },
              {
                id: 'immobilisations-r1',
                label: 'Immobilisations - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : Immobilisations
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'immobilisations-r2',
                label: 'Immobilisations - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : Immobilisations
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'immobilisations-r3',
                label: 'Immobilisations - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : Immobilisations
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Évaluation`,
              },
              {
                id: 'personnel-r1',
                label: 'Personnel - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : personnel
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'personnel-r2',
                label: 'Personnel - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : personnel
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'personnel-r3',
                label: 'Personnel - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : personnel
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Séparation des périodes`,
              },
              {
                id: 'emprunts-r1',
                label: 'Emprunts - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : client
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'emprunts-r2',
                label: 'Emprunts - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : client
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'emprunts-r3',
                label: 'Emprunts - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : client
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Évaluation`,
              },
              {
                id: 'impot-taxes-r1',
                label: 'Impôt et taxes - Risque 1',
                command: `[Command] : Programme_controle_comptes
[Processus] : impôt et taxes
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'impot-taxes-r2',
                label: 'Impôt et taxes - Risque 2',
                command: `[Command] : Programme_controle_comptes
[Processus] : impôt et taxes
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'impot-taxes-r3',
                label: 'Impôt et taxes - Risque 3',
                command: `[Command] : Programme_controle_comptes
[Processus] : impôt et taxes
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Séparation des périodes`,
              },
              {
                id: 'charge-exploitation-r1',
                label: "Charge d'exploitation - Risque 1",
                command: `[Command] : Programme_controle_comptes
[Processus] : charge d'exploitation
[Niveau de risque R] = 1
[Assertion] = Validité`,
              },
              {
                id: 'charge-exploitation-r2',
                label: "Charge d'exploitation - Risque 2",
                command: `[Command] : Programme_controle_comptes
[Processus] : charge d'exploitation
[Niveau de risque R] = 2
[Assertion] = Validité, Exhaustivité`,
              },
              {
                id: 'charge-exploitation-r3',
                label: "Charge d'exploitation - Risque 3",
                command: `[Command] : Programme_controle_comptes
[Processus] : charge d'exploitation
[Niveau de risque R] = 3
[Assertion] = Validité, Exhaustivité, Comptabilisation, Séparation des périodes`,
              },
            ],
          },
        ],
      },
      {
        id: 'revue-analytique',
        label: 'Revue analytique',
        etapes: [
          {
            id: 'regles-methodes-comptables',
            label: 'Règles et méthodes comptables',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] : Règles et méthodes comptables
[Processus] : Trésorerie
[Données de base] = pièce jointe`,
              },
              {
                id: 'demo',
                label: 'Demo',
                command: `[Command] : Règles et méthodes comptables
[Processus] : Trésorerie
[Données de base] = pièce jointe
[Demo] = Activate`,
              },
            ],
          },
          {
            id: 'lead-balance',
            label: 'Lead balance',
            icon: <Calculator className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `Lead_balance = Activate`,
              },
            ],
          },
          {
            id: 'leadsheet',
            label: 'Leadsheet',
            icon: <Calculator className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Leadsheet
[Processus] = Trésorerie
[Données de base] = pièce jointe`,
              },
              {
                id: 'demo',
                label: 'Demo',
                command: `[Command] = Leadsheet
[Processus] = Trésorerie
[Données de base] = pièce jointe
[Demo] = Activate`,
              },
            ],
          },
          {
            id: 'revue-analytique-generale',
            label: 'Revue analytique générale',
            icon: <BarChart3 className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] : Revue analytique
[Processus] : Trésorerie
[Données de base] = pièce jointe`,
              },
              {
                id: 'demo',
                label: 'Demo',
                command: `[Command] : Revue analytique
[Processus] : Trésorerie
[Données de base] = pièce jointe
[Demo] = Activate`,
              },
              {
                id: 'methodo',
                label: 'Methodo revision',
                command: `[Command] = Revue analytique
[Processus] = 
[Période] = 
[Objectif] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Methodo revision] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Revue analytique
[Processus] = 
[Période] = 
[Objectif] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
            ],
          },
        ],
      },
      {
        id: 'programme-controle',
        label: 'Programme de contrôle',
        cycles: [
          {
            id: 'cycle-tresorerie',
            label: 'Trésorerie',
            icon: <Calculator className='w-4 h-4' />,
            tests: [
              {
                id: 'tresorerie-aa040',
                reference: 'AA040',
                label: 'Rapprochements',
                processus: 'Trésorerie',
                command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA040
[reference] = Rapprochements
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA040
[reference] = Rapprochements
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA040
[reference] = Rapprochements
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA040
[reference] = Rapprochements
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA040
[reference] = Rapprochements
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA040
[reference] = Rapprochements
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA040
[reference] = Rapprochements
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'tresorerie-aa145',
                reference: 'AA145',
                label: 'Test sur les décaissements après la clôture',
                processus: 'Trésorerie',
                command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA145
[reference] = Test sur les décaissements après la clôture
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA145
[reference] = Test sur les décaissements après la clôture
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA145
[reference] = Test sur les décaissements après la clôture
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA145
[reference] = Test sur les décaissements après la clôture
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA145
[reference] = Test sur les décaissements après la clôture
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA145
[reference] = Test sur les décaissements après la clôture
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA145
[reference] = Test sur les décaissements après la clôture
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'tresorerie-aa160',
                reference: 'AA160',
                label: 'Test sur les décaissements avant la clôture',
                processus: 'Trésorerie',
                command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA160
[reference] = Test sur les décaissements avant la clôture
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA160
[reference] = Test sur les décaissements avant la clôture
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA160
[reference] = Test sur les décaissements avant la clôture
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA160
[reference] = Test sur les décaissements avant la clôture
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA160
[reference] = Test sur les décaissements avant la clôture
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA160
[reference] = Test sur les décaissements avant la clôture
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA160
[reference] = Test sur les décaissements avant la clôture
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'tresorerie-aa200',
                reference: 'AA200',
                label: 'Caisse',
                processus: 'Trésorerie',
                command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA200
[reference] = Caisse
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA200
[reference] = Caisse
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA200
[reference] = Caisse
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA200
[reference] = Caisse
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA200
[reference] = Caisse
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA200
[reference] = Caisse
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA200
[reference] = Caisse
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'tresorerie-aa400',
                reference: 'AA400',
                label: 'Suspens Banque',
                processus: 'Trésorerie',
                command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA400
[reference] = Suspens Banque
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA400
[reference] = Suspens Banque
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA400
[reference] = Suspens Banque
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA400
[reference] = Suspens Banque
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA400
[reference] = Suspens Banque
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA400
[reference] = Suspens Banque
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA400
[reference] = Suspens Banque
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'tresorerie-aa465',
                reference: 'AA465',
                label: 'Note de synthèse rapprochement',
                processus: 'Trésorerie',
                command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA465
[reference] = Note de synthèse rapprochement
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA465
[reference] = Note de synthèse rapprochement
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA465
[reference] = Note de synthèse rapprochement
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA465
[reference] = Note de synthèse rapprochement
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA465
[reference] = Note de synthèse rapprochement
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA465
[reference] = Note de synthèse rapprochement
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Trésorerie
[test] = AA465
[reference] = Note de synthèse rapprochement
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
          {
            id: 'cycle-ventes',
            label: 'Ventes',
            icon: <BarChart3 className='w-4 h-4' />,
            tests: [
              {
                id: 'ventes-bb040',
                reference: 'BB040',
                label: 'Rapprochement CA',
                processus: 'VENTES',
                command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB040
[reference] = Rapprochement CA
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB040
[reference] = Rapprochement CA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB040
[reference] = Rapprochement CA
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB040
[reference] = Rapprochement CA
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB040
[reference] = Rapprochement CA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB040
[reference] = Rapprochement CA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB040
[reference] = Rapprochement CA
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'ventes-bb145',
                reference: 'BB145',
                label: 'Test de séparation des exercices ventes',
                processus: 'VENTES',
                command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB145
[reference] = Test de séparation des exercices ventes
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB145
[reference] = Test de séparation des exercices ventes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB145
[reference] = Test de séparation des exercices ventes
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB145
[reference] = Test de séparation des exercices ventes
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB145
[reference] = Test de séparation des exercices ventes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB145
[reference] = Test de séparation des exercices ventes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB145
[reference] = Test de séparation des exercices ventes
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'ventes-bb160',
                reference: 'BB160',
                label: 'Test de séparation des exercices avoir',
                processus: 'VENTES',
                command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB160
[reference] = Test de séparation des exercices avoir
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB160
[reference] = Test de séparation des exercices avoir
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB160
[reference] = Test de séparation des exercices avoir
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB160
[reference] = Test de séparation des exercices avoir
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB160
[reference] = Test de séparation des exercices avoir
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB160
[reference] = Test de séparation des exercices avoir
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB160
[reference] = Test de séparation des exercices avoir
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'ventes-bb300',
                reference: 'BB300',
                label: 'Test de validation analytique',
                processus: 'VENTES',
                command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB300
[reference] = Test de validation analytique
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB300
[reference] = Test de validation analytique
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB300
[reference] = Test de validation analytique
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB300
[reference] = Test de validation analytique
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB300
[reference] = Test de validation analytique
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB300
[reference] = Test de validation analytique
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB300
[reference] = Test de validation analytique
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'ventes-bb545',
                reference: 'BB545',
                label: 'Note de synthèse Test de séparation des exercices',
                processus: 'VENTES',
                command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB545
[reference] = Note de synthèse Test de séparation des exercices
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB545
[reference] = Note de synthèse Test de séparation des exercices
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB545
[reference] = Note de synthèse Test de séparation des exercices
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB545
[reference] = Note de synthèse Test de séparation des exercices
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB545
[reference] = Note de synthèse Test de séparation des exercices
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB545
[reference] = Note de synthèse Test de séparation des exercices
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB545
[reference] = Note de synthèse Test de séparation des exercices
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'ventes-bb30',
                reference: 'BB30',
                label: 'CA-TSE-TVA',
                processus: 'VENTES',
                command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB30
[reference] = CA-TSE-TVA
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB30
[reference] = CA-TSE-TVA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB30
[reference] = CA-TSE-TVA
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB30
[reference] = CA-TSE-TVA
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB30
[reference] = CA-TSE-TVA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB30
[reference] = CA-TSE-TVA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB30
[reference] = CA-TSE-TVA
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'ventes-bb20',
                reference: 'BB20',
                label: 'Rapprochement de solde CA TVA_TSE',
                processus: 'VENTES',
                command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB20
[reference] = Rapprochement de solde CA TVA_TSE
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB20
[reference] = Rapprochement de solde CA TVA_TSE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB20
[reference] = Rapprochement de solde CA TVA_TSE
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB20
[reference] = Rapprochement de solde CA TVA_TSE
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB20
[reference] = Rapprochement de solde CA TVA_TSE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB20
[reference] = Rapprochement de solde CA TVA_TSE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = VENTES
[test] = BB20
[reference] = Rapprochement de solde CA TVA_TSE
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
          {
            id: 'cycle-stocks',
            label: 'Stocks',
            icon: <Package className='w-4 h-4' />,
            tests: [
              {
                id: 'stocks-cc020',
                reference: 'CC020',
                label: 'Test sur la centralisation',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC020
[reference] = Test sur la centralisation
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC020
[reference] = Test sur la centralisation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC020
[reference] = Test sur la centralisation
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC020
[reference] = Test sur la centralisation
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC020
[reference] = Test sur la centralisation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC020
[reference] = Test sur la centralisation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC020
[reference] = Test sur la centralisation
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'stocks-cc025',
                reference: 'CC025',
                label: 'Test Stock Phys_Théorique',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC025
[reference] = Test Stock Phys_Théorique
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC025
[reference] = Test Stock Phys_Théorique
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC025
[reference] = Test Stock Phys_Théorique
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC025
[reference] = Test Stock Phys_Théorique
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC025
[reference] = Test Stock Phys_Théorique
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC025
[reference] = Test Stock Phys_Théorique
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC025
[reference] = Test Stock Phys_Théorique
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'stocks-cc030',
                reference: 'CC030',
                label: 'Test Stock Physi_Inventorié',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC030
[reference] = Test Stock Physi_Inventorié
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC030
[reference] = Test Stock Physi_Inventorié
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC030
[reference] = Test Stock Physi_Inventorié
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC030
[reference] = Test Stock Physi_Inventorié
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC030
[reference] = Test Stock Physi_Inventorié
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC030
[reference] = Test Stock Physi_Inventorié
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC030
[reference] = Test Stock Physi_Inventorié
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'stocks-cc035',
                reference: 'CC035',
                label: 'Test Stock PV_Valorisé',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC035
[reference] = Test Stock PV_Valorisé
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC035
[reference] = Test Stock PV_Valorisé
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC035
[reference] = Test Stock PV_Valorisé
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC035
[reference] = Test Stock PV_Valorisé
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC035
[reference] = Test Stock PV_Valorisé
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC035
[reference] = Test Stock PV_Valorisé
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC035
[reference] = Test Stock PV_Valorisé
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'stocks-cc040',
                reference: 'CC040',
                label: 'Rapprochement de solde BG AAchier stock',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC040
[reference] = Rapprochement de solde BG AAchier stock
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC040
[reference] = Rapprochement de solde BG AAchier stock
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC040
[reference] = Rapprochement de solde BG AAchier stock
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC040
[reference] = Rapprochement de solde BG AAchier stock
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC040
[reference] = Rapprochement de solde BG AAchier stock
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC040
[reference] = Rapprochement de solde BG AAchier stock
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC040
[reference] = Rapprochement de solde BG AAchier stock
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'stocks-cc104',
                reference: 'CC104',
                label: 'Test la variation stock',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC104
[reference] = Test la variation stock
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC104
[reference] = Test la variation stock
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC104
[reference] = Test la variation stock
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC104
[reference] = Test la variation stock
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC104
[reference] = Test la variation stock
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC104
[reference] = Test la variation stock
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC104
[reference] = Test la variation stock
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'stocks-cc120',
                reference: 'CC120',
                label: 'Rapprochement de solde Valorisation',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC120
[reference] = Rapprochement de solde Valorisation
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC120
[reference] = Rapprochement de solde Valorisation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC120
[reference] = Rapprochement de solde Valorisation
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC120
[reference] = Rapprochement de solde Valorisation
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC120
[reference] = Rapprochement de solde Valorisation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC120
[reference] = Rapprochement de solde Valorisation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC120
[reference] = Rapprochement de solde Valorisation
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'stocks-cc145',
                reference: 'CC145',
                label: 'Valorisation en CUMP AAN',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC145
[reference] = Valorisation en CUMP AAN
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC145
[reference] = Valorisation en CUMP AAN
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC145
[reference] = Valorisation en CUMP AAN
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC145
[reference] = Valorisation en CUMP AAN
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC145
[reference] = Valorisation en CUMP AAN
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC145
[reference] = Valorisation en CUMP AAN
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC145
[reference] = Valorisation en CUMP AAN
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'stocks-cc300',
                reference: 'CC300',
                label: 'Provisions Dépréciation',
                processus: 'Stock',
                command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC300
[reference] = Provisions Dépréciation
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC300
[reference] = Provisions Dépréciation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC300
[reference] = Provisions Dépréciation
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = Stock
[test] = CC300
[reference] = Provisions Dépréciation
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC300
[reference] = Provisions Dépréciation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC300
[reference] = Provisions Dépréciation
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = Stock
[test] = CC300
[reference] = Provisions Dépréciation
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
          {
            id: 'cycle-immobilisations',
            label: 'Immobilisations',
            icon: <Building className='w-4 h-4' />,
            tests: [
              {
                id: 'immobilisations-dd040',
                reference: 'DD040',
                label: 'Tableau Mouv immobilisations',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD040
[reference] = Tableau Mouv immobilisations
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD040
[reference] = Tableau Mouv immobilisations
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD040
[reference] = Tableau Mouv immobilisations
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD040
[reference] = Tableau Mouv immobilisations
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD040
[reference] = Tableau Mouv immobilisations
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD040
[reference] = Tableau Mouv immobilisations
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD040
[reference] = Tableau Mouv immobilisations
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'immobilisations-dd043',
                reference: 'DD043',
                label: 'Tableau mouv Dotations',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD043
[reference] = Tableau mouv Dotations
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD043
[reference] = Tableau mouv Dotations
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD043
[reference] = Tableau mouv Dotations
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD043
[reference] = Tableau mouv Dotations
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD043
[reference] = Tableau mouv Dotations
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD043
[reference] = Tableau mouv Dotations
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD043
[reference] = Tableau mouv Dotations
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'immobilisations-dd045',
                reference: 'DD045',
                label: 'Rapprochement de solde BG AAchier immob',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD045
[reference] = Rapprochement de solde BG AAchier immob
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD045
[reference] = Rapprochement de solde BG AAchier immob
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD045
[reference] = Rapprochement de solde BG AAchier immob
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD045
[reference] = Rapprochement de solde BG AAchier immob
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD045
[reference] = Rapprochement de solde BG AAchier immob
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD045
[reference] = Rapprochement de solde BG AAchier immob
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD045
[reference] = Rapprochement de solde BG AAchier immob
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'immobilisations-dd104',
                reference: 'DD104',
                label: 'Test acquisitions',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD104
[reference] = Test acquisitions
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD104
[reference] = Test acquisitions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD104
[reference] = Test acquisitions
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD104
[reference] = Test acquisitions
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD104
[reference] = Test acquisitions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD104
[reference] = Test acquisitions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD104
[reference] = Test acquisitions
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'immobilisations-dd120',
                reference: 'DD120',
                label: 'Test sur les cessions',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD120
[reference] = Test sur les cessions
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD120
[reference] = Test sur les cessions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD120
[reference] = Test sur les cessions
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD120
[reference] = Test sur les cessions
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD120
[reference] = Test sur les cessions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD120
[reference] = Test sur les cessions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD120
[reference] = Test sur les cessions
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'immobilisations-dd145',
                reference: 'DD145',
                label: 'Test dotation aux amortissements',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD145
[reference] = Test dotation aux amortissements
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD145
[reference] = Test dotation aux amortissements
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD145
[reference] = Test dotation aux amortissements
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD145
[reference] = Test dotation aux amortissements
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD145
[reference] = Test dotation aux amortissements
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD145
[reference] = Test dotation aux amortissements
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD145
[reference] = Test dotation aux amortissements
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'immobilisations-dd155',
                reference: 'DD155',
                label: 'IMMOBILISATIONS',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD155
[reference] = IMMOBILISATIONS
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD155
[reference] = IMMOBILISATIONS
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD155
[reference] = IMMOBILISATIONS
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD155
[reference] = IMMOBILISATIONS
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD155
[reference] = IMMOBILISATIONS
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD155
[reference] = IMMOBILISATIONS
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD155
[reference] = IMMOBILISATIONS
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'immobilisations-dd160',
                reference: 'DD160',
                label: 'Test sur les Encours',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD160
[reference] = Test sur les Encours
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD160
[reference] = Test sur les Encours
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD160
[reference] = Test sur les Encours
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD160
[reference] = Test sur les Encours
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD160
[reference] = Test sur les Encours
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD160
[reference] = Test sur les Encours
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD160
[reference] = Test sur les Encours
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'immobilisations-dd180',
                reference: 'DD180',
                label: 'Test entretien charges',
                processus: 'IMMOBILISATIONS',
                command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD180
[reference] = Test entretien charges
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD180
[reference] = Test entretien charges
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD180
[reference] = Test entretien charges
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD180
[reference] = Test entretien charges
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD180
[reference] = Test entretien charges
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD180
[reference] = Test entretien charges
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = IMMOBILISATIONS
[test] = DD180
[reference] = Test entretien charges
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
          {
            id: 'cycle-clients',
            label: 'Clients',
            icon: <Users className='w-4 h-4' />,
            tests: [
              {
                id: 'clients-fe040',
                reference: 'FE040',
                label: 'Circularisation client',
                processus: 'client',
                command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE040
[reference] = Circularisation client
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE040
[reference] = Circularisation client
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE040
[reference] = Circularisation client
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE040
[reference] = Circularisation client
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = client
[test] = FE040
[reference] = Circularisation client
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE040
[reference] = Circularisation client
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE040
[reference] = Circularisation client
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'clients-fe200',
                reference: 'FE200',
                label: 'Procédure alternative',
                processus: 'client',
                command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE200
[reference] = Procédure alternative
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE200
[reference] = Procédure alternative
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE200
[reference] = Procédure alternative
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE200
[reference] = Procédure alternative
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = client
[test] = FE200
[reference] = Procédure alternative
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE200
[reference] = Procédure alternative
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE200
[reference] = Procédure alternative
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'clients-fe300',
                reference: 'FE300',
                label: 'Test de séparation des exercices Client',
                processus: 'client',
                command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE300
[reference] = Test de séparation des exercices Client
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE300
[reference] = Test de séparation des exercices Client
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE300
[reference] = Test de séparation des exercices Client
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE300
[reference] = Test de séparation des exercices Client
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = client
[test] = FE300
[reference] = Test de séparation des exercices Client
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE300
[reference] = Test de séparation des exercices Client
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE300
[reference] = Test de séparation des exercices Client
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'clients-fe340',
                reference: 'FE340',
                label: 'Test de séparation des exercices Avoirs',
                processus: 'client',
                command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE340
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE340
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE340
[reference] = Test de séparation des exercices Avoirs
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE340
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = client
[test] = FE340
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE340
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE340
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'clients-fe345',
                reference: 'FE345',
                label: 'Créances provisionnées',
                processus: 'client',
                command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE345
[reference] = Créances provisionnées
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE345
[reference] = Créances provisionnées
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE345
[reference] = Créances provisionnées
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE345
[reference] = Créances provisionnées
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = client
[test] = FE345
[reference] = Créances provisionnées
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE345
[reference] = Créances provisionnées
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE345
[reference] = Créances provisionnées
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'clients-fe360',
                reference: 'FE360',
                label: 'Revue Balance agée',
                processus: 'client',
                command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE360
[reference] = Revue Balance agée
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE360
[reference] = Revue Balance agée
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE360
[reference] = Revue Balance agée
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = client
[test] = FE360
[reference] = Revue Balance agée
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = client
[test] = FE360
[reference] = Revue Balance agée
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE360
[reference] = Revue Balance agée
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = client
[test] = FE360
[reference] = Revue Balance agée
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
          {
            id: 'cycle-fournisseurs',
            label: 'Fournisseurs',
            icon: <Truck className='w-4 h-4' />,
            tests: [
              {
                id: 'fournisseurs-ff040',
                reference: 'FF040',
                label: 'Circularisation fournisseurs',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF040
[reference] = Circularisation fournisseurs
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF040
[reference] = Circularisation fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF040
[reference] = Circularisation fournisseurs
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF040
[reference] = Circularisation fournisseurs
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF040
[reference] = Circularisation fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF040
[reference] = Circularisation fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF040
[reference] = Circularisation fournisseurs
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff041',
                reference: 'FF041',
                label: 'TEST FNP_BBE',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF041
[reference] = TEST FNP_BBE
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF041
[reference] = TEST FNP_BBE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF041
[reference] = TEST FNP_BBE
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF041
[reference] = TEST FNP_BBE
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF041
[reference] = TEST FNP_BBE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF041
[reference] = TEST FNP_BBE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF041
[reference] = TEST FNP_BBE
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff045',
                reference: 'FF045',
                label: 'Rapprochement de solde BA-BG',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF045
[reference] = Rapprochement de solde BA-BG
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF045
[reference] = Rapprochement de solde BA-BG
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF045
[reference] = Rapprochement de solde BA-BG
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF045
[reference] = Rapprochement de solde BA-BG
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF045
[reference] = Rapprochement de solde BA-BG
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF045
[reference] = Rapprochement de solde BA-BG
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF045
[reference] = Rapprochement de solde BA-BG
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff200',
                reference: 'FF200',
                label: 'Procédure alternative FRS',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF200
[reference] = Procédure alternative FRS
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF200
[reference] = Procédure alternative FRS
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF200
[reference] = Procédure alternative FRS
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF200
[reference] = Procédure alternative FRS
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF200
[reference] = Procédure alternative FRS
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF200
[reference] = Procédure alternative FRS
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF200
[reference] = Procédure alternative FRS
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff300',
                reference: 'FF300',
                label: 'Test de séparation des exercices Fournisseurs',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF300
[reference] = Test de séparation des exercices Fournisseurs
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF300
[reference] = Test de séparation des exercices Fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF300
[reference] = Test de séparation des exercices Fournisseurs
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF300
[reference] = Test de séparation des exercices Fournisseurs
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF300
[reference] = Test de séparation des exercices Fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF300
[reference] = Test de séparation des exercices Fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF300
[reference] = Test de séparation des exercices Fournisseurs
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff345',
                reference: 'FF345',
                label: 'Test de séparation des exercices Avoirs',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF345
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF345
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF345
[reference] = Test de séparation des exercices Avoirs
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF345
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF345
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF345
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF345
[reference] = Test de séparation des exercices Avoirs
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff400',
                reference: 'FF400',
                label: 'Test PCA_CCA',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF400
[reference] = Test PCA_CCA
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF400
[reference] = Test PCA_CCA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF400
[reference] = Test PCA_CCA
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF400
[reference] = Test PCA_CCA
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF400
[reference] = Test PCA_CCA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF400
[reference] = Test PCA_CCA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF400
[reference] = Test PCA_CCA
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff420',
                reference: 'FF420',
                label: 'TEST AAR_AAE',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF420
[reference] = TEST AAR_AAE
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF420
[reference] = TEST AAR_AAE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF420
[reference] = TEST AAR_AAE
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF420
[reference] = TEST AAR_AAE
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF420
[reference] = TEST AAR_AAE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF420
[reference] = TEST AAR_AAE
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF420
[reference] = TEST AAR_AAE
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff445',
                reference: 'FF445',
                label: 'Test charges récurrentes',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF445
[reference] = Test charges récurrentes
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF445
[reference] = Test charges récurrentes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF445
[reference] = Test charges récurrentes
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF445
[reference] = Test charges récurrentes
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF445
[reference] = Test charges récurrentes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF445
[reference] = Test charges récurrentes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF445
[reference] = Test charges récurrentes
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'fournisseurs-ff465',
                reference: 'FF465',
                label: 'Rapprochement fournisseurs',
                processus: 'fournisseur',
                command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF465
[reference] = Rapprochement fournisseurs
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF465
[reference] = Rapprochement fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF465
[reference] = Rapprochement fournisseurs
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF465
[reference] = Rapprochement fournisseurs
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF465
[reference] = Rapprochement fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF465
[reference] = Rapprochement fournisseurs
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = fournisseur
[test] = FF465
[reference] = Rapprochement fournisseurs
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
          {
            id: 'cycle-personnel',
            label: 'Personnel',
            icon: <UserCheck className='w-4 h-4' />,
            tests: [
              {
                id: 'personnel-fp040',
                reference: 'FP040',
                label: 'Test CotisationsFiscales',
                processus: 'personnel',
                command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP040
[reference] = Test CotisationsFiscales
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP040
[reference] = Test CotisationsFiscales
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP040
[reference] = Test CotisationsFiscales
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP040
[reference] = Test CotisationsFiscales
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP040
[reference] = Test CotisationsFiscales
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP040
[reference] = Test CotisationsFiscales
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP040
[reference] = Test CotisationsFiscales
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'personnel-fp045',
                reference: 'FP045',
                label: 'Rapprochement de solde BG-livre de paie',
                processus: 'personnel',
                command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP045
[reference] = Rapprochement de solde BG-livre de paie
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP045
[reference] = Rapprochement de solde BG-livre de paie
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP045
[reference] = Rapprochement de solde BG-livre de paie
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP045
[reference] = Rapprochement de solde BG-livre de paie
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP045
[reference] = Rapprochement de solde BG-livre de paie
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP045
[reference] = Rapprochement de solde BG-livre de paie
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP045
[reference] = Rapprochement de solde BG-livre de paie
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'personnel-fp130',
                reference: 'FP130',
                label: 'Validation base imposable',
                processus: 'personnel',
                command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP130
[reference] = Validation base imposable
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP130
[reference] = Validation base imposable
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP130
[reference] = Validation base imposable
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP130
[reference] = Validation base imposable
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP130
[reference] = Validation base imposable
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP130
[reference] = Validation base imposable
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP130
[reference] = Validation base imposable
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'personnel-nn200',
                reference: 'NN200',
                label: 'Provisions congés',
                processus: 'personnel',
                command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN200
[reference] = Provisions congés
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN200
[reference] = Provisions congés
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN200
[reference] = Provisions congés
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN200
[reference] = Provisions congés
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN200
[reference] = Provisions congés
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN200
[reference] = Provisions congés
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN200
[reference] = Provisions congés
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'personnel-fp03',
                reference: 'FP03',
                label: 'Revue du Contrôle interne',
                processus: 'personnel',
                command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP03
[reference] = Revue du Contrôle interne
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'personnel-fp04',
                reference: 'FP04',
                label: 'Revue des techniques comptables',
                processus: 'personnel',
                command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP04
[reference] = Revue des techniques comptables
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = FP04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = FP04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'personnel-nn03',
                reference: 'NN03',
                label: 'Revue du Contrôle interne',
                processus: 'personnel',
                command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN03
[reference] = Revue du Contrôle interne
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN03
[reference] = Revue du Contrôle interne
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'personnel-nn04',
                reference: 'NN04',
                label: 'Revue des techniques comptables',
                processus: 'personnel',
                command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN04
[reference] = Revue des techniques comptables
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = personnel
[test] = NN04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = personnel
[test] = NN04
[reference] = Revue des techniques comptables
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
          {
            id: 'cycle-capitaux-propres',
            label: 'Capitaux propres',
            icon: <PiggyBank className='w-4 h-4' />,
            tests: [
              {
                id: 'capitaux-fq040',
                reference: 'FQ040',
                label: 'Mouvement Résultat net',
                processus: 'capitaux propres',
                command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ040
[reference] = Mouvement Résultat net
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ040
[reference] = Mouvement Résultat net
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ040
[reference] = Mouvement Résultat net
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ040
[reference] = Mouvement Résultat net
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ040
[reference] = Mouvement Résultat net
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ040
[reference] = Mouvement Résultat net
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ040
[reference] = Mouvement Résultat net
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'capitaux-fq200',
                reference: 'FQ200',
                label: 'Emprunts et dettes',
                processus: 'capitaux propres',
                command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ200
[reference] = Emprunts et dettes
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ200
[reference] = Emprunts et dettes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ200
[reference] = Emprunts et dettes
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ200
[reference] = Emprunts et dettes
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ200
[reference] = Emprunts et dettes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ200
[reference] = Emprunts et dettes
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ200
[reference] = Emprunts et dettes
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'capitaux-fq300',
                reference: 'FQ300',
                label: 'Tableau provision RC',
                processus: 'capitaux propres',
                command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ300
[reference] = Tableau provision RC
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ300
[reference] = Tableau provision RC
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ300
[reference] = Tableau provision RC
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ300
[reference] = Tableau provision RC
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ300
[reference] = Tableau provision RC
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ300
[reference] = Tableau provision RC
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ300
[reference] = Tableau provision RC
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'capitaux-fq400',
                reference: 'FQ400',
                label: 'Subventions',
                processus: 'capitaux propres',
                command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ400
[reference] = Subventions
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ400
[reference] = Subventions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ400
[reference] = Subventions
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ400
[reference] = Subventions
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ400
[reference] = Subventions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ400
[reference] = Subventions
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = capitaux propres
[test] = FQ400
[reference] = Subventions
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
          {
            id: 'cycle-charges-exploitation',
            label: "Charges d'exploitation",
            icon: <Receipt className='w-4 h-4' />,
            tests: [
              {
                id: 'charges-mm042',
                reference: 'MM042',
                label: 'TEST DETAIL PUB',
                processus: "charge d'exploitation",
                command: `[Command] = /feuille couverture
[Processus] = charge d'exploitation
[test] = MM042
[reference] = TEST DETAIL PUB
[Nb de lignes] = 10`,
              },
              {
                id: 'charges-mm200',
                reference: 'MM200',
                label: 'Test sur les charges prestations',
                processus: "charge d'exploitation",
                command: `[Command] = /feuille couverture
[Processus] = charge d'exploitation
[test] = MM200
[reference] = Test sur les charges prestations
[Nb de lignes] = 10`,
              },
              {
                id: 'charges-mm245',
                reference: 'MM245',
                label: 'Test TSE',
                processus: "charge d'exploitation",
                command: `[Command] = /feuille couverture
[Processus] = charge d'exploitation
[test] = MM245
[reference] = Test TSE
[Nb de lignes] = 10`,
              },
              {
                id: 'charges-mm300',
                reference: 'MM300',
                label: 'Test patentes',
                processus: "charge d'exploitation",
                command: `[Command] = /feuille couverture
[Processus] = charge d'exploitation
[test] = MM300
[reference] = Test patentes
[Nb de lignes] = 10`,
              },
              {
                id: 'charges-mm400',
                reference: 'MM400',
                label: 'Test impôt Foncier',
                processus: "charge d'exploitation",
                command: `[Command] = /feuille couverture
[Processus] = charge d'exploitation
[test] = MM400
[reference] = Test impôt Foncier
[Nb de lignes] = 10`,
              },
            ],
          },
          {
            id: 'cycle-impots-taxes',
            label: 'Impôts et taxes',
            icon: <FileText className='w-4 h-4' />,
            tests: [
              {
                id: 'impots-nn040',
                reference: 'NN040',
                label: 'Rapprochement de solde TVA - CA',
                processus: 'impôt et taxes',
                command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN040
[reference] = Rapprochement de solde TVA - CA
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN040
[reference] = Rapprochement de solde TVA - CA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN040
[reference] = Rapprochement de solde TVA - CA
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN040
[reference] = Rapprochement de solde TVA - CA
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN040
[reference] = Rapprochement de solde TVA - CA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN040
[reference] = Rapprochement de solde TVA - CA
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN040
[reference] = Rapprochement de solde TVA - CA
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'impots-nn200',
                reference: 'NN200',
                label: 'Test CN',
                processus: 'impôt et taxes',
                command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN200
[reference] = Test CN
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN200
[reference] = Test CN
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN200
[reference] = Test CN
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN200
[reference] = Test CN
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN200
[reference] = Test CN
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN200
[reference] = Test CN
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN200
[reference] = Test CN
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'impots-nn220',
                reference: 'NN220',
                label: 'Test IGR',
                processus: 'impôt et taxes',
                command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN220
[reference] = Test IGR
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN220
[reference] = Test IGR
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN220
[reference] = Test IGR
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN220
[reference] = Test IGR
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN220
[reference] = Test IGR
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN220
[reference] = Test IGR
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN220
[reference] = Test IGR
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'impots-nn245',
                reference: 'NN245',
                label: 'Test IRC',
                processus: 'impôt et taxes',
                command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN245
[reference] = Test IRC
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN245
[reference] = Test IRC
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN245
[reference] = Test IRC
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN245
[reference] = Test IRC
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN245
[reference] = Test IRC
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN245
[reference] = Test IRC
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN245
[reference] = Test IRC
[Nb de lignes] = 10`,
                  },
                ],
              },
              {
                id: 'impots-nn300',
                reference: 'NN300',
                label: 'Test IRVM',
                processus: 'impôt et taxes',
                command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN300
[reference] = Test IRVM
[Nb de lignes] = 10`,
                modes: [
                  {
                    id: 'normal',
                    label: 'Normal',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN300
[reference] = Test IRVM
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'papier-travail',
                    label: 'Papier de travail',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN300
[reference] = Test IRVM
[Papier de travail] = Activate
[Schéma de calcul] = Activate
[Cross references- documentaire] = Activate
[Signature worksheet] = Activate
[Totalisation] = Activate
[Revue manger] = Activate
[Legendes] = Activate
[Cross references verticale] = Activate
[Cross references horizontale] = Activate
[Cross references libre] = Activate
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'demo',
                    label: 'Demo',
                    command: `[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN300
[reference] = Test IRVM
[Nb de lignes] = 10
[Demo] = Activate`,
                  },
                  {
                    id: 'avance',
                    label: 'Avancé',
                    command: `[Mode] = Avancé
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN300
[reference] = Test IRVM
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'methodo',
                    label: 'Methodo revision',
                    command: `[Mode] = Avancé
[Methodo revision] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN300
[reference] = Test IRVM
[Nb de lignes] = 10`,
                  },
                  {
                    id: 'guide-commandes',
                    label: 'Guide des commandes',
                    command: `[Mode] = Avancé
[Guide des commandes] : Activate
[Command] = /feuille couverture
[Processus] = impôt et taxes
[test] = NN300
[reference] = Test IRVM
[Nb de lignes] = 10`,
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'synthese-mission',
        label: 'Synthèse de mission',
        etapes: [
          {
            id: 'recos-revision-comptes',
            label: 'Recos revision des comptes',
            icon: <FileCheck className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] : Recos revision des comptes
[Cycle] : trésorerie
[test] : AA040
[reference] : test sur la validation du compte caisse
[Nature de test] = [Rapprochement]
[Assertion] = validité
[Anomalie] = inexistence de pièce justificatives de caisse de 600 0000 FCFA sur les petites depenses fournisseurs`,
              },
              {
                id: 'methodo',
                label: 'Methodo revision',
                command: `[Command] : Recos revision des comptes
[Cycle] : trésorerie
[test] : AA040
[reference] : test sur la validation du compte caisse
[Nature de test] = [Rapprochement]
[Assertion] = validité
[Anomalie] = inexistence de pièce justificatives de caisse de 600 0000 FCFA sur les petites depenses fournisseurs
[Methodo revision] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] : Recos revision des comptes
[Cycle] : trésorerie
[test] : AA040
[reference] : test sur la validation du compte caisse
[Nature de test] = [Rapprochement]
[Assertion] = validité
[Anomalie] = inexistence de pièce justificatives de caisse de 600 0000 FCFA sur les petites depenses fournisseurs
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'recos-controle-interne-comptable',
            label: 'Recos contrôle interne comptable',
            icon: <Shield className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] : Recos contrôle interne comptable
[Cycle] : trésorerie
[test] : AA010
[reference] : test sur la validation du compte caisse
[Nature de test] = [Rapprochement]
[Assertion] = validité
[Anomalie] = inexistence de pièce justificatives de caisse de 600 0000 FCFA sur les petites depenses fournisseurs`,
              },
              {
                id: 'methodo',
                label: 'Methodo revision',
                command: `[Command] : Recos contrôle interne comptable
[Cycle] : trésorerie
[test] : AA010
[reference] : test sur la validation du compte caisse
[Nature de test] = [Rapprochement]
[Assertion] = validité
[Anomalie] = inexistence de pièce justificatives de caisse de 600 0000 FCFA sur les petites depenses fournisseurs
[Methodo revision] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] : Recos contrôle interne comptable
[Cycle] : trésorerie
[test] : AA010
[reference] : test sur la validation du compte caisse
[Nature de test] = [Rapprochement]
[Assertion] = validité
[Anomalie] = inexistence de pièce justificatives de caisse de 600 0000 FCFA sur les petites depenses fournisseurs
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'rapport-synthese-cac',
            label: 'Rapport de synthèse CAC',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] : Rapport de synthèse CAC`,
              },
              {
                id: 'methodo',
                label: 'Methodo revision',
                command: `[Command] : Rapport de synthèse CAC
[Methodo revision] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] : Rapport de synthèse CAC
[Guide des commandes] : Activate`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-audit-plan',
    label: 'E-audit plan',
    icon: <ClipboardList className='w-4 h-4' />,
    phases: [
      {
        id: 'analyse-risques',
        label: 'Analyse des risques',
        etapes: [
          {
            id: 'eap-cartographie-processus',
            label: 'Cartographie des processus',
            icon: <Target className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Cycle] = Tresorerie
[Processus] = rapprochements bancaires
[Etape précédente] = Prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] = Cycle, processus, sous processus, operations
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Cycle] = Tresorerie
[Processus] = rapprochements bancaires
[Etape précédente] = Prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] = Cycle, processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Cycle] = Tresorerie
[Processus] = rapprochements bancaires
[Etape précédente] = Prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] = Cycle, processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Cycle] = Tresorerie
[Processus] = rapprochements bancaires
[Etape précédente] = Prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] = Cycle, processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'eap-question-identification-risques',
            label: 'Question Identification des risques',
            icon: <HelpCircle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] = Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] = Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] = Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] = Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'eap-identification-risques',
            label: 'Identification des risques',
            icon: <AlertTriangle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] = sous processus, Point de controle, risque
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] = sous processus, Point de controle, risque
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] = sous processus, Point de controle, risque
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] = sous processus, Point de controle, risque
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'eap-evaluation-risques',
            label: 'Évaluation des risques',
            icon: <BarChart3 className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'eap-plan-action-couverture',
            label: "Plan d'action de couverture des risques",
            icon: <CheckSquare className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'eap-mise-a-jour-cartographie',
            label: 'Mise à jour cartographie N-1',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques N-1
[Etape de mission] = Cartographie des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, controle audit
[Extension] = objectif de controle, document
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques N-1
[Etape de mission] = Cartographie des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, controle audit
[Extension] = objectif de controle, document
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques N-1
[Etape de mission] = Cartographie des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, controle audit
[Extension] = objectif de controle, document
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques N-1
[Etape de mission] = Cartographie des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, controle audit
[Extension] = objectif de controle, document
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'eap-hierarchisation-risques',
            label: 'Hiérarchisation des risques',
            icon: <TrendingUp className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Plan d'action de couverture des risques
[Etape de mission] = Hiearchisation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Plan d'action de couverture des risques
[Etape de mission] = Hiearchisation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 30`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Plan d'action de couverture des risques
[Etape de mission] = Hiearchisation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 30`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Plan d'action de couverture des risques
[Etape de mission] = Hiearchisation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 30`,
              },
            ],
          },
          {
            id: 'eap-priorisation-risques',
            label: 'Priorisation des risques',
            icon: <Target className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Hiearchisation des risques
[Etape de mission] = Priorisation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Hiearchisation des risques
[Etape de mission] = Priorisation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 30`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Hiearchisation des risques
[Etape de mission] = Priorisation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 30`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Hiearchisation des risques
[Etape de mission] = Priorisation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 30`,
              },
            ],
          },
          {
            id: 'eap-plan-annuel-audit',
            label: "Plan annuel d'audit interne",
            icon: <BookOpen className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Priorisation des risques
[Etape de mission] = Plan annuel d'audit interne
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Nb de lignes] = 30`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Priorisation des risques
[Etape de mission] = Plan annuel d'audit interne
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 30`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Priorisation des risques
[Etape de mission] = Plan annuel d'audit interne
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 30`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Logiciel] = E-audit plan
[Processus] = rapprochements bancaires
[Etape précédente] = Priorisation des risques
[Etape de mission] = Plan annuel d'audit interne
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 30`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-cartographie',
    label: 'E-cartographie',
    icon: <MapIcon className='w-4 h-4' />,
    phases: [
      {
        id: 'analyse-risques',
        label: 'Analyse des risques',
        etapes: [
          {
            id: 'cartographie-processus',
            label: 'Cartographie des processus',
            icon: <Target className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Cycle] = Tresorerie
[Processus] = rapprochements bancaires
[Etape précédente] = Prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] = Cycle, processus, sous processus, operations
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Cycle] = Tresorerie
[Processus] = rapprochements bancaires
[Etape précédente] = Prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] = Cycle, processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Cycle] = Tresorerie
[Processus] = rapprochements bancaires
[Etape précédente] = Prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] = Cycle, processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Cycle] = Tresorerie
[Processus] = rapprochements bancaires
[Etape précédente] = Prise de connaissance
[Etape de mission] = Cartographie des processus
[Modele] = Cycle, processus, sous processus, operations
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'question-identification-risques',
            label: 'Question Identification des risques',
            icon: <HelpCircle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] = Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] = Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] : Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] : Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] = Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des processus
[Etape de mission] = Question Identification des risques
[Modele] = Processus, sous processus, Questionnaire Identification des risques, Dispositif de maitrise des risques attendus
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'identification-risques',
            label: 'Identification des risques',
            icon: <AlertTriangle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] = sous processus, Point de controle, risque
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] = sous processus, Point de controle, risque
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] : sous processus, Point de controle, risque
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] : sous processus, Point de controle, risque
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] = sous processus, Point de controle, risque
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Question Identification des risques
[Etape de mission] = Identification des risques
[Modele] = sous processus, Point de controle, risque
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'evaluation-risques',
            label: 'Évaluation des risques',
            icon: <BarChart3 className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Identification des risques
[Etape de mission] = Evaluation des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'plan-action-couverture',
            label: "Plan d'action de couverture des risques",
            icon: <CheckSquare className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] : Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Evaluation des risques
[Etape de mission] = Plan d'action de couverture des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, Plan d'action de couverture des risques
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
          {
            id: 'mise-a-jour-cartographie',
            label: 'Mise à jour cartographie N-1',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques N-1
[Etape de mission] = Cartographie des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, controle audit
[Extension] = objectif de controle, document
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques N-1
[Etape de mission] = Cartographie des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, controle audit
[Extension] = objectif de controle, document
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques N-1
[Etape de mission] = Cartographie des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, controle audit
[Extension] = objectif de controle, document
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques N-1
[Etape de mission] = Cartographie des risques
[Modele] = Point de controle, risque, évaluation risque, probabilité, impact, controle audit
[Extension] = objectif de controle, document
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Router] = Document
[Nb de lignes] = 50`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-controle',
    label: 'E-contrôle',
    icon: <Shield className='w-4 h-4' />,
    phases: [
      {
        id: 'phase-preparation',
        label: 'Phase de préparation',
        etapes: [
          {
            id: 'cartographie-risques',
            label: 'Cartographie des risques',
            norme: '13.2 Évaluation des risques dans le cadre de la mission',
            icon: <MapIcon className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Cartographie des risques
[Processus] = inventaire de caisse
[Risques critiques] = fraude
[Objectif] = couvrir la fraude`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Cartographie des risques
[Processus] = inventaire de caisse
[Risques critiques] = fraude
[Objectif] = couvrir la fraude
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Cartographie des risques
[Processus] = inventaire de caisse
[Risques critiques] = fraude
[Objectif] = couvrir la fraude
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Cartographie des risques
[Processus] = inventaire de caisse
[Risques critiques] = fraude
[Objectif] = couvrir la fraude
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Cartographie des risques
[Processus] = inventaire de caisse
[Risques critiques] = fraude
[Objectif] = couvrir la fraude
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Cartographie des risques
[Processus] = inventaire de caisse
[Risques critiques] = fraude
[Objectif] = couvrir la fraude
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
            ],
          },
          {
            id: 'matrice-surveillance',
            label: 'Matrice de surveillance permanente',
            norme: '13.5 Surveillance permanente des risques',
            icon: <BarChart3 className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Matrice de surveillance permanente
[Modele] = Point de controle, risque, controle de premier niveau, controle de second niveau, document
[Directives] = 
[Nb de lignes] = 50`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Matrice de surveillance permanente
[Modele] = Point de controle, risque, controle de premier niveau, controle de second niveau, document
[Directives] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 50`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Matrice de surveillance permanente
[Modele] = Point de controle, risque, controle de premier niveau, controle de second niveau, document
[Directives] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Matrice de surveillance permanente
[Modele] = Point de controle, risque, controle de premier niveau, controle de second niveau, document
[Directives] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Matrice de surveillance permanente
[Modele] = Point de controle, risque, controle de premier niveau, controle de second niveau, document
[Directives] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Matrice de surveillance permanente
[Modele] = Point de controle, risque, controle de premier niveau, controle de second niveau, document
[Directives] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Matrice de surveillance permanente
[Modele] = Point de controle, risque, controle de premier niveau, controle de second niveau, document
[Directives] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document
[Nb de lignes] = 50`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Etape de mission
[Processus] = rapprochements bancaires
[Etape précédente] = Cartographie des risques
[Etape de mission] = Matrice de surveillance permanente
[Modele] = Point de controle, risque, controle de premier niveau, controle de second niveau, document
[Directives] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 50`,
              },
            ],
          },
        ],
      },
      {
        id: 'phase-realisation',
        label: 'Phase de réalisation',
        etapes: [
          {
            id: 'feuille-couverture',
            label: 'Feuille couverture',
            norme: '14.6 Documentation relative à la mission',
            icon: <FileCheck className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Couverture
[Processus] = Sécurité trésorerie
[Contrôle] = Verifier l exhaustivite des inventaires de caisse
[Modele de test] = no, compte, site, libelle, solde BG, Solde Pv inventaire
[Nb de lignes] = 15`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Couverture
[Processus] = Sécurité trésorerie
[Contrôle] = Verifier l exhaustivite des inventaires de caisse
[Instruction] = Template
[Modele de test] = no, compte, site, libelle, solde BG, Solde Pv inventaire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Nb de lignes] = 15`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Couverture
[Processus] = Sécurité trésorerie
[Contrôle] = Verifier l exhaustivite des inventaires de caisse
[Instruction] = Template
[Modele de test] = no, compte, site, libelle, solde BG, Solde Pv inventaire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate
[Nb de lignes] = 15`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Couverture
[Processus] = Sécurité trésorerie
[Contrôle] = Verifier l exhaustivite des inventaires de caisse
[Instruction] = Template
[Modele de test] = no, compte, site, libelle, solde BG, Solde Pv inventaire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Nb de lignes] = 15`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Couverture
[Processus] = Sécurité trésorerie
[Contrôle] = Verifier l exhaustivite des inventaires de caisse
[Instruction] = Template
[Modele de test] = no, compte, site, libelle, solde BG, Solde Pv inventaire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document
[Nb de lignes] = 15`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Couverture
[Processus] = Sécurité trésorerie
[Contrôle] = Verifier l exhaustivite des inventaires de caisse
[Instruction] = Template
[Modele de test] = no, compte, site, libelle, solde BG, Solde Pv inventaire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02
[Nb de lignes] = 15`,
              },
            ],
          },
        ],
      },
      {
        id: 'phase-conclusion',
        label: 'Phase de conclusion',
        etapes: [
          {
            id: 'frap',
            label: 'Frap',
            norme: '14.3 Évaluation des constats',
            icon: <AlertTriangle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Frap
[Processus] = Elaboration des rapprochement bancaires
[Assertion] = validité, formalisation
[Anomalie] = les rapprochements bancaire ne sont pas verifié par le DAF
[Constat] = inexistence de rapprochement bancaires signés pour les mois de juin a decembre 2025
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
            ],
          },
          {
            id: 'synthese-frap',
            label: 'Synthèse des Frap',
            norme: '14.2 Analyses et constats potentiels de la mission',
            icon: <FileSearch className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Table_Template
[Node] = Frap`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Table synthese
[Command Manuel] = Étape mission
[Étape précédente] = Frap
[Étape mission] = Synthèse des Frap
[Modèle] = 
[Pièces jointes] = Frap de la mission
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
            ],
          },
          {
            id: 'rapport-provisoire',
            label: 'Rapport provisoire',
            norme: '14.5 Conclusions de la mission',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Table_Template
[Node] = Synthèse`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Table rapport_provisoire
[Command Manuel] = Étape mission
[Étape précédente] = Synthèse des Frap
[Étape mission] = Rapport provisoire
[Modèle] = 
[Pièces jointes] = Synthèse des Frap
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
            ],
          },
          {
            id: 'reunion-cloture',
            label: 'Réunion de clôture',
            norme: '11.3 Communication des résultats',
            icon: <CheckSquare className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Réunion de clôture
[Processus] = 
[Objectif] = `,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = Réunion de clôture
[Processus] = 
[Objectif] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = Réunion de clôture
[Processus] = 
[Objectif] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = Réunion de clôture
[Processus] = 
[Objectif] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = Réunion de clôture
[Processus] = 
[Objectif] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = Réunion de clôture
[Processus] = 
[Objectif] = 
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
            ],
          },
          {
            id: 'rapport-final',
            label: 'Rapport final',
            norme: '15.1 Communication des résultats définitifs de la mission',
            icon: <FileCheck className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Table_Template
[Node] = Rapport provisoire`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Table rapport_final
[Command Manuel] = Étape mission
[Étape précédente] = Rapport provisoire
[Étape mission] = Rapport final
[Modèle] = 
[Pièces jointes] = Rapport provisoire
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
            ],
          },
          {
            id: 'suivi-recos',
            label: 'Suivi des recos',
            norme: '15.2 Suivi des recommandations',
            icon: <CheckSquare className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Table_Template
[Node] = Rapport final`,
              },
              {
                id: 'avance',
                label: 'Avancé',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]`,
              },
              {
                id: 'methodo',
                label: 'Methodo audit',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
- [Methodo audit] : Activate`,
              },
              {
                id: 'guide-commandes',
                label: 'Guide des commandes',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate`,
              },
              {
                id: 'document',
                label: 'Mode Document',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Document`,
              },
              {
                id: 'database',
                label: 'Mode Database',
                command: `[Command] = /Table suivi_recos
[Command Manuel] = Étape mission
[Étape précédente] = Rapport final
[Étape mission] = Suivi des recos
[Modèle] = 
[Pièces jointes] = Rapport final
[Variable 1] = Contenu de [Variable 1]
[Variable 2] = Contenu de [Variable 2]
[Guide des commandes] : Activate
[Router] = Database
[User_id] = ohada
[Database] = workspace_02`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-data-analyst',
    label: 'E-Data analyst',
    icon: <BarChart3 className='w-4 h-4' />,
    phases: [
      {
        id: 'echantillonnage',
        label: 'Echantillonnage',
        etapes: [
          {
            id: 'aleatoire-simple',
            label: 'Aléatoire simple',
            icon: <Zap className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Data analyst
[Méthode]   = Aléatoire simple
[Colonne cible] = Montant
[Colonne base] =
[Nb lignes] =`,
              },
            ],
          },
          {
            id: 'systematique',
            label: 'Systématique',
            icon: <TrendingUp className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Data analyst
[Méthode]   = Systématique
[Colonne cible] = Montant
[Colonne base] =
[Nb lignes] =`,
              },
            ],
          },
          {
            id: 'monetaire-mus',
            label: 'Monétaire (MUS)',
            icon: <Target className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Data analyst
[Méthode]   = Monétaire (MUS)
[Colonne cible] = Montant
[Colonne base] =
[Nb lignes] =`,
              },
            ],
          },
          {
            id: 'stratifie',
            label: 'Stratifié',
            icon: <FileSearch className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Data analyst
[Méthode]   = Stratifié
[Colonne cible] = Montant
[Colonne base] =
[Nb lignes] =`,
              },
            ],
          },
          {
            id: 'enregistrements-fixes',
            label: 'Enregistrements fixes',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Data analyst
[Méthode]   = Enregistrements fixes
[Colonne cible] = Montant
[Colonne base] =
[Nb lignes] =`,
              },
            ],
          },
          {
            id: 'calculer-taille-echantillon',
            label: 'Calculer taille échantillon',
            icon: <Calculator className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Data analyst
[Méthode]   = Calculer taille échantillon
[Colonne cible] = Montant
[Colonne base] =
[Nb lignes] =`,
              },
            ],
          },
        ],
      },
      {
        id: 'detection-fraude',
        label: 'Détection fraude',
        etapes: [
          {
            id: 'analyse-fraude',
            label: 'Analyse fraude',
            icon: <AlertTriangle className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Normal',
                command: `[Command] = Data analyst
[Méthode]   = Détection fraude
[Colonne cible] = Montant
[Colonne base] =
[Nb lignes] =`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-cia-exam-part1',
    label: 'E-CIA exam part 1',
    icon: <GraduationCap className='w-4 h-4' />,
    phases: [
      {
        id: 'section-a',
        label: "Section A - Fondements de l'audit interne (35%)",
        cycles: [
          {
            id: 'objectif-1',
            label: "Objectif 1 - Décrire l'Objectif de l'audit interne",
            icon: <Target className='w-4 h-4' />,
            tests: [
              {
                id: 'obj1-point-a',
                reference: '1.a',
                label: 'Expliquer les objectifs globaux et les avantages',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Expliquer les objectifs globaux et les avantages de la fonction d'audit interne
[Points] = Renforcer la capacité de l'organisation à créer, protéger et pérenniser la valeur

[Command QCM] = Simulateur QCM
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Expliquer les objectifs globaux et les avantages de la fonction d'audit interne
[Points] = Renforcer la capacité de l'organisation à créer, protéger et pérenniser la valeur

[Command Synthèse] = synthèse
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Expliquer les objectifs globaux et les avantages de la fonction d'audit interne
[Points] = Renforcer la capacité de l'organisation à créer, protéger et pérenniser la valeur`,
              },
              {
                id: 'obj1-point-b',
                reference: '1.b',
                label: "Décrire les conditions d'efficacité",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Décrire les conditions qui contribuent à l'efficacité de la fonction d'audit interne
[Points] = Réalisation par des professionnels qualifiés au regard des Normes`,
              },
            ],
          },
          {
            id: 'objectif-2',
            label: "Objectif 2 - Expliquer le mandat d'audit interne",
            icon: <FileText className='w-4 h-4' />,
            tests: [
              {
                id: 'obj2-point-i',
                reference: '2.i',
                label: "Décrire l'autorité, le rôle et les responsabilités",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Décrire l'autorité, le rôle et les responsabilités de la fonction d'audit interne
[Points] = L'autorité d'accès libre et illimité aux données, personnes et biens`,
              },
              {
                id: 'obj2-point-ii',
                reference: '2.ii',
                label: 'Expliquer le rôle du RAI',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Expliquer le rôle du chief audit executive (RAI) pour aider le conseil
[Points] = Fourniture des informations nécessaires pour définir le mandat`,
              },
              {
                id: 'obj2-point-iii',
                reference: '2.iii',
                label: 'Expliquer le rôle du conseil et de la direction',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Expliquer le rôle du conseil et de la direction générale
[Points] = Approbation de la charte intégrant le mandat et le périmètre`,
              },
            ],
          },
          {
            id: 'objectif-3',
            label: "Objectif 3 - Reconnaître les exigences d'une charte",
            icon: <ClipboardList className='w-4 h-4' />,
            tests: [
              {
                id: 'obj3-point-a',
                reference: '3.a',
                label: 'Identifier les composantes requises',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Identifier les composantes requises par les Normes mondiales d'audit interne
[Points] = Mission, engagement envers les Normes et mandat spécifique`,
              },
              {
                id: 'obj3-point-b',
                reference: '3.b',
                label: "Reconnaître l'importance de discuter",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Reconnaître l'importance de discuter de la charte avec le conseil
[Points] = Confirmation de la compréhension commune et des attentes`,
              },
              {
                id: 'obj3-point-c',
                reference: '3.c',
                label: "Reconnaître l'importance de l'approbation",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Reconnaître l'importance de l'approbation par le conseil
[Points] = Validation formelle comme socle de l'autorité de l'audit`,
              },
            ],
          },
          {
            id: 'objectif-4',
            label: 'Objectif 4 - Interpréter les différences entre services',
            icon: <BarChart3 className='w-4 h-4' />,
            tests: [
              {
                id: 'obj4-point-a',
                reference: '4.a',
                label: "Définir les services d'assurance",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Définir les services d'assurance
[Points] = Évaluations objectives en vue de renforcer la confiance des parties prenantes`,
              },
              {
                id: 'obj4-point-b',
                reference: '4.b',
                label: "Différencier l'assurance limitée",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Différencier l'assurance limitée de l'assurance raisonnable
[Points] = Variation selon la nature, le calendrier et l'étendue des tests`,
              },
              {
                id: 'obj4-point-c',
                reference: '4.c',
                label: 'Définir les services de conseil',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Définir les services de conseil
[Points] = Avis et assistance sans endosser de responsabilités de gestion`,
              },
              {
                id: 'obj4-point-d',
                reference: '4.d',
                label: 'Décrire la détermination des services',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Décrire comment la nature et le périmètre des services de conseil sont déterminés
[Points] = Détermination conjointe entre auditeurs et direction de l'activité`,
              },
              {
                id: 'obj4-point-e',
                reference: '4.e',
                label: 'Déterminer le type de service approprié',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Déterminer quel type de service est approprié dans un contexte donné
[Points] = Choix basé sur les risques identifiés et les attentes de valeur ajoutée`,
              },
            ],
          },
          {
            id: 'objectif-7',
            label: "Objectif 7 - Identifier les situations d'atteinte à l'indépendance",
            icon: <Shield className='w-4 h-4' />,
            tests: [
              {
                id: 'obj7-point-a',
                reference: '7.a',
                label: 'Identifier les rattachements inappropriés',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Identifier les situations où le rattachement fonctionnel du RAI n'est pas approprié
[Points] = Incapacité d'interagir directement avec le Conseil`,
              },
              {
                id: 'obj7-point-b',
                reference: '7.b',
                label: 'Décrire la responsabilité du conseil',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Décrire la responsabilité du conseil dans la protection de l'indépendance
[Points] = Autorisation de nomination et de révocation du RAI`,
              },
              {
                id: 'obj7-point-c',
                reference: '7.c',
                label: 'Décrire la responsabilité du RAI',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Décrire la responsabilité du RAI dans la communication des atteintes
[Points] = Confirmation annuelle de l'indépendance au Conseil`,
              },
              {
                id: 'obj7-point-d',
                reference: '7.d',
                label: 'Identifier les limitations budgétaires',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Identifier les situations où les limitations budgétaires peuvent restreindre
[Points] = Réduction budgétaire empêchant l'exécution de la charte`,
              },
              {
                id: 'obj7-point-e',
                reference: '7.e',
                label: 'Décrire les effets des limitations',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Décrire les effets des limitations de champ ou d'accès restreint
[Points] = Restrictions d'accès aux données, installations ou personnes`,
              },
            ],
          },
          {
            id: 'objectif-8',
            label: 'Objectif 8 - Reconnaître le rôle dans la gestion des risques',
            icon: <AlertTriangle className='w-4 h-4' />,
            tests: [
              {
                id: 'obj8-point-a',
                reference: '8.a',
                label: 'Décrire le Modèle des trois lignes',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Décrire le Modèle des trois lignes de l'IIA
[Points] = Rôles respectifs de la direction et de l'audit`,
              },
              {
                id: 'obj8-point-b',
                reference: '8.b',
                label: 'Identifier les responsabilités compromettantes',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Identifier les responsabilités pouvant compromettre l'indépendance
[Points] = Prise en charge temporaire de la gestion des risques`,
              },
              {
                id: 'obj8-point-c',
                reference: '8.c',
                label: 'Décrire les sauvegardes',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section A - Fondements de l'audit interne
[Objectifs] = Décrire les sauvegardes lors de l'exercice de telles responsabilités
[Points] = Supervision des missions par un tiers indépendant extérieur`,
              },
            ],
          },
        ],
      },
      {
        id: 'section-b',
        label: 'Section B - Éthique et professionnalisme (20%)',
        cycles: [
          {
            id: 'objectif-b1',
            label: "Objectif 1 - Démontrer l'intégrité",
            icon: <CheckSquare className='w-4 h-4' />,
            tests: [
              {
                id: 'objb1-point-a',
                reference: 'B1.a',
                label: "Appliquer l'honnêteté et le courage professionnel",
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section B - Éthique et professionnalisme
[Objectifs] = Appliquer l'honnêteté et le courage professionnel face aux dilemmes
[Points] = Communication sincère, précise et respectueuse`,
              },
              {
                id: 'objb1-point-b',
                reference: 'B1.b',
                label: 'Pratiquer un comportement légal',
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section B - Éthique et professionnalisme
[Objectifs] = Pratiquer un comportement légal et professionnel en toutes situations
[Points] = Interdiction des activités illégales ou déshonorantes`,
              },
            ],
          },
          {
            id: 'objectif-b2',
            label: "Objectif 2 - Évaluer les atteintes à l'objectivité",
            icon: <Target className='w-4 h-4' />,
            tests: [
              {
                id: 'objb2-point-a',
                reference: 'B2.a',
                label: "Évaluer l'impact de l'auto-révision",
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section B - Éthique et professionnalisme
[Objectifs] = Évaluer l'impact de l'auto-révision et du biais de familiarité
[Points] = Le biais d'auto-évaluation : manque de critique sur son propre travail`,
              },
              {
                id: 'objb2-point-b',
                reference: 'B2.b',
                label: "Analyser les conflits d'intérêts",
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section B - Éthique et professionnalisme
[Objectifs] = Analyser les situations de conflits d'intérêts potentiels
[Points] = Intérêts professionnels ou personnels empêchant l'impartialité`,
              },
            ],
          },
          {
            id: 'objectif-b5',
            label: 'Objectif 5 - Démontrer une conscience professionnelle',
            icon: <User className='w-4 h-4' />,
            tests: [
              {
                id: 'objb5-point-e',
                reference: 'B5.e',
                label: 'Pratiquer le scepticisme professionnel',
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section B - Éthique et professionnalisme
[Objectifs] = Pratiquer le scepticisme professionnel et l'évaluation critique
[Points] = Culture d'un esprit de curiosité et remise en question`,
              },
            ],
          },
        ],
      },
      {
        id: 'section-c',
        label: 'Section C - Gouvernance, gestion des risques et contrôle (30%)',
        cycles: [
          {
            id: 'objectif-c1',
            label: 'Objectif 1 - Décrire le concept de gouvernance',
            icon: <Building className='w-4 h-4' />,
            tests: [
              {
                id: 'objc1-point-a',
                reference: 'C1.a',
                label: 'Décrire les rôles du Conseil et de la direction',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Décrire les rôles du Conseil, de la direction générale, de la fonction d'audit interne
[Points] = Identification des structures de surveillance et de direction`,
              },
              {
                id: 'objc1-point-b',
                reference: 'C1.b',
                label: 'Reconnaître les cadres de référence',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Reconnaître les cadres de référence, principes et modèles de gouvernance
[Points] = Connaissance des référentiels mondialement reconnus (COSO, ISO, etc.)`,
              },
            ],
          },
          {
            id: 'objectif-c2',
            label: "Objectif 2 - Reconnaître l'impact de la culture",
            icon: <Users className='w-4 h-4' />,
            tests: [
              {
                id: 'objc2-point-a',
                reference: 'C2.a',
                label: 'Définir la culture organisationnelle',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Définir la culture organisationnelle et l'environnement de contrôle
[Points] = Compréhension de la promotion d'une culture de l'éthique`,
              },
              {
                id: 'objc2-point-b',
                reference: 'C2.b',
                label: 'Définir les risques et contrôles',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Définir les risques et les contrôles liés aux missions
[Points] = Identification des critères utilisés par la direction`,
              },
              {
                id: 'objc2-point-c',
                reference: 'C2.c',
                label: "Reconnaître l'impact des processus",
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Reconnaître l'impact des processus de prise de décision sur la GRC
[Points] = Analyse de la manière dont les décisions stratégiques influencent`,
              },
            ],
          },
          {
            id: 'objectif-c4',
            label: 'Objectif 4 - Interpréter les concepts de types de risques',
            icon: <AlertTriangle className='w-4 h-4' />,
            tests: [
              {
                id: 'objc4-point-a',
                reference: 'C4.a',
                label: 'Différencier les types de risques',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Différencier les types de risques : stratégiques, opérationnels, financiers
[Points] = Gestion des risques environnementaux, sociaux et de responsabilité`,
              },
              {
                id: 'objc4-point-b',
                reference: 'C4.b',
                label: 'Comparer risques inhérents et résiduels',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Comparer et opposer les risques inhérents et résiduels
[Points] = Définition du risque inhérent comme l'absence totale d'action`,
              },
            ],
          },
          {
            id: 'objectif-c5',
            label: 'Objectif 5 - Interpréter les concepts de gestion des risques',
            icon: <BarChart3 className='w-4 h-4' />,
            tests: [
              {
                id: 'objc5-point-a',
                reference: 'C5.a',
                label: 'Définir la gestion des risques',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Définir la gestion des risques
[Points] = Processus d'identification, d'évaluation et de maîtrise des événements`,
              },
              {
                id: 'objc5-point-b',
                reference: 'C5.b',
                label: "Reconnaître l'appétence pour le risque",
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Reconnaître l'appétence pour le risque et la tolérance au risque
[Points] = L'appétence est le niveau de risque qu'une organisation est prête à accepter`,
              },
            ],
          },
          {
            id: 'objectif-c7',
            label: 'Objectif 7 - Interpréter les concepts de contrôle interne',
            icon: <Shield className='w-4 h-4' />,
            tests: [
              {
                id: 'objc7-point-b',
                reference: 'C7.b',
                label: 'Décrire les types de contrôles internes',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Décrire et évaluer les types de contrôles internes
[Points] = Application des contrôles pour ramener les risques sous le seuil`,
              },
              {
                id: 'objc7-point-c',
                reference: 'C7.c',
                label: 'Recommander des contrôles appropriés',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section C - Gouvernance, gestion des risques et contrôle
[Objectifs] = Recommander des contrôles appropriés pour atténuer les risques
[Points] = Détermination des mesures pour ramener le risque à un niveau acceptable`,
              },
            ],
          },
        ],
      },
      {
        id: 'section-d',
        label: 'Section D - Risques de fraude (15%)',
        cycles: [
          {
            id: 'objectif-d1',
            label: 'Objectif 1 - Décrire les concepts de risques de fraude',
            icon: <AlertTriangle className='w-4 h-4' />,
            tests: [
              {
                id: 'objd1-point-a',
                reference: 'D1.a',
                label: 'Décrire le triangle de la fraude',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section D - Risques de fraude
[Objectifs] = Décrire les concepts du triangle de la fraude
[Points] = Définition de l'acte intentionnel caractérisé par la tromperie`,
              },
              {
                id: 'objd1-point-c',
                reference: 'D1.c',
                label: 'Identifier les schémas de fraude courants',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section D - Risques de fraude
[Objectifs] = Identifier les schémas de fraude courants
[Points] = Développement des connaissances sur le détournement d'actifs`,
              },
            ],
          },
          {
            id: 'objectif-d3',
            label: 'Objectif 3 - Évaluer le potentiel de fraude',
            icon: <FileSearch className='w-4 h-4' />,
            tests: [
              {
                id: 'objd3-point-b',
                reference: 'D3.b',
                label: "Détecter les signaux d'alerte",
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section D - Risques de fraude
[Objectifs] = Détecter et évaluer les signaux d'alerte (red flags)
[Points] = Évaluation de la probabilité de fraude lors de la planification`,
              },
              {
                id: 'objd3-point-c',
                reference: 'D3.c',
                label: 'Reconnaître le rôle de signalement',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section D - Risques de fraude
[Objectifs] = Reconnaître le rôle de l'auditeur interne dans le signalement
[Points] = Obligation de signaler les incidents aux entités ayant l'autorité`,
              },
            ],
          },
          {
            id: 'objectif-d4',
            label: 'Objectif 4 - Décrire les contrôles pour prévenir la fraude',
            icon: <Shield className='w-4 h-4' />,
            tests: [
              {
                id: 'objd4-point-a',
                reference: 'D4.a',
                label: "Reconnaître l'impact du tone at the top",
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section D - Risques de fraude
[Objectifs] = Reconnaître l'impact du ton donné au sommet sur la probabilité de fraude
[Points] = Promotion d'une culture fondée sur l'éthique par le Conseil`,
              },
              {
                id: 'objd4-point-b',
                reference: 'D4.b',
                label: 'Reconnaître la séparation des tâches',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section D - Risques de fraude
[Objectifs] = Reconnaître l'application appropriée de la séparation des tâches
[Points] = Évaluation de la structure opérationnelle pour limiter les opportunités`,
              },
            ],
          },
          {
            id: 'objectif-d5',
            label: "Objectif 5 - Reconnaître les techniques d'enquête",
            icon: <FileSearch className='w-4 h-4' />,
            tests: [
              {
                id: 'objd5-point-a',
                reference: 'D5.a',
                label: 'Définir le rôle dans les enquêtes',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section D - Risques de fraude
[Objectifs] = Définir le rôle de la fonction d'audit interne en matière d'enquêtes
[Points] = Réalisation d'investigations comme service de conseil spécifique`,
              },
              {
                id: 'objd5-point-e',
                reference: 'D5.e',
                label: 'Reconnaître les opportunités de coordination',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 1
[Section] = Section D - Risques de fraude
[Objectifs] = Reconnaître les opportunités de coordination avec les enquêteurs
[Points] = Examen des évaluations de risques réalisées par les enquêteurs`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-cia-exam-part2',
    label: 'E-CIA exam part 2',
    icon: <GraduationCap className='w-4 h-4' />,
    phases: [
      {
        id: 'section-a',
        label: 'Section A - Planification de la mission (50%)',
        cycles: [
          {
            id: 'objectif-1',
            label: 'Objectif 1 - Déterminer les objectifs et le périmètre',
            icon: <Target className='w-4 h-4' />,
            tests: [
              {
                id: 'obj1-point-a',
                reference: '1.a',
                label: "Reconnaître l'application des Exigences thématiques",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Déterminer les objectifs et le périmètre de la mission
[Points] = Reconnaître comment appliquer les Exigences thématiques lors de la détermination des objectifs et du périmètre
[Norme] = Norme 13.3 Objectifs et périmètre de la mission

[Command QCM] = QCM CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Déterminer les objectifs et le périmètre de la mission
[Points] = Reconnaître comment appliquer les Exigences thématiques lors de la détermination des objectifs et du périmètre
[Norme] = Norme 13.3 Objectifs et périmètre de la mission

[Command Synthèse] = synthèse
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Déterminer les objectifs et le périmètre de la mission
[Points] = Reconnaître comment appliquer les Exigences thématiques`,
              },
              {
                id: 'obj1-point-b',
                reference: '1.b',
                label: "Reconnaître les éléments d'élaboration des objectifs",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Déterminer les objectifs et le périmètre de la mission
[Points] = Reconnaître les éléments à prendre en compte dans l'élaboration des objectifs de la mission
[Norme] = Norme 13.3 Objectifs et périmètre de la mission`,
              },
              {
                id: 'obj1-point-c',
                reference: '1.c',
                label: 'Identifier et documenter les limitations de périmètre',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Déterminer les objectifs et le périmètre de la mission
[Points] = Identifier et documenter les limitations de périmètre pertinentes lors de la planification
[Norme] = Norme 13.3 Objectifs et périmètre de la mission`,
              },
            ],
          },
          {
            id: 'objectif-2',
            label: "Objectif 2 - Déterminer les critères d'évaluation",
            icon: <FileCheck className='w-4 h-4' />,
            tests: [
              {
                id: 'obj2-point-a',
                reference: '2.a',
                label: 'Identifier les critères pertinents',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Déterminer les critères d'évaluation basés sur les informations collectées
[Points] = Identifier les critères les plus pertinents pour évaluer l'activité examinée
[Norme] = Norme 13.4 Critères d'évaluation`,
              },
            ],
          },
          {
            id: 'objectif-3',
            label: 'Objectif 3 - Planifier pour évaluer risques et contrôles',
            icon: <Shield className='w-4 h-4' />,
            tests: [
              {
                id: 'obj3-point-c',
                reference: '3.c',
                label: 'Reconnaître risques cybersécurité et CGI',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Planifier la mission pour évaluer les risques et contrôles clés
[Points] = Reconnaître les risques de cybersécurité, les contrôles informatiques généraux (CGI) et les cadres de contrôle IT
[Norme] = Norme 13.2 Évaluation des risques dans le cadre de la mission`,
              },
              {
                id: 'obj3-point-e',
                reference: '3.e',
                label: 'Reconnaître concepts de finance et comptabilité',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Planifier la mission pour évaluer les risques et contrôles clés
[Points] = Reconnaître les concepts de finance et de comptabilité liés à l'activité examinée
[Norme] = Norme 13.2 Évaluation des risques dans le cadre de la mission`,
              },
            ],
          },
          {
            id: 'objectif-6',
            label: 'Objectif 6 - Déterminer les procédures de mission',
            icon: <ClipboardList className='w-4 h-4' />,
            tests: [
              {
                id: 'obj6-point-a',
                reference: '6.a',
                label: "Déterminer procédures d'évaluation de la conception",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Déterminer les procédures de mission et préparer le programme de travail
[Points] = Déterminer les procédures pour évaluer la conception des contrôles
[Norme] = Norme 13.6 Programme de travail`,
              },
              {
                id: 'obj6-point-b',
                reference: '6.b',
                label: "Identifier procédures pour tester l'efficacité",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section A - Planification de la mission
[Objectifs] = Déterminer les procédures de mission et préparer le programme de travail
[Points] = Identifier les procédures pour tester l'efficacité des contrôles
[Norme] = Norme 14.2 Analyses et constats potentiels de la mission`,
              },
            ],
          },
        ],
      },
      {
        id: 'section-b',
        label: 'Section B - Collecte, analyse et évaluation (40%)',
        cycles: [
          {
            id: 'objectif-1',
            label: "Objectif 1 - Identifier sources d'information",
            icon: <FileSearch className='w-4 h-4' />,
            tests: [
              {
                id: 'obj1-point-a',
                reference: '1.a',
                label: 'Déterminer méthodes pour obtenir informations',
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section B - Collecte, analyse et évaluation des informations
[Objectifs] = Identifier les sources d'information pour soutenir les objectifs et procédures
[Points] = Déterminer les méthodes appropriées pour obtenir des informations (entretiens, observations, analyses)
[Norme] = Norme 14.1 Collecte d'informations pour l'analyse et l'évaluation`,
              },
            ],
          },
          {
            id: 'objectif-2',
            label: 'Objectif 2 - Évaluer la pertinence et fiabilité des preuves',
            icon: <CheckSquare className='w-4 h-4' />,
            tests: [
              {
                id: 'obj2-point-b',
                reference: '2.b',
                label: 'Reconnaître facteurs impactant la fiabilité',
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section B - Collecte, analyse et évaluation des informations
[Objectifs] = Évaluer la pertinence, la suffisance et la fiabilité des preuves recueillies
[Points] = Reconnaître les facteurs impactant la fiabilité des preuves
[Norme] = Norme 14.1 Collecte d'informations pour l'analyse et l'évaluation`,
              },
            ],
          },
          {
            id: 'objectif-4',
            label: 'Objectif 4 - Appliquer approches analytiques',
            icon: <BarChart3 className='w-4 h-4' />,
            tests: [
              {
                id: 'obj4-point-d',
                reference: '4.d',
                label: "Expliquer processus d'analyse de données",
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section B - Collecte, analyse et évaluation des informations
[Objectifs] = Appliquer les approches analytiques et les techniques de cartographie de processus
[Points] = Expliquer les processus d'analyse de données (définition, collecte, normalisation, analyse, résultats)
[Norme] = Norme 14.2 Analyses et constats potentiels de la mission`,
              },
              {
                id: 'obj4-point-e',
                reference: '4.e',
                label: "Déterminer quand utiliser méthodes d'analyse",
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section B - Collecte, analyse et évaluation des informations
[Objectifs] = Appliquer les approches analytiques et les techniques de cartographie de processus
[Points] = Déterminer quand utiliser les méthodes d'analyse diagnostique, prescriptive, prédictive ou de détection d'anomalies
[Norme] = Norme 14.2 Analyses et constats potentiels de la mission`,
              },
            ],
          },
          {
            id: 'objectif-6',
            label: 'Objectif 6 - Déterminer écart entre critères et situation',
            icon: <AlertTriangle className='w-4 h-4' />,
            tests: [
              {
                id: 'obj6-point-b',
                reference: '6.b',
                label: 'Identifier causes racines et effets',
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section B - Collecte, analyse et évaluation des informations
[Objectifs] = Déterminer l'écart entre les critères d'évaluation et la situation actuelle
[Points] = Identifier les causes racines et les effets potentiels des écarts
[Norme] = Norme 14.3 Évaluation des constats`,
              },
            ],
          },
          {
            id: 'objectif-7',
            label: 'Objectif 7 - Préparer les documents de travail',
            icon: <FileText className='w-4 h-4' />,
            tests: [
              {
                id: 'obj7-point-a',
                reference: '7.a',
                label: 'Organiser informations dans documents',
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section B - Collecte, analyse et évaluation des informations
[Objectifs] = Préparer les documents de travail
[Points] = Organiser les informations dans les documents de travail pour soutenir les conclusions
[Norme] = Norme 14.6 Documentation relative à la mission`,
              },
              {
                id: 'obj7-point-d',
                reference: '7.d',
                label: "Déterminer facteurs d'organisation et conservation",
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section B - Collecte, analyse et évaluation des informations
[Objectifs] = Préparer les documents de travail
[Points] = Déterminer les facteurs pour organiser et conserver la documentation (exigences légales, politiques internes)
[Norme] = Norme 14.6 Documentation relative à la mission`,
              },
            ],
          },
        ],
      },
      {
        id: 'section-c',
        label: 'Section C - Supervision et communication (10%)',
        cycles: [
          {
            id: 'objectif-1',
            label: 'Objectif 1 - Appliquer supervision appropriée',
            icon: <Users className='w-4 h-4' />,
            tests: [
              {
                id: 'obj1-point-a',
                reference: '1.a',
                label: 'Décrire application supervision tout au long',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section C - Supervision et communication de la mission
[Objectifs] = Appliquer une supervision appropriée tout au long de la mission
[Points] = Décrire comment la supervision s'applique tout au long des missions, y compris lors de la planification
[Norme] = Norme 12.3 Supervision et amélioration de la réalisation de la mission`,
              },
              {
                id: 'obj1-point-b',
                reference: '1.b',
                label: 'Décrire responsabilités coordination affectations',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section C - Supervision et communication de la mission
[Objectifs] = Appliquer une supervision appropriée tout au long de la mission
[Points] = Décrire les responsabilités du superviseur liées à la coordination des affectations de travail
[Norme] = Norme 12.3 Supervision et amélioration de la réalisation de la mission`,
              },
              {
                id: 'obj1-point-c',
                reference: '1.c',
                label: 'Décrire responsabilités revue documents',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section C - Supervision et communication de la mission
[Objectifs] = Appliquer une supervision appropriée tout au long de la mission
[Points] = Décrire les responsabilités du superviseur liées à la revue des documents de travail et des conclusions
[Norme] = Norme 14.6 Documentation relative à la mission`,
              },
              {
                id: 'obj1-point-d',
                reference: '1.d',
                label: 'Décrire responsabilités évaluation performance',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section C - Supervision et communication de la mission
[Objectifs] = Appliquer une supervision appropriée tout au long de la mission
[Points] = Décrire les responsabilités du superviseur liées à l'évaluation de la performance des auditeurs
[Norme] = Norme 12.3 Supervision et amélioration de la réalisation de la mission`,
              },
            ],
          },
          {
            id: 'objectif-2',
            label: 'Objectif 2 - Appliquer communication appropriée',
            icon: <FileText className='w-4 h-4' />,
            tests: [
              {
                id: 'obj2-point-a',
                reference: '2.a',
                label: 'Déterminer méthodes communication efficaces',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section C - Supervision et communication de la mission
[Objectifs] = Appliquer une communication appropriée avec les parties prenantes tout au long de la mission
[Points] = Déterminer des méthodes de communication efficaces (formelles ou informelles, écrites ou orales)
[Norme] = Norme 11.2 Communication efficace`,
              },
              {
                id: 'obj2-point-b',
                reference: '2.b',
                label: 'Identifier situations nécessitant escalade',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section C - Supervision et communication de la mission
[Objectifs] = Appliquer une communication appropriée avec les parties prenantes tout au long de la mission
[Points] = Identifier les situations qui nécessitent une remontée (escalade)
[Norme] = Norme 15.2 Confirmation de la mise en œuvre des recommandations ou plans d'action`,
              },
              {
                id: 'obj2-point-c',
                reference: '2.c',
                label: 'Déterminer parties prenantes appropriées',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 2
[Section] = Section C - Supervision et communication de la mission
[Objectifs] = Appliquer une communication appropriée avec les parties prenantes tout au long de la mission
[Points] = Déterminer les parties prenantes appropriées pour la communication de la mission
[Norme] = Norme 15.1 Communication des résultats définitifs de la mission`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-cia-exam-part3',
    label: 'E-CIA exam part 3',
    icon: <GraduationCap className='w-4 h-4' />,
    phases: [
      {
        id: 'section-a',
        label: "Section A - Opérations de l'audit interne (25%)",
        cycles: [
          {
            id: 'objectif-1',
            label: 'Objectif 1 - Méthodologies de planification et organisation',
            icon: <Target className='w-4 h-4' />,
            tests: [
              {
                id: 'obj1-point-a',
                reference: '1.a',
                label: 'Méthodes de gestion des prestataires externes',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Méthodologies de planification, organisation, direction et suivi
[Points] = Méthodes de gestion des prestataires externes de services d'audit
[Norme] = Norme 9.3 Méthodologies`,
              },
              {
                id: 'obj1-point-b',
                reference: '1.b',
                label: "Méthodes de suivi des opérations d'audit",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Méthodologies de planification, organisation, direction et suivi
[Points] = Méthodes de suivi des opérations d'audit interne
[Norme] = Norme 12.1 Évaluation interne de la qualité`,
              },
              {
                id: 'obj1-point-c',
                reference: '1.c',
                label: "Équilibrer missions d'assurance et de conseil",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Méthodologies de planification, organisation, direction et suivi
[Points] = Méthodes pour équilibrer les missions d'assurance et de conseil
[Norme] = Norme 9.3 Méthodologies`,
              },
              {
                id: 'obj1-point-d',
                reference: '1.d',
                label: 'Conditions de révision des méthodologies',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Méthodologies de planification, organisation, direction et suivi
[Points] = Conditions justifiant la révision des méthodologies d'audit
[Norme] = Norme 9.3 Méthodologies`,
              },
            ],
          },
          {
            id: 'objectif-2',
            label: 'Objectif 2 - Gestion des ressources financières, humaines et technologiques',
            icon: <Cog className='w-4 h-4' />,
            tests: [
              {
                id: 'obj2-point-a',
                reference: '2.a',
                label: 'Étapes et considérations du processus budgétaire',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Gestion des ressources financières, humaines et technologiques
[Points] = Étapes et considérations du processus budgétaire
[Norme] = Norme 10.1 Gestion des ressources financières`,
              },
              {
                id: 'obj2-point-b',
                reference: '2.b',
                label: 'Étapes du recrutement des ressources',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Gestion des ressources financières, humaines et technologiques
[Points] = Étapes du recrutement des ressources
[Norme] = Norme 10.2 Gestion des ressources humaines`,
              },
              {
                id: 'obj2-point-d',
                reference: '2.d',
                label: 'Stratégies de formation et fidélisation',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Gestion des ressources financières, humaines et technologiques
[Points] = Stratégies de formation, développement et fidélisation
[Norme] = Norme 10.2 Gestion des ressources humaines`,
              },
              {
                id: 'obj2-point-f',
                reference: '2.f',
                label: 'Considérations pour les ressources technologiques',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Gestion des ressources financières, humaines et technologiques
[Points] = Considérations clés pour les ressources technologiques
[Norme] = Norme 10.3 Ressources technologiques`,
              },
            ],
          },
          {
            id: 'objectif-3',
            label: "Objectif 3 - Aligner stratégie d'audit avec attentes",
            icon: <Target className='w-4 h-4' />,
            tests: [
              {
                id: 'obj3-point-a',
                reference: '3.a',
                label: "Stratégie d'audit et stratégie commerciale",
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Aligner stratégie d'audit avec attentes des parties prenantes
[Points] = Stratégie d'audit soutient stratégie commerciale et GDR
[Norme] = Norme 9.2 Stratégie de l'audit interne`,
              },
              {
                id: 'obj3-point-b',
                reference: '3.b',
                label: 'But des énoncés de mission et vision',
                processus: 'Section A',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section A - Opérations de l'audit interne
[Objectifs] = Aligner stratégie d'audit avec attentes des parties prenantes
[Points] = But des énoncés de mission et vision de l'audit interne
[Norme] = Norme 9.2 Stratégie de l'audit interne`,
              },
            ],
          },
        ],
      },
      {
        id: 'section-b',
        label: "Section B - Plan d'audit interne (15%)",
        cycles: [
          {
            id: 'objectif-1',
            label: 'Objectif 1 - Identifier sources de missions potentielles',
            icon: <FileSearch className='w-4 h-4' />,
            tests: [
              {
                id: 'obj1-point-a',
                reference: '1.a',
                label: "Processus de définition de l'univers d'audit",
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section B - Plan d'audit interne
[Objectifs] = Identifier sources de missions potentielles
[Points] = Processus de définition de l'univers d'audit
[Norme] = Norme 9.4 Plan d'audit interne`,
              },
              {
                id: 'obj1-point-c',
                reference: '1.c',
                label: 'Applicabilité des Exigences thématiques',
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section B - Plan d'audit interne
[Objectifs] = Identifier sources de missions potentielles
[Points] = Applicabilité des Exigences thématiques de l'IIA
[Norme] = Norme 9.4 Plan d'audit interne`,
              },
            ],
          },
          {
            id: 'objectif-2',
            label: "Objectif 2 - Élaboration plan d'audit fondé sur risques",
            icon: <Shield className='w-4 h-4' />,
            tests: [
              {
                id: 'obj2-point-a',
                reference: '2.a',
                label: "Méthodologie d'évaluation et hiérarchisation",
                processus: 'Section B',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section B - Plan d'audit interne
[Objectifs] = Élaboration d'un plan d'audit fondé sur les risques
[Points] = Méthodologie d'évaluation et hiérarchisation des risques
[Norme] = Norme 9.4 Plan d'audit interne`,
              },
            ],
          },
        ],
      },
      {
        id: 'section-c',
        label: "Section C - Qualité de la fonction d'audit interne (15%)",
        cycles: [
          {
            id: 'objectif-1',
            label: 'Objectif 1 - Éléments requis du PAAQ',
            icon: <CheckSquare className='w-4 h-4' />,
            tests: [
              {
                id: 'obj1-point-a',
                reference: '1.a',
                label: "Composantes clés de l'assurance qualité",
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section C - Qualité de la fonction d'audit interne
[Objectifs] = Éléments requis du programme d'assurance qualité (PAAQ)
[Points] = Composantes clés de l'assurance qualité
[Norme] = Norme 8.3 Qualité`,
              },
              {
                id: 'obj1-point-e',
                reference: '1.e',
                label: 'Évaluations internes et externes',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section C - Qualité de la fonction d'audit interne
[Objectifs] = Éléments requis du programme d'assurance qualité (PAAQ)
[Points] = Éléments des évaluations internes et externes
[Norme] = Norme 8.3 Qualité`,
              },
            ],
          },
          {
            id: 'objectif-2',
            label: 'Objectif 2 - Divulgation non-conformité aux Normes',
            icon: <AlertTriangle className='w-4 h-4' />,
            tests: [
              {
                id: 'obj2-point-a',
                reference: '2.a',
                label: 'Informations à communiquer',
                processus: 'Section C',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section C - Qualité de la fonction d'audit interne
[Objectifs] = Divulgation appropriée de la non-conformité
[Points] = Informations qui doivent être communiquées
[Norme] = Norme 15.1 Communication résultats`,
              },
            ],
          },
        ],
      },
      {
        id: 'section-d',
        label: 'Section D - Résultats de la mission et suivi (45%)',
        cycles: [
          {
            id: 'objectif-1',
            label: "Objectif 1 - Attributs d'une communication efficace",
            icon: <FileText className='w-4 h-4' />,
            tests: [
              {
                id: 'obj1-point-a',
                reference: '1.a',
                label: 'Définir termes communication efficace',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section D - Résultats de la mission et suivi
[Objectifs] = Attributs d'une communication efficace
[Points] = Définir termes: exactitude, objectivité, clarté, concision
[Norme] = Norme 11.2 Communication efficace`,
              },
            ],
          },
          {
            id: 'objectif-2',
            label: 'Objectif 2 - Démontrer communication efficace',
            icon: <FileCheck className='w-4 h-4' />,
            tests: [
              {
                id: 'obj2-point-a',
                reference: '2.a',
                label: "Composantes clés des rapports d'audit",
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section D - Résultats de la mission et suivi
[Objectifs] = Démontrer une communication efficace des résultats
[Points] = Composantes clés des rapports d'audit
[Norme] = Norme 15.1 Communication résultats`,
              },
            ],
          },
          {
            id: 'objectif-4',
            label: 'Objectif 4 - Processus de communication de clôture',
            icon: <ClipboardList className='w-4 h-4' />,
            tests: [
              {
                id: 'obj4-point-a',
                reference: '4.a',
                label: 'Objectif de la réunion de clôture',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section D - Résultats de la mission et suivi
[Objectifs] = Processus de communication de clôture et reporting
[Points] = Objectif et parties impliquées dans réunion de clôture
[Norme] = Norme 13.1 Réunion de clôture`,
              },
            ],
          },
          {
            id: 'objectif-6',
            label: 'Objectif 6 - Communication acceptation des risques',
            icon: <Shield className='w-4 h-4' />,
            tests: [
              {
                id: 'obj6-point-a',
                reference: '6.a',
                label: 'Déterminer si risque inacceptable',
                processus: 'Section D',
                command: `[Command] = Cours CIA
[Partie] = partie 3
[Section] = Section D - Résultats de la mission et suivi
[Objectifs] = Communication de l'acceptation des risques
[Points] = Méthode pour déterminer si risque inacceptable
[Norme] = Norme 11.5 Communication acceptation risques`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'e-syscohada-revise',
    label: 'E-Syscohada révisé',
    icon: <BookOpen className='w-4 h-4' />,
    phases: [
      {
        id: 'liasses-fiscales',
        label: 'Liasses fiscales',
        etapes: [
          {
            id: 'etats-financiers-liasse-normale',
            label: 'Etats financiers - Liasse normale',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Mode normal',
                command: `[Command] = Etat fin
[Integration] = Base`,
              },
              {
                id: 'avance',
                label: 'Mode avancé',
                command: `[Command] = Etat fin
[Integration] = Affectation du resultat`,
              },
            ],
          },
          {
            id: 'etats-financiers-liasse-systeme-minimal',
            label: 'Etats financiers - Liasse système minimal',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Mode normal',
                command: `[Command] = Liasse système minimal
[Integration] = Base`,
              },
              {
                id: 'avance',
                label: 'Mode avancé',
                command: `[Command] = Liasse système minimal
[Integration] = Affectation du resultat`,
              },
            ],
          },
          {
            id: 'etats-financiers-liasse-association',
            label: 'Etats financiers - Liasse association',
            icon: <FileText className='w-4 h-4' />,
            modes: [
              {
                id: 'normal',
                label: 'Mode normal',
                command: `[Command] = Liasse association
[Integration] = Base`,
              },
              {
                id: 'avance',
                label: 'Mode avancé',
                command: `[Command] = Liasse association
[Integration] = Affectation du resultat`,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'bibliotheque',
    label: 'Bibliothèque',
    icon: <BookOpen className='w-4 h-4' />,
    phases: [
      {
        id: 'template',
        label: 'Template',
        etapes: [
          {
            id: 'template-unicolonne',

            label: 'Template table unicolonne et ligne',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_unicolonne`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_unicolonne
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'template-simple',

            label: 'Template table simple',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_simple`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_simple
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'template-etape-mission',

            label: 'Template table etape de mission',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_etape_de_mission`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_etape_de_mission
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'template-feuille-couverture',

            label: 'Template table feuille couverture et test audit',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_feuille_couverture_test_audit`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_feuille_couverture_test_audit
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'template-frap',

            label: 'Template table Frap',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_frap`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_frap
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'template-syntheses-frap',

            label: 'Template table synthèses des frap',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_synthèses_frap`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_synthèses_frap
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'template-rapport-provisoire',

            label: 'Template table rapport provisoire',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_rapport_provisoire`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_rapport_provisoire
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'template-rapport-final',

            label: 'Template table rapport final',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_rapport_final`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_rapport_final
[Guide des commandes] : Activate`,
              },
            ],
          },
          {
            id: 'template-suivi-recos',

            label: 'Template table suivi des recos',

            icon: <FileText className='w-4 h-4' />,

            modes: [
              {
                id: 'normal',

                label: 'Normal',

                command: `[Command] : Template_table_suivi_recos`,
              },

              {
                id: 'guide-commandes',

                label: 'Guide des commandes',

                command: `[Command] : Template_table_suivi_recos
[Guide des commandes] : Activate`,
              },
            ],
          },
        ],
      },
      {
        id: 'guides',
        label: 'Guides',
        etapes: [
          {
            id: 'guide-methodologique',
            label: 'Guide méthodologique',
            icon: <BookOpen className='w-4 h-4' />,
            command: `[Command] = Guide méthodologique
[Thème] = `,
          },
          {
            id: 'bonnes-pratiques',
            label: 'Bonnes pratiques',
            icon: <CheckSquare className='w-4 h-4' />,
            command: `[Command] = Bonnes pratiques
[Domaine] = `,
          },
        ],
      },
      {
        id: 'commandes-complementaires',
        label: 'Commandes complémentaires',
        etapes: [
          {
            id: 'aide-contextuelle',
            label: 'Aide contextuelle',
            icon: <HelpCircle className='w-4 h-4' />,
            command: `[Command] = Aide
[Sujet] = `,
          },
        ],
      },
    ],
  },
  // [BEGIN_CLIENT_WORKFLOWS]
  // [END_CLIENT_WORKFLOWS]
];

export interface CommandUserPreset {
  id: string;
  logicielId: string;
  logicielLabel: string;
  phaseLabel: string;
  cycleLabel?: string;
  label: string;
  referenceCode: string;
  norme?: string;
  commandText: string;
  modes: Array<{ id: string; label: string; command: string }>;
}

export function getPreintegratedCommandUsers(): CommandUserPreset[] {
  const presets: CommandUserPreset[] = [];
  for (const logiciel of MENU_DATA) {
    if (logiciel.id === 'modelisation-client') continue;
    for (const phase of logiciel.phases || []) {
      for (const etape of phase.etapes || []) {
        const defaultCmd = etape.modes?.[0]?.command || etape.command || '';
        if (!defaultCmd.trim()) continue;
        const modes = (etape.modes || [{ id: 'normal', label: 'Normal', command: defaultCmd }])
          .map((m) => ({
            id: m.id,
            label: m.label,
            command: m.command || `${m.prefix || ''}${defaultCmd}`,
          }))
          .filter((m) => m.command.trim().length > 0);

        presets.push({
          id: `${logiciel.id}__${phase.id}__${etape.id}`,
          logicielId: logiciel.id,
          logicielLabel: logiciel.label,
          phaseLabel: phase.label,
          label: etape.label,
          referenceCode: etape.id.toUpperCase().slice(0, 12),
          norme: etape.norme,
          commandText: modes[0]?.command || defaultCmd,
          modes,
        });
      }

      for (const cycle of phase.cycles || []) {
        for (const test of cycle.tests || []) {
          const defaultCmd = test.modes?.[0]?.command || test.command || '';
          if (!defaultCmd.trim()) continue;
          const modes = (test.modes || [{ id: 'normal', label: 'Normal', command: defaultCmd }])
            .map((m) => ({
              id: m.id,
              label: m.label,
              command: m.command || `${m.prefix || ''}${defaultCmd}`,
            }))
            .filter((m) => m.command.trim().length > 0);

          presets.push({
            id: `${logiciel.id}__${phase.id}__${cycle.id}__${test.id}`,
            logicielId: logiciel.id,
            logicielLabel: logiciel.label,
            phaseLabel: phase.label,
            cycleLabel: cycle.label,
            label: test.label,
            referenceCode: test.reference || test.id.toUpperCase().slice(0, 12),
            commandText: modes[0]?.command || defaultCmd,
            modes,
          });
        }
      }
    }
  }
  return presets;
}

// ============================================================
// ICÔNES POUR LES MODES
// ============================================================

const getModeIcon = (modeId: string) => {
  switch (modeId) {
    case 'normal':
      return <User className='w-4 h-4' />;
    case 'demo':
      return <Play className='w-4 h-4' />;
    case 'avance':
      return <Zap className='w-4 h-4' />;
    case 'methodo':
      return <BookOpen className='w-4 h-4' />;
    case 'guide-commandes':
      return <GraduationCap className='w-4 h-4' />;
    case 'database':
      return <Zap className='w-4 h-4' />;
    case 'document':
      return <Zap className='w-4 h-4' />;
    case 'manuel':
      return <Settings className='w-4 h-4' />;
    case 'papier-travail':
      return <FileText className='w-4 h-4' />;
    default:
      return null;
  }
};

// ============================================================
// COMPOSANT SOUS-MENU (PORTAIL)
// ============================================================

interface SubMenuPortalProps {
  etape: EtapeItem;
  anchorRect: DOMRect;
  onModeClick: (mode: ModeItem) => void;
  onClose: () => void;
  isLocked?: boolean;
}

const SubMenuPortal: React.FC<SubMenuPortalProps> = ({ etape, anchorRect, onModeClick, onClose, isLocked = false }) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);
  const estimatedWidth = 240;
  const estimatedHeight = 280;
  let left = anchorRect.right + 4;
  if (left + estimatedWidth > window.innerWidth - 8) {
    left = Math.max(8, anchorRect.left - estimatedWidth - 4);
  }
  const top = Math.max(8, Math.min(anchorRect.top, window.innerHeight - estimatedHeight - 8));

  const style: React.CSSProperties = {
    position: 'fixed',
    top,
    left,
    zIndex: 9999,
  };

  return ReactDOM.createPortal(
    <div ref={menuRef} data-submenu-portal style={style} className='min-w-[230px] max-w-[320px] max-h-[70vh] overflow-y-auto cp-popover rounded-2xl py-1.5 text-[var(--cp-text-primary)]'>
      <div className='px-3.5 py-2 border-b border-[var(--cp-border-subtle)]'>
        <div className='text-xs font-semibold text-[var(--cp-accent-bg)]'>{etape.label}</div>
        {etape.norme && <div className='text-[10px] text-[var(--cp-text-muted)] mt-1 leading-tight'>Norme {etape.norme}</div>}
      </div>
      {isLocked && (
        <div className='mx-2 mt-1.5 mb-1 flex items-center gap-2 rounded-xl bg-red-500/10 border border-red-500/25 px-3 py-2 text-[11.5px] font-medium text-red-600 dark:text-red-400'>
          <Ban className='w-3.5 h-3.5 shrink-0' aria-hidden='true' />
          <span>Merci de vous abonner</span>
        </div>
      )}
      {(etape.modes || (etape.command?.includes('Cours CIA') ? ECIA_MODES : MODES)).map((mode) => (
        <button
          key={mode.id}
          type='button'
          disabled={isLocked}
          aria-disabled={isLocked}
          title={isLocked ? 'Merci de vous abonner' : undefined}
          className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-left text-[13px] transition-colors ${isLocked ? 'text-[var(--cp-text-muted)] opacity-50 cursor-not-allowed select-none' : 'text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'}`}
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (isLocked) return;
            onModeClick(mode);
          }}
        >
          <span className='flex items-center gap-3 min-w-0'>
            <span className='text-[var(--cp-text-muted)] shrink-0'>{getModeIcon(mode.id)}</span>
            <span className='truncate'>{mode.label}</span>
          </span>
          {isLocked && <Ban className='w-3.5 h-3.5 text-red-500 shrink-0' aria-hidden='true' />}
        </button>
      ))}
    </div>,
    document.body
  );
};

// ============================================================
// COMPOSANT PRINCIPAL
// ============================================================

interface FloatingPosition {
  x: number;
  y: number;
}

const DEMARRER_POS_STORAGE_KEY = 'eaudit_demarrer_menu_pos_v1';
const WORKFLOW_CLIENT_POS_STORAGE_KEY = 'eaudit_workflow_client_pos_v1';

function clampFloatingPos(x: number, y: number, width: number, height: number): FloatingPosition {
  const maxX = Math.max(8, window.innerWidth - width - 8);
  const maxY = Math.max(8, window.innerHeight - height - 8);
  return {
    x: Math.max(8, Math.min(x, maxX)),
    y: Math.max(8, Math.min(y, maxY)),
  };
}

function loadSavedPos(key: string): FloatingPosition | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FloatingPosition>;
    if (typeof parsed.x === 'number' && Number.isFinite(parsed.x) && typeof parsed.y === 'number' && Number.isFinite(parsed.y)) {
      return { x: parsed.x, y: parsed.y };
    }
    return null;
  } catch {
    return null;
  }
}

function savePos(key: string, pos: FloatingPosition | null): void {
  try {
    if (!pos) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(pos));
    }
  } catch {
    // ignore storage errors
  }
}

const DemarrerMenu: React.FC<DemarrerMenuProps> = ({ onInsertCommand, disabled = false, softwareAccess, isAdmin = false, userId }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeLogiciel, setActiveLogiciel] = useState<string | null>(null);
  const [activeEtape, setActiveEtape] = useState<EtapeItem | null>(null);
  const [activeCycle, setActiveCycle] = useState<CycleComptable | null>(null);
  const [activeTest, setActiveTest] = useState<TestItem | null>(null);
  const [etapeAnchorRect, setEtapeAnchorRect] = useState<DOMRect | null>(null);
  const [customWorkflows, setCustomWorkflows] = useState<ClientIntegratedCommand[]>(() => loadClientWorkflowsLocal(userId));
  const [sequentialWorkflows, setSequentialWorkflows] = useState<SequentialWorkflowDefinition[]>(() => loadSequentialWorkflowsLocal(userId));
  const [menuPos, setMenuPos] = useState<FloatingPosition | null>(() => loadSavedPos(DEMARRER_POS_STORAGE_KEY));
  const [hasCustomMenuPos, setHasCustomMenuPos] = useState<boolean>(() => loadSavedPos(DEMARRER_POS_STORAGE_KEY) !== null);
  const [isDraggingMenu, setIsDraggingMenu] = useState(false);
  const [floatingWorkflowOpen, setFloatingWorkflowOpen] = useState(false);
  const [floatingWorkflowPos, setFloatingWorkflowPos] = useState<FloatingPosition>(() => loadSavedPos(WORKFLOW_CLIENT_POS_STORAGE_KEY) ?? { x: 24, y: 120 });
  const [isDraggingFloatingWorkflow, setIsDraggingFloatingWorkflow] = useState(false);
  const [floatingActiveCycle, setFloatingActiveCycle] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const floatingWorkflowRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    setCustomWorkflows(loadClientWorkflowsLocal(userId));
    setSequentialWorkflows(loadSequentialWorkflowsLocal(userId));
    clientApi
      .getCustomWorkflows()
      .then((res) => {
        if (res.success && Array.isArray(res.workflows)) {
          setCustomWorkflows(res.workflows);
          saveClientWorkflowsLocal(userId, res.workflows);
        }
      })
      .catch(() => undefined);

    clientApi
      .getSequentialWorkflows()
      .then((res) => {
        if (res.success && Array.isArray(res.sequentialWorkflows)) {
          setSequentialWorkflows(res.sequentialWorkflows);
          saveSequentialWorkflowsLocal(userId, res.sequentialWorkflows);
        }
      })
      .catch(() => undefined);

    const onWorkflowsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ workflows?: ClientIntegratedCommand[] }>).detail;
      if (detail && Array.isArray(detail.workflows)) {
        setCustomWorkflows(detail.workflows);
      } else {
        setCustomWorkflows(loadClientWorkflowsLocal(userId));
      }
    };

    const onSeqUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ sequentialWorkflows?: SequentialWorkflowDefinition[] }>).detail;
      if (detail && Array.isArray(detail.sequentialWorkflows)) {
        setSequentialWorkflows(detail.sequentialWorkflows);
      } else {
        setSequentialWorkflows(loadSequentialWorkflowsLocal(userId));
      }
    };

    window.addEventListener(CLIENT_WORKFLOWS_UPDATED_EVENT, onWorkflowsUpdated);
    window.addEventListener(SEQUENTIAL_WORKFLOWS_UPDATED_EVENT, onSeqUpdated);
    return () => {
      window.removeEventListener(CLIENT_WORKFLOWS_UPDATED_EVENT, onWorkflowsUpdated);
      window.removeEventListener(SEQUENTIAL_WORKFLOWS_UPDATED_EVENT, onSeqUpdated);
    };
  }, [userId]);

  const effectiveMenuData = useMemo<LogicielItem[]>(() => {
    const appliedWorkflows = customWorkflows.filter((w) => w.applied);
    const validatedSeqWorkflows = sequentialWorkflows.filter((w) => w.validationStatus === 'valide' || w.applied);
    const validatedNodeEntries = sequentialWorkflows.flatMap((w) =>
      (w.nodes || [])
        .filter((n) => n.validationStatus === 'valide')
        .map((n) => ({ wf: w, node: n }))
    );

    if (appliedWorkflows.length === 0 && validatedSeqWorkflows.length === 0 && validatedNodeEntries.length === 0) {
      return MENU_DATA;
    }

    const categoryMap = new Map<string, ClientIntegratedCommand[]>();
    for (const cmd of appliedWorkflows) {
      const cat = cmd.categoryName.trim() || 'Catégorie Client';
      const list = categoryMap.get(cat) || [];
      list.push(cmd);
      categoryMap.set(cat, list);
    }

    const dynamicCycles: CycleComptable[] = Array.from(categoryMap.entries()).map(([catLabel, cmds], catIdx) => ({
      id: `client-cat-${catIdx + 1}`,
      label: catLabel,
      icon: <Briefcase className='w-4 h-4' />,
      tests: cmds.map((cmd, idx) => {
        const modes = generateAllModesFromCommand(cmd);
        const attachedDocuments = getClientCommandAttachments(cmd);
        return {
          id: cmd.id,
          reference: cmd.referenceCode || `WC-${String(idx + 1).padStart(2, '0')}`,
          label: cmd.etapeName,
          processus: cmd.processus,
          command: modes.normal,
          attachedDocuments,
          isClientWorkflow: true,
          modes: [
            { id: 'normal', label: 'Normal', command: modes.normal, attachedDocuments, isClientWorkflow: true },
            { id: 'demo', label: 'Demo', command: modes.demo, attachedDocuments, isClientWorkflow: true },
            { id: 'avance', label: 'Avancé', command: modes.avance, attachedDocuments, isClientWorkflow: true },
            { id: 'guide-commandes', label: 'Guide des commandes', command: modes.guideCommandes, attachedDocuments, isClientWorkflow: true },
          ],
        };
      }),
    }));

    if (validatedSeqWorkflows.length > 0) {
      dynamicCycles.push({
        id: 'client-seq-validated',
        label: 'Workflows séquentiels actifs',
        icon: <Cog className='w-4 h-4' />,
        tests: validatedSeqWorkflows.map((wf, idx) => {
          const allWfDocs = wf.nodes.flatMap((n) => (n.tree ? extractCommandLinesAndResources(n.tree).attachedDocuments : []));
          const singleAgentNode = wf.nodes.length === 1 && wf.nodes[0]?.sourceKind === 'agent_node' ? wf.nodes[0] : null;
          const singleAgentCmd = singleAgentNode ? (singleAgentNode.tree ? extractCommandTextFromTree(singleAgentNode.tree, false) : '') || singleAgentNode.commandText : '';
          const combinedCmd = singleAgentCmd.trim()
            ? singleAgentCmd.trim()
            : [
                `[Command] = Workflow séquentiel actif`,
                `[Workflow] = ${wf.nom} (${wf.referenceCode})`,
                wf.businessProfile ? `[Profil] = ${wf.businessProfile}` : '',
                wf.periodicityDetail ? `[Periodicite] = ${wf.periodicityDetail}` : '',
                ...wf.nodes.map((n, nIdx) => `[Etape ${nIdx + 1}] = ${n.name} (${n.commandText.split('\n')[0] || n.sourceKind})`),
              ]
                .filter(Boolean)
                .join('\n');
          return {
            id: `seq_wf_active_${wf.id}`,
            reference: wf.referenceCode || `SEQ-${String(idx + 1).padStart(2, '0')}`,
            label: wf.nom,
            processus: wf.businessProfile || 'Workflow séquentiel validé',
            command: combinedCmd,
            attachedDocuments: allWfDocs.length > 0 ? allWfDocs : undefined,
            isClientWorkflow: true,
            modes: [
              { id: 'normal', label: 'Normal', command: combinedCmd, attachedDocuments: allWfDocs.length > 0 ? allWfDocs : undefined, isClientWorkflow: true },
              { id: 'demo', label: 'Demo', command: `[Demo] = Activate\n${combinedCmd}`, attachedDocuments: allWfDocs.length > 0 ? allWfDocs : undefined, isClientWorkflow: true },
            ],
          };
        }),
      });
    }

    if (validatedNodeEntries.length > 0) {
      dynamicCycles.push({
        id: 'client-seq-nodes-validated',
        label: 'Nodes validés actifs',
        icon: <Target className='w-4 h-4' />,
        tests: validatedNodeEntries.slice(0, 60).map(({ wf, node }, idx) => {
          const nodeDocs = node.tree ? extractCommandLinesAndResources(node.tree).attachedDocuments : [];
          const treeCmd = node.tree ? extractCommandTextFromTree(node.tree, false) : '';
          const nodeCmd = treeCmd.trim() || node.commandText?.trim() || `[Node] = ${node.name}\n[Workflow] = ${wf.nom}`;
          return {
            id: `seq_node_active_${node.id}_${idx}`,
            reference: node.referenceCode || `ND-${String(idx + 1).padStart(2, '0')}`,
            label: `${node.name} · ${wf.nom}`,
            processus: node.categoryLabel || 'Node séquentiel validé',
            command: nodeCmd,
            attachedDocuments: nodeDocs.length > 0 ? nodeDocs : undefined,
            isClientWorkflow: true,
            modes: [
              { id: 'normal', label: 'Normal', command: nodeCmd, attachedDocuments: nodeDocs.length > 0 ? nodeDocs : undefined, isClientWorkflow: true },
              { id: 'demo', label: 'Demo', command: `[Demo] = Activate\n${nodeCmd}`, attachedDocuments: nodeDocs.length > 0 ? nodeDocs : undefined, isClientWorkflow: true },
            ],
          };
        }),
      });
    }

    const clientLogiciel: LogicielItem = {
      id: 'modelisation-client',
      label: 'Modélisation client',
      icon: <Cog className='w-4 h-4' />,
      phases: [
        {
          id: 'workflow-client',
          label: 'Workflow client',
          cycles: dynamicCycles,
        },
      ],
    };

    const existingIdx = MENU_DATA.findIndex((item) => item.id === 'modelisation-client');
    if (existingIdx >= 0) {
      const rest = MENU_DATA.filter((_, i) => i !== existingIdx);
      const staticCycles = MENU_DATA[existingIdx].phases?.[0]?.cycles || [];
      const mergedClient: LogicielItem = {
        ...MENU_DATA[existingIdx],
        phases: [
          {
            id: 'workflow-client',
            label: 'Workflow client',
            cycles: [...staticCycles, ...dynamicCycles],
          },
        ],
      };
      return [mergedClient, ...rest];
    }

    return [clientLogiciel, ...MENU_DATA];
  }, [customWorkflows, sequentialWorkflows]);

  const clientLogicielItem = useMemo<LogicielItem | null>(() => {
    return effectiveMenuData.find((item) => item.id === 'modelisation-client') || null;
  }, [effectiveMenuData]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const menuEl = menuRef.current;
    const btnEl = buttonRef.current;
    if (!menuEl) return;

    const rect = menuEl.getBoundingClientRect();
    const width = rect.width || 300;
    const height = rect.height || 420;

    setMenuPos((prev) => {
      if (hasCustomMenuPos && prev) {
        const clamped = clampFloatingPos(prev.x, prev.y, width, height);
        return clamped.x === prev.x && clamped.y === prev.y ? prev : clamped;
      }
      if (btnEl) {
        const btnRect = btnEl.getBoundingClientRect();
        const defaultPos = clampFloatingPos(btnRect.left, btnRect.top - height - 8, width, height);
        if (prev && defaultPos.x === prev.x && defaultPos.y === prev.y) return prev;
        return defaultPos;
      }
      return prev;
    });
  }, [isOpen, hasCustomMenuPos]);

  useEffect(() => {
    const handleResize = () => {
      if (menuRef.current) {
        const rect = menuRef.current.getBoundingClientRect();
        setMenuPos((prev) => (prev ? clampFloatingPos(prev.x, prev.y, rect.width || 300, rect.height || 420) : prev));
      }
      if (floatingWorkflowRef.current) {
        const rect = floatingWorkflowRef.current.getBoundingClientRect();
        setFloatingWorkflowPos((prev) => clampFloatingPos(prev.x, prev.y, rect.width || 300, rect.height || 340));
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const startDragMenu = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    const menuEl = menuRef.current;
    if (!menuEl) return;

    e.preventDefault();
    e.stopPropagation();
    const rect = menuEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = rect.left;
    const originY = rect.top;
    const width = rect.width || 300;
    const height = rect.height || 420;

    isDraggingRef.current = true;
    setIsDraggingMenu(true);
    setActiveEtape(null);
    setEtapeAnchorRect(null);

    let latestPos: FloatingPosition = { x: originX, y: originY };

    const onMove = (ev: PointerEvent) => {
      latestPos = clampFloatingPos(originX + (ev.clientX - startX), originY + (ev.clientY - startY), width, height);
      setMenuPos(latestPos);
      setHasCustomMenuPos(true);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setIsDraggingMenu(false);
      savePos(DEMARRER_POS_STORAGE_KEY, latestPos);
      setTimeout(() => {
        isDraggingRef.current = false;
      }, 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, []);

  const resetMenuPos = useCallback(() => {
    savePos(DEMARRER_POS_STORAGE_KEY, null);
    setHasCustomMenuPos(false);
    setMenuPos(null);
  }, []);

  const startDragFloatingWorkflow = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    const panelEl = floatingWorkflowRef.current;
    if (!panelEl) return;

    e.preventDefault();
    e.stopPropagation();
    const rect = panelEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = rect.left;
    const originY = rect.top;
    const width = rect.width || 300;
    const height = rect.height || 340;

    setIsDraggingFloatingWorkflow(true);
    setActiveEtape(null);
    setEtapeAnchorRect(null);

    let latestPos: FloatingPosition = { x: originX, y: originY };

    const onMove = (ev: PointerEvent) => {
      latestPos = clampFloatingPos(originX + (ev.clientX - startX), originY + (ev.clientY - startY), width, height);
      setFloatingWorkflowPos(latestPos);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setIsDraggingFloatingWorkflow(false);
      savePos(WORKFLOW_CLIENT_POS_STORAGE_KEY, latestPos);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, []);

  const openFloatingWorkflow = useCallback((anchorX?: number, anchorY?: number) => {
    if (typeof anchorX === 'number' && typeof anchorY === 'number') {
      const pos = clampFloatingPos(anchorX, anchorY, 300, 340);
      setFloatingWorkflowPos(pos);
      savePos(WORKFLOW_CLIENT_POS_STORAGE_KEY, pos);
    } else if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      const candidateX = rect.right + 12 + 300 <= window.innerWidth ? rect.right + 12 : Math.max(8, rect.left - 312);
      const pos = clampFloatingPos(candidateX, rect.top, 300, 340);
      setFloatingWorkflowPos(pos);
      savePos(WORKFLOW_CLIENT_POS_STORAGE_KEY, pos);
    }
    setFloatingWorkflowOpen(true);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isDraggingRef.current) return;
      if (menuRef.current && !menuRef.current.contains(event.target as Node) && buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
        const target = event.target as HTMLElement;
        if (!target.closest('[data-submenu-portal]') && !target.closest('[data-floating-workflow-client]')) {
          closeMenu();
        }
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMenu();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const closeMenu = () => {
    setIsOpen(false);
    setActiveLogiciel(null);
    setActiveEtape(null);
    setActiveCycle(null);
    setActiveTest(null);
    setEtapeAnchorRect(null);
  };

  const toggleMenu = useCallback(() => {
    if (isOpen) {
      closeMenu();
    } else {
      setIsOpen(true);
    }
  }, [isOpen]);

  const handleEtapeClick = (etape: EtapeItem, event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (activeEtape?.id === etape.id) {
      setActiveEtape(null);
      setEtapeAnchorRect(null);
    } else {
      setActiveEtape(etape);
      setEtapeAnchorRect(rect);
    }
  };

  /**
   * Convertit une commande au format normal en format liste à puces
   * Exemple: "[Command] = Couverture" devient "- [Command] = Couverture"
   */
  const formatCommandWithBullets = (command: string): string => {
    // Diviser la commande en lignes
    const lines = command.split('\n');

    // Ajouter un tiret devant chaque ligne non vide qui commence par '['
    const formattedLines = lines.map((line) => {
      const trimmedLine = line.trim();
      // Si la ligne commence par '[' et n'a pas déjà un tiret, ajouter le tiret
      if (trimmedLine.startsWith('[') && !trimmedLine.startsWith('- [')) {
        return `- ${trimmedLine}`;
      }
      // Si la ligne est vide, la garder telle quelle
      if (trimmedLine === '') {
        return line;
      }
      // Pour les autres lignes (comme les objets JSON), les garder telles quelles
      return line;
    });

    return formattedLines.join('\n');
  };

  const hasSoftwareAccess = useCallback(
    (logicielId: string | null): boolean => {
      if (!logicielId) return false;
      if (logicielId === 'modelisation-client') return true;
      if (isAdmin) return true;
      return Boolean(softwareAccess?.[logicielId]?.isActive);
    },
    [isAdmin, softwareAccess]
  );

  const handleModeClick = (mode: ModeItem) => {
    if (!hasSoftwareAccess(activeLogiciel)) {
      return;
    }
    if (activeEtape) {
      // Si le mode a sa propre commande, l'utiliser, sinon utiliser l'ancienne logique
      const rawCommand = mode.command || (mode.prefix && activeEtape.command ? mode.prefix + activeEtape.command : activeEtape.command || '');

      // Pour le mode QCM E-CIA, remplacer "Cours CIA" par "QCM CIA"
      const baseRawCommand = mode.id === 'qcm' && rawCommand.includes('Cours CIA') ? rawCommand.replace(/\[Command\] = Cours CIA/g, '[Command] = QCM CIA') : rawCommand;

      const isClientCmd = Boolean(mode.isClientWorkflow || activeEtape.isClientWorkflow || activeLogiciel === 'modelisation-client');
      const enrichedCommand = isClientCmd ? appendThreeEmptyVariableLines(baseRawCommand) : baseRawCommand;

      // Formater la commande avec des listes à puces
      const finalCommand = formatCommandWithBullets(enrichedCommand);
      const attachedDocs = mode.attachedDocuments || activeEtape.attachedDocuments;

      try {
        onInsertCommand(finalCommand, attachedDocs);
      } catch (error) {
        console.error('[DemarrerMenu] Error calling onInsertCommand:', error);
      }

      setTimeout(() => {
        closeMenu();
      }, 100);
    }
  };
  const handleCycleClick = (cycle: CycleComptable) => {
    if (activeCycle?.id === cycle.id) {
      setActiveCycle(null);
      setActiveTest(null);
    } else {
      setActiveCycle(cycle);
      setActiveTest(null);
    }
  };

  const handleTestClick = (test: TestItem, event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (activeTest?.id === test.id) {
      setActiveTest(null);
      setEtapeAnchorRect(null);
    } else {
      const etapeFromTest: EtapeItem = {
        id: test.id,
        label: `${test.reference} - ${test.label}`,
        icon: <FileText className='w-4 h-4' />,
        command: test.command,
        modes: test.modes,
        attachedDocuments: test.attachedDocuments,
        isClientWorkflow: test.isClientWorkflow,
      };
      setActiveTest(test);
      setActiveEtape(etapeFromTest);
      setEtapeAnchorRect(rect);
    }
  };

  return (
    <div data-demo-id='comp-menu-demarrer' className='relative'>
      <button
        ref={buttonRef}
        type='button'
        onClick={toggleMenu}
        disabled={disabled}
        className={`inline-flex items-center gap-1.5 h-[25px] px-2.5 rounded-lg border text-[12px] leading-none font-medium transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.04)]
          ${isOpen ? 'cp-accent-btn border-transparent' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'}
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
        title='Menu Démarrer E-audit'
      >
        <Play className={`w-3.5 h-3.5 ${isOpen ? 'text-[var(--cp-accent-text)]' : 'text-[var(--cp-text-secondary)]'}`} strokeWidth={1.75} />
        <span>Démarrer</span>
      </button>

      {isOpen &&
        ReactDOM.createPortal(
          <div
            ref={menuRef}
            data-demarrer-menu
            className='fixed min-w-[290px] w-[305px] cp-popover rounded-2xl overflow-hidden z-[9990] text-[var(--cp-text-primary)] shadow-2xl'
            style={{
              left: menuPos ? menuPos.x : 16,
              top: menuPos ? menuPos.y : 80,
              maxHeight: '70vh',
              visibility: menuPos ? 'visible' : 'hidden',
            }}
          >
            <div onPointerDown={startDragMenu} title='Glisser pour déplacer le Menu Démarrer dans tous les sens' className={`flex items-center justify-between px-4 py-3 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-accent-bg)] text-[var(--cp-accent-text)] select-none ${isDraggingMenu ? 'cursor-grabbing' : 'cursor-grab'}`}>
              <div className='flex items-center gap-2 min-w-0'>
                <GripHorizontal className='w-4 h-4 opacity-80 shrink-0' />
                <Play className='w-4 h-4 shrink-0' strokeWidth={2} />
                <span className='font-semibold text-sm truncate'>Menu Démarrer</span>
              </div>
              <div className='flex items-center gap-1 shrink-0'>
                {hasCustomMenuPos && (
                  <button type='button' onClick={resetMenuPos} title='Réinitialiser la position du menu' className='p-1 rounded-full hover:bg-white/20 transition-colors cursor-pointer'>
                    <RotateCcw className='w-3.5 h-3.5' />
                  </button>
                )}
                <button type='button' onClick={closeMenu} className='p-1 rounded-full hover:bg-white/20 transition-colors cursor-pointer'>
                  <X className='w-4 h-4' />
                </button>
              </div>
            </div>
            <div className='py-1 max-h-[60vh] overflow-y-auto'>
              {effectiveMenuData.map((logiciel) => {
                const isClientWorkflowRoot = logiciel.id === 'modelisation-client';
                return (
                  <div key={logiciel.id}>
                    <div className={`w-full flex items-center border-b border-[var(--cp-border-subtle)] transition-colors ${activeLogiciel === logiciel.id ? 'bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)] font-semibold' : 'text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'}`}>
                      <button
                        type='button'
                        className='flex-1 flex items-center gap-3 px-4 py-2.5 text-left text-[13.5px] font-medium cursor-pointer min-w-0'
                        onClick={() => {
                          setActiveLogiciel(activeLogiciel === logiciel.id ? null : logiciel.id);
                          setActiveEtape(null);
                          setActiveCycle(null);
                          setActiveTest(null);
                          setEtapeAnchorRect(null);
                        }}
                      >
                        <span className='flex-shrink-0 text-[var(--cp-text-secondary)]'>{logiciel.icon}</span>
                        <span className='flex-1 truncate'>{logiciel.label}</span>
                        <ChevronRight className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 text-[var(--cp-text-muted)] ${activeLogiciel === logiciel.id ? 'rotate-90 text-[var(--cp-text-primary)]' : ''}`} />
                      </button>
                      {isClientWorkflowRoot && (
                        <button
                          type='button'
                          title='Détacher et déplacer Workflow client librement dans l’interface'
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            const startX = e.clientX;
                            const startY = e.clientY;
                            let detached = false;
                            const onMove = (ev: PointerEvent) => {
                              if (!detached && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) {
                                detached = true;
                                openFloatingWorkflow(ev.clientX - 140, ev.clientY - 20);
                              }
                            };
                            const onUp = () => {
                              window.removeEventListener('pointermove', onMove);
                              window.removeEventListener('pointerup', onUp);
                              window.removeEventListener('pointercancel', onUp);
                            };
                            window.addEventListener('pointermove', onMove);
                            window.addEventListener('pointerup', onUp);
                            window.addEventListener('pointercancel', onUp);
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            openFloatingWorkflow();
                          }}
                          className='mr-2 p-1.5 rounded-lg text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-active)] transition-colors cursor-grab active:cursor-grabbing shrink-0'
                        >
                          <Move className='w-3.5 h-3.5' />
                        </button>
                      )}
                    </div>

                    {activeLogiciel === logiciel.id && (
                      <div className='bg-[var(--cp-canvas-bg)]'>
                        {logiciel.phases.map((phase) => (
                          <div key={phase.id}>
                            <div className='px-4 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] uppercase tracking-wider bg-[var(--cp-sidebar-bg)]'>{phase.label}</div>

                            {phase.etapes &&
                              phase.etapes.map((etape) => (
                                <button
                                  key={etape.id}
                                  type='button'
                                  className={`w-full flex items-center gap-3 px-4 py-2 pl-6 text-left text-[13px] transition-colors cursor-pointer
                                  ${activeEtape?.id === etape.id ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] font-semibold' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] hover:text-[var(--cp-text-primary)]'}`}
                                  onClick={(e) => handleEtapeClick(etape, e)}
                                >
                                  <span className='flex-shrink-0 text-[var(--cp-text-muted)]'>{etape.icon}</span>
                                  <span className='flex-1'>{etape.label}</span>
                                  <ChevronRight className='w-4 h-4 flex-shrink-0 text-[var(--cp-text-muted)]' />
                                </button>
                              ))}
                            {phase.cycles &&
                              phase.cycles.map((cycle) => (
                                <div key={cycle.id}>
                                  <button
                                    type='button'
                                    className={`w-full flex items-center gap-3 px-4 py-2 pl-6 text-left text-[13px] transition-colors cursor-pointer
                                    ${activeCycle?.id === cycle.id ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] font-semibold' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] hover:text-[var(--cp-text-primary)]'}`}
                                    onClick={() => handleCycleClick(cycle)}
                                  >
                                    <span className='flex-shrink-0 text-[var(--cp-text-muted)]'>{cycle.icon}</span>
                                    <span className='flex-1'>{cycle.label}</span>
                                    <ChevronRight className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 text-[var(--cp-text-muted)] ${activeCycle?.id === cycle.id ? 'rotate-90' : ''}`} />
                                  </button>

                                  {activeCycle?.id === cycle.id && (
                                    <div className='bg-[var(--cp-surface-bg)]'>
                                      {cycle.tests.map((test) => (
                                        <button
                                          key={test.id}
                                          type='button'
                                          className={`w-full flex items-center gap-3 px-4 py-2 pl-10 text-left text-xs transition-colors cursor-pointer
                                          ${activeTest?.id === test.id ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] font-semibold' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'}`}
                                          onClick={(e) => handleTestClick(test, e)}
                                        >
                                          <span className='font-mono text-[var(--cp-text-muted)] min-w-[3rem]'>{test.reference}</span>
                                          <span className='flex-1'>{test.label}</span>
                                          <ChevronRight className='w-3.5 h-3.5 flex-shrink-0 text-[var(--cp-text-muted)]' />
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>,
          document.body
        )}

      {floatingWorkflowOpen &&
        clientLogicielItem &&
        ReactDOM.createPortal(
          <div
            ref={floatingWorkflowRef}
            data-floating-workflow-client
            className='fixed min-w-[280px] w-[300px] cp-popover rounded-2xl overflow-hidden z-[9991] text-[var(--cp-text-primary)] shadow-2xl'
            style={{
              left: floatingWorkflowPos.x,
              top: floatingWorkflowPos.y,
              maxHeight: '65vh',
            }}
          >
            <div onPointerDown={startDragFloatingWorkflow} title='Glisser pour déplacer Workflow client dans tous les sens' className={`flex items-center justify-between px-4 py-2.5 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-accent-bg)] text-[var(--cp-accent-text)] select-none ${isDraggingFloatingWorkflow ? 'cursor-grabbing' : 'cursor-grab'}`}>
              <div className='flex items-center gap-2 min-w-0'>
                <GripHorizontal className='w-4 h-4 opacity-80 shrink-0' />
                <Cog className='w-4 h-4 shrink-0' />
                <span className='font-semibold text-xs uppercase tracking-wider truncate'>Workflow client</span>
              </div>
              <button
                type='button'
                onClick={() => {
                  setFloatingWorkflowOpen(false);
                  setActiveEtape(null);
                  setEtapeAnchorRect(null);
                }}
                className='p-1 rounded-full hover:bg-white/20 transition-colors cursor-pointer shrink-0'
              >
                <X className='w-4 h-4' />
              </button>
            </div>
            <div className='py-1 max-h-[55vh] overflow-y-auto bg-[var(--cp-canvas-bg)]'>
              {clientLogicielItem.phases.map((phase) =>
                (phase.cycles || []).map((cycle) => {
                  const isExpanded = floatingActiveCycle === null || floatingActiveCycle === cycle.id;
                  return (
                    <div key={cycle.id}>
                      <button type='button' onClick={() => setFloatingActiveCycle(floatingActiveCycle === cycle.id ? '__none__' : cycle.id)} className='w-full flex items-center gap-3 px-4 py-2 text-left text-[13px] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer border-b border-[var(--cp-border-subtle)]'>
                        <span className='flex-shrink-0 text-[var(--cp-text-muted)]'>{cycle.icon}</span>
                        <span className='flex-1 font-medium truncate'>{cycle.label}</span>
                        <ChevronRight className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 text-[var(--cp-text-muted)] ${isExpanded ? 'rotate-90' : ''}`} />
                      </button>
                      {isExpanded && (
                        <div className='bg-[var(--cp-surface-bg)]'>
                          {cycle.tests.map((test) => (
                            <button
                              key={test.id}
                              type='button'
                              className={`w-full flex items-center gap-3 px-4 py-2 pl-8 text-left text-xs transition-colors cursor-pointer
                              ${activeTest?.id === test.id ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] font-semibold' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'}`}
                              onClick={(e) => {
                                setActiveLogiciel('modelisation-client');
                                handleTestClick(test, e);
                              }}
                            >
                              <span className='font-mono text-[var(--cp-text-muted)] min-w-[3rem]'>{test.reference}</span>
                              <span className='flex-1 truncate'>{test.label}</span>
                              <ChevronRight className='w-3.5 h-3.5 flex-shrink-0 text-[var(--cp-text-muted)]' />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}

      {activeEtape && etapeAnchorRect && (
        <SubMenuPortal
          etape={activeEtape}
          anchorRect={etapeAnchorRect}
          onModeClick={handleModeClick}
          isLocked={!activeEtape.isClientWorkflow && !hasSoftwareAccess(activeLogiciel)}
          onClose={() => {
            setActiveEtape(null);
            setEtapeAnchorRect(null);
          }}
        />
      )}
    </div>
  );
};

export default DemarrerMenu;
