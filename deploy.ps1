# GPS Calculator Server Deployment Script
# This script deploys the Cloudflare Workers backend

param(
    [string]$Environment = "production",
    [switch]$DryRun = $false
)

Write-Host "🚀 Deploying GPS Calculator Server..." -ForegroundColor Green
Write-Host "Environment: $Environment" -ForegroundColor Cyan

# Check if Wrangler is installed
try {
    $wranglerVersion = wrangler --version
    Write-Host "✅ Wrangler found: $wranglerVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Wrangler not found. Please install it first:" -ForegroundColor Red
    Write-Host "   npm install -g wrangler" -ForegroundColor Yellow
    exit 1
}

# Check if user is logged in
try {
    $whoami = wrangler whoami
    Write-Host "✅ Logged in as: $whoami" -ForegroundColor Green
} catch {
    Write-Host "❌ Not logged in to Cloudflare. Please run:" -ForegroundColor Red
    Write-Host "   wrangler login" -ForegroundColor Yellow
    exit 1
}

# Validate wrangler.toml
if (-not (Test-Path "wrangler.toml")) {
    Write-Host "❌ wrangler.toml not found. Please run setup.ps1 first." -ForegroundColor Red
    exit 1
}

# Check if database ID is configured
$wranglerContent = Get-Content "wrangler.toml" -Raw
if ($wranglerContent -match "database_id = ""YOUR_DATABASE_ID_HERE""") {
    Write-Host "❌ Database ID not configured. Please run setup.ps1 first." -ForegroundColor Red
    exit 1
}

Write-Host "`n🔍 Pre-deployment checks..." -ForegroundColor Cyan

# Check if functions directory exists
if (-not (Test-Path "functions")) {
    Write-Host "❌ functions directory not found" -ForegroundColor Red
    exit 1
}

# Check if API endpoints exist
$requiredFiles = @(
    "functions/api/share.js",
    "functions/api/share/[id].js",
    "functions/api/cleanup.js"
)

foreach ($file in $requiredFiles) {
    if (-not (Test-Path $file)) {
        Write-Host "❌ Required file not found: $file" -ForegroundColor Red
        exit 1
    }
}

Write-Host "✅ All required files found" -ForegroundColor Green

# Check if schema exists
if (-not (Test-Path "schema.sql")) {
    Write-Host "❌ schema.sql not found" -ForegroundColor Red
    exit 1
}

Write-Host "✅ Schema file found" -ForegroundColor Green

if ($DryRun) {
    Write-Host "`n🔍 Dry run mode - would deploy to $Environment" -ForegroundColor Yellow
    Write-Host "To actually deploy, run: .\deploy.ps1 -Environment $Environment" -ForegroundColor Yellow
    exit 0
}

Write-Host "`n📦 Deploying to Cloudflare..." -ForegroundColor Cyan

try {
    if ($Environment -eq "production") {
        wrangler deploy
    } else {
        wrangler deploy --env $Environment
    }
    
    Write-Host "`n✅ Deployment successful!" -ForegroundColor Green
    Write-Host "`n🎯 Next steps:" -ForegroundColor Cyan
    Write-Host "1. Test the API endpoints" -ForegroundColor White
    Write-Host "2. Update your frontend to use the new API URL" -ForegroundColor White
    Write-Host "3. Monitor logs with: wrangler tail" -ForegroundColor White
    
} catch {
    Write-Host "`n❌ Deployment failed. Error:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host "`nTry running with -DryRun to check configuration first." -ForegroundColor Yellow
    exit 1
}

Write-Host "`n📚 For more information, see README.md" -ForegroundColor Cyan
