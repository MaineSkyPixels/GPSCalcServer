# GPS Calculator Server - Architecture Documentation

## Overview

The GPS Calculator Server is a serverless backend built on Cloudflare Workers with a D1 SQLite database. It provides a stateless API for saving, retrieving, and managing GPS coordinate calculations shared from the frontend.

---

## System Architecture

### High-Level Design

```
┌─────────────────────────────────────────────────────────────┐
│                     Browser Client                          │
│          (GPS Coordinate Calculator Frontend)               │
└────────────────────────┬────────────────────────────────────┘
                         │
                   HTTPS Requests
                         │
        ┌────────────────┴─────────────────┐
        │                                  │
   CORS Preflight                    API Endpoints
        │                                  │
        ▼                                  ▼
┌──────────────────────────────────────────────────────────────┐
│         Cloudflare Workers (Serverless Functions)           │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              index.js (Router)                       │   │
│  │  - Route requests to appropriate handlers            │   │
│  │  - Apply rate limiting middleware                    │   │
│  │  - Handle CORS preflight                            │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │         Functions Layer                              │   │
│  │  ┌──────────────────────────────────────────────┐   │   │
│  │  │ share.js (POST /api/share)                  │   │   │
│  │  │ - Validate input coordinates                 │   │   │
│  │  │ - Generate unique share IDs                  │   │   │
│  │  │ - Serialize calculation data                 │   │   │
│  │  │ - Insert into database                       │   │   │
│  │  └──────────────────────────────────────────────┘   │   │
│  │  ┌──────────────────────────────────────────────┐   │   │
│  │  │ [id].js (GET /api/share/{id})                │   │   │
│  │  │ - Validate share ID format                   │   │   │
│  │  │ - Query database by share ID                 │   │   │
│  │  │ - Check expiration                           │   │   │
│  │  │ - Parse stored JSON data                     │   │   │
│  │  │ - Return calculation                         │   │   │
│  │  └──────────────────────────────────────────────┘   │   │
│  │  ┌──────────────────────────────────────────────┐   │   │
│  │  │ cleanup.js (POST /api/cleanup)               │   │   │
│  │  │ - Query expired records                       │   │   │
│  │  │ - Delete expired calculations                │   │   │
│  │  │ - Return deletion count                       │   │   │
│  │  └──────────────────────────────────────────────┘   │   │
│  │  ┌──────────────────────────────────────────────┐   │   │
│  │  │ rate-limiter.js (Middleware)                 │   │   │
│  │  │ - Extract client IP                          │   │   │
│  │  │ - Check KV store for rate limits             │   │   │
│  │  │ - Track request counts                        │   │   │
│  │  │ - Generate rate limit headers                │   │   │
│  │  └──────────────────────────────────────────────┘   │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────┬──────────────────────────────┬──────────────────┘
              │                              │
     D1 SQLite Database          Cloudflare KV Store
     - calculations table        - Rate limit tracking
     - indexes on share_id       - Per-IP request counts
     - indexes on expires_at     - Sliding 1-hour window
```

---

## Component Overview

### 1. Entry Point - `src/index.js`

**Purpose**: Route incoming requests to appropriate handlers and apply middleware.

**Responsibilities**:
- Route requests based on method and path
- Apply rate limiting middleware
- Attach rate limit headers to responses
- Handle OPTIONS (CORS preflight)
- Serve root endpoint with metadata

**Key Functions**:
```javascript
export default {
  async fetch(request, env, ctx) {
    // 1. Apply rate limiting
    // 2. Route to handler
    // 3. Attach rate limit headers
    // 4. Return response
  }
}
```

### 2. Share Handler - `functions/api/share.js`

**Purpose**: Handle POST /api/share requests to save calculations.

**Responsibilities**:
- Validate request payload
- Validate coordinate data
- Generate unique share IDs
- Insert into database
- Return share ID and expiration

**Key Functions**:
```javascript
// Main entry
async fetch(request, env, ctx)

// Validation
function validateRequestSize(request)
function validateCalculationData(data)

// ID Generation
async function generateUniqueShareId(env, maxRetries)
function generateShareId()

// Database
async function insertCalculation(env, shareId, data, expiresAt)

// Utility
function getCorsHeaders(request, env)
function sendError(status, error, message, details)
```

**Data Flow**:
```
Request Body → Validation → Share ID Generation → DB Insert → Response
```

### 3. Retrieve Handler - `functions/api/share/[id].js`

**Purpose**: Handle GET /api/share/{id} requests to retrieve calculations.

**Responsibilities**:
- Validate share ID format
- Query database
- Check expiration
- Parse stored data
- Return calculation data

**Key Functions**:
```javascript
// Main entry
async fetch(request, env, ctx)

// Validation
function isValidShareId(shareId)

// Database
async function getCalculation(env, shareId)

// Cleanup (background)
async function deleteExpiredCalculation(env, shareId, ctx)

// Utility
function getCorsHeaders(request, env)
function sendError(status, error, message)
```

**Data Flow**:
```
Share ID → Validation → DB Query → Expiration Check → 
Parse JSON → Response (or delete & 404)
```

### 4. Cleanup Handler - `functions/api/cleanup.js`

**Purpose**: Handle POST /api/cleanup requests to remove expired calculations.

**Responsibilities**:
- Query expired records
- Delete old calculations
- Return deletion statistics
- Track last cleanup time

**Key Functions**:
```javascript
// Main entry
async fetch(request, env, ctx)

// Cleanup
async function cleanupExpired(env)

// Utility
function getCorsHeaders(request, env)
function sendError(status, error, message)
```

### 5. Rate Limiter - `functions/api/rate-limiter.js`

**Purpose**: Implement per-IP rate limiting using Cloudflare KV.

**Responsibilities**:
- Extract client IP address
- Check KV store for request history
- Increment counters
- Generate rate limit headers
- Return 429 if exceeded

**Key Functions**:
```javascript
// Main middleware
async function rateLimiterMiddleware(request, env)

// Rate limiting logic
async function checkRateLimit(kv, ip, path, config)

// IP detection
function getClientIp(request)

// Headers
function getRateLimitHeaders(limitData, config)
function attachRateLimitHeaders(response, headers)

// Configuration
function getRateLimitConfig(path)
```

**Configuration**:
```javascript
const RATE_LIMITS = {
  '/api/share': { requests: 50, window: 3600 },
  '/api/share/*': { requests: 100, window: 3600 },
  '/api/cleanup': { requests: 10, window: 3600 }
}
```

---

## Data Flow Diagrams

### Save Calculation Flow

```
┌─ User submits calculation in frontend
│
├─ JavaScript serializes coordinates
│
├─ Fetch POST /api/share with JSON body
│
├─ Cloudflare Worker receives request
│
├─ Rate limiter checks IP against KV store
│  ├─ If rate limited → return 429
│  └─ If OK → continue
│
├─ Validate request size (< 10MB)
│
├─ Validate coordinate data
│  ├─ Check latitude (-90 to 90)
│  ├─ Check longitude (-180 to 180)
│  ├─ Check elevation (-11000 to 11000)
│  ├─ Check count (1-8 items)
│  └─ If invalid → return 400
│
├─ Generate unique share ID
│  ├─ Generate: YYYY-NNNN-XXXX
│  ├─ Check DB for collision
│  ├─ If collision → retry with exponential backoff
│  └─ If unique → use ID
│
├─ Serialize calculation data to JSON
│
├─ Calculate expiration timestamp
│
├─ Insert into D1 database
│  ├─ INSERT calculations (share_id, data, expires_at)
│  └─ If insert fails → return 500
│
├─ Return response with share ID
│
└─ Frontend generates shareable link
```

### Retrieve Calculation Flow

```
┌─ User opens shared link with ?share=YYYY-NNNN-XXXX
│
├─ Frontend extracts share ID from URL
│
├─ Fetch GET /api/share/YYYY-NNNN-XXXX
│
├─ Cloudflare Worker receives request
│
├─ Rate limiter checks IP
│  ├─ If rate limited → return 429
│  └─ If OK → continue
│
├─ Validate share ID format
│  ├─ Must match YYYY-NNNN-XXXX pattern
│  ├─ Year must be valid (2024+)
│  └─ If invalid → return 404
│
├─ Query D1 database
│  └─ SELECT * FROM calculations WHERE share_id = ?
│
├─ Check if record exists
│  ├─ If not found → return 404
│  └─ If found → continue
│
├─ Check expiration
│  ├─ If expired → delete record (background job)
│  ├─ If expired → return 404
│  └─ If not expired → continue
│
├─ Parse stored JSON data
│
├─ Return calculation data
│
└─ Frontend loads coordinates and displays
```

---

## Database Schema

### Table: `calculations`

```sql
CREATE TABLE calculations (
  id INTEGER PRIMARY KEY,
  share_id TEXT UNIQUE NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_share_id ON calculations(share_id);
CREATE INDEX idx_expires_at ON calculations(expires_at);
```

**Columns**:
- `id` - Auto-incrementing primary key
- `share_id` - Unique share identifier (YYYY-NNNN-XXXX format)
- `data` - JSON-serialized calculation data
- `created_at` - Unix timestamp when created (ms)
- `expires_at` - Unix timestamp when record expires (ms)

**Indexes**:
- `share_id` - For fast lookups by share ID (GET requests)
- `expires_at` - For efficient cleanup of expired records

### Sample Data

```json
{
  "share_id": "2025-0042-XYZA",
  "data": {
    "coordinates": [
      {"lat": 45.5, "lon": -70.3, "name": "Portland, ME"},
      {"lat": 42.3, "lon": -71.1, "name": "Boston, MA"}
    ],
    "name": "Northeast Cities"
  },
  "created_at": 1729619427000,
  "expires_at": 1729705827000
}
```

---

## Rate Limiting Strategy

### KV Store Structure

```
Key: `ratelimit:{ip}:{endpoint}`
Value: {
  count: number,
  resetTime: number,
  requestedAt: number[]
}
```

### Algorithm

1. **Extract IP** from `CF-Connecting-IP` header
2. **Build KV key**: `ratelimit:{ip}:{endpoint}`
3. **Get current KV value** for this IP/endpoint
4. **Check if window expired**:
   - If `resetTime` < current time → reset counter to 0
   - If `resetTime` >= current time → continue
5. **Increment counter**
6. **Check limit**:
   - If `count >= limit` → return 429
   - If `count < limit` → continue
7. **Update KV**:
   - Increment counter
   - Set TTL to window duration (1 hour)
8. **Attach headers** to response:
   - `X-RateLimit-Limit`: 50
   - `X-RateLimit-Remaining`: 49
   - `X-RateLimit-Reset`: unix timestamp

### Rate Limits

| Endpoint | Limit | Window | Per | Reason |
|----------|-------|--------|-----|--------|
| POST /api/share | 50 | 1 hour | IP | Save is resource-intensive |
| GET /api/share/{id} | 100 | 1 hour | IP | Stateless retrieval |
| POST /api/cleanup | 10 | 1 hour | IP | Admin endpoint |

---

## Security Architecture

### Input Validation

**Frontend**:
1. Validate coordinates exist
2. Check ranges (-90 to 90 lat, -180 to 180 lon)
3. Validate elevation if present (±11000m)
4. Limit to 8 coordinates
5. Sanitize calculation name (no HTML/scripts)

**Backend** (defensive):
1. Validate request size (< 10MB)
2. Validate data size (< 5MB)
3. Validate coordinate ranges
4. Validate count (1-8)
5. Validate elevation range
6. Check data types
7. Sanitize strings
8. Reject anything malformed

### SQL Injection Prevention

Using prepared statements with parameterized queries:

```javascript
// ✅ SAFE - Prepared statement
db.prepare('SELECT * FROM calculations WHERE share_id = ?').bind(shareId)

// ❌ UNSAFE - String concatenation
db.prepare(`SELECT * FROM calculations WHERE share_id = '${shareId}'`)
```

### XSS Prevention

**Frontend**:
- No `innerHTML` for user data
- Use `textContent` or `createElement`/`appendChild`
- Sanitize calculation names

**Backend**:
- JSON responses (not HTML)
- Data validated before storage
- No template execution

### CORS Security

**Implementation**:
- Validate origin header
- Support whitelist via environment variable
- Default to wildcard for development
- Restrict in production

```javascript
const corsOriginsEnv = env.CORS_ORIGINS || '*';
const allowedOrigins = corsOriginsEnv === '*' 
  ? ['*'] 
  : corsOriginsEnv.split(',').map(o => o.trim());
```

### Rate Limiting Security

- Per-IP tracking (prevents single user from exhausting quota)
- Short window (1 hour - matches expected usage)
- Strict limits for niche website (50/100/10)
- KV TTL prevents stale data accumulation

---

## Error Handling

### Error Response Format

```json
{
  "error": "error_code",
  "message": "Human-readable description",
  "details": { "field": "value" }
}
```

### Error Codes

| Code | Status | Description |
|------|--------|-------------|
| `invalid_coordinates` | 400 | Coordinate validation failed |
| `invalid_expiration` | 400 | Invalid expiration period |
| `data_too_large` | 413 | Payload exceeds limits |
| `rate_limited` | 429 | Too many requests from IP |
| `not_found` | 404 | Share ID doesn't exist |
| `expired` | 404 | Calculation has expired |
| `server_error` | 500 | Internal server error |

### Retry Strategy

Clients should implement exponential backoff for 5xx errors:

```javascript
async function retry(fn, maxAttempts = 3) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === maxAttempts - 1) throw err;
      const delay = Math.pow(2, attempt) * 1000;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}
```

---

## Performance Considerations

### Database

**Indexing Strategy**:
- `share_id` - Indexed for fast GET lookups (most frequent)
- `expires_at` - Indexed for cleanup queries

**Query Patterns**:
- `SELECT * FROM calculations WHERE share_id = ?` (indexed)
- `SELECT * FROM calculations WHERE expires_at < ?` (indexed)

### Cloudflare Workers

**Advantages**:
- Global edge deployment
- Automatic scaling
- No cold starts
- Integrated with Cloudflare network

**Limitations**:
- 10 second request timeout
- 128MB memory
- Must be stateless
- Limited to JavaScript

### KV Store

**Usage**:
- Rate limiting: ~500 bytes per IP per endpoint
- ~100,000 simultaneous users: ~50MB total
- Automatic expiration via TTL

---

## Deployment Architecture

### Environment Configuration

**Production**:
- `DATABASE_ID`: D1 database ID
- `RATE_LIMIT_KV_ID`: KV namespace for rate limiting
- `CORS_ORIGINS`: Allowed origins (comma-separated)

**Development** (.dev.vars):
```
DATABASE_ID=your-db-id
RATE_LIMIT_KV_ID=your-kv-id
CORS_ORIGINS=http://localhost:*,https://maineskypixels.github.io
```

### CI/CD Flow

```
┌─ Commit to main branch
│
├─ GitHub Actions trigger
│
├─ Install dependencies
│
├─ Run tests (if any)
│
├─ Build (if needed)
│
├─ Deploy to Cloudflare Workers
│
├─ Bind D1 database
│
├─ Bind KV namespace
│
└─ Rollback on failure
```

---

## Scalability

### Database

- D1 is managed SQLite
- Handles millions of small records
- Automatic backups
- Limited by Cloudflare's infrastructure

### Rate Limiting

- KV store distributes across edge locations
- Per-IP tracking prevents abuse
- Sliding window prevents bursts

### Request Handling

- Workers auto-scale per request
- Global distribution ensures low latency
- No single point of failure

---

## Monitoring & Observability

### Available Metrics

Via `wrangler tail`:
- Request logs with timing
- Error logs with stack traces
- Rate limit activity
- Database errors

### Recommended Monitoring

1. **Error Rate**: Track 5xx errors
2. **Rate Limit Hits**: Monitor 429 responses
3. **Latency**: Track response times
4. **Database**: Monitor query performance
5. **Uptime**: Ping API endpoint

### Logging Best Practices

```javascript
console.log(`[${new Date().toISOString()}] ${level}: ${message}`, details);
```

---

## Future Considerations

### Potential Improvements

1. **Caching**: Add CDN caching for popular shares
2. **Analytics**: Track usage patterns
3. **Webhooks**: Notify on expiration
4. **Encryption**: Encrypt sensitive data
5. **Versioning**: Support multiple API versions
6. **Batch Operations**: Allow bulk uploads

### Scalability Roadmap

1. **Phase 1** (Current): Edge deployment with KV
2. **Phase 2**: Add analytics/monitoring
3. **Phase 3**: Implement advanced caching
4. **Phase 4**: Support authentication/accounts

---

**Last Updated**: October 23, 2025
**Version**: 1.0.0
