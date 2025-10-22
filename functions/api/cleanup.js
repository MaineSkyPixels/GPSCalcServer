/**
 * POST /api/cleanup
 * Clean up expired calculations from the database
 * 
 * This endpoint can be called manually or via a scheduled trigger
 * to remove expired calculations and free up database space.
 * 
 * Returns: {
 *   deletedCount: number,   // Number of calculations deleted
 *   message: string        // Status message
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

        return handleCleanup(env);
    }
};

async function handleCleanup(env) {
    // CORS headers
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
    };

    try {
        const now = Date.now();
        
        // First, count how many expired calculations exist
        const countResult = await env.DB.prepare(
            'SELECT COUNT(*) as count FROM calculations WHERE expires_at <= ?'
        ).bind(now).first();

        const expiredCount = countResult.count;

        if (expiredCount === 0) {
            return new Response(JSON.stringify({
                deletedCount: 0,
                message: 'No expired calculations found'
            }), {
                status: 200,
                headers: {
                    ...corsHeaders,
                    'Content-Type': 'application/json'
                }
            });
        }

        // Delete expired calculations
        const deleteResult = await env.DB.prepare(
            'DELETE FROM calculations WHERE expires_at <= ?'
        ).bind(now).run();

        if (!deleteResult.success) {
            throw new Error('Failed to delete expired calculations');
        }

        const response = {
            deletedCount: deleteResult.changes || expiredCount,
            message: `Successfully deleted ${deleteResult.changes || expiredCount} expired calculations`
        };

        return new Response(JSON.stringify(response), {
            status: 200,
            headers: {
                ...corsHeaders,
                'Content-Type': 'application/json'
            }
        });

    } catch (error) {
        console.error('Error during cleanup:', error);
        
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
 * Scheduled cleanup function
 * This can be triggered by Cloudflare Cron Triggers
 * Runs automatically to clean up expired calculations
 */
export async function onScheduled(context) {
    const { env } = context;
    
    try {
        const now = Date.now();
        
        // Delete expired calculations
        const result = await env.DB.prepare(
            'DELETE FROM calculations WHERE expires_at <= ?'
        ).bind(now).run();

        console.log(`Scheduled cleanup: Deleted ${result.changes || 0} expired calculations`);
        
        return new Response(JSON.stringify({
            success: true,
            deletedCount: result.changes || 0,
            timestamp: now
        }));

    } catch (error) {
        console.error('Scheduled cleanup failed:', error);
        return new Response(JSON.stringify({
            success: false,
            error: error.message,
            timestamp: Date.now()
        }), { status: 500 });
    }
}
