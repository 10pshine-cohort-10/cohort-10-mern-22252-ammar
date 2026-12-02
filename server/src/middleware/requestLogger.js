// @ts-check
import pinoHttp from "pino-http";
import { logger } from "../config/logger.js";

/**
 * Pino HTTP request logger middleware
 * Logs incoming HTTP requests and response status codes
 * Sanitizes sensitive fields like passwords, tokens, and authorization headers
 */
// @ts-ignore
export const requestLogger = /** @type {import("express").RequestHandler} */ (
  (pinoHttp.default || pinoHttp)({
    logger,
    autoLogging: true,
    serializers: {
      req(/** @type {import("http").IncomingMessage & { id?: string | number, query?: unknown, remoteAddress?: string }} */ req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url,
          query: req.query,
          remoteAddress: req.remoteAddress,
        };
      },
      res(/** @type {import("http").ServerResponse} */ res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
    customLogLevel: function (
      /** @type {import("http").IncomingMessage} */ req,
      /** @type {import("http").ServerResponse} */ res,
      /** @type {Error | null | undefined} */ err
    ) {
      if (res.statusCode >= 500 || err) {
        return "error";
      }
      if (res.statusCode >= 400) {
        return "warn";
      }
      return "info";
    },
  })
);
