# Workflows n8n RAG — Suite E-Audit (Option 1 · MCP Server + Pinecone)

Ce répertoire contient les deux workflows n8n prêts à être importés pour alimenter le tool MCP `query_eaudit_rag` utilisé par le Chatbot et l'agent Gemini Live API.

## 1. Cartographie Pinecone (Index `seka-3072`)

Les deux workflows ciblent l'index Pinecone **`seka-3072`** (dimension 3072, embeddings Google Gemini) réparti en **3 namespaces** :

| Database logique (`[Database]`) | Namespace Pinecone | Tool Agent n8n | Usages prioritaires |
|---|---|---|---|
| `Manuel de formation E-audit` | `manuel_formation` | `search_manuel_formation` | Extractions PDF page par page : parcours pas-à-pas, méthodologie appliquée, prise en main |
| `Logiciel E-audit` | `logiciel_eaudit` | `search_logiciel_eaudit` | Présentation des 6+ logiciels, arborescence Démarrer, syntaxe des `[Command]`, modes et variables |
| `FAQ` | `faq` | `search_faq` | Questions fréquentes, erreurs courantes, dépannage rapide, limites fonctionnelles |

## 2. Fichiers disponibles

- **`n8n/workflows/eaudit-rag-agent-api.json`** (*Workflow 1 : E-Audit RAG Agent API - 3 Bases Pinecone*)
  - Expose le webhook `POST /webhook/eaudit-rag-agent`.
  - Normalise les requêtes multi-bases (`Requete 1..N`), sélectionne dynamiquement l'un des 4 modèles Gemini via `Model Selector RAG`, interroge les 3 bases Pinecone et valide le format `[Data output]` (`Requete 1..N` + `Agent RAG`).
- **`n8n/workflows/eaudit-pinecone-ingestion.json`** (*Workflow 2 : E-Audit Pinecone Ingestion Pipeline - 3 Bases*)
  - Expose le webhook `POST /webhook/eaudit-pinecone-ingest`.
  - Découpe les documents (`chunkSize: 1200`, `chunkOverlap: 200`), génère les embeddings Gemini et indexe dans le namespace correspondant (`manuel_formation`, `logiciel_eaudit`, `faq`).

## 3. Procédure d'import et d'activation dans n8n

1. Ouvrez votre instance n8n (**Workflows > Import from File**) et importez :
   - `n8n/workflows/eaudit-rag-agent-api.json`
   - `n8n/workflows/eaudit-pinecone-ingestion.json`
2. Dans chaque workflow importé, associez vos identifiants (**Credentials**) :
   - **Google Gemini (PaLM) API** sur les nœuds `Google Gemini Chat Model 1..4` et `Embeddings Gemini *`.
   - **Pinecone API** sur les nœuds `DB1..DB3` et `Pinecone Insert *`, en vérifiant que l'index `seka-3072` est bien sélectionné.
3. **Vérification critique du `topK` dynamique (`$fromAI`)** :
   - Ouvrez chacun des 3 nœuds Vector Store (`DB1 - Manuel de formation E-audit`, `DB2 - Logiciel E-audit`, `DB3 - FAQ`) dans le Workflow 1.
   - Vérifiez que le champ **`topK`** (Limit) est bien configuré en **Expression** avec :
     ```text
     ={{ $fromAI('topK', 'Nombre de résultats demandé dans [Nombre de resultat de recherche] pour cette requête (entier entre 1 et 15, défaut 5)', 'number', 5) }}
     ```
   - Assurez-vous que chaque nœud est bien en mode `retrieve-as-tool` et pointe vers son `pineconeNamespace` exact (`manuel_formation`, `logiciel_eaudit`, `faq`).
4. **Activation du Webhook `/webhook/eaudit-rag-agent`** :
   - Activez le toggle **Active** en haut à droite du Workflow 1 (et du Workflow 2 si utilisé).
   - Copiez l'URL de production du webhook (ex. `https://votre-instance-n8n.com/webhook/eaudit-rag-agent`).

## 4. Configuration côté `aionui client` (`.env`)

Renseignez les variables suivantes dans l'environnement serveur (cf. `.env.example`) :

```env
N8N_RAG_WEBHOOK_URL=https://votre-instance-n8n.com/webhook/eaudit-rag-agent
N8N_INGEST_WEBHOOK_URL=https://votre-instance-n8n.com/webhook/eaudit-pinecone-ingest
N8N_RAG_TIMEOUT_MS=45000
# Optionnel si votre webhook n8n vérifie un en-tête d'authentification :
N8N_WEBHOOK_AUTH_HEADER=X-Webhook-Secret
N8N_WEBHOOK_AUTH_TOKEN=
```

> **Important :** Conservez `N8N_RAG_TIMEOUT_MS >= 45000` (45 secondes minimum) afin de laisser le temps à l'Agent RAG n8n d'exécuter plusieurs recherches Pinecone et de synthétiser `[Data output]`.
