@echo off
chcp 65001 >nul
echo ======================================================================
echo PUSH AIONUI VERS GITHUB
echo ======================================================================
echo.

cd /d "h:\e-audit-12-d-c-2026-18-12-47 (1)"

REM Supprimer le lock s'il existe
if exist ".git\index.lock" (
    echo Suppression du fichier de lock...
    del /F /Q ".git\index.lock"
    timeout /t 2 /nobreak >nul
)

REM Vérifier si git est initialisé
if not exist ".git" (
    echo [1/6] Initialisation de Git...
    git init
    echo.
) else (
    echo [1/6] Git deja initialise
    echo.
)

REM Configuration utilisateur
echo [2/6] Configuration Git...
git config user.name "sekadalle2024"
git config user.email "sekadalle2024@users.noreply.github.com"
echo.

REM Ajout des fichiers
echo [3/6] Ajout des fichiers...
git add .
if %errorlevel% neq 0 (
    echo ERREUR lors de l'ajout des fichiers!
    pause
    exit /b 1
)
echo Fichiers ajoutes avec succes
echo.

REM Commit
echo [4/6] Creation du commit...
git commit -m "Sauvegarde AIONUI - Version complete 12.12.26 19H00 - Pret pour Google AI Studio"
if %errorlevel% neq 0 (
    echo ERREUR lors du commit!
    pause
    exit /b 1
)
echo Commit cree avec succes
echo.

REM Branche
echo [5/6] Configuration de la branche...
git branch -M main
echo Branche 'main' configuree
echo.

REM Remote
echo [6/6] Configuration du remote...
git remote remove origin 2>nul
git remote add origin https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00.git
echo Remote configure
echo.

echo ======================================================================
echo PRET POUR LE PUSH
echo ======================================================================
echo.
echo Repository: https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00
echo.
echo ATTENTION: Vous allez devoir entrer vos identifiants GitHub:
echo   Username: sekadalle2024
echo   Password: Votre Personal Access Token (PAT)
echo.
pause
echo.
echo Push en cours...
git push -u origin main

if %errorlevel% equ 0 (
    echo.
    echo ======================================================================
    echo SUCCES!
    echo ======================================================================
    echo.
    echo Le code a ete pousse vers GitHub avec succes!
    echo Verifiez sur: https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00
    echo.
) else (
    echo.
    echo ======================================================================
    echo ERREUR LORS DU PUSH
    echo ======================================================================
    echo.
    echo Verifiez vos identifiants et reessayez.
    echo.
)

pause
