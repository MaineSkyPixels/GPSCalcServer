/**
 * POST /api/share
 * Save a GPS calculation for sharing
 * 
 * WITH SECURITY HARDENING:
 * - Request size limits
 * - Rate limiting via Cloudflare
 * - Input validation
 * - Collision detection and retry handling
 * 
 * Body: {
 *   data: Object,           // Calculation data
 *   expirationPeriod: string // '1hr', '24hr', '3days', '7days', '14days'
 * }
 * 
 * Returns: {
 *   shareId: string,        // Generated share ID
 *   expiresAt: number,      // Expiration timestamp
 *   url: string            // Full sharing URL
 * }
 */

// Constants
const MAX_REQUEST_SIZE = 10 * 1024 * 1024; // 10MB max request size
const MAX_DATA_SIZE = 5 * 1024 * 1024; // 5MB max data payload
const SHARE_ID_RETRY_LIMIT = 5;
// CORS origins are defined per-request based on environment
// Default to wildcard for public API

export default {
    async fetch(request, env, ctx) {
        // Handle CORS preflight
        if (request.method === 'OPTIONS') {
            return new Response(null, {
                status: 200,
                headers: getCorsHeaders(request, env),
            });
        }

        // Only handle POST requests
        if (request.method !== 'POST') {
            return new Response(JSON.stringify({
                error: 'Method not allowed',
                message: 'This endpoint only accepts POST requests'
            }), { 
                status: 405,
                headers: {
                    ...getCorsHeaders(request, env),
                    'Content-Type': 'application/json'
                }
            });
        }

        return handlePost(request, env, ctx);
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
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        'X-Content-Type-Options': 'nosniff'
    };
}

/**
 * Validate request size
 * @param {Request} request - HTTP request
 * @returns {Object|null} - Error response if invalid, null if valid
 */
async function validateRequestSize(request) {
    try {
        const contentLength = parseInt(request.headers.get('content-length') || '0', 10);
        
        if (contentLength > MAX_REQUEST_SIZE) {
            return {
                status: 413,
                error: 'Payload Too Large',
                message: `Request size exceeds maximum of ${MAX_REQUEST_SIZE / (1024 * 1024)}MB`
            };
        }
    } catch (err) {
        // If we can't determine size, allow but be prepared to reject in parsing
    }
    
    return null;
}

/**
 * Sanitize and validate calculation data
 * @param {Object} data - Calculation data
 * @returns {Object|null} - Error response if invalid, null if valid
 */
function validateCalculationData(data) {
    if (!data || typeof data !== 'object') {
        return {
            status: 400,
            error: 'Invalid data',
            message: 'Data must be a valid JSON object'
        };
    }
    
    // Check data size
    const dataSize = new Blob([JSON.stringify(data)]).size;
    if (dataSize > MAX_DATA_SIZE) {
        return {
            status: 413,
            error: 'Data Too Large',
            message: `Calculation data exceeds maximum of ${MAX_DATA_SIZE / (1024 * 1024)}MB`
        };
    }
    
    // Validate structure (ensure coordinates array exists and is reasonable)
    if (data.coordinates && Array.isArray(data.coordinates)) {
        if (data.coordinates.length > 1000) {
            return {
                status: 400,
                error: 'Too Many Coordinates',
                message: 'Maximum 1000 coordinates allowed'
            };
        }
        
        // Validate each coordinate
        for (const coord of data.coordinates) {
            if (!coord.lat || !coord.lon || isNaN(coord.lat) || isNaN(coord.lon)) {
                return {
                    status: 400,
                    error: 'Invalid Coordinate',
                    message: 'All coordinates must have valid lat/lon values'
                };
            }
            
            // Validate lat/lon ranges
            if (coord.lat < -90 || coord.lat > 90 || coord.lon < -180 || coord.lon > 180) {
                return {
                    status: 400,
                    error: 'Coordinate Out of Range',
                    message: 'Latitude must be between -90 and 90, longitude between -180 and 180'
                };
            }
            
            // Validate elevation if present
            if (coord.elevation !== null && coord.elevation !== undefined) {
                if (isNaN(coord.elevation) || !isFinite(coord.elevation)) {
                    return {
                        status: 400,
                        error: 'Invalid Elevation',
                        message: 'Elevation must be a valid number'
                    };
                }
                // Reasonable bounds check (±100km)
                if (Math.abs(coord.elevation) > 100000) {
                    return {
                        status: 400,
                        error: 'Elevation Out of Range',
                        message: 'Elevation must be reasonable (within ±100km)'
                    };
                }
            }
        }
    }
    
    return null;
}

async function handlePost(request, env, ctx) {
    const corsHeaders = getCorsHeaders(request, env);

    try {
        // Validate request size
        const sizeError = await validateRequestSize(request);
        if (sizeError) {
            return sendError(sizeError.status, sizeError.error, sizeError.message, corsHeaders);
        }

        // Parse request body with size limit
        let body;
        try {
            body = await request.json();
        } catch (parseErr) {
            return sendError(400, 'Invalid JSON', 'Request body must be valid JSON', corsHeaders);
        }

        const { data, expirationPeriod } = body;

        // Validate required fields
        if (!data) {
            return sendError(400, 'Missing Required Field', 'Field "data" is required', corsHeaders);
        }
        
        if (!expirationPeriod) {
            return sendError(400, 'Missing Required Field', 'Field "expirationPeriod" is required', corsHeaders);
        }

        // Validate calculation data
        const dataError = validateCalculationData(data);
        if (dataError) {
            return sendError(dataError.status, dataError.error, dataError.message, corsHeaders);
        }

        // Validate expiration period
        const validPeriods = ['1hr', '24hr', '3days', '7days', '14days'];
        if (!validPeriods.includes(expirationPeriod)) {
            return sendError(
                400, 
                'Invalid Expiration Period', 
                `Must be one of: ${validPeriods.join(', ')}`, 
                corsHeaders
            );
        }

        // Generate unique share ID with collision retry
        const shareId = await generateUniqueShareId(env, SHARE_ID_RETRY_LIMIT);
        if (!shareId) {
            return sendError(
                503,
                'Service Unavailable',
                'Unable to generate unique share ID after maximum retries',
                corsHeaders
            );
        }
        
        // Calculate expiration timestamp
        const expiresAt = calculateExpiration(expirationPeriod);
        
        // Prepare data for storage
        const now = Date.now();
        const calculationData = {
            share_id: shareId,
            data: JSON.stringify(data),
            expires_at: expiresAt,
            created_at: now
        };

        // Store in D1 database
        try {
            const result = await env.DB.prepare(
                'INSERT INTO calculations (share_id, data, expires_at, created_at) VALUES (?, ?, ?, ?)'
            ).bind(
                calculationData.share_id,
                calculationData.data,
                calculationData.expires_at,
                calculationData.created_at
            ).run();

            if (!result.success) {
                throw new Error('Database insert failed');
            }

            // Return success response
            const response = {
                shareId: shareId,
                expiresAt: expiresAt,
                url: `${new URL(request.url).origin}/api/share/${shareId}`,
                message: 'Calculation saved successfully'
            };

            return new Response(JSON.stringify(response), {
                status: 201,
                headers: {
                    ...corsHeaders,
                    'Content-Type': 'application/json'
                }
            });

        } catch (dbErr) {
            console.error('Database error:', dbErr);
            return sendError(500, 'Database Error', 'Failed to store calculation', corsHeaders);
        }

    } catch (error) {
        console.error('Unhandled error in POST /api/share:', error);
        return sendError(500, 'Internal Server Error', error.message || 'An unexpected error occurred', corsHeaders);
    }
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

/**
 * Generate unique share ID with collision retry
 * @param {Object} env - Cloudflare environment
 * @param {number} maxRetries - Maximum retry attempts
 * @returns {Promise<string|null>} - Generated share ID or null
 */
async function generateUniqueShareId(env, maxRetries = 5) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        const shareId = generateShareId();
        
        try {
            // Check if this share ID already exists
            const existing = await env.DB.prepare(
                'SELECT share_id FROM calculations WHERE share_id = ? LIMIT 1'
            ).bind(shareId).first();
            
            if (!existing) {
                // ID is unique
                return shareId;
            }
            
            // Collision detected, retry with exponential backoff
            const delay = Math.pow(2, attempt) * 10; // 10ms, 20ms, 40ms, etc
            await new Promise(resolve => setTimeout(resolve, delay));
            
        } catch (err) {
            console.error(`Error checking share ID uniqueness (attempt ${attempt + 1}):`, err);
            if (attempt === maxRetries - 1) {
                throw err;
            }
        }
    }
    
    return null;
}

/**
 * Generate a unique share ID in format YYYY-NNNN-XXXX
 * @returns {string} Share ID
 */
function generateShareId() {
    const year = new Date().getFullYear();
    const randomDigits = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    const randomLetters = generateRandomLetters(4);
    
    return `${year}-${randomDigits}-${randomLetters}`;
}

/**
 * Generate random letters
 * @param {number} length - Number of letters to generate
 * @returns {string} Random letters
 */
function generateRandomLetters(length) {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += letters.charAt(Math.floor(Math.random() * letters.length));
    }
    return result;
}

/**
 * Calculate expiration timestamp based on period
 * @param {string} period - Expiration period
 * @returns {number} Expiration timestamp in milliseconds
 */
function calculateExpiration(period) {
    const now = Date.now();
    
    switch (period) {
        case '1hr':
            return now + (60 * 60 * 1000);
        case '24hr':
            return now + (24 * 60 * 60 * 1000);
        case '3days':
            return now + (3 * 24 * 60 * 60 * 1000);
        case '7days':
            return now + (7 * 24 * 60 * 60 * 1000);
        case '14days':
            return now + (14 * 24 * 60 * 60 * 1000);
        default:
            return now + (24 * 60 * 60 * 1000);
    }
}
