# ==========================================
# Script PowerShell pour générer tous les fichiers Excel de test
# Méthodes d'échantillonnage audit
# ==========================================

Write-Host "`n=========================================="
Write-Host "  GÉNÉRATION FICHIERS EXCEL TEST AUDIT"
Write-Host "  Échantillonnage - Toutes les méthodes"
Write-Host "==========================================`n"

# Activer l'environnement conda
Write-Host "[1/7] 🔧 Activation environnement conda..." -ForegroundColor Cyan
conda activate claraverse_backend

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Erreur: Impossible d'activer l'environnement conda" -ForegroundColor Red
    exit 1
}

Write-Host "✅ Environnement activé`n" -ForegroundColor Green

# Aller dans le dossier
Set-Location "py_backend/Doc echantillonnage audit"

# 1. Échantillonnage ALÉATOIRE SIMPLE (déjà existant)
Write-Host "[2/7] 📊 Génération: Échantillonnage ALÉATOIRE SIMPLE..." -ForegroundColor Yellow
python creer_excel_test_echantillonnage.py
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Fichier créé: test_echantillonnage_20_lignes.xlsx`n" -ForegroundColor Green
} else {
    Write-Host "❌ Erreur lors de la génération`n" -ForegroundColor Red
}

Start-Sleep -Seconds 1

# 2. Échantillonnage SYSTÉMATIQUE
Write-Host "[3/7] 📊 Génération: Échantillonnage SYSTÉMATIQUE..." -ForegroundColor Yellow
python creer_excel_test_systematique.py
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Fichier créé: test_echantillonnage_systematique_40_lignes.xlsx`n" -ForegroundColor Green
} else {
    Write-Host "❌ Erreur lors de la génération`n" -ForegroundColor Red
}

Start-Sleep -Seconds 1

# 3. Échantillonnage MONÉTAIRE (MUS)
Write-Host "[4/7] 📊 Génération: Échantillonnage MONÉTAIRE (MUS)..." -ForegroundColor Yellow
python creer_excel_test_monetaire_mus.py
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Fichier créé: test_echantillonnage_monetaire_mus_40_lignes.xlsx`n" -ForegroundColor Green
} else {
    Write-Host "❌ Erreur lors de la génération`n" -ForegroundColor Red
}

Start-Sleep -Seconds 1

# 4. Échantillonnage STRATIFIÉ
Write-Host "[5/7] 📊 Génération: Échantillonnage STRATIFIÉ..." -ForegroundColor Yellow
python creer_excel_test_stratifie.py
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Fichier créé: test_echantillonnage_stratifie_40_lignes.xlsx`n" -ForegroundColor Green
} else {
    Write-Host "❌ Erreur lors de la génération`n" -ForegroundColor Red
}

Start-Sleep -Seconds 1

# 5. Échantillonnage ENREGISTREMENTS FIXES
Write-Host "[6/7] 📊 Génération: Échantillonnage ENREGISTREMENTS FIXES..." -ForegroundColor Yellow
python creer_excel_test_enregistrements_fixes.py
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Fichier créé: test_echantillonnage_enregistrements_fixes_40_lignes.xlsx`n" -ForegroundColor Green
} else {
    Write-Host "❌ Erreur lors de la génération`n" -ForegroundColor Red
}

Start-Sleep -Seconds 1

# 6. CALCULER TAILLE ÉCHANTILLON
Write-Host "[7/7] 📊 Génération: CALCULER TAILLE ÉCHANTILLON..." -ForegroundColor Yellow
python creer_excel_test_calculer_taille.py
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Fichier créé: test_calculer_taille_echantillon_populations.xlsx`n" -ForegroundColor Green
} else {
    Write-Host "❌ Erreur lors de la génération`n" -ForegroundColor Red
}

Write-Host "`n=========================================="
Write-Host "  ✅ GÉNÉRATION TERMINÉE"
Write-Host "==========================================`n"

Write-Host "📁 Fichiers Excel créés:" -ForegroundColor Cyan
Write-Host "   1. test_echantillonnage_20_lignes.xlsx (Aléatoire Simple)"
Write-Host "   2. test_echantillonnage_systematique_40_lignes.xlsx (Systématique)"
Write-Host "   3. test_echantillonnage_monetaire_mus_40_lignes.xlsx (MUS)"
Write-Host "   4. test_echantillonnage_stratifie_40_lignes.xlsx (Stratifié)"
Write-Host "   5. test_echantillonnage_enregistrements_fixes_40_lignes.xlsx (Fixes)"
Write-Host "   6. test_calculer_taille_echantillon_populations.xlsx (Calculer Taille)`n"

Write-Host "🎯 Prochaine étape:" -ForegroundColor Yellow
Write-Host "   Tester les fichiers avec les endpoints d'échantillonnage"
Write-Host "   URL: http://localhost:5000/echantillonnage/sample`n"

# Retourner au dossier racine
Set-Location ../..
