# Mémo Technique : Correction des Méthodes d'Échantillonnage (MUS et Stratifié)

**Date :** 14 Juillet 2026
**Sujet :** Document de suivi de la résolution de l'erreur `KeyError: 'Montant'` sur les méthodes Monétaire (MUS) et Stratifié.

---

## 1. Description du Bug Rencontré

Lors des tests des méthodes d'échantillonnage **Monétaire (MUS)** et **Stratifié** via l'interface ClaraVerse, une erreur bloquante se produisait du côté du serveur Python.
L'application affichait le message : `Erreur: 'Montant'` dans le composant accordéon du menu.

### Impact :
- Échantillonnage Aléatoire simple : ✅ Fonctionnel
- Échantillonnage Systématique : ✅ Fonctionnel
- Échantillonnage Enregistrements fixes : ✅ Fonctionnel
- Calculer taille échantillon : ✅ Fonctionnel
- **Échantillonnage Monétaire (MUS) : ❌ Échec**
- **Échantillonnage Stratifié : ❌ Échec**

## 2. Analyse (Root Cause)

Le problème provenait d'une désynchronisation entre le formatage du prompt généré par l'interface utilisateur (`[Colonne cible] = Montant`) et les noms réels des colonnes présentes dans les fichiers Excel de test (ex: `Montant_HT` ou `Montant_TTC`).

1. **Routage et Front-End (`claraApiService.ts` et `EchantillonnageAutoTrigger.js`) :**
   - Le prompt utilisateur incluait systématiquement la variable `[Colonne cible] = Montant`.
   - Le front-end JavaScript capturait le mot `"Montant"` et l'envoyait au backend en tant que paramètre strict (`monetaryColumn: "Montant"` pour MUS, ou `stratifyColumn: "Montant"` pour Stratifié).

2. **Backend (`echantillonnage.py`) :**
   - L'algorithme Python tentait de chercher la colonne exacte nommée `"Montant"`.
   - Les fichiers de test (`test_echantillonnage_monetaire_mus_40_lignes.xlsx` et `test_echantillonnage_stratifie_40_lignes.xlsx`) contenaient les colonnes `Montant_HT`, `Montant_TTC`, `Categorie`, etc., mais *aucune* colonne nommée strictement `"Montant"`.
   - **Conséquence :** Le code `df['Montant']` déclenchait un `KeyError: 'Montant'` non intercepté, remonté au client sous forme d'erreur `400 Bad Request`.
   - **Cas aggravant (Stratifié) :** Envoyer `"Montant"` comme colonne de stratification était conceptuellement incorrect car la méthode stratifiée requiert une variable catégorique (comme `Categorie` ou `Region`), pas une variable continue.

## 3. Corrections Apportées (14 Juillet 2026)

L'intelligence du backend a été améliorée pour être résiliente et tolérante aux erreurs du LLM (prompts génériques).

### A. Implémentation du Fuzzy Matching dans `echantillonnage.py`
Le script backend gère désormais la **détection souple (Fuzzy Matching)** et l'**auto-correction** :
- **Pour MUS :** Si le client envoie une colonne `"Montant"` mais qu'elle est absente, le script cherche automatiquement toute colonne la contenant (ex: trouve `"Montant_HT"`).
- **Pour Stratifié (Protection contre les faux positifs) :** Si le client envoie une variable de montant comme colonne de stratification par erreur (détection de mots-clés : montant, solde, valeur), le backend l'ignore et déclenche l'auto-détection pour trouver une véritable colonne catégorique (ex: `"Categorie"`, `"Region"`, `"Statut"`). 
- **Amélioration du Fallback :** S'il n'y a pas de colonne avec des mots-clés évidents de catégorie, il cherche une colonne de type `object` (texte) contenant entre 2 et 20 valeurs uniques.

### B. Simplification du déclenchement dans `claraApiService.ts` (Modification 1)
La condition de routage dans `claraApiService.ts` pour activer le script `Case 50` a été allégée :
- **Avant :** L'algorithme vérifiait si le prompt contenait `"Data analyst"` **ET** le nom de la méthode (ex: `"Aléatoire simple"`).
- **Maintenant :** Seul le mot clé `"Data analyst"` est nécessaire, la détection de la méthode est gérée plus loin par l'extracteur du marqueur (Sentinel) de façon centralisée.

## 4. Résultat

Les méthodes **Monétaire (MUS)** et **Stratifié** sont désormais pleinement opérationnelles et le pipeline `Front-End (Menu.js) ➔ Déclencheur Vanilla ➔ Backend (FastAPI)` fonctionne de bout en bout pour **100% des méthodes d'échantillonnage de ClaraVerse.**
