Write-Host "=== Push multi-commits vers GitHub ===" -ForegroundColor Cyan

# Partie 1 : Code Client (src/client)
Write-Host "`n[1/6] Code Client..." -ForegroundColor Yellow
git add "src/client"
git commit -m "feat: add client source code (React app)"
git push origin main
Start-Sleep -Seconds 3

# Partie 2 : Configuration et fichiers root
Write-Host "`n[2/6] Configuration..." -ForegroundColor Yellow
git add "*.json" "*.ts" "*.js" "*.cjs" "*.yml" "*.yaml" "*.md" "*.txt" ".*" "*.html"
git commit -m "chore: add configuration files"
git push origin main
Start-Sleep -Seconds 3

# Partie 3 : Scripts et Patches
Write-Host "`n[3/6] Scripts et Patches..." -ForegroundColor Yellow
git add "scripts" "patches" "*.py" "*.bat" "*.ps1" "*.sh"
git commit -m "chore: add scripts and patches"
git push origin main
Start-Sleep -Seconds 3

# Partie 4 : Assets (public + resources)
Write-Host "`n[4/6] Assets..." -ForegroundColor Yellow
git add "public" "resources"
git commit -m "feat: add assets and resources (no videos)"
git push origin main
Start-Sleep -Seconds 3

# Partie 5 : Backend et Services
Write-Host "`n[5/6] Backend et Services..." -ForegroundColor Yellow
git add "netlify" "py_backend" "n8n" "n8n-server" "n8n-server-multi-workflow" "server"
git commit -m "feat: add backend and services"
git push origin main
Start-Sleep -Seconds 3

# Partie 6 : Documentation et Dossiers restants
Write-Host "`n[6/6] Documentation..." -ForegroundColor Yellow
git add "Doc*" ".agents" ".aionui" ".aistudio" ".claude" ".gemini" ".github" ".specify"
git add "assistant" "docs" "examples" "homebrew" "Migration*" "probleme*" "skills"
git commit -m "docs: add documentation and config folders"
git push origin main

Write-Host "`n=== Push terminé avec succès ! ===" -ForegroundColor Green
