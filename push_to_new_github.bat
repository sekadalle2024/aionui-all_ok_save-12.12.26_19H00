@echo off
REM Script de sauvegarde AIONUI vers GitHub
REM URL: https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00.git

echo ======================================================================
echo Sauvegarde AIONUI vers GitHub - aionui-all_ok_save-12.12.26_19H00
echo ======================================================================
echo.

REM Positionnement à la racine du projet
cd /d "h:\e-audit-12-d-c-2026-18-12-47 (1)"
echo Repertoire: %CD%
echo.

REM Exécution du script PowerShell
powershell.exe -ExecutionPolicy Bypass -File ".\push_to_new_github.ps1"

pause
