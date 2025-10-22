/**
 * GET /api/share/[id]
 * Retrieve a shared GPS calculation by share ID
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
 *   404 - Calculation not found
 *   410 - Calculation expired
 */

export default {
    async fetch(request, env, ctx) {
        // Handle CORS preflight
        if (request.method === 'OPTIONS') {
            return new Response(null, {
                status: 200,
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'GET, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type',
                    'Access-Control-Max-Age': '86400',
                }
            });
        }

        // Only handle GET requests
        if (request.method !== 'GET') {
            return new Response('Method not allowed', { status: 405 });
        }

        // Extract share ID from URL
        const url = new URL(request.url);
        const pathParts = url.pathname.split('/');
        const shareId = pathParts[pathParts.length - 1];

        return handleGet(shareId, env);
    }
};

async function handleGet(shareId, env) {
    // CORS headers
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
    };

    try {
        // Validate share ID format
        if (!shareId || !isValidShareId(shareId)) {
            return new Response(JSON.stringify({
                error: 'Invalid share ID format',
                message: 'Share ID must be in format YYYY-NNNN-XXXX'
            }), {
                status: 400,
                headers: {
                    ...corsHeaders,
                    'Content-Type': 'application/json'
                }
            });
        }

        // Query database for the calculation
        const result = await env.DB.prepare(
            'SELECT * FROM calculations WHERE share_id = ?'
        ).bind(shareId).first();

        if (!result) {
            return new Response(JSON.stringify({
                error: 'Calculation not found',
                message: 'No calculation found with this share ID'
            }), {
                status: 404,
                headers: {
                    ...corsHeaders,
                    'Content-Type': 'application/json'
                }
            });
        }

        // Check if calculation has expired
        const now = Date.now();
        if (result.expires_at <= now) {
            // Optionally delete expired calculation
            await env.DB.prepare(
                'DELETE FROM calculations WHERE share_id = ?'
            ).bind(shareId).run();

            return new Response(JSON.stringify({
                error: 'Calculation expired',
                message: 'This calculation has expired and is no longer available'
            }), {
                status: 410,
                headers: {
                    ...corsHeaders,
                    'Content-Type': 'application/json'
                }
            });
        }

        // Parse the stored data
        let calculationData;
        try {
            calculationData = JSON.parse(result.data);
        } catch (parseError) {
            console.error('Error parsing calculation data:', parseError);
            return new Response(JSON.stringify({
                error: 'Invalid calculation data',
                message: 'The stored calculation data is corrupted'
            }), {
                status: 500,
                headers: {
                    ...corsHeaders,
                    'Content-Type': 'application/json'
                }
            });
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
        console.error('Error retrieving calculation:', error);
        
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
 * Validate share ID format (YYYY-NNNN-XXXX)
 * @param {string} shareId - Share ID to validate
 * @returns {boolean} True if valid format
 */
function isValidShareId(shareId) {
    const pattern = /^\d{4}-\d{4}-[A-Z]{4}$/;
    return pattern.test(shareId);
}
