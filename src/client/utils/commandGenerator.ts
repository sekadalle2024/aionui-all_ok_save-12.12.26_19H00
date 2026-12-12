import { ONBOARDING_SCENARIO, type ScenarioQuestion } from '../data/onboardingScenario';

export interface QuestionAnswer {
  selectedIds: string[];
  selectedLabels: string[];
  otherText: string;
  skipped?: boolean;
  fromMemory?: boolean;
}

export type AnswersMap = Record<string, QuestionAnswer>;

export type MemoryStore = Record<string, QuestionAnswer>;

export interface GeneratedCommand {
  stepId: string;
  title: string;
  commandText: string;
  rationale?: string;
  source?: string;
  phase?: string;
  processus?: string;
}

const MEMORY_STORAGE_KEY = 'e_audit_onboarding_memory_v1';
const PROFILE_META_STORAGE_KEY = 'e_audit_onboarding_profile_meta_v1';

export interface OnboardingProfileMeta {
  organization: string;
  email: string;
}

export function loadProfileMeta(): OnboardingProfileMeta {
  try {
    const raw = localStorage.getItem(PROFILE_META_STORAGE_KEY);
    if (!raw) return { organization: '', email: '' };
    const parsed = JSON.parse(raw) as Partial<OnboardingProfileMeta>;
    return {
      organization: typeof parsed.organization === 'string' ? parsed.organization : '',
      email: typeof parsed.email === 'string' ? parsed.email : '',
    };
  } catch {
    return { organization: '', email: '' };
  }
}

export function saveProfileMeta(meta: OnboardingProfileMeta): void {
  try {
    localStorage.setItem(PROFILE_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadMemoryStore(): MemoryStore {
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as MemoryStore) : {};
  } catch {
    return {};
  }
}

export function saveMemoryKey(key: string, answer: QuestionAnswer): MemoryStore {
  const current = loadMemoryStore();
  const next: MemoryStore = {
    ...current,
    [key]: {
      selectedIds: [...answer.selectedIds],
      selectedLabels: [...answer.selectedLabels],
      otherText: answer.otherText,
    },
  };
  try {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function clearMemoryStore(): MemoryStore {
  try {
    localStorage.removeItem(MEMORY_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return {};
}

export function formatAnswerDisplay(answer: QuestionAnswer | undefined): string {
  if (!answer || answer.skipped) return '';
  const parts = [...answer.selectedLabels];
  if (answer.otherText.trim()) {
    parts.push(answer.otherText.trim());
  }
  return parts.join(', ');
}

export function hasAnswerValue(answer: QuestionAnswer | undefined): boolean {
  return formatAnswerDisplay(answer).length > 0;
}

export function buildSummaryIntro(answers: AnswersMap): string {
  const fonction = formatAnswerDisplay(answers.fonction) || 'auditeur';
  const secteur = formatAnswerDisplay(answers.secteur);
  const processus = formatAnswerDisplay(answers.processus) || 'mon processus';

  if (secteur) {
    return ONBOARDING_SCENARIO.libelles.resume_intro.replace('{fonction}', fonction).replace('{secteur}', secteur).replace('{processus}', processus);
  }

  return `Vous êtes ${fonction}. Voici la chaîne que je vous propose pour « ${processus} » :`;
}

function resolveDirectiveText(answers: AnswersMap): string {
  const fonction = formatAnswerDisplay(answers.fonction);
  const secteur = formatAnswerDisplay(answers.secteur);
  const painPoints = formatAnswerDisplay(answers.pain_points);

  const segments: string[] = [];
  if (painPoints) {
    segments.push(`Prioriser : ${painPoints}`);
  }
  if (secteur) {
    segments.push(`Secteur : ${secteur}`);
  }
  if (fonction) {
    segments.push(`Profil : ${fonction}`);
  }
  return segments.join(' | ') || 'Contrôles clés, détection des anomalies et piste d’audit complète';
}

function resolveAssertionText(answers: AnswersMap): string {
  const painIds = new Set(answers.pain_points?.skipped ? [] : (answers.pain_points?.selectedIds ?? []));
  const assertions: string[] = ['validité', 'formalisation'];
  if (painIds.has('juniors_anomalies')) assertions.push('exhaustivité', 'réalité');
  if (painIds.has('tracabilite')) assertions.push('traçabilité');
  return Array.from(new Set(assertions)).join(', ');
}

export function generateCommandChain(answers: AnswersMap): {
  processus: string;
  source: string;
  isDemo: boolean;
  steps: GeneratedCommand[];
} {
  const { commandes, questions } = ONBOARDING_SCENARIO;

  const processus = formatAnswerDisplay(answers.processus) || 'mon processus';

  // Resolve documents excluding any option with exclusif: true (e.g. "Aucun pour l'instant")
  const docQuestion = questions.find((q) => q.id === 'documents');
  const exclusiveIds = new Set((docQuestion?.options ?? []).filter((o) => o.exclusif).map((o) => o.id));
  const docAnswer = answers.documents;
  const sourceLabels: string[] = [];
  if (docAnswer && !docAnswer.skipped) {
    docAnswer.selectedIds.forEach((optId, idx) => {
      if (!exclusiveIds.has(optId) && docAnswer.selectedLabels[idx]) {
        sourceLabels.push(docAnswer.selectedLabels[idx]);
      }
    });
    if (docAnswer.otherText.trim()) {
      sourceLabels.push(docAnswer.otherText.trim());
    }
  }
  const source = sourceLabels.join(', ');

  // Determine ordered step IDs from user selection, or fallback to defaut
  const etapesAnswer = answers.etapes;
  const chosenIds = new Set(etapesAnswer?.skipped ? [] : (etapesAnswer?.selectedIds ?? []));
  const orderedSelected = commandes.ordre.filter((stepId) => chosenIds.has(stepId));
  const finalStepIds = orderedSelected.length > 0 ? orderedSelected : commandes.defaut;

  // Check demo mode ("oui" option or label matching Oui/Démo)
  const demoAnswer = answers.demo;
  const isDemo = !demoAnswer?.skipped && ((demoAnswer?.selectedIds.includes('oui') ?? false) || /^Oui/i.test(formatAnswerDisplay(demoAnswer)));

  const directive = resolveDirectiveText(answers);
  const assertion = resolveAssertionText(answers);

  const steps: GeneratedCommand[] = finalStepIds
    .map((stepId): GeneratedCommand | null => {
      const tpl = commandes.templates[stepId];
      if (!tpl) return null;

      const renderedLines = tpl.lignes
        .filter((line) => {
          if (line.si === 'source') return source.length > 0;
          return true;
        })
        .map((line) =>
          line.txt
            .replace(/\{processus\}/g, processus)
            .replace(/\{source\}/g, source)
            .replace(/\{directive\}/g, directive)
            .replace(/\{assertion\}/g, assertion)
        );

      if (isDemo) {
        renderedLines.push(commandes.ligne_demo);
      }

      if (commandes.ligne_workflow_builder) {
        renderedLines.push(commandes.ligne_workflow_builder);
      }

      return {
        stepId,
        title: tpl.titre,
        commandText: renderedLines.join('\n'),
        rationale: tpl.rationale,
        processus,
      };
    })
    .filter((item): item is GeneratedCommand => item !== null);

  return {
    processus,
    source,
    isDemo,
    steps,
  };
}

export function findNextQuestionIndex(
  startIndex: number,
  questions: ScenarioQuestion[],
  memory: MemoryStore,
  autoUseMemory: boolean,
  existingAnswers: AnswersMap = {}
): {
  nextIndex: number;
  prefilled: AnswersMap;
} {
  const prefilled: AnswersMap = {};
  let idx = startIndex;

  while (idx < questions.length) {
    const q = questions[idx];
    const sessionAnswer = existingAnswers[q.id];
    if (sessionAnswer && (hasAnswerValue(sessionAnswer) || sessionAnswer.skipped)) {
      idx++;
      continue;
    }

    if (autoUseMemory && q.memoire_cle && memory[q.memoire_cle] && hasAnswerValue(memory[q.memoire_cle])) {
      prefilled[q.id] = {
        ...memory[q.memoire_cle],
        fromMemory: true,
      };
      idx++;
    } else {
      break;
    }
  }

  return { nextIndex: idx, prefilled };
}
