"""
Script pour créer un fichier Excel de test pour l'échantillonnage MONÉTAIRE (MUS)
40 lignes avec des montants variés pour tester l'échantillonnage proportionnel aux montants
"""

import pandas as pd
from datetime import datetime, timedelta
import random

# Définir les données de test (40 lignes avec des montants très variés)
clients = [
    'GRANDE ENTREPRISE SA', 'PME COMMERCE 1', 'PETITE BOUTIQUE',
    'MULTINATIONALE AFRIQUE', 'TPE ARTISANAT', 'GROUPE INDUSTRIEL',
    'MICRO ENTREPRISE 1', 'SOCIETE MOYENNE', 'MEGA CORPORATION',
    'COMMERCE DETAIL', 'ENTREPRISE FAMILIALE', 'HOLDING INTERNATIONAL',
    'BOUTIQUE LOCALE', 'SOCIETE REGIONALE', 'GRAND COMPTE',
    'PETIT COMMERCE', 'ENTREPRISE NATIONALE', 'MICRO TPE',
    'GROUPE MULTISITE', 'COMMERCE PROXIMITE', 'SOCIETE COTEE',
    'ARTISAN INDEPENDANT', 'ENTREPRISE REGIONALE', 'TRES PETITE STE',
    'CONGLOMERAT SA', 'COMMERCE GROS', 'MICRO ACTIVITE',
    'SOCIETE EXPANSION', 'PETIT ARTISAN', 'LEADER MARCHE',
    'COMMERCE FAMILIAL', 'GROUPE EXPANSION', 'MICRO COMMERCE',
    'ENTREPRISE LEADER', 'PETITE ACTIVITE', 'GRAND GROUPE',
    'COMMERCE LOCAL', 'SOCIETE IMPORTANTE', 'MICRO ENTREPRISE 2',
    'MAJOR INDUSTRIE'
]

# Montants avec grande variabilité pour tester MUS
# Quelques très gros montants + beaucoup de petits montants
montants_ht = [
    15000000,  # Très gros
    250000,
    180000,
    12000000,  # Très gros
    120000,
    8500000,   # Gros
    95000,
    450000,
    18000000,  # Très gros
    210000,
    150000,
    10000000,  # Très gros
    175000,
    550000,
    14000000,  # Très gros
    130000,
    6500000,   # Gros
    98000,
    7200000,   # Gros
    160000,
    11000000,  # Très gros
    88000,
    3500000,   # Moyen-gros
    105000,
    16000000,  # Très gros
    4200000,   # Moyen-gros
    92000,
    2800000,   # Moyen
    78000,
    13000000,  # Très gros
    195000,
    5500000,   # Gros
    110000,
    9200000,   # Gros
    125000,
    17000000,  # Très gros
    145000,
    6800000,   # Gros
    85000,
    19000000   # Très gros
]

categories = ['Commerce' if m < 500000 else 'Industrie' if m > 5000000 else 'Services' for m in montants_ht]

regions = ['Dakar'] * 15 + ['Abidjan'] * 10 + ['Lomé'] * 8 + ['Cotonou'] * 7

statuts = ['Payée'] * 32 + ['En cours'] * 6 + ['Impayée'] * 2

data = {
    'Numero_Facture': [f'FAC-2024-{str(i+1).zfill(4)}' for i in range(40)],
    'Date': [],
    'Client': clients,
    'Categorie': categories,
    'Montant_HT': montants_ht,
    'TVA': [],
    'Montant_TTC': [],
    'Statut': statuts,
    'Region': regions,
    'Poids_Monetaire': []  # Sera calculé
}

# Générer les dates
date_debut = datetime(2024, 1, 1)
for i in range(40):
    date = date_debut + timedelta(days=i*2)
    data['Date'].append(date.strftime('%d/%m/%Y'))

# Calculer TVA (18%) et Montant TTC
data['TVA'] = [int(ht * 0.18) for ht in data['Montant_HT']]
data['Montant_TTC'] = [ht + tva for ht, tva in zip(data['Montant_HT'], data['TVA'])]

# Calculer le poids monétaire (pourcentage du total)
total_ht = sum(data['Montant_HT'])
data['Poids_Monetaire'] = [f"{(ht/total_ht)*100:.2f}%" for ht in data['Montant_HT']]

# Créer le DataFrame
df = pd.DataFrame(data)

# Trier par montant décroissant pour visualisation
df_sorted = df.sort_values('Montant_HT', ascending=False).reset_index(drop=True)

# Sauvegarder en Excel (version originale et version triée)
nom_fichier = 'test_echantillonnage_monetaire_mus_40_lignes.xlsx'
with pd.ExcelWriter(nom_fichier, engine='openpyxl') as writer:
    df.to_excel(writer, index=False, sheet_name='Factures')
    df_sorted.to_excel(writer, index=False, sheet_name='Factures_Triées')

print(f"✅ Fichier Excel créé avec succès: {nom_fichier}")
print(f"📊 Nombre de lignes: {len(df)}")
print(f"\n💡 MÉTHODE: Échantillonnage MONÉTAIRE (MUS)")
print(f"   - Les gros montants ont plus de chances d'être sélectionnés")
print(f"   - Population Value: {total_ht:,} FCFA")
print(f"   - Sample Size recommandé: 10-15")
print(f"\n📋 Top 10 montants les plus élevés:")
print(df_sorted[['Numero_Facture', 'Client', 'Montant_HT', 'Poids_Monetaire']].head(10).to_string())
print(f"\n💰 Statistiques:")
print(f"   - Total HT: {df['Montant_HT'].sum():,} FCFA")
print(f"   - Total TTC: {df['Montant_TTC'].sum():,} FCFA")
print(f"   - Montant moyen HT: {df['Montant_HT'].mean():,.0f} FCFA")
print(f"   - Montant médian HT: {df['Montant_HT'].median():,.0f} FCFA")
print(f"   - Montant max HT: {df['Montant_HT'].max():,} FCFA")
print(f"   - Montant min HT: {df['Montant_HT'].min():,} FCFA")
print(f"\n📊 Répartition par tranche:")
print(f"   - Montants > 10M: {len(df[df['Montant_HT'] > 10000000])} factures")
print(f"   - Montants 5M-10M: {len(df[(df['Montant_HT'] >= 5000000) & (df['Montant_HT'] <= 10000000)])} factures")
print(f"   - Montants 1M-5M: {len(df[(df['Montant_HT'] >= 1000000) & (df['Montant_HT'] < 5000000)])} factures")
print(f"   - Montants < 1M: {len(df[df['Montant_HT'] < 1000000])} factures")
print(f"\n📊 Concentration des montants:")
top_10_percent = df_sorted.head(4)['Montant_HT'].sum()
print(f"   - Top 10% représentent: {(top_10_percent/total_ht)*100:.1f}% du total")
