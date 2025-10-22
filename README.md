# GPS Calculator Server

A Cloudflare Workers backend API for sharing and storing GPS calculations. This server provides endpoints for the [GPS Calculator](https://github.com/MaineSkyPixels/GPS-Calc) frontend application.

## 🏗️ Architecture

- **Frontend**: [GPS Calculator](https://github.com/MaineSkyPixels/GPS-Calc) - Static site hosted on GitHub Pages or Cloudflare Pages
- **Backend**: This repository - Cloudflare Workers with D1 database
- **Database**: Cloudflare D1 (SQLite) for storing shared calculations
- **Deployment**: Cloudflare Workers (serverless)

## ✨ Features

- **Share Calculations**: Generate unique share IDs for GPS calculations
- **Expiration Management**: Automatic cleanup of expired calculations
- **CORS Support**: Cross-origin requests from frontend
- **RESTful API**: Clean, simple endpoints
- **Rate Limiting**: Built-in protection against abuse
- **Monitoring**: Cloudflare analytics and logging

## 🚀 Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 18+ 
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/): `npm install -g wrangler`
- [Cloudflare Account](https://cloudflare.com) (free tier works)

### Setup

1. **Clone and install**:
   ```bash
   git clone https://github.com/MaineSkyPixels/GPSCalcServer.git
   cd GPSCalcServer
   ```

2. **Authenticate with Cloudflare**:
   ```bash
   wrangler login
   ```

3. **Run setup script** (Windows):
   ```powershell
   .\setup.ps1
   ```
   
   Or manually:
   ```bash
   # Create D1 database
   wrangler d1 create gps-calculations
   
   # Execute schema
   wrangler d1 execute gps-calculations --file=schema.sql
   
   # Update wrangler.toml with the database ID
   ```

4. **Deploy**:
   ```bash
   wrangler deploy
   ```

## 📚 API Endpoints

### POST `/api/share`

Save a GPS calculation for sharing.

**Request Body**:
```json
{
  "data": {
    "coordinates": [...],
    "results": {...},
    "settings": {...}
  },
  "expirationPeriod": "24hr"
}
```

**Response**:
```json
{
  "shareId": "2025-1022-ABCD",
  "expiresAt": 1700000000000,
  "url": "https://api.gpscalc.example.com/api/share/2025-1022-ABCD",
  "message": "Calculation saved successfully"
}
```

**Expiration Periods**: `1hr`, `24hr`, `3days`, `7days`, `14days`

### GET `/api/share/{id}`

Retrieve a shared calculation.

**Response**:
```json
{
  "data": {
    "coordinates": [...],
    "results": {...},
    "settings": {...}
  },
  "shareId": "2025-1022-ABCD",
  "createdAt": 1700000000000,
  "expiresAt": 1700000000000,
  "message": "Calculation retrieved successfully"
}
```

**Status Codes**:
- `200` - Success
- `400` - Invalid share ID format
- `404` - Calculation not found
- `410` - Calculation expired

### POST `/api/cleanup`

Manually trigger cleanup of expired calculations.

**Response**:
```json
{
  "deletedCount": 15,
  "message": "Successfully deleted 15 expired calculations"
}
```

## 🗄️ Database Schema

```sql
CREATE TABLE calculations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    share_id TEXT UNIQUE NOT NULL,
    data TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX idx_share_id ON calculations(share_id);
CREATE INDEX idx_expires_at ON calculations(expires_at);
```

## 🔧 Configuration

### Environment Variables

Create `.dev.vars` for local development:

```bash
# Copy from .dev.vars.example
cp .dev.vars.example .dev.vars
```

### Wrangler Configuration

The `wrangler.toml` file contains:
- D1 database binding
- Environment-specific settings
- CORS configuration
- Cron triggers (optional)

## 📦 Scripts

```bash
# Development
npm run dev              # Start local development server

# Deployment
npm run deploy           # Deploy to production
npm run deploy:staging   # Deploy to staging

# Database
npm run db:create        # Create D1 database
npm run db:execute       # Execute schema
npm run db:list          # List databases
npm run cleanup          # Clean expired calculations

# Setup
npm run setup            # Run setup script
```

## 🔒 Security

- **CORS**: Configured for specific frontend domains
- **Rate Limiting**: Built into Cloudflare Workers
- **Input Validation**: All inputs are validated
- **SQL Injection**: Protected via prepared statements
- **Expiration**: Automatic cleanup prevents data accumulation

## 📊 Monitoring

- **Logs**: `wrangler tail` for real-time logs
- **Analytics**: Cloudflare dashboard
- **Errors**: Automatic error tracking
- **Performance**: Cloudflare Workers metrics

## 🚀 Deployment

### Automatic (GitHub)

1. Connect repository to Cloudflare Pages
2. Configure build settings
3. Push to main branch triggers deployment

### Manual

```bash
# Deploy to production
wrangler deploy

# Deploy to staging
wrangler deploy --env staging
```

## 🔄 Frontend Integration

Update your frontend `storage-manager.js`:

```javascript
// Change API base URL
const API_BASE_URL = 'https://your-worker.your-subdomain.workers.dev';

// Or use environment variable
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:8787';
```

## 🛠️ Development

### Local Development

```bash
# Start development server
wrangler dev

# Test endpoints
curl -X POST http://localhost:8787/api/share \
  -H "Content-Type: application/json" \
  -d '{"data":{"test":"data"},"expirationPeriod":"24hr"}'
```

### Testing

```bash
# Run tests (when implemented)
npm test

# Test database
wrangler d1 execute gps-calculations --command="SELECT COUNT(*) FROM calculations"
```

## 📈 Performance

- **Cold Start**: ~50ms (Cloudflare Workers)
- **Database**: Sub-millisecond queries (D1)
- **Global**: Edge deployment worldwide
- **Caching**: Built-in Cloudflare caching

## 🔧 Troubleshooting

### Common Issues

1. **Database not found**:
   ```bash
   wrangler d1 list
   # Check if database exists and ID is correct
   ```

2. **CORS errors**:
   - Check CORS headers in functions
   - Verify frontend domain is allowed

3. **Deployment fails**:
   ```bash
   wrangler whoami
   # Ensure you're logged in
   ```

### Logs

```bash
# Real-time logs
wrangler tail

# Specific function logs
wrangler tail --format=pretty
```

## 📄 License

MIT License - see [LICENSE](LICENSE) file.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📞 Support

- **Issues**: [GitHub Issues](https://github.com/MaineSkyPixels/GPSCalcServer/issues)
- **Documentation**: [Cloudflare Workers Docs](https://developers.cloudflare.com/workers/)
- **D1 Database**: [Cloudflare D1 Docs](https://developers.cloudflare.com/d1/)

## 🔗 Related Projects

- [GPS Calculator Frontend](https://github.com/MaineSkyPixels/GPS-Calc) - The main application
- [Cloudflare Workers](https://workers.cloudflare.com/) - Serverless platform
- [Cloudflare D1](https://developers.cloudflare.com/d1/) - SQLite database

---

**Made with ❤️ for surveyors and GPS enthusiasts**
