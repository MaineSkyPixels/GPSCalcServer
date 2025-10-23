# GPS Calculator Server - Development Guide

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Local Setup](#local-setup)
3. [Project Structure](#project-structure)
4. [Development Workflow](#development-workflow)
5. [Testing](#testing)
6. [Debugging](#debugging)
7. [Database Management](#database-management)
8. [Deployment](#deployment)
9. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Software

- **Node.js** 18+ ([download](https://nodejs.org))
- **npm** 9+ (comes with Node.js)
- **Wrangler CLI** 4+ ([docs](https://developers.cloudflare.com/workers/wrangler/install-and-update/))
- **Git** ([download](https://git-scm.com))

### Cloudflare Account Setup

1. Create a Cloudflare account at https://dash.cloudflare.com
2. Create a D1 database:
   ```bash
   wrangler d1 create gps-calculations
   ```
3. Create a KV namespace:
   ```bash
   wrangler kv:namespace create gps-rate-limit
   wrangler kv:namespace create gps-rate-limit --preview
   ```
4. Note the database ID and KV namespace IDs

### Installation

```bash
# Clone the repository
git clone https://github.com/MaineSkyPixels/GPSCalcServer.git
cd GPSCalcServer

# Install dependencies
npm install

# Install wrangler globally (optional but recommended)
npm install -g wrangler
```

---

## Local Setup

### 1. Environment Configuration

Create `.dev.vars` file:

```bash
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars` with your credentials:

```env
# Database Configuration
DATABASE_ID=your-d1-database-id

# Rate Limiting
RATE_LIMIT_KV_ID=your-kv-namespace-id

# CORS Configuration (development)
CORS_ORIGINS=http://localhost:*,http://127.0.0.1:*,https://maineskypixels.github.io

# Frontend URL (for testing)
FRONTEND_URL=http://localhost:8000
```

### 2. Initialize Database

```bash
# Create schema
wrangler d1 execute gps-calculations --file schema.sql --local

# Verify tables were created
wrangler d1 execute gps-calculations --command "SELECT name FROM sqlite_master WHERE type='table';" --local
```

### 3. Start Development Server

```bash
# Start local Cloudflare Workers development server
wrangler dev

# Output:
# ⛅️ wrangler 4.44.0
# ───────────────────────────
# ▶ Starting local server...
# ✓ Listening on http://localhost:8787
```

### 4. Test API Locally

```bash
# In another terminal
curl http://localhost:8787/

# Response:
# {"message":"GPS Calculator Server API","version":"1.0.0",...}
```

---

## Project Structure

```
GPSCalcServer/
├── src/
│   └── index.js              # Entry point & router
├── functions/
│   └── api/
│       ├── share.js          # POST /api/share handler
│       ├── rate-limiter.js   # Rate limiting middleware
│       └── share/
│           └── [id].js       # GET /api/share/{id} handler
├── docs/                     # Documentation (this folder)
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── DEVELOPMENT.md
│   ├── DATABASE.md
│   └── DEPLOYMENT.md
├── schema.sql                # Database schema
├── wrangler.toml             # Cloudflare Workers configuration
├── .dev.vars.example         # Environment variables template
├── package.json              # Node.js dependencies
└── README.md                 # Project overview
```

### Key Files

| File | Purpose |
|------|---------|
| `src/index.js` | Request routing and middleware |
| `functions/api/share.js` | Save calculation endpoint |
| `functions/api/share/[id].js` | Retrieve calculation endpoint |
| `functions/api/rate-limiter.js` | Rate limiting logic |
| `schema.sql` | Database DDL |
| `wrangler.toml` | Workers config |

---

## Development Workflow

### 1. Creating a New Endpoint

**Step 1**: Create the file

```javascript
// functions/api/mynewfeature.js
export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    try {
      const data = await request.json();
      // Implementation here
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (err) {
      console.error('Error:', err);
      return new Response(JSON.stringify({ error: 'Server error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }
};
```

**Step 2**: Add route in `src/index.js`

```javascript
else if (path === '/api/mynewfeature' && request.method === 'POST') {
  const { default: handler } = await import('../functions/api/mynewfeature.js');
  response = await handler.fetch(request, env, ctx);
}
```

**Step 3**: Test locally

```bash
curl -X POST http://localhost:8787/api/mynewfeature \
  -H "Content-Type: application/json" \
  -d '{...}'
```

### 2. Modifying Existing Code

```bash
# 1. Make changes to files in src/ or functions/
# 2. Development server auto-reloads
# 3. Test the changes
# 4. Check console for errors
```

### 3. Adding Dependencies

```bash
npm install package-name

# Update wrangler.toml if needed for specific bindings
```

---

## Testing

### Manual Testing

#### Test Save Endpoint

```bash
curl -X POST http://localhost:8787/api/share \
  -H "Content-Type: application/json" \
  -d '{
    "data": {
      "coordinates": [
        {"lat": 45.5, "lon": -70.3, "name": "Test"}
      ],
      "name": "Test Calculation"
    },
    "expirationPeriod": "24hr"
  }'
```

#### Test Retrieve Endpoint

```bash
# Replace SHARE_ID with actual ID from save response
curl http://localhost:8787/api/share/SHARE_ID
```

#### Test Rate Limiting

```bash
# Make 51 requests (should be limited at 50)
for i in {1..51}; do
  curl -X POST http://localhost:8787/api/share \
    -H "Content-Type: application/json" \
    -H "X-Forwarded-For: 192.168.1.1" \
    -d '{"data":{"coordinates":[{"lat":45,"lon":-70}]},"expirationPeriod":"24hr"}' \
    -i | grep -E "HTTP|x-ratelimit"
done
```

### Unit Testing

Create test file `tests/share.test.js`:

```javascript
import { describe, it, expect, beforeEach } from '@jest/globals';

describe('Share Endpoint', () => {
  let env;

  beforeEach(async () => {
    // Setup test environment
    env = {
      DB: {
        prepare: () => ({ /* mock */ })
      }
    };
  });

  it('should save a calculation', async () => {
    const request = new Request('http://localhost:8787/api/share', {
      method: 'POST',
      body: JSON.stringify({
        data: { coordinates: [{ lat: 45, lon: -70 }] },
        expirationPeriod: '24hr'
      })
    });

    // Test implementation
  });

  it('should reject invalid coordinates', async () => {
    // Test implementation
  });
});
```

Run tests:

```bash
npm test
```

### Integration Testing

Test the full flow:

```bash
#!/bin/bash

# 1. Save a calculation
RESPONSE=$(curl -s -X POST http://localhost:8787/api/share \
  -H "Content-Type: application/json" \
  -d '{
    "data": {
      "coordinates": [
        {"lat": 45.5, "lon": -70.3},
        {"lat": 42.3, "lon": -71.1}
      ],
      "name": "Test Cities"
    },
    "expirationPeriod": "24hr"
  }')

SHARE_ID=$(echo $RESPONSE | grep -o '"shareId":"[^"]*' | cut -d'"' -f4)
echo "Share ID: $SHARE_ID"

# 2. Retrieve the calculation
curl -s http://localhost:8787/api/share/$SHARE_ID | jq .

# 3. Verify data matches
echo "Verification complete"
```

---

## Debugging

### Enable Verbose Logging

Add to code:

```javascript
console.log('Debug info:', { request, data, result });
```

### View Logs

```bash
# Development logs
wrangler dev --log-level debug

# Tail production logs
wrangler tail
```

### Common Issues

#### Database Connection Error

```
Error: Database not bound
```

**Solution**: Ensure `DATABASE_ID` is in `.dev.vars`

```bash
echo "DATABASE_ID=your-id" >> .dev.vars
```

#### Rate Limiting Not Working

```
Error: RATE_LIMIT_KV undefined
```

**Solution**: Create KV namespace and add to `.dev.vars`

```bash
wrangler kv:namespace create gps-rate-limit
# Get ID from output, add to .dev.vars
```

#### Port Already in Use

```
Error: listen EADDRINUSE :::8787
```

**Solution**: Use different port

```bash
wrangler dev --ip 127.0.0.1 --port 8788
```

### Debugging Tools

**Browser DevTools**:
```javascript
// Add breakpoints in Chrome DevTools (if using Node debugger)
node --inspect-brk ./node_modules/.bin/wrangler dev
```

**Console Output**:
```javascript
console.error('Error details:', {
  status: response.status,
  headers: Object.fromEntries(response.headers),
  body: await response.json()
});
```

---

## Database Management

### Schema

View current schema:

```bash
wrangler d1 execute gps-calculations --command ".schema" --local
```

### Create Tables

```bash
wrangler d1 execute gps-calculations --file schema.sql --local
```

### Query Data

```bash
# Count records
wrangler d1 execute gps-calculations \
  --command "SELECT COUNT(*) as count FROM calculations;" \
  --local

# View recent saves
wrangler d1 execute gps-calculations \
  --command "SELECT share_id, created_at FROM calculations ORDER BY created_at DESC LIMIT 10;" \
  --local

# Check expiring calculations
wrangler d1 execute gps-calculations \
  --command "SELECT share_id, expires_at FROM calculations WHERE expires_at < datetime('now', '+1 hour');" \
  --local
```

### Backup Data

```bash
# Export data to JSON
wrangler d1 execute gps-calculations \
  --command "SELECT * FROM calculations;" \
  --local > backup.json
```

### Reset Database

```bash
# Delete all data
wrangler d1 execute gps-calculations \
  --command "DELETE FROM calculations;" \
  --local

# Or recreate schema
wrangler d1 execute gps-calculations \
  --command "DROP TABLE IF EXISTS calculations;" \
  --local

wrangler d1 execute gps-calculations --file schema.sql --local
```

---

## Deployment

### Prerequisites

- Cloudflare account
- D1 database created
- KV namespace created
- GitHub repository connected

### Deploy to Staging

```bash
# 1. Create staging environment in wrangler.toml
[env.staging]
name = "gps-calc-server-staging"

# 2. Deploy to staging
wrangler deploy --env staging

# 3. Test staging API
curl https://gps-calc-server-staging.maine-sky-pixels.workers.dev/
```

### Deploy to Production

```bash
# 1. Test locally first
wrangler dev

# 2. Review changes
git diff

# 3. Commit changes
git add .
git commit -m "Description of changes"

# 4. Deploy to production
wrangler deploy

# 5. Verify
curl https://gps-calc-server.maine-sky-pixels.workers.dev/

# 6. Monitor for errors
wrangler tail
```

### Rollback

If deployment causes issues:

```bash
# View deployment history
wrangler deployments list

# Rollback to previous version
wrangler deployments rollback

# Or manually redeploy previous commit
git revert HEAD
git push origin main
wrangler deploy
```

---

## Security Checklist

Before deploying:

- [ ] No secrets in code (all in .dev.vars or secrets)
- [ ] Input validation on all endpoints
- [ ] CORS origins configured properly
- [ ] Rate limiting enabled
- [ ] Error messages don't leak sensitive info
- [ ] SQL injection prevention (use prepared statements)
- [ ] No console.log of sensitive data
- [ ] Request/response size limits enforced

### Setting Secrets

```bash
# Add a production secret
wrangler secret put SECRET_NAME

# Then access in code
const secret = env.SECRET_NAME;
```

---

## Performance Optimization

### Database

```javascript
// ✅ Good - Uses index
db.prepare('SELECT * FROM calculations WHERE share_id = ?').bind(id)

// ❌ Bad - Full table scan
db.prepare('SELECT * FROM calculations WHERE data LIKE ?').bind('%pattern%')
```

### Caching

```javascript
// Cache response if appropriate
const cacheControl = 'public, max-age=3600';
response.headers.set('Cache-Control', cacheControl);
```

### Monitoring Performance

```bash
# View response times
wrangler tail --status 200-299
```

---

## Code Quality

### Linting

```bash
npm run lint
```

### Formatting

```bash
npm run format
```

### Standards

- Use camelCase for variables
- Use PascalCase for classes
- Use UPPER_SNAKE_CASE for constants
- Add JSDoc comments for public functions
- Keep functions under 50 lines
- Handle all error cases

---

## Troubleshooting

### Issue: Worker Script is Too Large

**Solution**: Reduce bundle size
- Remove unused code
- Use tree-shaking
- Lazy load modules

### Issue: Database Queries Too Slow

**Solution**: Add indexes
```sql
CREATE INDEX idx_field ON table(field);
```

### Issue: KV Store Not Syncing

**Solution**: Check TTL and namespace configuration
```bash
wrangler kv:namespace list
wrangler kv:key list --namespace-id=your-id
```

### Issue: CORS Errors in Frontend

**Solution**: Verify CORS configuration
```bash
# Check headers in response
curl -i -X OPTIONS http://localhost:8787/api/share

# Verify CORS_ORIGINS setting
echo $CORS_ORIGINS
```

---

## Resources

- [Cloudflare Workers Docs](https://developers.cloudflare.com/workers/)
- [Wrangler CLI Reference](https://developers.cloudflare.com/workers/wrangler/commands/)
- [D1 Documentation](https://developers.cloudflare.com/d1/)
- [KV Documentation](https://developers.cloudflare.com/workers/runtime-apis/kv/)
- [JavaScript Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)

---

**Last Updated**: October 23, 2025
**Version**: 1.0.0
