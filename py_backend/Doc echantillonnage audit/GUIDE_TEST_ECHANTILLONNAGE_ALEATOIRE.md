# 🎲 Guide de Test - Échantillonnage Aléatoire Simple

## 📁 Fichier de Test Créé

**Nom:** `test_echantillonnage_20_lignes.xlsx`

### Contenu du Fichier
- **20 lignes** de données de factures réalistes
- **9 colonnes** : Numero_Facture, Date, Client, Categorie, Montant_HT, TVA, Montant_TTC, Statut, Region

### Statistiques du Fichier
```
Total HT:       22,265,000 FCFA
Total TVA:       4,007,700 FCFA
Total TTC:      26,272,700 FCFA
Montant moyen:   1,113,250 FCFA
```

---

## 🧪 Test 1 : Échantillonnage Aléatoire Simple (10 factures)

### Étapes à Suivre dans ClaraVerse

1. **Ouvrir le fichier Excel**
   - Importer `test_echantillonnage_20_lignes.xlsx`
   - Vérifier que les 20 lignes s'affichent

2. **Sélectionner la table**
   - Cliquer sur la table des factures
   - Ouvrir le menu contextuel (clic droit)

3. **Lancer l'échantillonnage**
   - Menu : **Échantillonnage Audit** → **Aléatoire simple**
   - Taille d'échantillon : **10** (50% de la population)

### Résultat Attendu
- **10 factures** sélectionnées aléatoirement
- Statistiques affichées :
  - Taille population : 20
  - Taille échantillon : 10
  - Taux d'échantillonnage : 50%
  - Total échantillon vs Total population

---

## 🧪 Test 2 : Taille d'Échantillon Automatique

### Test avec Calcul ISA

1. **Utiliser l'action "Calculer taille échantillon"**
   - Taille population : **20**
   - Niveau de confiance : **95%** (0.95)
   - Erreur tolérable : **5%** (0.05)
   - Erreur attendue : **1%** (0.01)

2. **Taille Recommandée Attendue**
   - Environ **18-19 enregistrements** pour une petite population de 20

### Puis Échantillonnage avec Taille Calculée

1. **Lancer l'échantillonnage aléatoire**
   - Sans spécifier de taille (laisser vide)
   - Le système calcule automatiquement la taille optimale

---

## 🧪 Test 3 : Différents Échantillons

### Vérifier la Randomisation

1. **Premier échantillon**
   - Taille : 5 factures
   - Noter les numéros sélectionnés

2. **Deuxième échantillon**
   - Taille : 5 factures
   - Vérifier que les factures sont différentes (preuve de randomisation)

3. **Troisième échantillon**
   - Taille : 15 factures (75%)
   - Vérifier la représentativité

---

## 📊 Payload JSON pour Test API Direct

Si vous voulez tester directement l'endpoint backend :

```json
{
  "tables": [{
    "tableId": "factures_test",
    "headers": [
      "Numero_Facture", "Date", "Client", "Categorie", 
      "Montant_HT", "TVA", "Montant_TTC", "Statut", "Region"
    ],
    "rows": [
      ["FAC-2024-0001", "30/01/2024", "SARL TECH INNOVATION", "Services", "450000", "81000", "531000", "Payée", "Dakar"],
      ["FAC-2024-0002", "25/01/2024", "STE COMMERCE GENERAL", "Commerce", "1250000", "225000", "1475000", "Payée", "Abidjan"]
    ]
  }],
  "targetTableId": "factures_test",
  "method": "random",
  "sampleSize": 10
}
```

### Commande cURL

```bash
curl -X POST http://localhost:5000/echantillonnage/sample \
  -H "Content-Type: application/json" \
  -d @payload_test.json
```

---

## ✅ Points de Vérification

### Fonctionnalité
- [ ] Le fichier Excel s'importe correctement (20 lignes visibles)
- [ ] L'action "Aléatoire simple" est accessible dans le menu
- [ ] La sélection d'échantillon fonctionne
- [ ] Les statistiques s'affichent correctement

### Qualité de l'Échantillon
- [ ] Les factures sont bien sélectionnées aléatoirement
- [ ] Pas de doublons dans l'échantillon
- [ ] La taille demandée est respectée
- [ ] Les indices des lignes sont corrects

### Statistiques Calculées
- [ ] Taille population = 20
- [ ] Taille échantillon = valeur demandée
- [ ] Taux d'échantillonnage = (échantillon/population) × 100
- [ ] Total HT échantillon calculé
- [ ] Moyenne échantillon vs population

---

## 🎯 Scénarios Supplémentaires

### Test A : Petit Échantillon (20%)
```
Taille: 4 factures sur 20
Taux: 20%
```

### Test B : Échantillon Moyen (50%)
```
Taille: 10 factures sur 20
Taux: 50%
```

### Test C : Grand Échantillon (80%)
```
Taille: 16 factures sur 20
Taux: 80%
```

### Test D : Échantillon Total (100%)
```
Taille: 20 factures sur 20
Taux: 100% (contrôle exhaustif)
```

---

## 🔍 Tests Avancés (Bonus)

### Test avec Filtres
1. Filtrer les factures par **Statut = "Payée"** (13 lignes)
2. Échantillonner **6 factures** sur ces 13
3. Vérifier que toutes sont "Payée"

### Test avec Montants
1. Trier par **Montant_HT** décroissant
2. Vérifier que l'échantillon est représentatif (mix de petits et gros montants)

### Test par Région
1. Analyser la répartition par région dans l'échantillon
2. Comparer avec la répartition de la population
3. Vérifier la représentativité régionale

---

## 📝 Notes

- **Population petite** : 20 lignes pour faciliter la vérification manuelle
- **Données réalistes** : Factures Afrique francophone (FCFA, TVA 18%)
- **Diversité** : 10 catégories, 5 régions, 3 statuts
- **Montants variés** : De 125,000 à 3,500,000 FCFA

---

## 🚀 Prochaines Étapes

Après validation de l'échantillonnage aléatoire simple, tester :

1. **Échantillonnage systématique** (intervalle = 3)
2. **Échantillonnage monétaire (MUS)** sur colonne Montant_HT
3. **Échantillonnage stratifié** par Categorie ou Region

---

**Date:** 8 Juillet 2026  
**Fichier Test:** test_echantillonnage_20_lignes.xlsx  
**Méthode:** Aléatoire simple (random)
