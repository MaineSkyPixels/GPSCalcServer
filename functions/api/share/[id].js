/**
 * GET /api/share/[id]
 * Retrieve a shared GPS calculation by share ID
 * 
 * WITH SECURITY HARDENING:
 * - Input format validation
 * - Proper error responses
 * - Cache headers
 * - Rate limiting via Cloudflare
 * 
 * URL Parameters:
 *   id: string - Share ID (format: YYYY-NNNN-XXXX)
 * 
 * Returns: {
 *   data: Object,           // Original calculation data
 *   shareId: string,        // Share ID
 *   createdAt: number,      // Creation timestamp
 *   expiresAt: number       // Expiration timestamp
 * }
 * 
 * Errors:
 *   400 - Invalid share ID format
 *   404 - Calculation not found
 *   410 - Calculation expired
 */

// Constants
const SHARE_ID_PATTERN = /^\d{4}-\d{4}-[A-Z]{4}$/;
// CORS origins are defined per-request based on environment

export default {
    async fetch(request, env, ctx) {
        // Handle CORS preflight
        if (request.method === 'OPTIONS') {
            return new Response(null, {
                status: 200,
                headers: getCorsHeaders(request, env),
            });
        }

        // Only handle GET requests
        if (request.method !== 'GET') {
            return new Response(JSON.stringify({
                error: 'Method not allowed',
                message: 'This endpoint only accepts GET requests'
            }), { 
                status: 405,
                headers: {
                    ...getCorsHeaders(request, env),
                    'Content-Type': 'application/json'
                }
            });
        }

        // Extract share ID from URL
        const url = new URL(request.url);
        const pathParts = url.pathname.split('/');
        const shareId = pathParts[pathParts.length - 1];

        return handleGet(shareId, request, env, ctx);
    }
};

/**
 * Get CORS headers with origin validation
 * @param {Request} request - HTTP request
 * @param {Object} env - Cloudflare environment
 * @returns {Object} - CORS headers
 */
function getCorsHeaders(request, env) {
    const origin = request.headers.get('Origin') || '*';
    
    // Get allowed origins from environment or default to wildcard
    const corsOriginsEnv = env.CORS_ORIGINS || '*';
    const allowedOrigins = corsOriginsEnv === '*' 
        ? ['*'] 
        : corsOriginsEnv.split(',').map(o => o.trim());
    
    // Validate origin if not using wildcard
    let allowedOrigin = '*';
    if (allowedOrigins[0] !== '*') {
        allowedOrigin = allowedOrigins.includes(origin) ? origin : allowedOrigins[0];
    }
    
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
    };
}

/**
 * Send error response
 * @param {number} status - HTTP status
 * @param {string} error - Error title
 * @param {string} message - Error message
 * @param {Object} headers - Response headers
 * @returns {Response}
 */
function sendError(status, error, message, headers) {
    return new Response(JSON.stringify({
        error: error,
        message: message,
        timestamp: new Date().toISOString()
    }), {
        status: status,
        headers: {
            ...headers,
            'Content-Type': 'application/json'
        }
    });
}

async function handleGet(shareId, request, env, ctx) {
    const corsHeaders = getCorsHeaders(request, env);

    try {
        // Validate share ID format
        if (!shareId || typeof shareId !== 'string') {
            return sendError(
                400, 
                'Invalid Share ID', 
                'Share ID must be provided', 
                corsHeaders
            );
        }
        
        // Sanitize share ID - remove any potentially malicious characters
        const sanitizedShareId = shareId.trim().toUpperCase();
        
        if (!isValidShareId(sanitizedShareId)) {
            return sendError(
                400, 
                'Invalid Share ID Format', 
                'Share ID must be in format YYYY-NNNN-XXXX (e.g., 2025-1022-ABCD)', 
                corsHeaders
            );
        }

        // Query database for the calculation
        let result;
        try {
            result = await env.DB.prepare(
                'SELECT * FROM calculations WHERE share_id = ? LIMIT 1'
            ).bind(sanitizedShareId).first();
        } catch (dbErr) {
            console.error('Database query error:', dbErr);
            return sendError(
                500,
                'Database Error',
                'Failed to retrieve calculation',
                corsHeaders
            );
        }

        if (!result) {
            return sendError(
                404, 
                'Not Found', 
                'No calculation found with this share ID', 
                corsHeaders
            );
        }

        // Check if calculation has expired
        const now = Date.now();
        if (result.expires_at <= now) {
            // Optionally delete expired calculation in background
            ctx.waitUntil(
                env.DB.prepare(
                    'DELETE FROM calculations WHERE share_id = ?'
                ).bind(sanitizedShareId).run().catch(err => {
                    console.error('Error deleting expired calculation:', err);
                })
            );

            return sendError(
                410,
                'Gone',
                'This calculation has expired and is no longer available',
                corsHeaders
            );
        }

        // Parse the stored data with validation
        let calculationData;
        try {
            calculationData = JSON.parse(result.data);
            
            // Validate that data is an object
            if (!calculationData || typeof calculationData !== 'object') {
                throw new Error('Data is not a valid object');
            }
        } catch (parseErr) {
            console.error('Error parsing calculation data:', parseErr);
            return sendError(
                500,
                'Data Corruption',
                'The stored calculation data is corrupted or invalid',
                corsHeaders
            );
        }

        // Return the calculation data
        const response = {
            data: calculationData,
            shareId: result.share_id,
            createdAt: result.created_at,
            expiresAt: result.expires_at,
            message: 'Calculation retrieved successfully'
        };

        return new Response(JSON.stringify(response), {
            status: 200,
            headers: {
                ...corsHeaders,
                'Content-Type': 'application/json'
            }
        });

    } catch (error) {
        console.error('Unhandled error in GET /api/share/[id]:', error);
        
        return sendError(
            500,
            'Internal Server Error',
            error.message || 'An unexpected error occurred',
            corsHeaders
        );
    }
}

/**
 * Validate share ID format (YYYY-NNNN-XXXX)
 * @param {string} shareId - Share ID to validate
 * @returns {boolean} True if valid format
 */
function isValidShareId(shareId) {
    if (typeof shareId !== 'string') {
        return false;
    }
    
    // Strict format validation
    if (!SHARE_ID_PATTERN.test(shareId)) {
        return false;
    }
    
    // Additional check: year should be reasonable (2020-2050)
    const year = parseInt(shareId.substring(0, 4), 10);
    if (year < 2020 || year > 2050) {
        return false;
    }
    
    return true;
}
