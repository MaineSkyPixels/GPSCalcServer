# Rate Limiting Documentation

**Date:** October 23, 2025  
**Feature:** Strict Rate Limiting for Niche Website  
**Status:** ✅ Implemented

---

## Overview

GPS Calculator implements **strict rate limiting for a niche website**. The system prevents abuse and detects suspicious activity with conservative limits based on the assumption that "anything more than a few dozen inquiries per hour is suspect."

### Rate Limits

| Endpoint | Limit | Reason |
|----------|-------|--------|
| `POST /api/share` | 50/hour | Save calculations (resource-intensive) |
| `GET /api/share/{id}` | 100/hour | Retrieve calculations (stateless, lower impact) |
| `POST /api/cleanup` | 10/hour | Cleanup operations (admin-only, should be rare) |

**Total capacity:** ~160 requests/hour per IP address

---

## How It Works

### Technology

- **Storage:** Cloudflare KV Store (distributed key-value database)
- **Granularity:** Per IP address per endpoint
- **Window:** 1 hour rolling window
- **Fail-Safe:** Open on KV errors (doesn't block legitimate traffic if KV unavailable)

### Request Tracking

Each request is tracked by:
```
rate-limit:{endpoint}:{client-ip}
```

Example: `rate-limit:/api/share:192.0.2.1`

### Response Headers

Every response includes rate limit information:

```
X-RateLimit-Limit: 50
X-RateLimit-Remaining: 47
X-RateLimit-Reset: 1729694400
X-RateLimit-Request-Count: 3
Retry-After: 3600
```

---

## Setup Instructions

### 1. Create KV Namespace

```bash
wrangler kv:namespace create "gps-rate-limit"
```

Output:
```
 ✓ Created namespace with ID: a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5
```

### 2. Configure .dev.vars

```bash
# Copy example
cp .dev.vars.example .dev.vars

# Add your KV namespace ID
echo "RATE_LIMIT_KV_ID=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5" >> .dev.vars
```

### 3. Update wrangler.toml

Uncomment the KV namespace binding:

```toml
[[kv_namespaces]]
binding = "RATE_LIMIT_KV"
id = "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5"
preview_id = "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5"
```

### 4. Test Locally

```bash
wrangler dev
```

### 5. Deploy

```bash
# Staging
wrangler deploy --env staging

# Production
wrangler deploy --env production
```

---

## Client Behavior

### Normal Request (Under Limit)

```bash
curl -X POST https://api.yourdomain.com/api/share \
  -H "Content-Type: application/json" \
  -d '{"data":{...},"expirationPeriod":"24hr"}'

# Response: 201 Created
# Headers include: X-RateLimit-Remaining: 49
```

### Rate Limited (Exceeds Limit)

```bash
# After 50 requests in one hour...

# Response: 429 Too Many Requests
{
  "error": "Too Many Requests",
  "message": "Rate limit exceeded: 50 requests per hour for Save calculation",
  "rateLimit": {
    "limit": 50,
    "window": "3600s",
    "remaining": 0,
    "resetAt": "2025-10-23T14:30:00.000Z",
    "resetIn": "3599s"
  },
  "timestamp": "2025-10-23T13:30:01.000Z"
}
```

### Monitoring Rate Limits

Clients should:
1. Check `X-RateLimit-Remaining` after each request
2. Stop making requests when `Remaining: 0`
3. Wait for time specified in `Retry-After` header
4. Resume after `X-RateLimit-Reset` timestamp

---

## Frontend Integration

### Client-Side Handling

```javascript
// After receiving response from /api/share

const remaining = parseInt(response.headers.get('X-RateLimit-Remaining'));
const resetTime = parseInt(response.headers.get('X-RateLimit-Reset'));

if (response.status === 429) {
    const data = await response.json();
    const resetIn = data.rateLimit.resetIn;
    
    showError(`Rate limit exceeded. Try again in ${resetIn}.`);
    disableShareButton(resetTime);
    
} else if (remaining < 10) {
    showWarning(`${remaining} share operations remaining this hour`);
}
```

### Exponential Backoff

```javascript
async function saveWithRetry(calculation, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        const response = await fetch('/api/share', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(calculation)
        });
        
        if (response.status === 429) {
            const data = await response.json();
            const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
            
            console.warn(`Rate limited, retrying in ${delay}ms`);
            await new Promise(r => setTimeout(r, delay));
            continue;
        }
        
        return response;
    }
    throw new Error('Max retries exceeded');
}
```

---

## Monitoring & Debugging

### Check Rate Limit Status

```bash
# Check current request count (requires KV access)
wrangler kv:key list --namespace-id=<your-id>
```

### View Recent Logs

```bash
# Real-time logs
wrangler tail

# Filter for rate limit
wrangler tail --filter 429
```

### Rate Limit Analytics

Monitor with Cloudflare dashboard:
1. Go to Workers Analytics
2. Look for 429 responses
3. Track per-IP patterns
4. Identify potential abuse

---

## Configuration Options

### Adjust Rate Limits

Edit `GPSCalcServer/functions/api/rate-limiter.js`:

```javascript
const RATE_LIMITS = {
    '/api/share': {
        requests: 50,      // Change this
        window: 3600,      // Or this
        description: 'Save calculation'
    },
    // ...
};
```

### Add New Endpoints

```javascript
const RATE_LIMITS = {
    // ... existing ...
    '/api/new-endpoint': {
        requests: 100,
        window: 3600,
        description: 'Description'
    }
};
```

### Adjust Per Environment

```javascript
// Load from environment
const limits = {
    requests: parseInt(process.env.RATE_LIMIT_REQUESTS) || 50,
    window: parseInt(process.env.RATE_LIMIT_WINDOW) || 3600
};
```

---

## Security Considerations

### IP Detection

The system detects client IP from headers (in order):
1. `cf-connecting-ip` (Cloudflare)
2. `x-forwarded-for` (Proxies)
3. `x-real-ip` (Nginx)
4. `unknown` (Fallback)

**Note:** IP spoofing is prevented by Cloudflare's network infrastructure.

### DDoS Protection

Combined with Cloudflare's DDoS protection:
- **Layer 1:** Cloudflare blocks obvious DDoS
- **Layer 2:** Our rate limiting catches sophisticated attacks
- **Layer 3:** Monitor for patterns

### Privacy

Rate limit tracking stores:
- Client IP address (temporary, TTL: 1 hour + 60s)
- Request count
- Reset time
- Endpoint path

No personal data beyond IP address. Automatically expires.

---

## Troubleshooting

### KV Namespace Not Found

**Problem:** Getting 500 errors after deployment

**Solution:**
```bash
# Verify KV exists
wrangler kv:namespace list

# Check binding in wrangler.toml
# Should match: binding = "RATE_LIMIT_KV"

# Redeploy
wrangler deploy
```

### Rate Limits Too Strict

**Problem:** Legitimate users getting 429 errors

**Solution:**
1. Check actual traffic patterns
2. Adjust limits in rate-limiter.js
3. Test in staging first
4. Redeploy

### Rate Limits Not Working

**Problem:** No rate limiting occurring

**Solution:**
1. Check if KV binding is configured
2. Check if `env.RATE_LIMIT_KV` is present
3. Look for errors: `wrangler tail`
4. Falls back to no limiting if KV unavailable (fail-safe)

---

## Performance Impact

| Operation | Time | Impact |
|-----------|------|--------|
| IP detection | <0.1ms | Negligible |
| KV lookup | ~5-10ms | Minor |
| Rate check | <0.2ms | Negligible |
| Total overhead | <20ms | Acceptable |

---

## HTTP Status Codes

### Rate Limit Responses

| Code | Meaning | When |
|------|---------|------|
| 200 | OK | Request accepted, under limit |
| 201 | Created | Calculation saved, under limit |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Server Error | KV or internal error (falls back to no limit) |

---

## Future Enhancements

1. **Per-User Limits:** Optional auth layer for better tracking
2. **Tiered Limits:** Different limits for different user tiers
3. **Burst Allowance:** Allow temporary bursts with recovery
4. **Geographic Limits:** Different limits per region
5. **Advanced Analytics:** Dashboard showing traffic patterns

---

## References

- [Cloudflare KV Documentation](https://developers.cloudflare.com/workers/runtime-apis/kv/)
- [Rate Limiting Best Practices](https://cloud.google.com/architecture/rate-limiting-strategies-techniques)
- [RFC 6585 - HTTP Status Code 429](https://tools.ietf.org/html/rfc6585)
- [X-RateLimit Headers Standard](https://github.com/RateLimit/RateLimit-Headers)

---

**Implementation:** October 23, 2025  
**Status:** ✅ Production Ready  
**Next Review:** Q1 2026
