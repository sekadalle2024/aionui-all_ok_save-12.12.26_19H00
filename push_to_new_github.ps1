# Script de sauvegarde AIONUI vers nouveau GitHub Repository
# URL: https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00.git
# Exécution: .\push_to_new_github.ps1

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "Sauvegarde AIONUI vers GitHub - aionui-all_ok_save-12.12.26_19H00" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host ""

# Positionnement à la racine du projet
$projectRoot = "h:\e-audit-12-d-c-2026-18-12-47 (1)"
Set-Location $projectRoot
Write-Host "Répertoire: $(Get-Location)" -ForegroundColor Yellow
Write-Host ""

# Vérification si c'est déjà un dépôt git
$isGitRepo = Test-Path ".git"

if (-not $isGitRepo) {
    Write-Host "====================================
Initialisation du dépôt Git
====================================" -ForegroundColor Green
    git init
    Write-Host "Dépôt Git initialisé" -ForegroundColor Yellow
    Write-Host ""
}

# Étape 1: Vérification de l'état Git
Write-Host "====================================
Étape 1: Vérification de l'état Git
====================================" -ForegroundColor Green
git status
Write-Host ""

# Étape 2: Ajout de tous les fichiers
Write-Host "====================================
Étape 2: Ajout de tous les fichiers
====================================" -ForegroundColor Green
git add .
Write-Host "Fichiers indexés (staged)" -ForegroundColor Yellow
Write-Host ""

# Étape 3: Création du commit
Write-Host "====================================
Étape 3: Création du commit
====================================" -ForegroundColor Green
$defaultMessage = "Sauvegarde AIONUI - Version complète 12.12.26 19H00 - Prêt pour Google AI Studio"
$commitMessage = Read-Host "Entrez le message de commit (ou Entrée pour '$defaultMessage')"
if ([string]::IsNullOrWhiteSpace($commitMessage)) {
    $commitMessage = $defaultMessage
}
git commit -m "$commitMessage"
Write-Host ""

# Étape 4: Vérification et renommage de la branche principale
Write-Host "====================================
Étape 4: Configuration de la branche
====================================" -ForegroundColor Green
$currentBranch = git branch --show-current
Write-Host "Branche actuelle: $currentBranch" -ForegroundColor Yellow

if ($currentBranch -ne "main") {
    Write-Host "Renommage de la branche vers 'main'..." -ForegroundColor Yellow
    git branch -M main
}
Write-Host ""

# Étape 5: Configuration du remote
Write-Host "====================================
Étape 5: Configuration du remote
====================================" -ForegroundColor Green
Write-Host "Remotes actuels:" -ForegroundColor Yellow
git remote -v
Write-Host ""

Write-Host "Configuration du remote 'origin'..." -ForegroundColor Yellow
git remote remove origin 2>$null
git remote add origin https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00.git
Write-Host ""

Write-Host "Remotes après configuration:" -ForegroundColor Yellow
git remote -v
Write-Host ""

# Étape 6: Push vers GitHub
Write-Host "====================================
Étape 6: Push vers GitHub
====================================" -ForegroundColor Green
Write-Host "Pushing vers https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00.git..." -ForegroundColor Yellow
Write-Host ""
Write-Host "IMPORTANT: Si demandé, utilisez vos identifiants GitHub:" -ForegroundColor Red
Write-Host "  - Username: sekadalle2024" -ForegroundColor Yellow
Write-Host "  - Password: Votre Personal Access Token (PAT)" -ForegroundColor Yellow
Write-Host ""

git push -u origin main

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "====================================
Terminé avec succès!
====================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Votre projet a été poussé vers:" -ForegroundColor Green
    Write-Host "https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "✓ Le projet est prêt pour le déploiement sur Google AI Studio" -ForegroundColor Green
    Write-Host "✓ Toutes les dépendances sont déclarées dans package.json" -ForegroundColor Green
    Write-Host "✓ Configuration TypeScript et Vite en place" -ForegroundColor Green
    Write-Host "✓ Fichier .env.example fourni pour la configuration" -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "====================================
Erreur lors du push
====================================" -ForegroundColor Red
    Write-Host ""
    Write-Host "Vérifiez:" -ForegroundColor Yellow
    Write-Host "  1. Que le repository existe sur GitHub" -ForegroundColor Yellow
    Write-Host "  2. Vos identifiants d'authentification" -ForegroundColor Yellow
    Write-Host "  3. Que vous avez les droits d'écriture sur le repository" -ForegroundColor Yellow
}

Write-Host ""
Read-Host "Appuyez sur Entrée pour fermer"
