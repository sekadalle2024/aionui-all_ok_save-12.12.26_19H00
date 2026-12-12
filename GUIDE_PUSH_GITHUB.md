# Guide de Push vers GitHub - AIONUI

## 🎯 Objectif
Pousser le projet AIONUI vers le repository GitHub :  
**https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00.git**

---

## 🚀 Méthode Rapide (Recommandée)

### Option 1 : Script Windows Batch
Double-cliquez sur le fichier :
```
push_to_new_github.bat
```

### Option 2 : Script PowerShell
Ouvrez PowerShell dans le dossier du projet et exécutez :
```powershell
.\push_to_new_github.ps1
```

---

## 📝 Ce que font les scripts

1. **Initialisation Git** (si nécessaire)
   - Crée un dépôt Git local si pas déjà présent
   
2. **Ajout des fichiers**
   - Ajoute tous les fichiers du projet (sauf ceux dans .gitignore)
   
3. **Création du commit**
   - Propose un message par défaut : "Sauvegarde AIONUI - Version complète 12.12.26 19H00 - Prêt pour Google AI Studio"
   - Vous pouvez personnaliser le message ou appuyer sur Entrée
   
4. **Configuration de la branche**
   - Renomme la branche en "main" si nécessaire
   
5. **Configuration du remote**
   - Ajoute le repository GitHub comme "origin"
   
6. **Push vers GitHub**
   - Pousse tous les fichiers vers GitHub

---

## 🔐 Authentification GitHub

Lorsque le script vous demande vos identifiants :

### Username
```
sekadalle2024
```

### Password
⚠️ **NE PAS utiliser votre mot de passe GitHub classique !**

Utilisez un **Personal Access Token (PAT)** :

#### Comment créer un PAT ?
1. Allez sur https://github.com/settings/tokens
2. Cliquez sur "Generate new token (classic)"
3. Donnez un nom : "AIONUI Push"
4. Cochez les permissions :
   - ✅ `repo` (Full control of private repositories)
5. Cliquez sur "Generate token"
6. **COPIEZ le token** (il ne sera plus affiché !)
7. Utilisez ce token comme mot de passe

---

## 🔄 Méthode Manuelle (Alternative)

Si vous préférez exécuter les commandes manuellement :

```bash
# 1. Aller dans le dossier du projet
cd "h:\e-audit-12-d-c-2026-18-12-47 (1)"

# 2. Initialiser Git (si pas déjà fait)
git init

# 3. Ajouter tous les fichiers
git add .

# 4. Créer un commit
git commit -m "Sauvegarde AIONUI - Version complète 12.12.26 19H00"

# 5. Renommer la branche en main
git branch -M main

# 6. Ajouter le remote
git remote add origin https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00.git

# 7. Pousser vers GitHub
git push -u origin main
```

---

## ⚠️ Résolution de Problèmes

### Erreur : "remote origin already exists"
```bash
git remote remove origin
git remote add origin https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00.git
git push -u origin main
```

### Erreur : "Authentication failed"
- Vérifiez que vous utilisez bien le **Personal Access Token** et pas votre mot de passe
- Vérifiez que le token a les bonnes permissions (`repo`)
- Vérifiez que le token n'a pas expiré

### Erreur : "Repository not found"
1. Vérifiez que le repository existe sur GitHub
2. Allez sur https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00
3. Si le repository n'existe pas, créez-le :
   - Allez sur https://github.com/new
   - Nom : `aionui-all_ok_save-12.12.26_19H00`
   - Type : Public ou Private (selon vos préférences)
   - **NE PAS** cocher "Initialize with README"
   - Cliquez sur "Create repository"

### Erreur : "rejected - non-fast-forward"
Le repository distant contient des commits que vous n'avez pas localement.

**Solution 1** (Recommandée si le repository distant est vide ou obsolète) :
```bash
git push -u origin main --force
```

**Solution 2** (Si vous voulez fusionner) :
```bash
git pull origin main --allow-unrelated-histories
git push -u origin main
```

---

## 📦 Fichiers qui seront poussés

### ✅ Inclus
- Code source (src/, server/)
- Configuration (package.json, tsconfig.json, etc.)
- Documentation (README.md, .env.example)
- Scripts Python utilitaires
- Dossiers de documentation

### ❌ Exclus (via .gitignore)
- node_modules/
- dist/
- build/
- .env (fichiers secrets)
- *.log

---

## ✅ Vérification Post-Push

Après le push, vérifiez sur GitHub :

1. Allez sur https://github.com/sekadalle2024/aionui-all_ok_save-12.12.26_19H00
2. Vérifiez que les fichiers sont présents :
   - ✅ package.json
   - ✅ server.ts
   - ✅ src/
   - ✅ README.md
   - ✅ .env.example
3. Vérifiez qu'il n'y a PAS de :
   - ❌ node_modules/
   - ❌ .env (avec vos secrets)

---

## 🎓 Différences avec les scripts précédents

### Scripts dans "Doc push to github"
- Adaptés pour le repository `g:\Aionui_client`
- URL : AIONUI_V13_19.11.26_OK_CHAT_PERSISTENCE_ISOLATION

### Nouveaux scripts
- ✅ Adaptés pour `h:\e-audit-12-d-c-2026-18-12-47 (1)`
- ✅ URL : aionui-all_ok_save-12.12.26_19H00
- ✅ Initialisation automatique de Git si nécessaire
- ✅ Renommage automatique de la branche en "main"
- ✅ Messages d'aide améliorés

---

## 🚀 Après le Push : Déploiement sur Google AI Studio

Une fois le push effectué avec succès :

1. Allez sur https://aistudio.google.com/
2. Créez une nouvelle application
3. Connectez votre repository GitHub
4. Configurez les variables d'environnement (Secrets) :
   - `GEMINI_API_KEY`
   - `N8N_RAG_WEBHOOK_URL`
5. Déployez !

Voir le fichier `VERIFICATION_DEPLOIEMENT.md` pour plus de détails.

---

**Besoin d'aide ?**
- Consultez `VERIFICATION_DEPLOIEMENT.md` pour la checklist complète
- Consultez `Doc push to github/MEMO_COMPLET_PUSH_GITHUB.md` pour plus d'exemples
