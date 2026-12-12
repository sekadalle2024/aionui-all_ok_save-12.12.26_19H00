# MÉMO ARCHITECTURE : Accordéon & Analyse de Données

Ce document est destiné à tout agent de code devant maintenir, déboguer ou étendre le module d'Échantillonnage Audit et d'Analyse de Données dans ClaraVerse.

## 1. Vue d'ensemble de l'architecture "Accordéon"

Le rendu des résultats (échantillonnage et analyse) a été refondu pour abandonner l'injection de code HTML brut (tables simples) au profit d'une **architecture basée sur un composant React riche (Accordéon à 4 panneaux)** et d'un **préfixe magique (`__ECHANTILLONNAGE_AUDIT__`)**.

### Fichiers clés de l'architecture
1. **Frontend / Composant React** : `src/components/Clara_Components/EchantillonnageAccordionRenderer.tsx`
2. **Frontend / Master Renderer** : `src/components/Clara_Components/MessageContentRenderer.tsx`
3. **Frontend / Injection DOM (Legacy bridge)** : `public/EchantillonnageAutoTrigger.js`
4. **Point d'entrée global React** : `src/main.tsx`
5. **Backend Python** : `py_backend/echantillonnage.py`

---

## 2. Le Flux de données (Data Flow)

Lorsqu'une analyse de données ou un échantillonnage est déclenché par l'utilisateur via le clic droit :

1. L'utilisateur sélectionne un fichier (Excel, CSV).
2. `EchantillonnageAutoTrigger.js` parse le fichier via SheetJS et envoie un `POST /analyze` ou `/sample` au backend Python.
3. Le **Backend Python** renvoie les résultats ainsi qu'un payload spécialement formaté : `accordionPayload` contenant le préfixe magique.
4. Dans `EchantillonnageAutoTrigger.js`, la méthode `replaceWithResults()` :
   - Construit le JSON final structuré (si le backend ne l'a pas fait).
   - Injecte un **placeholder HTML minimal immédiat** dans le DOM (pour éviter l'effet de clignotement).
   - Déclenche l'événement global `claraverse:echantillonnage:render`
   - Appelle directement la fonction globale `window.__CLARAVERSE_MOUNT_ECHANTILLONNAGE__` pour monter dynamiquement l'arbre React sur le nœud du placeholder.
5. **Composant final** : `EchantillonnageAccordionRenderer.tsx` prend le relais, effaçant le placeholder pour afficher la vue complète paginée et interactive.

---

## 3. Structure de Données (Contrat d'interface)

L'objet JSON consommé par `EchantillonnageAccordionRenderer.tsx` doit correspondre strictement à cette interface TypeScript :

```typescript
export interface EchantillonnageAccordionData {
  type: 'sampling' | 'analysis';
  methodLabel: string;   // ex: "Aléatoire simple", "Détection doublons"
  methodKey: string;     // ex: "random", "duplicates"
  filename?: string;
  statistics?: {
    population_size?: number;
    sample_size?: number;
    sampling_rate?: number;
    [key: string]: any;
  };
  description?: Record<string, string | number>;
  sourceTable?: { headers: string[]; rows: string[][] };
  resultTable?: { headers: string[]; rows: string[][] };
  analysisDetails?: Record<string, any>; // Pour les statistiques avancées d'analyse
}
```

---

## 4. Ajout d'une Nouvelle Méthode (Tutoriel pour un agent)

Si tu dois ajouter une nouvelle méthode d'analyse (ex: *Loi de Benford* ou *Transactions Week-end*) :

### A. Dans le Backend (`echantillonnage.py`)
1. Ajoute la fonction d'analyse métier (ex: `def benford_analysis(df, column): ...`).
2. Appelle cette fonction dans l'endpoint `POST /analyze` si `request.method == "benford"`.
3. Assure-toi que la réponse contient bien `accordionPayload` formaté avec `__ECHANTILLONNAGE_AUDIT__`.

### B. Dans le pont DOM (`EchantillonnageAutoTrigger.js`)
1. Dans `buildAccordionData()`, ajoute la traduction dans `METHOD_LABELS`.
2. Assure-toi que ta méthode (clé) figure dans le tableau des méthodes de type `analysis` (ex: `['duplicates','gaps','benford'].includes(method)`).
3. Met à jour `getMethodEmoji(method)` avec un emoji approprié.

### C. Dans React (`EchantillonnageAccordionRenderer.tsx`)
1. (Facultatif) Le composant gère déjà tout dynamiquement.
2. Note : Le thème visuel global est désormais **Rouge Bordeau** (`#800020`) pour tous les éléments afin de correspondre à la charte graphique demandée par l'utilisateur. Tu verras ce code en dur dans la méthode `getMeta()`. **Ne le change pas.**

---

## 5. Notes de Maintenance Importantes

* **Couleurs** : L'utilisateur a explicitement exigé que les entêtes de colonne, la bannière, et les blocs statistiques utilisent une palette bordeaux (Burgundy, `#800020` et ses dégradés). Cette couleur est poussée directement via `EchantillonnageAccordionRenderer.tsx` dans `getMeta()` et transmise aux propriétés `headerColor` du composant `DataTable`. Ne tente pas de remettre les couleurs bleues ou vertes dynamiques.
* **Intégration React native** : Actuellement, le montage React se fait par force brute (`createRoot` appelé depuis un script vanillaJS) car le HTML brut de base est généré par un LLM. À l'avenir, si les messages du LLM sont sauvés dans le backend, le flux idéal reposerait à 100% sur le parsing du `MessageContentRenderer.tsx` via le préfixe `__ECHANTILLONNAGE_AUDIT__`. L'architecture mise en place gère d'ores et déjà ce cas de figure.
* **Limitation Pagination** : Les tableaux (`DataTable`) chargent toutes les lignes en mémoire et affichent 50 lignes par page. Pour des fichiers d'audit colossaux (>50 Mo), cette approche frontend atteindra ses limites, et il faudra envisager une pagination backend.
