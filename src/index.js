/**
 * Main Cloudflare Worker entry point
 * Routes requests to appropriate API endpoints
 */

import shareHandler from '../functions/api/share.js';
import shareIdHandler from '../functions/api/share/[id].js';
import cleanupHandler from '../functions/api/cleanup.js';

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        const path = url.pathname;

        // Route requests to appropriate handlers
        if (path === '/api/share' && request.method === 'POST') {
            return shareHandler.fetch(request, env, ctx);
        }
        
        if (path.startsWith('/api/share/') && request.method === 'GET') {
            return shareIdHandler.fetch(request, env, ctx);
        }
        
        if (path === '/api/cleanup' && request.method === 'POST') {
            return cleanupHandler.fetch(request, env, ctx);
        }

        // Handle root path
        if (path === '/' || path === '/api') {
            return new Response(JSON.stringify({
                message: 'GPS Calculator Server API',
                version: '1.0.0',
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
        return new Response(JSON.stringify({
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
};
