# Script de test pour l'échantillonnage aléatoire simple
# Test de l'endpoint http://localhost:5000/echantillonnage/sample

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  TEST ÉCHANTILLONNAGE ALÉATOIRE SIMPLE" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Vérifier que le serveur backend est accessible
Write-Host "🔍 Vérification du serveur backend..." -ForegroundColor Yellow
try {
    $statusResponse = Invoke-RestMethod -Uri "http://localhost:5000/echantillonnage/status" -Method Get
    Write-Host "✅ Serveur backend opérationnel" -ForegroundColor Green
    Write-Host "   Méthodes disponibles: $($statusResponse.methods_available -join ', ')" -ForegroundColor Gray
    Write-Host ""
} catch {
    Write-Host "❌ Erreur: Serveur backend non accessible" -ForegroundColor Red
    Write-Host "   Assurez-vous que le backend Python est démarré sur le port 5000" -ForegroundColor Red
    Write-Host "   Commande: python py_backend/main.py" -ForegroundColor Yellow
    exit 1
}

# Préparer les données de test (extrait du fichier Excel)
$payload = @{
    tables = @(
        @{
            tableId = "factures_test"
            headers = @(
                "Numero_Facture", "Date", "Client", "Categorie", 
                "Montant_HT", "TVA", "Montant_TTC", "Statut", "Region"
            )
            rows = @(
                @("FAC-2024-0001", "30/01/2024", "SARL TECH INNOVATION", "Services", "450000", "81000", "531000", "Payée", "Dakar"),
                @("FAC-2024-0002", "25/01/2024", "STE COMMERCE GENERAL", "Commerce", "1250000", "225000", "1475000", "Payée", "Abidjan"),
                @("FAC-2024-0003", "11/01/2024", "ENTREPRISE BATIMENT PLUS", "BTP", "3500000", "630000", "4130000", "En cours", "Lomé"),
                @("FAC-2024-0004", "06/01/2024", "CABINET CONSEIL AFRIQUE", "Services", "275000", "49500", "324500", "Payée", "Dakar"),
                @("FAC-2024-0005", "21/01/2024", "SOCIETE IMPORT EXPORT", "Commerce", "1800000", "324000", "2124000", "Payée", "Cotonou"),
                @("FAC-2024-0006", "30/01/2024", "GROUPE TELECOM SA", "Telecom", "950000", "171000", "1121000", "En cours", "Dakar"),
                @("FAC-2024-0007", "12/01/2024", "INDUSTRIE ALIMENTAIRE", "Industrie", "2200000", "396000", "2596000", "Payée", "Abidjan"),
                @("FAC-2024-0008", "19/01/2024", "AGENCE IMMOBILIERE OUEST", "Immobilier", "1500000", "270000", "1770000", "Payée", "Ouagadougou"),
                @("FAC-2024-0009", "02/01/2024", "CENTRE FORMATION PRO", "Formation", "320000", "57600", "377600", "Impayée", "Lomé"),
                @("FAC-2024-0010", "01/01/2024", "BOUTIQUE MODE ELEGANCE", "Commerce", "180000", "32400", "212400", "Payée", "Dakar"),
                @("FAC-2024-0011", "15/01/2024", "RESTAURANT LE GOURMET", "Restauration", "420000", "75600", "495600", "Payée", "Dakar"),
                @("FAC-2024-0012", "28/01/2024", "HOTEL RESIDENCE PAIX", "Hotellerie", "1650000", "297000", "1947000", "En cours", "Abidjan"),
                @("FAC-2024-0013", "06/01/2024", "PHARMACIE CENTRALE", "Sante", "285000", "51300", "336300", "Payée", "Cotonou"),
                @("FAC-2024-0014", "11/01/2024", "GARAGE AUTO SERVICE", "Services", "760000", "136800", "896800", "Payée", "Dakar"),
                @("FAC-2024-0015", "05/01/2024", "LIBRAIRIE PAPETERIE MODERNE", "Commerce", "125000", "22500", "147500", "Impayée", "Lomé"),
                @("FAC-2024-0016", "19/01/2024", "CLINIQUE MEDICALE EST", "Sante", "890000", "160200", "1050200", "Payée", "Dakar"),
                @("FAC-2024-0017", "12/01/2024", "BUREAU ETUDES TECHNIQUES", "Services", "1320000", "237600", "1557600", "En cours", "Ouagadougou"),
                @("FAC-2024-0018", "21/01/2024", "SUPERMARCHE DISCOUNT", "Commerce", "2100000", "378000", "2478000", "Payée", "Abidjan"),
                @("FAC-2024-0019", "29/01/2024", "LABORATOIRE ANALYSES", "Sante", "540000", "97200", "637200", "Payée", "Dakar"),
                @("FAC-2024-0020", "19/01/2024", "ENTREPRISE TRANSPORT ROUTIER", "Transport", "1750000", "315000", "2065000", "En cours", "Cotonou")
            )
        }
    )
    targetTableId = "factures_test"
    method = "random"
    sampleSize = 10
}

# Convertir en JSON
$jsonPayload = $payload | ConvertTo-Json -Depth 10

Write-Host "📊 Population: 20 factures" -ForegroundColor Cyan
Write-Host "🎲 Méthode: Échantillonnage aléatoire simple" -ForegroundColor Cyan
Write-Host "📏 Taille d'échantillon demandée: 10 (50%)" -ForegroundColor Cyan
Write-Host ""

# Envoyer la requête
Write-Host "🚀 Envoi de la requête d'échantillonnage..." -ForegroundColor Yellow

try {
    $response = Invoke-RestMethod -Uri "http://localhost:5000/echantillonnage/sample" `
                                   -Method Post `
                                   -ContentType "application/json" `
                                   -Body $jsonPayload
    
    Write-Host "✅ Échantillonnage réussi !" -ForegroundColor Green
    Write-Host ""
    
    # Afficher le message
    Write-Host "📝 Message: $($response.message)" -ForegroundColor Cyan
    Write-Host ""
    
    # Afficher les statistiques
    if ($response.statistics) {
        Write-Host "📊 STATISTIQUES:" -ForegroundColor Yellow
        Write-Host "   Population: $($response.statistics.population_size) enregistrements" -ForegroundColor White
        Write-Host "   Échantillon: $($response.statistics.sample_size) enregistrements" -ForegroundColor White
        Write-Host "   Taux: $($response.statistics.sampling_rate)%" -ForegroundColor White
        
        if ($response.statistics.population_total) {
            Write-Host "   Total population HT: $($response.statistics.population_total) FCFA" -ForegroundColor White
            Write-Host "   Total échantillon HT: $($response.statistics.sample_total) FCFA" -ForegroundColor White
            Write-Host "   Moyenne population: $($response.statistics.population_mean) FCFA" -ForegroundColor White
            Write-Host "   Moyenne échantillon: $($response.statistics.sample_mean) FCFA" -ForegroundColor White
        }
        Write-Host ""
    }
    
    # Afficher l'échantillon sélectionné
    Write-Host "🎯 ÉCHANTILLON SÉLECTIONNÉ:" -ForegroundColor Yellow
    Write-Host ""
    
    $sampleTable = $response.sampleTable
    
    for ($i = 0; $i -lt $sampleTable.rows.Count; $i++) {
        $row = $sampleTable.rows[$i]
        Write-Host "   $($i+1). $($row[0]) - $($row[2])" -ForegroundColor Cyan
        Write-Host "      Date: $($row[1]) | Catégorie: $($row[3]) | Montant HT: $($row[4]) FCFA | Statut: $($row[7])" -ForegroundColor Gray
    }
    
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  TEST RÉUSSI ✅" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    
    # Sauvegarder la réponse complète
    $response | ConvertTo-Json -Depth 10 | Out-File "resultat_echantillonnage.json"
    Write-Host ""
    Write-Host "💾 Résultat complet sauvegardé dans: resultat_echantillonnage.json" -ForegroundColor Magenta
    
} catch {
    Write-Host "❌ Erreur lors de l'échantillonnage:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails:" -ForegroundColor Yellow
        $_.ErrorDetails.Message | ConvertFrom-Json | ConvertTo-Json -Depth 5 | Write-Host -ForegroundColor Yellow
    }
    
    exit 1
}

Write-Host ""
Write-Host "💡 Pour relancer le test:" -ForegroundColor Cyan
Write-Host "   .\test-echantillonnage-aleatoire.ps1" -ForegroundColor White
Write-Host ""
