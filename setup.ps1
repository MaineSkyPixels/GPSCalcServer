# GPS Calculator Server Setup Script
# This script sets up the D1 database and configures the Cloudflare Workers project

Write-Host "🚀 Setting up GPS Calculator Server..." -ForegroundColor Green

# Check if Wrangler is installed
try {
    $wranglerVersion = wrangler --version
    Write-Host "✅ Wrangler found: $wranglerVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Wrangler not found. Please install it first:" -ForegroundColor Red
    Write-Host "   npm install -g wrangler" -ForegroundColor Yellow
    Write-Host "   Then run: wrangler login" -ForegroundColor Yellow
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

Write-Host "`n📊 Creating D1 database..." -ForegroundColor Cyan

# Create D1 database
try {
    $dbResult = wrangler d1 create gps-calculations
    Write-Host "✅ Database created successfully!" -ForegroundColor Green
    
    # Extract database ID from the output
    $dbId = ($dbResult | Select-String "database_id.*=.*""([^""]+)""").Matches[0].Groups[1].Value
    
    if ($dbId) {
        Write-Host "📝 Database ID: $dbId" -ForegroundColor Yellow
        Write-Host "`n🔧 Updating wrangler.toml..." -ForegroundColor Cyan
        
        # Update wrangler.toml with the database ID
        $wranglerContent = Get-Content "wrangler.toml" -Raw
        $updatedContent = $wranglerContent -replace "database_id = ""YOUR_DATABASE_ID_HERE""", "database_id = ""$dbId"""
        Set-Content "wrangler.toml" $updatedContent
        
        Write-Host "✅ wrangler.toml updated with database ID" -ForegroundColor Green
    } else {
        Write-Host "⚠️  Could not extract database ID from output. Please update wrangler.toml manually." -ForegroundColor Yellow
        Write-Host "   Look for the database_id in the output above." -ForegroundColor Yellow
    }
    
} catch {
    Write-Host "❌ Failed to create database. Error:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

Write-Host "`n📋 Executing database schema..." -ForegroundColor Cyan

# Execute the schema
try {
    wrangler d1 execute gps-calculations --file=schema.sql
    Write-Host "✅ Database schema created successfully!" -ForegroundColor Green
} catch {
    Write-Host "❌ Failed to execute schema. Error:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host "`nYou may need to run this manually:" -ForegroundColor Yellow
    Write-Host "   wrangler d1 execute gps-calculations --file=schema.sql" -ForegroundColor Yellow
}

Write-Host "`n🎯 Next steps:" -ForegroundColor Cyan
Write-Host "1. Update the API URL in your frontend storage-manager.js" -ForegroundColor White
Write-Host "2. Deploy the backend: wrangler deploy" -ForegroundColor White
Write-Host "3. Test the API endpoints" -ForegroundColor White
Write-Host "`n📚 For more information, see README.md" -ForegroundColor Cyan

Write-Host "`n✅ Setup complete!" -ForegroundColor Green
