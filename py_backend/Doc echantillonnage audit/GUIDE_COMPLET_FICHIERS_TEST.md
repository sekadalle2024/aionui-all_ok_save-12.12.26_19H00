# 📊 Guide Complet - Fichiers Excel Test Échantillonnage Audit

**Date:** 10 Juillet 2026  
**Auteur:** Agent Kiro - Développeur Senior Python/React  
**Version:** 1.0.0

---

## 🎯 OBJECTIF

Créer des fichiers Excel de test de 40 lignes pour chaque méthode d'échantillonnage audit afin de valider le fonctionnement des endpoints backend.

---

## 📁 FICHIERS CRÉÉS

### 1. **Échantillonnage Aléatoire Simple** ✅ (Existant)
- **Fichier:** `test_echantillonnage_20_lignes.xlsx`
- **Script:** `creer_excel_test_echantillonnage.py`
- **Lignes:** 20
- **Méthode API:** `"random"`
- **Utilisation:**
  ```json
  {
    "method": "random",
    "sampleSize": 10
  }
  ```

### 2. **Échantillonnage Systématique** 🆕
- **Fichier:** `test_echantillonnage_systematique_40_lignes.xlsx`
- **Script:** `creer_excel_test_systematique.py`
- **Lignes:** 40
- **Méthode API:** `"systematic"`
- **Paramètre clé:** `interval` (sélection tous les N enregistrements)
- **Utilisation:**
  ```json
  {
    "method": "systematic",
    "interval": 5
  }
  ```
- **Caractéristiques:**
  - Dates séquentielles (tous les 2 jours)
  - Répartition équilibrée des catégories
  - Facture tous les 2 jours sur janvier 2024

### 3. **Échantillonnage Monétaire (MUS)** 🆕
- **Fichier:** `test_echantillonnage_monetaire_mus_40_lignes.xlsx`
- **Script:** `creer_excel_test_monetaire_mus.py`
- **Lignes:** 40
- **Méthode API:** `"monetary"` ou `"mus"`
- **Paramètre clé:** `monetaryColumn` (colonne des montants)
- **Utilisation:**
  ```json
  {
    "method": "monetary",
    "monetaryColumn": "Montant_HT",
    "sampleSize": 10,
    "populationValue": 300000000
  }
  ```
- **Caractéristiques:**
  - Montants très variés (78K à 19M FCFA)
  - 10 montants > 10M (très gros clients)
  - Grande concentration sur quelques transactions
  - Colonne `Poids_Monetaire` pour analyse
  - 2 feuilles: données brutes + triées par montant

### 4. **Échantillonnage Stratifié** 🆕
- **Fichier:** `test_echantillonnage_stratifie_40_lignes.xlsx`
- **Script:** `creer_excel_test_stratifie.py`
- **Lignes:** 40
- **Méthode API:** `"stratified"`
- **Paramètre clé:** `stratifyColumn` (colonne de stratification)
- **Utilisation:**
  ```json
  {
    "method": "stratified",
    "stratifyColumn": "Categorie",
    "sampleSize": 10
  }
  ```
- **Caractéristiques:**
  - **4 Strates:**
    - Commerce: 16 lignes (40%)
    - Services: 12 lignes (30%)
    - BTP: 8 lignes (20%)
    - Industrie: 4 lignes (10%)
  - Montants moyens différents par strate
  - Colonne `Sous_Categorie` pour analyse détaillée
  - 2 feuilles: données + statistiques par strate

### 5. **Échantillonnage Enregistrements Fixes** 🆕
- **Fichier:** `test_echantillonnage_enregistrements_fixes_40_lignes.xlsx`
- **Script:** `creer_excel_test_enregistrements_fixes.py`
- **Lignes:** 40
- **Méthode API:** `"fixed"`
- **Paramètre clé:** `fixedRecords` (liste des indices 0-based)
- **Utilisation:**
  ```json
  {
    "method": "fixed",
    "fixedRecords": [0, 5, 10, 15, 20, 25, 30, 35]
  }
  ```
- **Caractéristiques:**
  - **8 enregistrements à risque identifiés:**
    - Index 0: Transaction exceptionnelle (8.5M)
    - Index 5: Nouveau client stratégique (6.2M)
    - Index 10: Opération inhabituelle (95K - très bas)
    - Index 15: Risque de fraude (7.8M)
    - Index 20: Montant anormal (12M)
    - Index 25: Partie liée (4.5M)
    - Index 30: Contrôle interne faible (3.2M)
    - Index 35: Audit précédent problème (5.6M)
  - Colonnes spéciales:
    - `Index`: Index explicite 0-based
    - `A_Auditer`: OUI/NON
    - `Niveau_Risque`: ELEVE/NORMAL
    - `Commentaire_Risque`: Description du risque
  - 2 feuilles: toutes les données + enregistrements à auditer uniquement

### 6. **Calculer Taille Échantillon** 🆕
- **Fichier:** `test_calculer_taille_echantillon_populations.xlsx`
- **Script:** `creer_excel_test_calculer_taille.py`
- **Endpoint API:** `/echantillonnage/calculate-size`
- **Utilisation:**
  ```json
  {
    "populationSize": 1000,
    "confidenceLevel": 0.95,
    "tolerableError": 0.05,
    "expectedError": 0.01
  }
  ```
- **Caractéristiques:**
  - **4 Scénarios de populations:**
    - Petite: 50 transactions (PME)
    - Moyenne: 200 transactions (Entreprise moyenne)
    - Grande: 1000 transactions (Grande entreprise)
    - Très grande: 5000 transactions (Multinationale)
  - **6 Feuilles Excel:**
    1. Synthese - Comparatif des 4 scénarios
    2. Petite_Population
    3. Moyenne_Population
    4. Grande_Population
    5. Tres_Grande_Population
    6. Formules_ISA - Documentation des formules
  - **Formule ISA utilisée:**
    ```
    n = (Z² × p × (1-p)) / E²
    n_ajusté = n / (1 + (n-1)/N)
    ```

---

## 🚀 UTILISATION

### Étape 1: Générer tous les fichiers

```powershell
# Exécuter le script PowerShell
.\generer-tous-fichiers-test.ps1
```

### Étape 2: Vérifier les fichiers créés

Les 6 fichiers Excel seront créés dans le dossier actuel.

### Étape 3: Tester avec les endpoints

#### Test Aléatoire Simple
```bash
curl -X POST http://localhost:5000/echantillonnage/sample \
  -H "Content-Type: application/json" \
  -d '{
    "tables": [{
      "tableId": "factures",
      "headers": ["Numero_Facture", "Client", "Montant_HT"],
      "rows": [... données Excel ...]
    }],
    "targetTableId": "factures",
    "method": "random",
    "sampleSize": 10
  }'
```

#### Test Systématique
```bash
curl -X POST http://localhost:5000/echantillonnage/sample \
  -H "Content-Type: application/json" \
  -d '{
    "method": "systematic",
    "interval": 5
  }'
```

#### Test MUS
```bash
curl -X POST http://localhost:5000/echantillonnage/sample \
  -H "Content-Type: application/json" \
  -d '{
    "method": "monetary",
    "monetaryColumn": "Montant_HT",
    "sampleSize": 10
  }'
```

#### Test Stratifié
```bash
curl -X POST http://localhost:5000/echantillonnage/sample \
  -H "Content-Type: application/json" \
  -d '{
    "method": "stratified",
    "stratifyColumn": "Categorie",
    "sampleSize": 10
  }'
```

#### Test Enregistrements Fixes
```bash
curl -X POST http://localhost:5000/echantillonnage/sample \
  -H "Content-Type: application/json" \
  -d '{
    "method": "fixed",
    "fixedRecords": [0, 5, 10, 15, 20, 25, 30, 35]
  }'
```

#### Test Calculer Taille
```bash
curl -X POST http://localhost:5000/echantillonnage/calculate-size \
  -H "Content-Type: application/json" \
  -d '{
    "populationSize": 1000,
    "confidenceLevel": 0.95,
    "tolerableError": 0.05,
    "expectedError": 0.01
  }'
```

---

## 📊 TABLEAU RÉCAPITULATIF

| Méthode | Fichier | Lignes | Paramètres Clés | Cas d'usage |
|---------|---------|--------|-----------------|-------------|
| **Aléatoire Simple** | test_echantillonnage_20_lignes.xlsx | 20 | `sampleSize` | Test général, population homogène |
| **Systématique** | test_echantillonnage_systematique_40_lignes.xlsx | 40 | `interval` | Sélection régulière, risque distribué |
| **MUS** | test_echantillonnage_monetaire_mus_40_lignes.xlsx | 40 | `monetaryColumn`, `populationValue` | Audit financier, montants élevés |
| **Stratifié** | test_echantillonnage_stratifie_40_lignes.xlsx | 40 | `stratifyColumn` | Population hétérogène, sous-groupes |
| **Fixes** | test_echantillonnage_enregistrements_fixes_40_lignes.xlsx | 40 | `fixedRecords` | Risques identifiés, audit ciblé |
| **Calculer Taille** | test_calculer_taille_echantillon_populations.xlsx | 4 scénarios | `populationSize`, `confidenceLevel` | Déterminer taille optimale |

---

## 🎯 POINTS CLÉS PAR MÉTHODE

### Systématique
- ✅ Factures espacées tous les 2 jours
- ✅ 40 lignes pour tester différents intervalles (5, 8, 10)
- ✅ Répartition géographique équilibrée

### MUS (Monétaire)
- ✅ 10 transactions > 10M FCFA (25% du nombre)
- ✅ Représentent ~60% du montant total
- ✅ Concentration élevée testant la sélection probabiliste
- ✅ Feuille triée pour visualiser la distribution

### Stratifié
- ✅ 4 strates avec proportions réalistes
- ✅ Commerce (40%) < Services (30%) < BTP (20%) < Industrie (10%)
- ✅ Montants moyens croissants par strate
- ✅ Feuille statistiques dédiée

### Enregistrements Fixes
- ✅ 8 cas de risque audit réalistes
- ✅ Index explicite (colonne `Index`)
- ✅ Flags `A_Auditer` et `Niveau_Risque`
- ✅ Commentaires détaillés sur chaque risque
- ✅ Couverture ~50% des montants avec 20% des lignes

### Calculer Taille
- ✅ 4 scénarios population (50 à 5000)
- ✅ Formules ISA documentées
- ✅ Comparaison 90%, 95%, 99% confiance
- ✅ Observation: taux échantillonnage décroît avec taille

---

## 📝 STRUCTURE DES FICHIERS EXCEL

### Structure Standard (toutes méthodes sauf Calculer Taille)
```
- Numero_Facture: Identifiant unique
- Date: Format DD/MM/YYYY
- Client: Nom entreprise
- Categorie: Commerce/Services/BTP/Industrie
- Montant_HT: Montant hors taxes
- TVA: 18% du montant HT
- Montant_TTC: HT + TVA
- Statut: Payée/En cours/Impayée
- Region: Dakar/Abidjan/Lomé/Cotonou/Ouagadougou
```

### Colonnes Spécifiques

**MUS:**
- `Poids_Monetaire`: Pourcentage du total

**Stratifié:**
- `Sous_Categorie`: Détail/Gros, Conseil/Technique, etc.

**Enregistrements Fixes:**
- `Index`: Index 0-based explicite
- `A_Auditer`: OUI/NON
- `Niveau_Risque`: ELEVE/NORMAL
- `Commentaire_Risque`: Description détaillée

---

## ✅ CHECKLIST VALIDATION

- [x] Script Python pour chaque méthode
- [x] Fichier Excel 40 lignes minimum
- [x] Données réalistes d'audit SYSCOHADA
- [x] Paramètres conformes à l'endpoint documentation
- [x] Script PowerShell génération automatique
- [x] Documentation complète
- [ ] Tests avec endpoints backend (à faire)

---

## 📞 SUPPORT

Pour toute question ou problème:
1. Vérifier la documentation des endpoints
2. Consulter README.md du backend
3. Tester avec curl ou Postman

---

**Date de création:** 10 Juillet 2026  
**Dernière mise à jour:** 10 Juillet 2026
