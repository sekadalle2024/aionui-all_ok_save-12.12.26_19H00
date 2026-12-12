"""
Script pour créer un fichier Excel de test pour CALCULER TAILLE ÉCHANTILLON
Plusieurs populations de tailles différentes pour tester le calcul de taille optimale
"""

import pandas as pd
from datetime import datetime, timedelta
import random
import math

def calculer_taille_echantillon(population_size, confidence_level=0.95, tolerable_error=0.05, expected_error=0.01):
    """
    Calcule la taille d'échantillon selon les normes ISA
    """
    # Facteur de confiance (Z-score)
    z_scores = {0.90: 1.645, 0.95: 1.96, 0.99: 2.576}
    z = z_scores.get(confidence_level, 1.96)
    
    # Proportion attendue (conservateur: 0.5)
    p = 0.5
    
    # Taille initiale (population infinie)
    n_initial = (z**2 * p * (1-p)) / (tolerable_error**2)
    
    # Ajustement pour population finie
    n_adjusted = n_initial / (1 + ((n_initial - 1) / population_size))
    
    return math.ceil(n_adjusted)

# Créer plusieurs scénarios de populations
scenarios = [
    {'nom': 'Petite_Population', 'taille': 50, 'description': 'PME - Petit volume de transactions'},
    {'nom': 'Moyenne_Population', 'taille': 200, 'description': 'Entreprise moyenne - Volume modéré'},
    {'nom': 'Grande_Population', 'taille': 1000, 'description': 'Grande entreprise - Volume important'},
    {'nom': 'Tres_Grande_Population', 'taille': 5000, 'description': 'Multinationale - Très grand volume'}
]

# Créer un fichier Excel avec toutes les populations
nom_fichier = 'test_calculer_taille_echantillon_populations.xlsx'

with pd.ExcelWriter(nom_fichier, engine='openpyxl') as writer:
    
    # Feuille de synthèse
    synthese_data = {
        'Scenario': [],
        'Taille_Population': [],
        'Description': [],
        'Taille_Echantillon_95%': [],
        'Taille_Echantillon_90%': [],
        'Taille_Echantillon_99%': [],
        'Taux_Echantillonnage_95%': []
    }
    
    for scenario in scenarios:
        pop_size = scenario['taille']
        
        # Calculer les tailles d'échantillon
        taille_95 = calculer_taille_echantillon(pop_size, 0.95, 0.05, 0.01)
        taille_90 = calculer_taille_echantillon(pop_size, 0.90, 0.05, 0.01)
        taille_99 = calculer_taille_echantillon(pop_size, 0.99, 0.05, 0.01)
        
        synthese_data['Scenario'].append(scenario['nom'])
        synthese_data['Taille_Population'].append(pop_size)
        synthese_data['Description'].append(scenario['description'])
        synthese_data['Taille_Echantillon_95%'].append(taille_95)
        synthese_data['Taille_Echantillon_90%'].append(taille_90)
        synthese_data['Taille_Echantillon_99%'].append(taille_99)
        synthese_data['Taux_Echantillonnage_95%'].append(f"{(taille_95/pop_size)*100:.1f}%")
        
        # Créer une population de test pour chaque scénario
        pop_data = {
            'ID': [f'TRANS-{str(i+1).zfill(5)}' for i in range(pop_size)],
            'Date': [(datetime(2024, 1, 1) + timedelta(days=i)).strftime('%d/%m/%Y') for i in range(pop_size)],
            'Montant': [random.randint(50000, 2000000) for _ in range(pop_size)],
            'Statut': [random.choice(['Validée', 'En cours', 'Impayée']) for _ in range(pop_size)]
        }
        
        df_pop = pd.DataFrame(pop_data)
        df_pop.to_excel(writer, index=False, sheet_name=scenario['nom'])
    
    # Sauvegarder la synthèse
    df_synthese = pd.DataFrame(synthese_data)
    df_synthese.to_excel(writer, index=False, sheet_name='Synthese')
    
    # Feuille de formules ISA
    formules_data = {
        'Parametre': [
            'Population Size (N)',
            'Confidence Level',
            'Tolerable Error (E)',
            'Expected Error',
            'Z-score (95%)',
            'Z-score (90%)',
            'Z-score (99%)',
            'Proportion (p)',
            'Formule Population Infinie',
            'Formule Ajustement Fini'
        ],
        'Valeur_Exemple': [
            '1000',
            '95%',
            '5%',
            '1%',
            '1.96',
            '1.645',
            '2.576',
            '0.5',
            'n = (Z² × p × (1-p)) / E²',
            'n_ajusté = n / (1 + (n-1)/N)'
        ],
        'Description': [
            'Taille totale de la population à auditer',
            'Niveau de confiance souhaité (90%, 95%, 99%)',
            'Erreur tolérable acceptable',
            'Erreur attendue dans la population',
            'Facteur Z pour 95% de confiance',
            'Facteur Z pour 90% de confiance',
            'Facteur Z pour 99% de confiance',
            'Proportion attendue (conservateur: 0.5)',
            'Formule pour population infinie',
            'Ajustement pour population finie'
        ]
    }
    
    df_formules = pd.DataFrame(formules_data)
    df_formules.to_excel(writer, index=False, sheet_name='Formules_ISA')

print(f"✅ Fichier Excel créé avec succès: {nom_fichier}")
print(f"\n💡 MÉTHODE: CALCULER TAILLE ÉCHANTILLON")
print(f"   - Basé sur les normes ISA (International Standards on Auditing)")
print(f"   - 4 scénarios de populations créés")
print(f"\n📊 Synthèse des tailles d'échantillon recommandées:")
print(f"\n{'Scénario':<25} {'Population':<12} {'Échantillon':<12} {'Taux':<10}")
print(f"{'-'*60}")

for i, scenario in enumerate(scenarios):
    pop_size = scenario['taille']
    taille_95 = calculer_taille_echantillon(pop_size, 0.95, 0.05, 0.01)
    taux = (taille_95/pop_size)*100
    print(f"{scenario['nom']:<25} {pop_size:<12} {taille_95:<12} {taux:>8.1f}%")

print(f"\n💰 Paramètres utilisés:")
print(f"   - Niveau de confiance: 95%")
print(f"   - Erreur tolérable: 5%")
print(f"   - Erreur attendue: 1%")

print(f"\n📋 Feuilles Excel créées:")
print(f"   1. Synthese - Tableau comparatif des 4 scénarios")
print(f"   2. Petite_Population - 50 transactions")
print(f"   3. Moyenne_Population - 200 transactions")
print(f"   4. Grande_Population - 1000 transactions")
print(f"   5. Tres_Grande_Population - 5000 transactions")
print(f"   6. Formules_ISA - Formules et paramètres utilisés")

print(f"\n📐 Formule ISA utilisée:")
print(f"   n = (Z² × p × (1-p)) / E²")
print(f"   n_ajusté = n / (1 + (n-1)/N)")
print(f"   Où:")
print(f"   - Z = facteur de confiance (1.96 pour 95%)")
print(f"   - p = proportion attendue (0.5 conservateur)")
print(f"   - E = erreur tolérable (0.05)")
print(f"   - N = taille de la population")

print(f"\n🎯 Utilisation avec l'endpoint:")
print(f"   POST /echantillonnage/calculate-size")
print(f"   Body: {{")
print(f"     \"populationSize\": 1000,")
print(f"     \"confidenceLevel\": 0.95,")
print(f"     \"tolerableError\": 0.05,")
print(f"     \"expectedError\": 0.01")
print(f"   }}")

print(f"\n✅ Observation importante:")
print(f"   - Plus la population est grande, plus le taux d'échantillonnage diminue")
print(f"   - Petites populations nécessitent un taux d'échantillonnage élevé")
print(f"   - Grandes populations: taux d'échantillonnage plus faible acceptable")
