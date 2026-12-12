"""
Script pour créer un fichier Excel de test pour l'échantillonnage STRATIFIÉ
40 lignes avec différentes strates (catégories) pour tester l'échantillonnage proportionnel par strate
"""

import pandas as pd
from datetime import datetime, timedelta
import random

# Définir les strates avec leurs populations
# Strate A: Commerce (40% = 16 lignes)
# Strate B: Services (30% = 12 lignes)
# Strate C: BTP (20% = 8 lignes)
# Strate D: Industrie (10% = 4 lignes)

clients_commerce = [
    'SUPERMARCHE DISCOUNT', 'BOUTIQUE MODE ELEGANCE', 'LIBRAIRIE PAPETERIE',
    'PHARMACIE CENTRALE', 'STATION SERVICE TOTAL', 'BOULANGERIE PATISSERIE',
    'COMMERCE GENERAL', 'MAGASIN ELECTROMENAGER', 'QUINCAILLERIE BATIMENT',
    'EPICERIE FINE', 'DEPOT PHARMACEUTIQUE', 'PAPETERIE SCOLAIRE',
    'BOUTIQUE VETEMENTS', 'MAGASIN MEUBLES', 'COMMERCE INFORMATIQUE',
    'LIBRAIRIE MODERNE'
]

clients_services = [
    'CABINET CONSEIL AFRIQUE', 'CENTRE FORMATION PRO', 'RESTAURANT LE GOURMET',
    'HOTEL RESIDENCE PAIX', 'GARAGE AUTO SERVICE', 'BUREAU ETUDES TECHNIQUES',
    'AGENCE VOYAGE SAFARI', 'SOCIETE INFORMATIQUE', 'ENTREPRISE NETTOYAGE',
    'CABINET AVOCAT', 'IMPRIMERIE RAPIDE', 'SOCIETE SECURITE'
]

clients_btp = [
    'ENTREPRISE BATIMENT PLUS', 'MENUISERIE BOIS NOBLE', 'ELECTRICITE GENERALE',
    'PLOMBERIE SANITAIRE', 'PEINTURE DECORATION', 'CARRELAGE MOSAIQUE',
    'METALLERIE SERRURERIE', 'CONSTRUCTION MODERNE'
]

clients_industrie = [
    'INDUSTRIE ALIMENTAIRE', 'USINE TEXTILE', 'GROUPE TELECOM SA',
    'LABORATOIRE ANALYSES'
]

# Montants moyens par strate
montants_commerce = [random.randint(150000, 800000) for _ in range(16)]
montants_services = [random.randint(300000, 1500000) for _ in range(12)]
montants_btp = [random.randint(800000, 3500000) for _ in range(8)]
montants_industrie = [random.randint(1500000, 5000000) for _ in range(4)]

# Construire les données par strate
data = {
    'Numero_Facture': [],
    'Date': [],
    'Client': [],
    'Categorie': [],
    'Sous_Categorie': [],
    'Montant_HT': [],
    'TVA': [],
    'Montant_TTC': [],
    'Statut': [],
    'Region': []
}

date_debut = datetime(2024, 1, 1)
num_facture = 1

# Ajouter Commerce (Strate A)
for i in range(16):
    data['Numero_Facture'].append(f'FAC-2024-{str(num_facture).zfill(4)}')
    data['Date'].append((date_debut + timedelta(days=num_facture*2)).strftime('%d/%m/%Y'))
    data['Client'].append(clients_commerce[i])
    data['Categorie'].append('Commerce')
    data['Sous_Categorie'].append('Détail' if i % 2 == 0 else 'Gros')
    data['Montant_HT'].append(montants_commerce[i])
    data['Statut'].append('Payée' if i % 3 != 0 else 'En cours')
    data['Region'].append(['Dakar', 'Abidjan', 'Lomé', 'Cotonou'][i % 4])
    num_facture += 1

# Ajouter Services (Strate B)
for i in range(12):
    data['Numero_Facture'].append(f'FAC-2024-{str(num_facture).zfill(4)}')
    data['Date'].append((date_debut + timedelta(days=num_facture*2)).strftime('%d/%m/%Y'))
    data['Client'].append(clients_services[i])
    data['Categorie'].append('Services')
    data['Sous_Categorie'].append('Conseil' if i % 3 == 0 else 'Technique' if i % 3 == 1 else 'Autre')
    data['Montant_HT'].append(montants_services[i])
    data['Statut'].append('Payée' if i % 4 != 0 else 'En cours')
    data['Region'].append(['Dakar', 'Abidjan', 'Lomé'][i % 3])
    num_facture += 1

# Ajouter BTP (Strate C)
for i in range(8):
    data['Numero_Facture'].append(f'FAC-2024-{str(num_facture).zfill(4)}')
    data['Date'].append((date_debut + timedelta(days=num_facture*2)).strftime('%d/%m/%Y'))
    data['Client'].append(clients_btp[i])
    data['Categorie'].append('BTP')
    data['Sous_Categorie'].append('Construction' if i % 2 == 0 else 'Finition')
    data['Montant_HT'].append(montants_btp[i])
    data['Statut'].append('Payée' if i % 3 != 0 else 'En cours')
    data['Region'].append(['Dakar', 'Ouagadougou'][i % 2])
    num_facture += 1

# Ajouter Industrie (Strate D)
for i in range(4):
    data['Numero_Facture'].append(f'FAC-2024-{str(num_facture).zfill(4)}')
    data['Date'].append((date_debut + timedelta(days=num_facture*2)).strftime('%d/%m/%Y'))
    data['Client'].append(clients_industrie[i])
    data['Categorie'].append('Industrie')
    data['Sous_Categorie'].append('Production' if i % 2 == 0 else 'Transformation')
    data['Montant_HT'].append(montants_industrie[i])
    data['Statut'].append('Payée')
    data['Region'].append(['Dakar', 'Abidjan'][i % 2])
    num_facture += 1

# Calculer TVA (18%) et Montant TTC
data['TVA'] = [int(ht * 0.18) for ht in data['Montant_HT']]
data['Montant_TTC'] = [ht + tva for ht, tva in zip(data['Montant_HT'], data['TVA'])]

# Créer le DataFrame
df = pd.DataFrame(data)

# Sauvegarder en Excel
nom_fichier = 'test_echantillonnage_stratifie_40_lignes.xlsx'
with pd.ExcelWriter(nom_fichier, engine='openpyxl') as writer:
    df.to_excel(writer, index=False, sheet_name='Factures')
    
    # Ajouter une feuille avec statistiques par strate
    stats_strates = df.groupby('Categorie').agg({
        'Numero_Facture': 'count',
        'Montant_HT': ['sum', 'mean', 'min', 'max']
    }).round(0)
    stats_strates.to_excel(writer, sheet_name='Stats_Strates')

print(f"✅ Fichier Excel créé avec succès: {nom_fichier}")
print(f"📊 Nombre total de lignes: {len(df)}")
print(f"\n💡 MÉTHODE: Échantillonnage STRATIFIÉ")
print(f"   - Colonne de stratification: 'Categorie'")
print(f"   - Sample Size recommandé: 10 (proportionnel aux strates)")
print(f"\n📋 Répartition par STRATE:")
strate_counts = df['Categorie'].value_counts().sort_index()
for strate, count in strate_counts.items():
    percent = (count/len(df))*100
    montant_moyen = df[df['Categorie']==strate]['Montant_HT'].mean()
    print(f"   - {strate}: {count} lignes ({percent:.0f}%) - Montant moyen: {montant_moyen:,.0f} FCFA")

print(f"\n📊 Exemple de répartition échantillon (10 lignes):")
print(f"   - Commerce: 4 lignes (40%)")
print(f"   - Services: 3 lignes (30%)")
print(f"   - BTP: 2 lignes (20%)")
print(f"   - Industrie: 1 ligne (10%)")

print(f"\n💰 Statistiques globales:")
print(f"   - Total HT: {df['Montant_HT'].sum():,} FCFA")
print(f"   - Total TTC: {df['Montant_TTC'].sum():,} FCFA")
print(f"   - Montant moyen HT: {df['Montant_HT'].mean():,.0f} FCFA")

print(f"\n📊 Répartition par sous-catégorie:")
print(df.groupby(['Categorie', 'Sous_Categorie']).size().to_string())

print(f"\n📊 Répartition par région:")
print(df['Region'].value_counts().to_string())

print(f"\n📊 Statistiques détaillées par strate:")
print(df.groupby('Categorie')['Montant_HT'].describe().round(0).to_string())
