# GPS Calculator Server - API Documentation

## Overview

The GPS Calculator Server is a Cloudflare Workers-based API that provides endpoints for saving, retrieving, and managing GPS coordinate calculations. All endpoints are RESTful and return JSON responses.

**Base URL**: `https://gps-calc-server.maine-sky-pixels.workers.dev`

**Current Version**: 1.0.0

**Rate Limiting**: Enabled per IP address with configurable limits

---

## Table of Contents

1. [Authentication](#authentication)
2. [Endpoints](#endpoints)
3. [Data Structures](#data-structures)
4. [Error Handling](#error-handling)
5. [Rate Limiting](#rate-limiting)
6. [CORS Configuration](#cors-configuration)
7. [Examples](#examples)

---

## Authentication

The API is **public and requires no authentication**. However, rate limiting is applied per IP address to prevent abuse.

**Security Notes**:
- Shared calculations are not password-protected
- Share IDs should be kept confidential
- Calculations expire after the specified period (default: 24 hours)
- No user accounts or tracking

---

## Endpoints

### 1. Root Endpoint - GET /

Returns API metadata and rate limiting configuration.

#### Request

```http
GET / HTTP/1.1
Host: gps-calc-server.maine-sky-pixels.workers.dev
```

#### Response

```json
{
  "message": "GPS Calculator Server API",
  "version": "1.0.0",
  "rateLimiting": {
    "enabled": true,
    "POST /api/share": "50 requests/hour",
    "GET /api/share/{id}": "100 requests/hour",
    "POST /api/cleanup": "10 requests/hour"
  },
  "endpoints": {
    "POST /api/share": "Save calculation for sharing",
    "GET /api/share/{id}": "Retrieve shared calculation",
    "POST /api/cleanup": "Clean up expired calculations"
  }
}
```

#### Status Codes

- `200 OK` - Success

---

### 2. Save Calculation - POST /api/share

Saves a calculation to the database and generates a shareable link.

#### Request

```http
POST /api/share HTTP/1.1
Host: gps-calc-server.maine-sky-pixels.workers.dev
Content-Type: application/json
Origin: https://maineskypixels.github.io
```

#### Request Body

```json
{
  "data": {
    "coordinates": [
      {
        "lat": 45.5,
        "lon": -70.3,
        "name": "Point A",
        "elev": 150
      }
    ],
    "name": "My GPS Calculation"
  },
  "expirationPeriod": "24hr"
}
```

#### Request Body Schema

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `data` | object | Yes | The calculation data object |
| `data.coordinates` | array | Yes | Array of coordinate objects (1-8 items) |
| `data.coordinates[].lat` | number | Yes | Latitude (-90 to 90) |
| `data.coordinates[].lon` | number | Yes | Longitude (-180 to 180) |
| `data.coordinates[].name` | string | No | User-defined coordinate name |
| `data.coordinates[].elev` | number | No | Elevation in meters (±11000m max) |
| `data.name` | string | No | Calculation name |
| `expirationPeriod` | string | Yes | Expiration: "24hr", "7days", "30days" |

#### Response

```json
{
  "shareId": "2025-0001-ABCD",
  "expiresAt": 1729705827000,
  "url": "https://maineskypixels.github.io/GPS-Calc/?share=2025-0001-ABCD"
}
```

#### Response Schema

| Field | Type | Description |
|-------|------|-------------|
| `shareId` | string | Format: `YYYY-NNNN-XXXX` (year-sequence-randomLetters) |
| `expiresAt` | number | Unix timestamp in milliseconds |
| `url` | string | Complete sharing URL for frontend |

#### Status Codes

- `200 OK` - Calculation saved successfully
- `400 Bad Request` - Invalid request format or data
- `413 Payload Too Large` - Request exceeds size limits
- `429 Too Many Requests` - Rate limit exceeded
- `500 Internal Server Error` - Server error

#### Error Response

```json
{
  "error": "Invalid coordinates",
  "message": "Latitude must be between -90 and 90",
  "details": {
    "field": "coordinates[0].lat",
    "value": 95,
    "constraint": "-90 <= lat <= 90"
  }
}
```

#### Request Size Limits

- Maximum request size: 10 MB
- Maximum data payload: 5 MB
- Maximum coordinates: 8 items

#### Validation Rules

**Coordinates**:
- Latitude: -90 to 90
- Longitude: -180 to 180
- Count: 1 to 8 items
- Elevation (if present): -11000 to 11000 meters
- Each coordinate must have valid `lat` and `lon` (required)

**Calculation Data**:
- Name: Max 255 characters
- Sanitized: No HTML/script content allowed

**Expiration Period**:
- `24hr` - 24 hours (86,400 seconds)
- `7days` - 7 days (604,800 seconds)
- `30days` - 30 days (2,592,000 seconds)

---

### 3. Retrieve Calculation - GET /api/share/{id}

Retrieves a previously shared calculation by its share ID.

#### Request

```http
GET /api/share/2025-0001-ABCD HTTP/1.1
Host: gps-calc-server.maine-sky-pixels.workers.dev
Origin: https://maineskypixels.github.io
```

#### URL Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | string | Share ID (format: `YYYY-NNNN-XXXX`) |

#### Response

```json
{
  "shareId": "2025-0001-ABCD",
  "data": {
    "coordinates": [
      {
        "lat": 45.5,
        "lon": -70.3,
        "name": "Point A",
        "elev": 150
      }
    ],
    "name": "My GPS Calculation"
  },
  "savedAt": 1729619427000,
  "expiresAt": 1729705827000
}
```

#### Status Codes

- `200 OK` - Calculation retrieved successfully
- `404 Not Found` - Share ID not found or expired
- `429 Too Many Requests` - Rate limit exceeded
- `500 Internal Server Error` - Server error

#### Error Response - Expired

```json
{
  "error": "Calculation expired",
  "message": "The shared calculation has expired and been deleted",
  "details": {
    "shareId": "2025-0001-ABCD",
    "expiredAt": 1729705827000
  }
}
```

#### Error Response - Not Found

```json
{
  "error": "Not found",
  "message": "Share ID does not exist",
  "shareId": "2025-0001-ABCD"
}
```

#### Response Headers

| Header | Value | Description |
|--------|-------|-------------|
| `Cache-Control` | `no-store, no-cache, must-revalidate` | Prevent caching |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME-type sniffing |
| `X-RateLimit-Limit` | `100` | Rate limit per hour |
| `X-RateLimit-Remaining` | `99` | Requests remaining |
| `X-RateLimit-Reset` | `1729619527` | Unix timestamp when limit resets |

---

### 4. Cleanup Expired - POST /api/cleanup

Admin endpoint to manually trigger cleanup of expired calculations.

#### Request

```http
POST /api/cleanup HTTP/1.1
Host: gps-calc-server.maine-sky-pixels.workers.dev
Content-Type: application/json
```

#### Request Body

```json
{
  "force": false
}
```

#### Request Body Schema

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `force` | boolean | false | Force immediate cleanup regardless of last run |

#### Response

```json
{
  "success": true,
  "message": "Cleanup completed",
  "details": {
    "deletedCount": 42,
    "lastRun": 1729619427000,
    "nextRun": 1729705827000
  }
}
```

#### Response Schema

| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | Whether cleanup succeeded |
| `message` | string | Status message |
| `details.deletedCount` | number | Number of expired records deleted |
| `details.lastRun` | number | Previous cleanup timestamp |
| `details.nextRun` | number | Estimated next cleanup timestamp |

#### Status Codes

- `200 OK` - Cleanup completed
- `429 Too Many Requests` - Rate limit exceeded (very strict for this endpoint)
- `500 Internal Server Error` - Server error

#### Rate Limiting Note

The cleanup endpoint has a strict rate limit of **10 requests/hour** to prevent abuse. This is an administrative endpoint and should not be called frequently.

---

## Data Structures

### Coordinate Object

```json
{
  "lat": 45.5,
  "lon": -70.3,
  "name": "Point A",
  "elev": 150
}
```

**Fields**:
- `lat` (number, required): Latitude -90 to 90
- `lon` (number, required): Longitude -180 to 180
- `name` (string, optional): User-friendly name, max 100 chars
- `elev` (number, optional): Elevation in meters, ±11000m max

### Calculation Data Object

```json
{
  "coordinates": [...],
  "name": "My Calculation"
}
```

**Fields**:
- `coordinates` (array, required): 1-8 coordinate objects
- `name` (string, optional): Calculation name, max 255 chars

### Share Response Object

```json
{
  "shareId": "2025-0001-ABCD",
  "data": {...},
  "savedAt": 1729619427000,
  "expiresAt": 1729705827000
}
```

**Fields**:
- `shareId` (string): Unique share ID
- `data` (object): The calculation data
- `savedAt` (number): Creation timestamp (ms)
- `expiresAt` (number): Expiration timestamp (ms)

---

## Error Handling

### Standard Error Response

```json
{
  "error": "error_code",
  "message": "Human-readable error message",
  "details": {}
}
```

### Common Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `invalid_request` | 400 | Malformed request JSON |
| `invalid_coordinates` | 400 | Invalid coordinate values |
| `invalid_expiration` | 400 | Invalid expiration period |
| `data_too_large` | 413 | Payload exceeds size limits |
| `rate_limited` | 429 | Too many requests from this IP |
| `not_found` | 404 | Share ID doesn't exist |
| `expired` | 404 | Calculation has expired |
| `server_error` | 500 | Internal server error |

### Retry Strategy

For `5xx` errors, implement exponential backoff:

```javascript
async function retryRequest(url, options, maxRetries = 3) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (response.ok || response.status < 500) {
        return response;
      }
      // Server error, retry
      const delay = Math.pow(2, attempt) * 1000; // 1s, 2s, 4s
      await new Promise(resolve => setTimeout(resolve, delay));
    } catch (err) {
      if (attempt === maxRetries - 1) throw err;
    }
  }
}
```

---

## Rate Limiting

### Limits by Endpoint

| Endpoint | Limit | Window | Reason |
|----------|-------|--------|--------|
| `POST /api/share` | 50/hour | Per IP | Niche website, save is resource-intensive |
| `GET /api/share/{id}` | 100/hour | Per IP | Stateless, lower impact |
| `POST /api/cleanup` | 10/hour | Per IP | Admin endpoint, should be rare |

### Rate Limit Headers

Every response includes rate limit information:

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 87
X-RateLimit-Reset: 1729619527
```

### Rate Limit Exceeded Response

```json
{
  "error": "rate_limited",
  "message": "Too many requests. Please try again later.",
  "details": {
    "resetAt": 1729619527000,
    "secondsUntilReset": 120
  }
}
```

HTTP Status: `429 Too Many Requests`

---

## CORS Configuration

### Allowed Origins

By default: `*` (all origins allowed)

For production, restrict via `CORS_ORIGINS` environment variable:

```
CORS_ORIGINS=https://maineskypixels.github.io,https://gps-calculator.com
```

### CORS Headers

All responses include:

```http
Access-Control-Allow-Origin: https://maineskypixels.github.io
Access-Control-Allow-Methods: POST, GET, OPTIONS
Access-Control-Allow-Headers: Content-Type
Access-Control-Max-Age: 86400
```

### Preflight Requests

OPTIONS requests are automatically handled:

```http
OPTIONS /api/share HTTP/1.1
```

Returns 200 with CORS headers.

---

## Examples

### Example 1: Save a Calculation

**Request**:
```bash
curl -X POST https://gps-calc-server.maine-sky-pixels.workers.dev/api/share \
  -H "Content-Type: application/json" \
  -H "Origin: https://maineskypixels.github.io" \
  -d '{
    "data": {
      "coordinates": [
        {"lat": 45.5, "lon": -70.3, "name": "Portland, ME"},
        {"lat": 42.3, "lon": -71.1, "name": "Boston, MA"}
      ],
      "name": "Northeast Cities"
    },
    "expirationPeriod": "24hr"
  }'
```

**Response**:
```json
{
  "shareId": "2025-0042-XYZA",
  "expiresAt": 1729705827000,
  "url": "https://maineskypixels.github.io/GPS-Calc/?share=2025-0042-XYZA"
}
```

### Example 2: Retrieve a Calculation

**Request**:
```bash
curl https://gps-calc-server.maine-sky-pixels.workers.dev/api/share/2025-0042-XYZA \
  -H "Origin: https://maineskypixels.github.io"
```

**Response**:
```json
{
  "shareId": "2025-0042-XYZA",
  "data": {
    "coordinates": [
      {"lat": 45.5, "lon": -70.3, "name": "Portland, ME"},
      {"lat": 42.3, "lon": -71.1, "name": "Boston, MA"}
    ],
    "name": "Northeast Cities"
  },
  "savedAt": 1729619427000,
  "expiresAt": 1729705827000
}
```

### Example 3: Handle Rate Limiting

**Request** (51st request within an hour):
```bash
curl -X POST https://gps-calc-server.maine-sky-pixels.workers.dev/api/share \
  -H "Content-Type: application/json" \
  -d '{"data": {...}, "expirationPeriod": "24hr"}'
```

**Response** (429):
```json
{
  "error": "rate_limited",
  "message": "Too many requests. Please try again later.",
  "details": {
    "resetAt": 1729619527000,
    "secondsUntilReset": 120
  }
}
```

### Example 4: Validation Error

**Request** (invalid latitude):
```bash
curl -X POST https://gps-calc-server.maine-sky-pixels.workers.dev/api/share \
  -H "Content-Type: application/json" \
  -d '{
    "data": {
      "coordinates": [{"lat": 95, "lon": -70}],
      "name": "Invalid"
    },
    "expirationPeriod": "24hr"
  }'
```

**Response** (400):
```json
{
  "error": "invalid_coordinates",
  "message": "Latitude must be between -90 and 90",
  "details": {
    "field": "coordinates[0].lat",
    "value": 95,
    "constraint": "-90 <= lat <= 90"
  }
}
```

---

## Best Practices

### Frontend Integration

1. **Check rate limit headers** before making requests
2. **Implement exponential backoff** for retries
3. **Cache retrieved calculations** locally
4. **Validate coordinates** before sending
5. **Handle 404 responses** gracefully (expired calculations)

### Error Handling

```javascript
try {
  const response = await fetch(url, options);
  
  if (!response.ok) {
    if (response.status === 429) {
      // Rate limited - wait before retry
      const resetTime = response.headers.get('X-RateLimit-Reset');
      console.warn(`Rate limited until ${new Date(resetTime * 1000)}`);
    } else if (response.status === 404) {
      // Calculation expired or not found
      console.error('Calculation not found or expired');
    } else {
      // Other error
      const error = await response.json();
      console.error('API error:', error.message);
    }
  }
} catch (err) {
  console.error('Network error:', err);
}
```

### Production Considerations

- Monitor rate limiting patterns for unusual activity
- Set up alerts for 5xx errors
- Implement request logging
- Use analytics to track API usage
- Consider caching frequent requests
- Monitor database performance

---

**Last Updated**: October 23, 2025
**API Version**: 1.0.0
