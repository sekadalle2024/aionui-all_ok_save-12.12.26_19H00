"""
Script pour créer un fichier Excel de test pour l'échantillonnage aléatoire simple
20 lignes de données réalistes d'audit
"""

import pandas as pd
from datetime import datetime, timedelta
import random

# Définir les données de test
data = {
    'Numero_Facture': [f'FAC-2024-{str(i+1).zfill(4)}' for i in range(20)],
    'Date': [],
    'Client': [
        'SARL TECH INNOVATION', 'STE COMMERCE GENERAL', 'ENTREPRISE BATIMENT PLUS',
        'CABINET CONSEIL AFRIQUE', 'SOCIETE IMPORT EXPORT', 'GROUPE TELECOM SA',
        'INDUSTRIE ALIMENTAIRE', 'AGENCE IMMOBILIERE OUEST', 'CENTRE FORMATION PRO',
        'BOUTIQUE MODE ELEGANCE', 'RESTAURANT LE GOURMET', 'HOTEL RESIDENCE PAIX',
        'PHARMACIE CENTRALE', 'GARAGE AUTO SERVICE', 'LIBRAIRIE PAPETERIE MODERNE',
        'CLINIQUE MEDICALE EST', 'BUREAU ETUDES TECHNIQUES', 'SUPERMARCHE DISCOUNT',
        'LABORATOIRE ANALYSES', 'ENTREPRISE TRANSPORT ROUTIER'
    ],
    'Categorie': [
        'Services', 'Commerce', 'BTP', 'Services', 'Commerce',
        'Telecom', 'Industrie', 'Immobilier', 'Formation', 'Commerce',
        'Restauration', 'Hotellerie', 'Sante', 'Services', 'Commerce',
        'Sante', 'Services', 'Commerce', 'Sante', 'Transport'
    ],
    'Montant_HT': [
        450000, 1250000, 3500000, 275000, 1800000,
        950000, 2200000, 1500000, 320000, 180000,
        420000, 1650000, 285000, 760000, 125000,
        890000, 1320000, 2100000, 540000, 1750000
    ],
    'TVA': [],
    'Montant_TTC': [],
    'Statut': [
        'Payée', 'Payée', 'En cours', 'Payée', 'Payée',
        'En cours', 'Payée', 'Payée', 'Impayée', 'Payée',
        'Payée', 'En cours', 'Payée', 'Payée', 'Impayée',
        'Payée', 'En cours', 'Payée', 'Payée', 'En cours'
    ],
    'Region': [
        'Dakar', 'Abidjan', 'Lomé', 'Dakar', 'Cotonou',
        'Dakar', 'Abidjan', 'Ouagadougou', 'Lomé', 'Dakar',
        'Dakar', 'Abidjan', 'Cotonou', 'Dakar', 'Lomé',
        'Dakar', 'Ouagadougou', 'Abidjan', 'Dakar', 'Cotonou'
    ]
}

# Générer les dates (du 1er janvier au 20 janvier 2024)
date_debut = datetime(2024, 1, 1)
for i in range(20):
    jours_aleatoires = random.randint(0, 30)
    date = date_debut + timedelta(days=jours_aleatoires)
    data['Date'].append(date.strftime('%d/%m/%Y'))

# Calculer TVA (18%) et Montant TTC
data['TVA'] = [int(ht * 0.18) for ht in data['Montant_HT']]
data['Montant_TTC'] = [ht + tva for ht, tva in zip(data['Montant_HT'], data['TVA'])]

# Créer le DataFrame
df = pd.DataFrame(data)

# Sauvegarder en Excel
nom_fichier = 'test_echantillonnage_20_lignes.xlsx'
df.to_excel(nom_fichier, index=False, sheet_name='Factures')

print(f"✅ Fichier Excel créé avec succès: {nom_fichier}")
print(f"📊 Nombre de lignes: {len(df)}")
print(f"\n📋 Aperçu des données:")
print(df.to_string())
print(f"\n💰 Statistiques:")
print(f"   - Total HT: {df['Montant_HT'].sum():,} FCFA")
print(f"   - Total TVA: {df['TVA'].sum():,} FCFA")
print(f"   - Total TTC: {df['Montant_TTC'].sum():,} FCFA")
print(f"   - Montant moyen HT: {df['Montant_HT'].mean():,.0f} FCFA")
print(f"\n📊 Répartition par catégorie:")
print(df['Categorie'].value_counts())
print(f"\n📊 Répartition par région:")
print(df['Region'].value_counts())
print(f"\n📊 Répartition par statut:")
print(df['Statut'].value_counts())
