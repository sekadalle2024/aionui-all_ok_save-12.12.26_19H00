# 📊 Documentation Complète - Échantillonnage Audit

**Serveur Backend:** `http://localhost:5000`  
**Préfixe API:** `/echantillonnage`

---

## 🎯 ENDPOINTS DISPONIBLES

### 1. **Échantillonnage Principal** - POST `/echantillonnage/sample`

**URL Complète:** `http://localhost:5000/echantillonnage/sample`

#### 📋 Payload Exhaustif (Tous champs)

```json
{
  "tables": [
    {
      "tableId": "table_1",
      "headers": ["Compte", "Libellé", "Montant", "Catégorie", "Date"],
      "rows": [
        ["101", "Compte A", "1000", "A", "2024-01-15"],
        ["102", "Compte B", "2500", "B", "2024-01-20"]
      ]
    }
  ],
  "targetTableId": "table_1",
  "method": "random",
  "sampleSize": 10,
  "interval": 5,
  "confidenceLevel": 0.95,
  "tolerableError": 0.05,
  "expectedError": 0.01,
  "populationValue": 100000,
  "monetaryColumn": "Montant",
  "stratifyColumn": "Catégorie",
  "fixedRecords": [0, 5, 10, 15]
}
```

#### 📝 Description des Champs

| Champ | Type | Requis | Description |
|-------|------|--------|-------------|
| `tables` | Array<TableJsonData> | ✅ **OUI** | Tableaux de données à traiter |
| `tables[].tableId` | string | ✅ **OUI** | Identifiant unique du tableau |
| `tables[].headers` | Array<string> | ✅ **OUI** | En-têtes de colonnes |
| `tables[].rows` | Array<Array<string>> | ✅ **OUI** | Données (lignes × colonnes) |
| `targetTableId` | string | ✅ **OUI** | ID de la table à échantillonner |
| `method` | string | ✅ **OUI** | Méthode d'échantillonnage (voir ci-dessous) |
| `sampleSize` | integer | ❌ Non | Taille d'échantillon (calculée auto si null) |
| `interval` | integer | ❌ Non | Intervalle pour méthode "systematic" |
| `confidenceLevel` | float | ❌ Non | Niveau de confiance (défaut: 0.95) |
| `tolerableError` | float | ❌ Non | Erreur tolérable (défaut: 0.05) |
| `expectedError` | float | ❌ Non | Erreur attendue (défaut: 0.01) |
| `populationValue` | float | ❌ Non | Valeur totale population (pour MUS) |
| `monetaryColumn` | string | ❌ Non | Colonne montant (requis pour "monetary") |
| `stratifyColumn` | string | ❌ Non | Colonne stratification (requis pour "stratified") |
| `fixedRecords` | Array<integer> | ❌ Non | Indices enregistrements (requis pour "fixed") |

---

## 🎲 MÉTHODES D'ÉCHANTILLONNAGE

### **1. Aléatoire Simple** (`"random"`)

**Payload Minimal:**
```json
{
  "tables": [{
    "tableId": "table_1",
    "headers": ["Compte", "Montant"],
    "rows": [["101", "1000"], ["102", "2500"]]
  }],
  "targetTableId": "table_1",
  "method": "random",
  "sampleSize": 10
}
```

**Paramètres Utilisés:**
- `sampleSize` (optionnel - calculé automatiquement si absent)

---

### **2. Systématique** (`"systematic"`)

**Payload Minimal:**
```json
{
  "tables": [{
    "tableId": "table_1",
    "headers": ["Compte", "Montant"],
    "rows": [["101", "1000"], ["102", "2500"]]
  }],
  "targetTableId": "table_1",
  "method": "systematic",
  "interval": 5
}
```

**Paramètres Utilisés:**
- `interval` (optionnel) : Sélection tous les N enregistrements
- `sampleSize` (optionnel) : Si interval absent, calculé à partir de sampleSize

---

### **3. Monétaire (MUS)** (`"monetary"` ou `"mus"`)

**Payload Minimal:**
```json
{
  "tables": [{
    "tableId": "table_1",
    "headers": ["Compte", "Montant"],
    "rows": [["101", "1000"], ["102", "2500"]]
  }],
  "targetTableId": "table_1",
  "method": "monetary",
  "monetaryColumn": "Montant",
  "sampleSize": 10,
  "populationValue": 100000
}
```

**Paramètres Utilisés:**
- `monetaryColumn` (**REQUIS**) : Colonne avec les montants
- `sampleSize` (**REQUIS**)
- `populationValue` (optionnel) : Valeur totale calculée auto si absent

---

### **4. Stratifié** (`"stratified"`)

**Payload Minimal:**
```json
{
  "tables": [{
    "tableId": "table_1",
    "headers": ["Compte", "Montant", "Catégorie"],
    "rows": [["101", "1000", "A"], ["102", "2500", "B"]]
  }],
  "targetTableId": "table_1",
  "method": "stratified",
  "stratifyColumn": "Catégorie",
  "sampleSize": 10
}
```

**Paramètres Utilisés:**
- `stratifyColumn` (**REQUIS**) : Colonne de stratification
- `sampleSize` (**REQUIS**)

---

### **5. Enregistrements Fixes** (`"fixed"`)

**Payload Minimal:**
```json
{
  "tables": [{
    "tableId": "table_1",
    "headers": ["Compte", "Montant"],
    "rows": [["101", "1000"], ["102", "2500"]]
  }],
  "targetTableId": "table_1",
  "method": "fixed",
  "fixedRecords": [0, 5, 10, 15, 20]
}
```

**Paramètres Utilisés:**
- `fixedRecords` (**REQUIS**) : Array d'indices (0-based)

---

### **6. Avec Remise** (`"with_replacement"`)

**Payload Minimal:**
```json
{
  "tables": [{
    "tableId": "table_1",
    "headers": ["Compte", "Montant"],
    "rows": [["101", "1000"], ["102", "2500"]]
  }],
  "targetTableId": "table_1",
  "method": "with_replacement",
  "sampleSize": 10
}
```

**Paramètres Utilisés:**
- `sampleSize` (**REQUIS**)

---

## 📐 Calcul de Taille d'Échantillon - POST `/echantillonnage/calculate-size`

**URL Complète:** `http://localhost:5000/echantillonnage/calculate-size`

### Payload Exhaustif

```json
{
  "populationSize": 1000,
  "confidenceLevel": 0.95,
  "tolerableError": 0.05,
  "expectedError": 0.01
}
```

### Description des Champs

| Champ | Type | Requis | Défaut | Description |
|-------|------|--------|--------|-------------|
| `populationSize` | integer | ✅ **OUI** | - | Taille de la population |
| `confidenceLevel` | float | ❌ Non | 0.95 | Niveau de confiance (90%, 95%, 99%) |
| `tolerableError` | float | ❌ Non | 0.05 | Erreur tolérable (5%) |
| `expectedError` | float | ❌ Non | 0.01 | Erreur attendue (1%) |

### Réponse

```json
{
  "success": true,
  "sampleSize": 87,
  "populationSize": 1000,
  "confidenceLevel": 0.95,
  "tolerableError": 0.05,
  "expectedError": 0.01,
  "formula": "n = (Z² × p × (1-p)) / E² ajusté pour N=1000",
  "message": "✅ Taille d'échantillon recommandée: 87 pour une population de 1000"
}
```

---

## 🔍 Statut - GET `/echantillonnage/status`

**URL Complète:** `http://localhost:5000/echantillonnage/status`

**Méthode:** GET (aucun payload)

### Réponse

```json
{
  "status": "ready",
  "methods_available": [
    "random",
    "systematic",
    "monetary",
    "stratified",
    "fixed",
    "with_replacement"
  ],
  "message": "Agent d'échantillonnage prêt"
}
```

---

## 🧪 Test - POST `/echantillonnage/test`

**URL Complète:** `http://localhost:5000/echantillonnage/test`

**Méthode:** POST (aucun payload requis)

### Réponse

```json
{
  "success": true,
  "tests": {
    "random": {
      "size": 3,
      "indices": [1, 5, 8]
    },
    "systematic": {
      "size": 4,
      "indices": [0, 3, 6, 9]
    },
    "mus": {
      "size": 4,
      "indices": [3, 6, 8, 9]
    },
    "stratified": {
      "size": 5,
      "categories": {"A": 2, "B": 2, "C": 1}
    }
  },
  "message": "Tests réussis"
}
```

---

## 📊 RÉPONSE STANDARD (Échantillonnage)

```json
{
  "success": true,
  "originalTable": {
    "tableId": "table_1",
    "headers": ["Compte", "Libellé", "Montant"],
    "rows": [
      ["101", "Compte A", "1000"],
      ["102", "Compte B", "2500"]
    ],
    "sampleSize": 100,
    "method": "original",
    "statistics": null
  },
  "sampleTable": {
    "tableId": "table_1_sample",
    "headers": ["Compte", "Libellé", "Montant"],
    "rows": [
      ["101", "Compte A", "1000"],
      ["105", "Compte E", "3000"]
    ],
    "sampleSize": 10,
    "method": "random",
    "statistics": {
      "population_size": 100,
      "sample_size": 10,
      "sampling_rate": 10.0,
      "population_total": 45000.0,
      "sample_total": 4000.0,
      "population_mean": 450.0,
      "sample_mean": 400.0,
      "population_std": 250.5,
      "sample_std": 220.3,
      "estimated_total": 40000.0
    }
  },
  "message": "✅ Échantillonnage random: 10 enregistrements sélectionnés sur 100",
  "statistics": {
    "population_size": 100,
    "sample_size": 10,
    "sampling_rate": 10.0
  }
}
```

---

## 🔢 VALEURS PAR DÉFAUT

| Paramètre | Valeur par Défaut | Notes |
|-----------|-------------------|-------|
| `confidenceLevel` | 0.95 | 95% (peut être 0.90, 0.95, 0.99) |
| `tolerableError` | 0.05 | 5% |
| `expectedError` | 0.01 | 1% |
| `interval` | 10 | Pour méthode "systematic" |
| `sampleSize` | Auto-calculé | Formule ISA si non fourni |

---

## ⚠️ CODES D'ERREUR

| Code HTTP | Description |
|-----------|-------------|
| 200 | ✅ Succès |
| 400 | ❌ Paramètres invalides ou manquants |
| 404 | ❌ Table cible non trouvée |
| 500 | ❌ Erreur serveur interne |

---

## 💡 EXEMPLES D'UTILISATION (JavaScript)

### Exemple 1: Échantillonnage Aléatoire Simple

```javascript
const response = await fetch('http://localhost:5000/echantillonnage/sample', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    tables: [{
      tableId: 'balance_2024',
      headers: ['Compte', 'Libellé', 'Solde'],
      rows: [
        ['101', 'Caisse', '5000'],
        ['102', 'Banque', '25000']
      ]
    }],
    targetTableId: 'balance_2024',
    method: 'random',
    sampleSize: 50
  })
});

const result = await response.json();
console.log(result.sampleTable);
```

### Exemple 2: MUS (Monetary Unit Sampling)

```javascript
const response = await fetch('http://localhost:5000/echantillonnage/sample', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    tables: [{
      tableId: 'factures',
      headers: ['Numéro', 'Client', 'Montant'],
      rows: [
        ['F001', 'Client A', '1500'],
        ['F002', 'Client B', '8500']
      ]
    }],
    targetTableId: 'factures',
    method: 'monetary',
    monetaryColumn: 'Montant',
    sampleSize: 30,
    populationValue: 500000
  })
});

const result = await response.json();
console.log(`Échantillon de ${result.sampleTable.sampleSize} factures`);
```

### Exemple 3: Calculer Taille Optimale

```javascript
const response = await fetch('http://localhost:5000/echantillonnage/calculate-size', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    populationSize: 1500,
    confidenceLevel: 0.95,
    tolerableError: 0.05,
    expectedError: 0.01
  })
});

const result = await response.json();
console.log(`Taille recommandée: ${result.sampleSize}`);
```

---

## 📚 RÉFÉRENCE RAPIDE

### Correspondance Actions Menu.js → Endpoints

| Action Menu | Endpoint | Paramètre `method` |
|-------------|----------|-------------------|
| Aléatoire simple | `/sample` | `"random"` |
| Systématique | `/sample` | `"systematic"` |
| Monétaire (MUS) | `/sample` | `"monetary"` |
| Stratifié | `/sample` | `"stratified"` |
| Enregistrements fixes | `/sample` | `"fixed"` |
| Avec remise | `/sample` | `"with_replacement"` |
| Calculer taille échantillon | `/calculate-size` | N/A |

---

## ✅ RÉSUMÉ URLS COMPLÈTES

1. **Échantillonnage:** `http://localhost:5000/echantillonnage/sample` (POST)
2. **Calcul taille:** `http://localhost:5000/echantillonnage/calculate-size` (POST)
3. **Statut:** `http://localhost:5000/echantillonnage/status` (GET)
4. **Test:** `http://localhost:5000/echantillonnage/test` (POST)

---

---

## 🛠️ ARCHITECTURE D'INTÉGRATION GLOBALE (CASE 50)

L'échantillonnage audit a été intégré de manière bidirectionnelle dans ClaraVerse pour permettre un déclenchement automatique sans action utilisateur manuelle à partir d'un message dans le chat.

### 🔄 Flux d'exécution du Case 50

Le schéma suivant montre comment les différents composants interagissent lors de la saisie d'un message comme `Data analyst Aléatoire simple [Nb lignes] = 10` :

1. **Routage et SENTINEL** (`claraApiService.ts`) :
   Le message est détecté par le switch router qui associe la route `data_analyst_aleatoire_simple` à la SENTINEL `SENTINEL_DATA_ANALYST`. L'application renvoie localement une table Markdown factice :
   `| Data analyst |`
   `| 🎲 Aléatoire simple · 10 lignes · 📂 Sélectionnez votre fichier Excel... |`

2. **Détection DOM** (`EchantillonnageAutoTrigger.js`) :
   Un `MutationObserver` détecte la présence de la table `Data analyst` nouvellement ajoutée au DOM du chat.

3. **Extraction & Dialogue** :
   Le script extrait les paramètres (méthode `random`, taille de l'échantillon `10`, etc.) de la table, puis instancie un sélecteur de fichier (`input[type=file]`) et l'ouvre automatiquement.

4. **Parsing Front-End (SheetJS)** :
   Une fois le fichier sélectionné par l'utilisateur, le script charge de manière asynchrone la bibliothèque **SheetJS (xlsx)** depuis un CDN (si elle n'est pas déjà présente dans le scope global) et parse le fichier Excel ou CSV directement côté client pour générer une structure JSON de données :
   ```json
   {
     "tableId": "table_...",
     "headers": ["Compte", "Montant", ...],
     "rows": [["101", "1000", ...], ...]
   }
   ```

5. **Exécution du calcul (Backend FastAPI)** :
   Les données extraites de l'Excel sont envoyées via `POST /echantillonnage/sample` au backend Python FastAPI. Le backend exécute les calculs d'échantillonnage statistique (ISA) via `pandas` et `numpy` puis retourne un résultat structuré avec la table originale, la table échantillonnée et les statistiques.

6. **Affichage des résultats** :
   Le script injecte des éléments de présentation riches dans le DOM à la place de la table déclencheuse (Indicateurs clés, Population complète, Échantillon sélectionné).

### 📂 Structure des fichiers du système d'échantillonnage

- **Backend Python (`py_backend/`)** :
  - `main.py` : Point d'entrée de l'application FastAPI, monte le routeur d'échantillonnage.
  - `echantillonnage.py` : Logique des algorithmes statistiques d'échantillonnage (Aléatoire, Systématique, MUS, Stratifié, etc.) et exposition des endpoints.
  
- **Frontend / Scripts Statiques (`public/` & `src/`)** :
  - `src/services/claraApiService.ts` : Route le message utilisateur vers le switch case 50.
  - `public/EchantillonnageAutoTrigger.js` : Gestionnaire DOM d'upload, parseur Excel client et appel API.
  - `index.html` : Chargeur global de scripts.

---

## 🚀 GUIDE DÉVELOPPEUR : AJOUTER UNE NOUVELLE MÉTHODE

Pour ajouter une nouvelle méthode d'échantillonnage (par exemple, échantillonnage par attributs ou double échantillonnage) :

### Étape 1 : Implémenter l'algorithme dans `echantillonnage.py`
1. Ajoutez votre fonction d'échantillonnage dans `py_backend/echantillonnage.py`. Elle doit accepter un `pandas.DataFrame` et renvoyer un `pandas.DataFrame`.
   ```python
   def attribute_sample(df: pd.DataFrame, sample_size: int, **kwargs) -> pd.DataFrame:
       # Votre logique ici...
       return sampled_df
   ```
2. Ajoutez la méthode dans la liste d'énumération du endpoint `perform_sampling` (ligne ~335).
3. Mettez à jour le modèle `EchantillonnageRequest` avec de nouveaux paramètres si nécessaire.

### Étape 2 : Mettre à jour l'Auto-Trigger client `EchantillonnageAutoTrigger.js`
1. Modifiez la fonction `parseTableParams` pour qu'elle détecte le mot-clé de votre méthode depuis la cellule.
2. Assurez-vous que le payload construit à la fonction `sendBackend` intègre vos nouveaux paramètres spécifiques.

---

**Date de mise à jour :** 8 Juillet 2026  
**Version de l'intégration :** 1.1.0  
**Auteur :** Architecte Principal ClaraVerse & Agent de Code senior

