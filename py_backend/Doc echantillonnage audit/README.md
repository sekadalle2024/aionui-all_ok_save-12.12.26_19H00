# Documentation - Échantillonnage Audit

Ce dossier contient toute la documentation et les outils de test pour les fonctionnalités d'échantillonnage audit de Claraverse.

## 📂 Contenu du dossier

### 📄 Documentation principale
- **DOCUMENTATION_ECHANTILLONNAGE_AUDIT_COMPLETE.md** - Documentation exhaustive des endpoints d'échantillonnage avec payloads complets et exemples JavaScript

### 🧪 Fichiers de test
- **test_echantillonnage_20_lignes.xlsx** - Fichier Excel de test avec 20 lignes de données réalistes (factures en FCFA)
- **creer_excel_test_echantillonnage.py** - Script Python pour générer le fichier Excel de test
- **test-echantillonnage-aleatoire.ps1** - Script PowerShell pour tester l'API d'échantillonnage directement
- **GUIDE_TEST_ECHANTILLONNAGE_ALEATOIRE.md** - Guide de test avec 5 scénarios de validation

### 📋 Fichiers récapitulatifs
- **00_FICHIER_EXCEL_TEST_CREE_08_JUILLET_2026.txt** - Récapitulatif de la création du fichier Excel de test

## 🎯 Méthodes d'échantillonnage disponibles

1. **Aléatoire simple** (`random`) - Sélection aléatoire d'éléments
2. **Systématique** (`systematic`) - Sélection à intervalles réguliers
3. **Monétaire (MUS)** (`monetary`) - Échantillonnage proportionnel aux montants
4. **Stratifié** (`stratified`) - Par strates (catégories)
5. **Enregistrements fixes** (`fixed`) - Sélection manuelle d'enregistrements spécifiques
6. **Avec remise** (`with_replacement`) - Sélection avec possibilité de répétition
7. **Calculer taille échantillon** - Détermination de la taille optimale

## 🔗 Endpoints

- **POST** `http://localhost:5000/echantillonnage/sample` - Effectuer un échantillonnage
- **POST** `http://localhost:5000/echantillonnage/calculate-size` - Calculer la taille d'échantillon

## 🚀 Utilisation rapide

### Test rapide avec PowerShell
```powershell
cd "py_backend/Doc echantillonnage audit"
./test-echantillonnage-aleatoire.ps1
```

### Génération d'un nouveau fichier Excel de test
```powershell
python creer_excel_test_echantillonnage.py
```

## 📊 Statistiques du fichier de test

- **Nombre de lignes** : 20 factures
- **Total HT** : 22,265,000 FCFA
- **Moyenne** : 1,113,250 FCFA
- **Catégories** : 10 types de dépenses
- **Régions** : 5 zones géographiques
- **Taux TVA** : 18%

## 📖 Pour en savoir plus

Consultez la **DOCUMENTATION_ECHANTILLONNAGE_AUDIT_COMPLETE.md** pour :
- Les payloads exhaustifs de chaque méthode
- Les exemples de code JavaScript
- Les codes d'erreur
- Les valeurs par défaut
- La correspondance avec `menu.js`

---

**Date de création** : 8 juillet 2026  
**Backend** : `py_backend/echantillonnage.py`  
**Frontend** : `public/menu.js`
