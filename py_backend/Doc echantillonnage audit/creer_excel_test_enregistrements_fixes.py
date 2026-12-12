"""
Script pour créer un fichier Excel de test pour l'échantillonnage par ENREGISTREMENTS FIXES
40 lignes avec des lignes spécifiques identifiées pour sélection directe
"""

import pandas as pd
from datetime import datetime, timedelta
import random

# Définir les enregistrements à risque ou d'intérêt particulier
# Indices fixes: 0, 5, 10, 15, 20, 25, 30, 35 (indices Python, 0-based)
indices_fixes = [0, 5, 10, 15, 20, 25, 30, 35]

clients = [
    # Ligne 0 - TRANSACTION IMPORTANTE
    'TRANSACTION EXCEPTIONNELLE SA',
    'SOCIETE COMMERCE GENERAL',
    'ENTREPRISE BATIMENT',
    'CABINET CONSEIL',
    'COMMERCE IMPORT EXPORT',
    # Ligne 5 - NOUVEAU CLIENT MAJEUR
    'NOUVEAU CLIENT STRATEGIQUE',
    'GROUPE TELECOM',
    'INDUSTRIE ALIMENTAIRE',
    'AGENCE IMMOBILIERE',
    'CENTRE FORMATION',
    # Ligne 10 - OPERATION INHABITUELLE
    'OPERATION INHABITUELLE SARL',
    'RESTAURANT GOURMET',
    'HOTEL RESIDENCE',
    'PHARMACIE CENTRALE',
    'GARAGE AUTO SERVICE',
    # Ligne 15 - RISQUE IDENTIFIE
    'CLIENT RISQUE ELEVE SA',
    'BUREAU ETUDES',
    'SUPERMARCHE DISCOUNT',
    'LABORATOIRE ANALYSES',
    'ENTREPRISE TRANSPORT',
    # Ligne 20 - MONTANT ANORMAL
    'MONTANT ANORMAL STE',
    'ECOLE PRIVEE',
    'BANQUE REGIONALE',
    'ASSURANCE VIE',
    'COOPERATIVE AGRICOLE',
    # Ligne 25 - PARTIE LIEE
    'PARTIE LIEE IDENTIFIEE',
    'DEPOT PHARMACEUTIQUE',
    'STATION SERVICE',
    'CABINET AVOCAT',
    'AGENCE VOYAGE',
    # Ligne 30 - CONTROLE INTERNE FAIBLE
    'CONTROLE FAIBLE ENTREPRISE',
    'ENTREPRISE NETTOYAGE',
    'BOULANGERIE PATISSERIE',
    'MENUISERIE BOIS',
    'ELECTRICITE GENERALE',
    # Ligne 35 - AUDIT PRECEDENT PROBLEME
    'AUDIT PRECEDENT PROBLEME SA',
    'PEINTURE DECORATION',
    'CARRELAGE MOSAIQUE',
    'METALLERIE SERRURERIE',
    'IMPRIMERIE RAPIDE'
]

# Montants avec anomalies sur les lignes fixes
montants_ht = []
for i in range(40):
    if i in indices_fixes:
        # Montants inhabituels pour les enregistrements fixes
        if i == 0:
            montants_ht.append(8500000)  # Transaction exceptionnelle
        elif i == 5:
            montants_ht.append(6200000)  # Nouveau client majeur
        elif i == 10:
            montants_ht.append(95000)    # Montant très bas pour ce type
        elif i == 15:
            montants_ht.append(7800000)  # Risque élevé
        elif i == 20:
            montants_ht.append(12000000) # Montant anormal
        elif i == 25:
            montants_ht.append(4500000)  # Partie liée
        elif i == 30:
            montants_ht.append(3200000)  # Contrôle faible
        elif i == 35:
            montants_ht.append(5600000)  # Audit précédent
    else:
        # Montants normaux pour les autres lignes
        montants_ht.append(random.randint(200000, 1200000))

# Créer les catégories
categories = []
for i in range(40):
    if i in indices_fixes:
        categories.append('AUDIT_SPECIFIQUE')
    else:
        categories.append(random.choice(['Commerce', 'Services', 'BTP', 'Industrie']))

# Statuts avec des anomalies
statuts = []
for i in range(40):
    if i in [0, 15, 20, 35]:  # Certains enregistrements fixes avec problèmes
        statuts.append('Impayée')
    elif i in [10, 30]:
        statuts.append('En litige')
    else:
        statuts.append(random.choice(['Payée', 'Payée', 'Payée', 'En cours']))

# Commentaires de risque
commentaires = []
for i in range(40):
    if i == 0:
        commentaires.append('Transaction exceptionnelle - Validation CAC requise')
    elif i == 5:
        commentaires.append('Nouveau client stratégique - Vérification diligence')
    elif i == 10:
        commentaires.append('Opération inhabituelle - Montant très bas')
    elif i == 15:
        commentaires.append('Risque de fraude identifié')
    elif i == 20:
        commentaires.append('Montant anormalement élevé - Justification requise')
    elif i == 25:
        commentaires.append('Partie liée - Vérification indépendance')
    elif i == 30:
        commentaires.append('Contrôle interne faible - Test substantif étendu')
    elif i == 35:
        commentaires.append('Anomalies détectées audit N-1')
    else:
        commentaires.append('Transaction normale')

data = {
    'Index': list(range(40)),  # Index explicite pour faciliter la sélection
    'Numero_Facture': [f'FAC-2024-{str(i+1).zfill(4)}' for i in range(40)],
    'Date': [],
    'Client': clients,
    'Categorie': categories,
    'Montant_HT': montants_ht,
    'TVA': [],
    'Montant_TTC': [],
    'Statut': statuts,
    'A_Auditer': ['OUI' if i in indices_fixes else 'NON' for i in range(40)],
    'Niveau_Risque': ['ELEVE' if i in indices_fixes else 'NORMAL' for i in range(40)],
    'Commentaire_Risque': commentaires
}

# Générer les dates
date_debut = datetime(2024, 1, 1)
for i in range(40):
    date = date_debut + timedelta(days=i*2)
    data['Date'].append(date.strftime('%d/%m/%Y'))

# Calculer TVA (18%) et Montant TTC
data['TVA'] = [int(ht * 0.18) for ht in data['Montant_HT']]
data['Montant_TTC'] = [ht + tva for ht, tva in zip(data['Montant_HT'], data['TVA'])]

# Créer le DataFrame
df = pd.DataFrame(data)

# Sauvegarder en Excel
nom_fichier = 'test_echantillonnage_enregistrements_fixes_40_lignes.xlsx'
with pd.ExcelWriter(nom_fichier, engine='openpyxl') as writer:
    df.to_excel(writer, index=False, sheet_name='Factures')
    
    # Feuille avec seulement les enregistrements à auditer
    df_fixes = df[df['A_Auditer'] == 'OUI'].copy()
    df_fixes.to_excel(writer, index=False, sheet_name='Enregistrements_A_Auditer')

print(f"✅ Fichier Excel créé avec succès: {nom_fichier}")
print(f"📊 Nombre total de lignes: {len(df)}")
print(f"\n💡 MÉTHODE: Échantillonnage par ENREGISTREMENTS FIXES")
print(f"   - Sélection directe d'enregistrements spécifiques")
print(f"   - Indices fixes à utiliser: {indices_fixes}")
print(f"   - Nombre d'enregistrements à auditer: {len(indices_fixes)}")
print(f"\n📋 Enregistrements FIXES identifiés:")
for idx in indices_fixes:
    row = df.iloc[idx]
    print(f"\n   Index {idx}:")
    print(f"   - Client: {row['Client']}")
    print(f"   - Montant HT: {row['Montant_HT']:,} FCFA")
    print(f"   - Statut: {row['Statut']}")
    print(f"   - Risque: {row['Commentaire_Risque']}")

print(f"\n💰 Statistiques:")
print(f"   - Total HT population: {df['Montant_HT'].sum():,} FCFA")
print(f"   - Total HT enregistrements fixes: {df[df['A_Auditer']=='OUI']['Montant_HT'].sum():,} FCFA")
print(f"   - Couverture: {(df[df['A_Auditer']=='OUI']['Montant_HT'].sum()/df['Montant_HT'].sum())*100:.1f}%")
print(f"\n📊 Répartition par niveau de risque:")
print(df['Niveau_Risque'].value_counts().to_string())
print(f"\n📊 Répartition par statut:")
print(df['Statut'].value_counts().to_string())
print(f"\n✅ Fichier prêt pour test avec fixedRecords: {indices_fixes}")
