# Cloudflare Setup Guide

Complete step-by-step guide for setting up the GPS Calculator Server on Cloudflare.

## 📋 Prerequisites

- [Cloudflare Account](https://cloudflare.com) (free tier works)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) installed
- [Node.js](https://nodejs.org/) 18+ installed

## 🔐 Step 1: Cloudflare Account Setup

1. **Create Account**:
   - Go to [cloudflare.com](https://cloudflare.com)
   - Sign up for a free account
   - Verify your email address

2. **Get API Token** (optional, for advanced usage):
   - Go to "My Profile" → "API Tokens"
   - Create a custom token with Workers permissions

## 🛠️ Step 2: Install Wrangler CLI

```bash
# Install globally
npm install -g wrangler

# Verify installation
wrangler --version
```

## 🔑 Step 3: Authenticate Wrangler

```bash
# Login to Cloudflare
wrangler login

# This will open your browser to authenticate
# Follow the prompts to complete authentication
```

## 🗄️ Step 4: Create D1 Database

### Option A: Using Setup Script (Recommended)

```powershell
# Run the automated setup
.\setup.ps1
```

### Option B: Manual Setup

```bash
# Create D1 database
wrangler d1 create gps-calculations

# Note the database ID from the output
# Example: database_id = "abc123def456ghi789"

# Execute the schema
wrangler d1 execute gps-calculations --file=schema.sql

# Verify database was created
wrangler d1 list
```

## ⚙️ Step 5: Configure Wrangler

1. **Update `wrangler.toml`**:
   ```toml
   # Replace YOUR_DATABASE_ID_HERE with the actual ID from step 4
   [[d1_databases]]
   binding = "DB"
   database_name = "gps-calculations"
   database_id = "your-actual-database-id-here"
   ```

2. **Verify configuration**:
   ```bash
   wrangler whoami
   wrangler d1 list
   ```

## 🚀 Step 6: Deploy to Cloudflare

### First Deployment

```bash
# Deploy to Cloudflare Workers
wrangler deploy

# Note the deployment URL from the output
# Example: https://gps-calc-server.your-subdomain.workers.dev
```

### Verify Deployment

```bash
# Check deployment status
wrangler deployments list

# View logs
wrangler tail
```

## 🌐 Step 7: Configure Custom Domain (Optional)

### Option A: Using Cloudflare Dashboard

1. **Add Domain**:
   - Go to Cloudflare Dashboard
   - Add your domain (e.g., `api.gpscalc.com`)
   - Follow DNS setup instructions

2. **Configure Worker Route**:
   - Go to Workers & Pages → Routes
   - Add route: `api.gpscalc.com/*`
   - Select your worker: `gps-calc-server`

### Option B: Using Wrangler

```bash
# Add custom domain
wrangler custom-domains add api.gpscalc.com

# Update wrangler.toml
# Add to [env.production]:
# routes = ["api.gpscalc.com/*"]
```

## 🔧 Step 8: Environment Configuration

### Production Environment

1. **Update API URLs** in your frontend:
   ```javascript
   // In storage-manager.js
   const API_BASE_URL = 'https://gps-calc-server.your-subdomain.workers.dev';
   ```

2. **Test API Endpoints**:
   ```bash
   # Test share endpoint
   curl -X POST https://your-worker-url.workers.dev/api/share \
     -H "Content-Type: application/json" \
     -d '{"data":{"test":"data"},"expirationPeriod":"24hr"}'
   ```

### Staging Environment (Optional)

```bash
# Deploy to staging
wrangler deploy --env staging

# Test staging
curl -X POST https://staging-worker-url.workers.dev/api/share \
  -H "Content-Type: application/json" \
  -d '{"data":{"test":"data"},"expirationPeriod":"24hr"}'
```

## 📊 Step 9: Monitoring Setup

### View Logs

```bash
# Real-time logs
wrangler tail

# Specific function logs
wrangler tail --format=pretty

# Logs with timestamps
wrangler tail --format=json
```

### Cloudflare Dashboard

1. **Workers & Pages**:
   - View deployment status
   - Monitor requests and errors
   - Check performance metrics

2. **D1 Database**:
   - View database size
   - Monitor query performance
   - Check storage usage

3. **Analytics**:
   - Request volume
   - Error rates
   - Geographic distribution

## 🔄 Step 10: Automated Deployment

### GitHub Integration

1. **Connect Repository**:
   - Go to Cloudflare Dashboard
   - Workers & Pages → Create application
   - Connect to GitHub repository

2. **Configure Build**:
   - Build command: (leave empty)
   - Build output directory: (leave empty)
   - Root directory: `/`

3. **Deploy Settings**:
   - Branch: `main`
   - Auto-deploy: `On`

### Manual Deployment

```bash
# Deploy to production
wrangler deploy

# Deploy to staging
wrangler deploy --env staging

# Deploy with specific version
wrangler deploy --compatibility-date 2024-01-01
```

## 🧪 Step 11: Testing

### Test Database

```bash
# Check database connection
wrangler d1 execute gps-calculations --command="SELECT COUNT(*) FROM calculations"

# Test data insertion
wrangler d1 execute gps-calculations --command="INSERT INTO calculations (share_id, data, expires_at, created_at) VALUES ('test-123', '{\"test\":\"data\"}', 9999999999999, 1234567890)"

# Clean up test data
wrangler d1 execute gps-calculations --command="DELETE FROM calculations WHERE share_id = 'test-123'"
```

### Test API Endpoints

```bash
# Test share endpoint
curl -X POST https://your-worker-url.workers.dev/api/share \
  -H "Content-Type: application/json" \
  -d '{
    "data": {
      "coordinates": [{"lat": 44.473424, "lon": -70.888627, "elevation": 500}],
      "results": {"statistics2D": {"min": 0.001}},
      "settings": {"unitSystem": "meters"}
    },
    "expirationPeriod": "24hr"
  }'

# Test retrieval (use shareId from above response)
curl https://your-worker-url.workers.dev/api/share/2025-1022-ABCD

# Test cleanup
curl -X POST https://your-worker-url.workers.dev/api/cleanup
```

## 🚨 Troubleshooting

### Common Issues

1. **"Database not found"**:
   ```bash
   # Check if database exists
   wrangler d1 list
   
   # Verify database ID in wrangler.toml
   cat wrangler.toml | grep database_id
   ```

2. **"Not logged in"**:
   ```bash
   # Re-authenticate
   wrangler login
   
   # Check current user
   wrangler whoami
   ```

3. **"Deployment failed"**:
   ```bash
   # Check wrangler.toml syntax
   wrangler dev
   
   # View detailed error
   wrangler deploy --verbose
   ```

4. **"CORS errors"**:
   - Check CORS headers in functions
   - Verify frontend domain is allowed
   - Test with curl to isolate frontend issues

### Debug Commands

```bash
# Check configuration
wrangler whoami
wrangler d1 list
wrangler deployments list

# Test locally
wrangler dev

# View logs
wrangler tail --format=pretty

# Check database
wrangler d1 info gps-calculations
```

### Getting Help

- **Cloudflare Docs**: [developers.cloudflare.com/workers](https://developers.cloudflare.com/workers/)
- **D1 Database**: [developers.cloudflare.com/d1](https://developers.cloudflare.com/d1/)
- **Wrangler CLI**: [developers.cloudflare.com/workers/wrangler](https://developers.cloudflare.com/workers/wrangler/)
- **GitHub Issues**: [github.com/MaineSkyPixels/GPSCalcServer/issues](https://github.com/MaineSkyPixels/GPSCalcServer/issues)

## ✅ Verification Checklist

- [ ] Cloudflare account created and verified
- [ ] Wrangler CLI installed and authenticated
- [ ] D1 database created with correct schema
- [ ] `wrangler.toml` configured with database ID
- [ ] Worker deployed successfully
- [ ] API endpoints responding correctly
- [ ] Frontend updated with new API URL
- [ ] End-to-end sharing functionality working
- [ ] Monitoring and logging configured
- [ ] Custom domain configured (if applicable)

## 🎉 Success!

Your GPS Calculator Server is now running on Cloudflare Workers with D1 database! 

The backend is ready to handle sharing requests from your GPS Calculator frontend application.

---

**Need help?** Check the [troubleshooting section](#-troubleshooting) or open an issue on GitHub.
