/**
 * Rate Limiter Middleware
 * Implements rate limiting using Cloudflare KV store
 * 
 * Configuration:
 * - Max requests: 50 per hour per IP (half of typical 100/hr)
 * - Niche website - anything more than a few dozen requests is suspect
 * - Separate limits for different endpoints
 */

// Rate limiting configuration
// Note: These are hardcoded defaults suitable for a niche website
// Can be overridden via environment if needed
const DEFAULT_RATE_LIMITS = {
    '/api/share': {
        requests: 50,      // Max requests per hour
        window: 3600,      // 1 hour in seconds
        description: 'Save calculation'
    },
    '/api/share/*': {
        requests: 100,     // Higher limit for retrieval (stateless)
        window: 3600,
        description: 'Retrieve calculation'
    },
    '/api/cleanup': {
        requests: 10,      // Very low limit for cleanup
        window: 3600,
        description: 'Cleanup expired calculations'
    }
};

/**
 * Get the client IP address from request
 * @param {Request} request - HTTP request
 * @returns {string} - Client IP address
 */
function getClientIp(request) {
    // Check headers in order of preference
    return (
        request.headers.get('cf-connecting-ip') ||      // Cloudflare
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || // Proxy
        request.headers.get('x-real-ip') ||              // Nginx
        'unknown'                                         // Fallback
    );
}

/**
 * Get the rate limit config for an endpoint
 * @param {string} path - Request path
 * @returns {Object|null} - Rate limit config or null if no limit
 */
function getRateLimitConfig(path) {
    // Exact match first
    if (DEFAULT_RATE_LIMITS[path]) {
        return DEFAULT_RATE_LIMITS[path];
    }
    
    // Wildcard match
    for (const [pattern, config] of Object.entries(DEFAULT_RATE_LIMITS)) {
        if (pattern.includes('*')) {
            const regexPattern = pattern.replace('*', '.*');
            if (new RegExp(`^${regexPattern}$`).test(path)) {
                return config;
            }
        }
    }
    
    return null;
}

/**
 * Generate KV key for storing rate limit data
 * @param {string} ip - Client IP
 * @param {string} endpoint - API endpoint
 * @returns {string} - KV key
 */
function getRateLimitKey(ip, endpoint) {
    // Use endpoint-specific key to separate limits
    return `rate-limit:${endpoint}:${ip}`;
}

/**
 * Check if request is rate limited
 * @param {Object} kv - Cloudflare KV namespace
 * @param {string} ip - Client IP
 * @param {string} path - Request path
 * @param {Object} config - Rate limit config
 * @returns {Promise<Object>} - { limited: boolean, remaining: number, resetIn: number }
 */
async function checkRateLimit(kv, ip, path, config) {
    if (!config) {
        return { limited: false, remaining: -1, resetIn: 0 };
    }
    
    const key = getRateLimitKey(ip, path);
    const now = Math.floor(Date.now() / 1000);
    
    try {
        // Get current rate limit data
        const data = await kv.get(key, 'json');
        
        if (data && data.resetTime > now) {
            // Window is still active
            const requestCount = data.count + 1;
            const remaining = Math.max(0, config.requests - requestCount);
            const limited = requestCount > config.requests;
            const resetIn = data.resetTime - now;
            
            // Update count
            if (!limited) {
                await kv.put(key, JSON.stringify({
                    count: requestCount,
                    resetTime: data.resetTime,
                    endpoint: path
                }), {
                    expirationTtl: config.window + 60 // Extra 60s buffer
                });
            }
            
            return {
                limited: limited,
                remaining: remaining,
                resetIn: resetIn,
                count: requestCount
            };
        } else {
            // Window has expired or no previous data
            const resetTime = now + config.window;
            
            await kv.put(key, JSON.stringify({
                count: 1,
                resetTime: resetTime,
                endpoint: path
            }), {
                expirationTtl: config.window + 60
            });
            
            return {
                limited: false,
                remaining: config.requests - 1,
                resetIn: config.window,
                count: 1
            };
        }
    } catch (err) {
        console.error('Rate limiter KV error:', err);
        // Fail open on KV errors - don't block legitimate traffic
        return { limited: false, remaining: -1, resetIn: 0 };
    }
}

/**
 * Create rate limit response headers
 * @param {Object} limitData - Rate limit data from checkRateLimit
 * @param {Object} config - Rate limit config
 * @returns {Object} - Response headers
 */
function getRateLimitHeaders(limitData, config) {
    return {
        'X-RateLimit-Limit': config ? config.requests.toString() : '-1',
        'X-RateLimit-Remaining': Math.max(0, limitData.remaining).toString(),
        'X-RateLimit-Reset': Math.floor(Date.now() / 1000 + limitData.resetIn).toString(),
        'X-RateLimit-Request-Count': limitData.count?.toString() || '0'
    };
}

/**
 * Create rate limit error response
 * @param {Object} limitData - Rate limit data
 * @param {Object} config - Rate limit config
 * @returns {Response} - 429 Too Many Requests response
 */
function createRateLimitResponse(limitData, config) {
    const resetIn = limitData.resetIn;
    const resetTime = new Date(Date.now() + resetIn * 1000).toISOString();
    
    const headers = {
        ...getRateLimitHeaders(limitData, config),
        'Content-Type': 'application/json',
        'Retry-After': resetIn.toString()
    };
    
    return new Response(JSON.stringify({
        error: 'Too Many Requests',
        message: `Rate limit exceeded: ${config.requests} requests per hour for ${config.description}`,
        rateLimit: {
            limit: config.requests,
            window: `${config.window}s`,
            remaining: limitData.remaining,
            resetAt: resetTime,
            resetIn: `${resetIn}s`
        },
        timestamp: new Date().toISOString()
    }), {
        status: 429,
        headers: headers
    });
}

/**
 * Rate limiter middleware
 * @param {Request} request - HTTP request
 * @param {Object} env - Cloudflare environment
 * @returns {Promise<Response|null>} - Rate limit response if limited, null to continue
 */
async function rateLimiterMiddleware(request, env) {
    // Only rate limit POST requests (read operations have higher limit)
    const url = new URL(request.url);
    const path = url.pathname;
    
    // Use DEFAULT_RATE_LIMITS (process.env not available in Cloudflare Workers)
    const RATE_LIMITS = DEFAULT_RATE_LIMITS;
    
    // Get rate limit config for this endpoint
    const config = getRateLimitConfig(path);
    if (!config) {
        // No rate limit for this endpoint
        return null;
    }
    
    // Get client IP
    const ip = getClientIp(request);
    
    // Check rate limit
    const limitData = await checkRateLimit(env.RATE_LIMIT_KV, ip, path, config);
    
    // Add rate limit headers to all responses
    if (!limitData.limited) {
        // Store headers to add to response later
        request.rateLimitHeaders = getRateLimitHeaders(limitData, config);
        return null; // Continue to next handler
    }
    
    // Rate limited - return error
    return createRateLimitResponse(limitData, config);
}

/**
 * Attach rate limit headers to response
 * @param {Response} response - HTTP response
 * @param {Object} headers - Rate limit headers
 * @returns {Response} - Response with added headers
 */
function attachRateLimitHeaders(response, headers) {
    if (!headers) return response;
    
    const newResponse = new Response(response.body, response);
    Object.entries(headers).forEach(([key, value]) => {
        newResponse.headers.set(key, value);
    });
    return newResponse;
}

export {
    rateLimiterMiddleware,
    attachRateLimitHeaders,
    getRateLimitConfig,
    getClientIp,
    DEFAULT_RATE_LIMITS
};
