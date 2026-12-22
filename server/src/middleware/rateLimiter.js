// @ts-check
import rateLimit from "express-rate-limit";

/**
 * Analytics has an independent budget so dashboard polling cannot consume the
 * quota reserved for interactive API operations.
 */
export const analyticsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many analytics requests from this IP. Please try again later.",
  },
});

/**
 * Separate rate limiter for unauthenticated/invalid-token requests to analytics
 * so unauthenticated traffic is bounded without consuming the authenticated
 * analytics quota.
 */
export const analyticsUnauthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many unauthenticated analytics requests from this IP. Please try again later.",
  },
});

/**
 * General API rate limiter
 * Limits each IP to 100 requests per 15-minute window
 */
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true, // Return standard `RateLimit-*` headers
  legacyHeaders: false, // Disable legacy `X-RateLimit-*` headers
  skip: (req) => req.path === "/api/v1/notes/analytics",
  message: {
    success: false,
    statusCode: 429,
    message: "Too many requests from this IP, please try again after 15 minutes.",
  },
});

/**
 * Stricter rate limiter for authentication endpoints (login, signup)
 * Limits each IP to 10 attempts per 15-minute window to prevent brute force attacks
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many authentication attempts from this IP. Please try again after 15 minutes.",
  },
});
