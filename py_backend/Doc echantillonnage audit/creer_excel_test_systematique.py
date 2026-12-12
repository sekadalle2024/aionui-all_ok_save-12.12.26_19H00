"""
Script pour créer un fichier Excel de test pour l'échantillonnage SYSTÉMATIQUE
40 lignes de données réalistes d'audit - Sélection à intervalles réguliers
"""

import pandas as pd
from datetime import datetime, timedelta
import random

# Définir les données de test (40 lignes)
clients = [
    'SARL TECH INNOVATION', 'STE COMMERCE GENERAL', 'ENTREPRISE BATIMENT PLUS',
    'CABINET CONSEIL AFRIQUE', 'SOCIETE IMPORT EXPORT', 'GROUPE TELECOM SA',
    'INDUSTRIE ALIMENTAIRE', 'AGENCE IMMOBILIERE OUEST', 'CENTRE FORMATION PRO',
    'BOUTIQUE MODE ELEGANCE', 'RESTAURANT LE GOURMET', 'HOTEL RESIDENCE PAIX',
    'PHARMACIE CENTRALE', 'GARAGE AUTO SERVICE', 'LIBRAIRIE PAPETERIE MODERNE',
    'CLINIQUE MEDICALE EST', 'BUREAU ETUDES TECHNIQUES', 'SUPERMARCHE DISCOUNT',
    'LABORATOIRE ANALYSES', 'ENTREPRISE TRANSPORT ROUTIER', 'SOCIETE SECURITE',
    'ECOLE PRIVEE MODERNE', 'BANQUE REGIONALE', 'ASSURANCE VIE SA',
    'COOPERATIVE AGRICOLE', 'USINE TEXTILE', 'DEPOT PHARMACEUTIQUE',
    'STATION SERVICE TOTAL', 'CABINET AVOCAT INTERNATIONAL', 'AGENCE VOYAGE SAFARI',
    'SOCIETE INFORMATIQUE', 'ENTREPRISE NETTOYAGE', 'BOULANGERIE PATISSERIE',
    'MENUISERIE BOIS NOBLE', 'ELECTRICITE GENERALE', 'PLOMBERIE SANITAIRE',
    'PEINTURE DECORATION', 'CARRELAGE MOSAIQUE', 'METALLERIE SERRURERIE',
    'IMPRIMERIE RAPIDE'
]

categories = [
    'Services', 'Commerce', 'BTP', 'Services', 'Commerce',
    'Telecom', 'Industrie', 'Immobilier', 'Formation', 'Commerce',
    'Restauration', 'Hotellerie', 'Sante', 'Services', 'Commerce',
    'Sante', 'Services', 'Commerce', 'Sante', 'Transport',
    'Services', 'Education', 'Finance', 'Assurance', 'Agriculture',
    'Industrie', 'Sante', 'Commerce', 'Services', 'Tourisme',
    'Services', 'Services', 'Commerce', 'BTP', 'BTP',
    'BTP', 'BTP', 'BTP', 'BTP', 'Services'
]

regions = [
    'Dakar', 'Abidjan', 'Lomé', 'Dakar', 'Cotonou',
    'Dakar', 'Abidjan', 'Ouagadougou', 'Lomé', 'Dakar',
    'Dakar', 'Abidjan', 'Cotonou', 'Dakar', 'Lomé',
    'Dakar', 'Ouagadougou', 'Abidjan', 'Dakar', 'Cotonou',
    'Dakar', 'Lomé', 'Abidjan', 'Dakar', 'Ouagadougou',
    'Cotonou', 'Dakar', 'Abidjan', 'Dakar', 'Lomé',
    'Dakar', 'Abidjan', 'Dakar', 'Lomé', 'Cotonou',
    'Dakar', 'Abidjan', 'Dakar', 'Lomé', 'Dakar'
]

statuts = ['Payée'] * 28 + ['En cours'] * 8 + ['Impayée'] * 4

# Générer des montants réalistes
random.seed(42)
montants_ht = [random.randint(100000, 4000000) for _ in range(40)]

data = {
    'Numero_Facture': [f'FAC-2024-{str(i+1).zfill(4)}' for i in range(40)],
    'Date': [],
    'Client': clients,
    'Categorie': categories,
    'Montant_HT': montants_ht,
    'TVA': [],
    'Montant_TTC': [],
    'Statut': statuts,
    'Region': regions
}

# Générer les dates (janvier 2024 - séquentielles)
date_debut = datetime(2024, 1, 1)
for i in range(40):
    date = date_debut + timedelta(days=i*2)  # Une facture tous les 2 jours
    data['Date'].append(date.strftime('%d/%m/%Y'))

# Calculer TVA (18%) et Montant TTC
data['TVA'] = [int(ht * 0.18) for ht in data['Montant_HT']]
data['Montant_TTC'] = [ht + tva for ht, tva in zip(data['Montant_HT'], data['TVA'])]

# Créer le DataFrame
df = pd.DataFrame(data)

# Sauvegarder en Excel
nom_fichier = 'test_echantillonnage_systematique_40_lignes.xlsx'
df.to_excel(nom_fichier, index=False, sheet_name='Factures')

print(f"✅ Fichier Excel créé avec succès: {nom_fichier}")
print(f"📊 Nombre de lignes: {len(df)}")
print(f"\n💡 MÉTHODE: Échantillonnage SYSTÉMATIQUE")
print(f"   - Intervalle recommandé: 5 (sélectionne 1 ligne toutes les 5 lignes)")
print(f"   - Échantillon attendu: ~8 enregistrements")
print(f"\n📋 Aperçu des 10 premières lignes:")
print(df.head(10).to_string())
print(f"\n💰 Statistiques:")
print(f"   - Total HT: {df['Montant_HT'].sum():,} FCFA")
print(f"   - Total TTC: {df['Montant_TTC'].sum():,} FCFA")
print(f"   - Montant moyen HT: {df['Montant_HT'].mean():,.0f} FCFA")
print(f"   - Montant médian HT: {df['Montant_HT'].median():,.0f} FCFA")
print(f"\n📊 Répartition par catégorie:")
print(df['Categorie'].value_counts())
print(f"\n📊 Répartition par statut:")
print(df['Statut'].value_counts())
