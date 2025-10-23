# GPS Calculator Server - Documentation Index

## Welcome to the GPS Calculator Server Documentation

This folder contains comprehensive documentation for the GPS Calculator Server backend (Cloudflare Workers implementation).

---

## Quick Start

**New to this project?** Start here:

1. **[DEVELOPMENT.md](./DEVELOPMENT.md)** - Local setup and development workflow
2. **[API.md](./API.md)** - API endpoints and integration
3. **[ARCHITECTURE.md](./ARCHITECTURE.md)** - System design overview

---

## Documentation by Topic

### 🚀 Getting Started

| Document | Purpose | Read Time |
|----------|---------|-----------|
| [DEVELOPMENT.md](./DEVELOPMENT.md) | Local setup, testing, deployment | 15 min |
| [CLOUDFLARE_SETUP.md](./CLOUDFLARE_SETUP.md) | Initial Cloudflare account setup | 10 min |

### 📡 API Documentation

| Document | Purpose | Read Time |
|----------|---------|-----------|
| [API.md](./API.md) | Complete API reference with examples | 20 min |
| Endpoints | POST /api/share, GET /api/share/{id} | - |
| Error Handling | Error codes and retry strategies | - |
| Rate Limiting | Rate limit headers and configuration | - |

### 🏗️ Architecture & Design

| Document | Purpose | Read Time |
|----------|---------|-----------|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System design, data flows, components | 25 min |
| System Overview | High-level architecture diagram | - |
| Component Details | Entry points, handlers, middleware | - |
| Data Structures | Database schema, JSON formats | - |

### 🔒 Security & Rate Limiting

| Document | Purpose | Read Time |
|----------|---------|-----------|
| [SECURITY.md](./SECURITY.md) | Security hardening guide (445 lines) | 30 min |
| [RATE_LIMITING.md](./RATE_LIMITING.md) | Rate limiting implementation | 15 min |
| Input Validation | Coordinate validation, SQL injection prevention | - |
| CORS Configuration | Origin validation, security headers | - |

### 🐛 Operations & Troubleshooting

| Document | Purpose | Read Time |
|----------|---------|-----------|
| [DEVELOPMENT.md](./DEVELOPMENT.md) (Section: Debugging) | Debugging tools and common issues | 10 min |
| [DEVELOPMENT.md](./DEVELOPMENT.md) (Section: Troubleshooting) | Common problems and solutions | 10 min |

---

## File Structure

```
docs/
├── INDEX.md                    ← You are here
├── API.md                      (Complete API reference)
├── ARCHITECTURE.md             (System design)
├── DEVELOPMENT.md              (Development guide)
├── SECURITY.md                 (Security hardening - 445 lines)
├── RATE_LIMITING.md            (Rate limiting documentation)
└── CLOUDFLARE_SETUP.md         (Cloudflare account setup)
```

---

## Documentation Overview

### API.md - Complete API Reference
- **What to learn**: All available endpoints and how to use them
- **Best for**: Frontend developers integrating with the API
- **Key sections**: 
  - Endpoints (POST /api/share, GET /api/share/{id}, POST /api/cleanup)
  - Request/response formats
  - Error codes and handling
  - CORS configuration
  - Rate limiting
  - Code examples

### ARCHITECTURE.md - System Design
- **What to learn**: How the backend is structured and why
- **Best for**: Understanding the overall system
- **Key sections**:
  - High-level architecture diagram
  - Component overview (5 main components)
  - Data flow diagrams
  - Database schema and indexing
  - Rate limiting strategy
  - Security architecture
  - Performance considerations

### DEVELOPMENT.md - Development Guide
- **What to learn**: How to set up, test, and deploy locally
- **Best for**: Backend developers and DevOps
- **Key sections**:
  - Prerequisites and installation
  - Local setup procedure
  - Project structure
  - Development workflow
  - Testing (manual, unit, integration)
  - Debugging and logging
  - Database management
  - Deployment procedures

### SECURITY.md - Security Hardening
- **What to learn**: All security measures implemented
- **Best for**: Security audits and understanding protections
- **Key sections** (445 lines):
  - XSS prevention
  - SQL injection prevention
  - Input validation
  - CORS security
  - Request limits
  - Rate limiting
  - Error handling
  - Security headers
  - Environment configuration
  - Audit trail

### RATE_LIMITING.md - Rate Limiting
- **What to learn**: How rate limiting works and configuration
- **Best for**: Operations and monitoring
- **Key sections**:
  - Rate limit configuration
  - How rate limiting works
  - KV namespace setup
  - Monitoring and alerts
  - Client behavior
  - Configuration options

### CLOUDFLARE_SETUP.md - Initial Setup
- **What to learn**: How to set up Cloudflare account and services
- **Best for**: New projects and deployment setup
- **Key sections**:
  - Cloudflare account creation
  - D1 database setup
  - KV namespace creation
  - Workers configuration

---

## Common Tasks

### I want to...

**...set up locally for development**
→ Read [DEVELOPMENT.md](./DEVELOPMENT.md) - Section: Local Setup

**...integrate the API into frontend**
→ Read [API.md](./API.md) - Section: Endpoints & Examples

**...understand how the backend works**
→ Read [ARCHITECTURE.md](./ARCHITECTURE.md)

**...deploy to production**
→ Read [DEVELOPMENT.md](./DEVELOPMENT.md) - Section: Deployment

**...understand security measures**
→ Read [SECURITY.md](./SECURITY.md)

**...configure rate limiting**
→ Read [RATE_LIMITING.md](./RATE_LIMITING.md)

**...debug an API error**
→ Read [API.md](./API.md) - Section: Error Handling
→ Then [DEVELOPMENT.md](./DEVELOPMENT.md) - Section: Debugging

**...monitor production API**
→ Read [DEVELOPMENT.md](./DEVELOPMENT.md) - Section: Monitoring
→ And [RATE_LIMITING.md](./RATE_LIMITING.md) - Section: Monitoring

**...handle rate limiting in frontend**
→ Read [API.md](./API.md) - Section: Rate Limiting
→ And [RATE_LIMITING.md](./RATE_LIMITING.md) - Section: Client Behavior

---

## Key Concepts

### Rate Limits
- **POST /api/share**: 50 requests/hour (save calculations)
- **GET /api/share/{id}**: 100 requests/hour (retrieve)
- **POST /api/cleanup**: 10 requests/hour (admin)

### Share ID Format
`YYYY-NNNN-XXXX` 
- YYYY = year (2024+)
- NNNN = sequence number
- XXXX = random letters

### Expiration Periods
- `24hr` - 24 hours
- `7days` - 7 days
- `30days` - 30 days

### Main Components
1. **Router** (src/index.js) - Routes requests, applies middleware
2. **Share Handler** (functions/api/share.js) - Saves calculations
3. **Retrieve Handler** (functions/api/share/[id].js) - Gets calculations
4. **Cleanup Handler** (functions/api/cleanup.js) - Removes expired
5. **Rate Limiter** (functions/api/rate-limiter.js) - Limits per IP

---

## Technology Stack

- **Runtime**: Cloudflare Workers (serverless)
- **Database**: D1 (SQLite)
- **Caching/Rate Limiting**: Cloudflare KV
- **Language**: JavaScript (ES6+)
- **Deployment**: Wrangler CLI

---

## Resources

### Official Documentation
- [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/)
- [D1 Database](https://developers.cloudflare.com/d1/)
- [Cloudflare KV](https://developers.cloudflare.com/workers/runtime-apis/kv/)

### External Resources
- [MDN: Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)
- [JSON API Best Practices](https://jsonapi.org/)
- [HTTP Status Codes](https://httpwg.org/specs/rfc9110.html#status.codes)

---

## Documentation Quality

- ✅ 445+ lines of comprehensive security documentation
- ✅ Complete API reference with examples
- ✅ Detailed architecture diagrams and data flows
- ✅ Step-by-step development and deployment guides
- ✅ Security hardening checklist
- ✅ Troubleshooting guide
- ✅ Code examples and curl commands

---

## Version & Updates

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | Oct 23, 2025 | Complete documentation suite |
| - | - | All files organized in docs/ folder |
| - | - | API, Architecture, Development guides |
| - | - | Security and rate limiting docs |

---

## Contributing to Documentation

When updating documentation:

1. Keep files in `docs/` folder (except README.md)
2. Use Markdown format (**.md**)
3. Include a "Last Updated" line at end
4. Link to other docs using relative paths: `[Link](./FILE.md)`
5. Update this INDEX.md if adding new files
6. Use code examples for clarity

---

## Questions?

- **API Questions** → See [API.md](./API.md)
- **Setup Issues** → See [DEVELOPMENT.md](./DEVELOPMENT.md) 
- **Security Concerns** → See [SECURITY.md](./SECURITY.md)
- **Rate Limiting** → See [RATE_LIMITING.md](./RATE_LIMITING.md)
- **Architecture Questions** → See [ARCHITECTURE.md](./ARCHITECTURE.md)

---

**Last Updated**: October 23, 2025
**Total Documentation**: 1000+ lines
**Files**: 7 comprehensive guides
