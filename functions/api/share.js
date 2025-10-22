/**
 * POST /api/share
 * Save a GPS calculation for sharing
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

export default {
    async fetch(request, env, ctx) {
        // Handle CORS preflight
        if (request.method === 'OPTIONS') {
            return new Response(null, {
                status: 200,
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'POST, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type',
                    'Access-Control-Max-Age': '86400',
                }
            });
        }

        // Only handle POST requests
        if (request.method !== 'POST') {
            return new Response('Method not allowed', { status: 405 });
        }

        return handlePost(request, env);
    }
};

async function handlePost(request, env) {
    // CORS headers
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
    };

    try {
        // Parse request body
        const body = await request.json();
        const { data, expirationPeriod } = body;

        // Validate required fields
        if (!data || !expirationPeriod) {
            return new Response(JSON.stringify({
                error: 'Missing required fields: data and expirationPeriod'
            }), {
                status: 400,
                headers: {
                    ...corsHeaders,
                    'Content-Type': 'application/json'
                }
            });
        }

        // Validate expiration period
        const validPeriods = ['1hr', '24hr', '3days', '7days', '14days'];
        if (!validPeriods.includes(expirationPeriod)) {
            return new Response(JSON.stringify({
                error: 'Invalid expiration period. Must be one of: 1hr, 24hr, 3days, 7days, 14days'
            }), {
                status: 400,
                headers: {
                    ...corsHeaders,
                    'Content-Type': 'application/json'
                }
            });
        }

        // Generate unique share ID
        const shareId = generateShareId();
        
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
        const result = await env.DB.prepare(
            'INSERT INTO calculations (share_id, data, expires_at, created_at) VALUES (?, ?, ?, ?)'
        ).bind(
            calculationData.share_id,
            calculationData.data,
            calculationData.expires_at,
            calculationData.created_at
        ).run();

        if (!result.success) {
            throw new Error('Failed to store calculation in database');
        }

        // Return success response
        const response = {
            shareId: shareId,
            expiresAt: expiresAt,
            url: `https://api.gpscalc.example.com/api/share/${shareId}`,
            message: 'Calculation saved successfully'
        };

        return new Response(JSON.stringify(response), {
            status: 201,
            headers: {
                ...corsHeaders,
                'Content-Type': 'application/json'
            }
        });

    } catch (error) {
        console.error('Error saving calculation:', error);
        
        return new Response(JSON.stringify({
            error: 'Internal server error',
            message: error.message
        }), {
            status: 500,
            headers: {
                ...corsHeaders,
                'Content-Type': 'application/json'
            }
        });
    }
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
            return now + (60 * 60 * 1000); // 1 hour
        case '24hr':
            return now + (24 * 60 * 60 * 1000); // 24 hours
        case '3days':
            return now + (3 * 24 * 60 * 60 * 1000); // 3 days
        case '7days':
            return now + (7 * 24 * 60 * 60 * 1000); // 7 days
        case '14days':
            return now + (14 * 24 * 60 * 60 * 1000); // 14 days
        default:
            return now + (24 * 60 * 60 * 1000); // Default to 24 hours
    }
}
