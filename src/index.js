/**
 * Main Cloudflare Worker entry point
 * Routes requests to appropriate API endpoints with rate limiting
 */

import shareHandler from '../functions/api/share.js';
import shareIdHandler from '../functions/api/share/[id].js';
import cleanupHandler from '../functions/api/cleanup.js';
import { rateLimiterMiddleware, attachRateLimitHeaders } from '../functions/api/rate-limiter.js';

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        const path = url.pathname;

        // Apply rate limiting middleware (if KV is available)
        if (env.RATE_LIMIT_KV) {
            const rateLimitResponse = await rateLimiterMiddleware(request, env);
            if (rateLimitResponse) {
                return rateLimitResponse; // Rate limited
            }
        }

        let response = null;

        // Route requests to appropriate handlers
        if (path === '/api/share' && request.method === 'POST') {
            response = await shareHandler.fetch(request, env, ctx);
        } 
        else if (path.startsWith('/api/share/') && request.method === 'GET') {
            response = await shareIdHandler.fetch(request, env, ctx);
        } 
        else if (path === '/api/cleanup' && request.method === 'POST') {
            response = await cleanupHandler.fetch(request, env, ctx);
        }

        // Handle root path
        else if (path === '/' || path === '/api') {
            response = new Response(JSON.stringify({
                message: 'GPS Calculator Server API',
                version: '1.0.0',
                rateLimiting: {
                    enabled: !!env.RATE_LIMIT_KV,
                    'POST /api/share': '50 requests/hour',
                    'GET /api/share/{id}': '100 requests/hour',
                    'POST /api/cleanup': '10 requests/hour'
                },
                endpoints: {
                    'POST /api/share': 'Save calculation for sharing',
                    'GET /api/share/{id}': 'Retrieve shared calculation',
                    'POST /api/cleanup': 'Clean up expired calculations'
                }
            }), {
                status: 200,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // 404 for unknown routes
        else {
            response = new Response(JSON.stringify({
                error: 'Not Found',
                message: 'The requested endpoint does not exist'
            }), {
                status: 404,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // Attach rate limit headers to response
        if (env.RATE_LIMIT_KV && request.rateLimitHeaders) {
            response = attachRateLimitHeaders(response, request.rateLimitHeaders);
        }

        return response;
    }
};
