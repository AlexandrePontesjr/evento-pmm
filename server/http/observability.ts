import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;

export type ApiLogger = (message: string, source?: string) => void;

function resolveIncomingRequestId(rawHeader: string | string[] | undefined): string {
  const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (SAFE_REQUEST_ID_PATTERN.test(trimmed)) {
      return trimmed;
    }
  }
  return crypto.randomUUID();
}

/**
 * Returns the correlation ID attached to the current Express response, creating one if absent.
 */
export function getRequestId(res: Response): string {
  const existing = res.locals?.requestId;
  if (typeof existing === "string" && existing.length > 0) {
    return existing;
  }
  const generated = crypto.randomUUID();
  res.locals.requestId = generated;
  return generated;
}

function attachRequestIdToErrorBody(body: unknown, requestId: string): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return body;
  }
  const record = body as Record<string, unknown>;
  const errObj = record.error;
  if (!errObj || typeof errObj !== "object" || Array.isArray(errObj)) {
    return body;
  }
  const errRecord = errObj as Record<string, unknown>;
  if (typeof errRecord.requestId === "string" && errRecord.requestId.length > 0) {
    return body;
  }
  return {
    ...record,
    error: {
      ...errRecord,
      requestId,
    },
  };
}

/**
 * Assigns a safe X-Request-Id header and ensures error JSON responses include `error.requestId`.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (typeof res.locals.requestId === "string" && res.locals.requestId.length > 0) {
    next();
    return;
  }

  const requestId = resolveIncomingRequestId(req.headers["x-request-id"]);
  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    return originalJson(attachRequestIdToErrorBody(body, requestId));
  }) as Response["json"];

  next();
}

/**
 * Logs API request metadata (`method`, `path`, `status`, `duration`, `reqId`) without response bodies or PII.
 */
export function apiRequestLoggerMiddleware(logger: ApiLogger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const start = Date.now();
    res.on("finish", () => {
      if (!req.path.startsWith("/api")) return;
      const duration = Date.now() - start;
      const requestId = getRequestId(res);
      logger(`${req.method} ${req.path} ${res.statusCode} in ${duration}ms [reqId=${requestId}]`);
    });
    next();
  };
}

/**
 * Sends a standardized JSON error payload with `{ error: { code, message, requestId, ...extra } }`.
 */
export function sendApiError(
  res: Response,
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>
): Response {
  return res.status(status).json({
    error: {
      code,
      message,
      requestId: getRequestId(res),
      ...extra,
    },
  });
}

/**
 * Formats an error for server logs while redacting common API key/token patterns and truncating length.
 */
export function sanitizeErrorForLog(err: unknown): string {
  const raw =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : typeof err === "string"
        ? err
        : "Unknown error";

  const redacted = raw
    .replace(/\bsk_[a-zA-Z0-9_-]{8,}\b/g, "[REDACTED]")
    .replace(/\bAIza[a-zA-Z0-9_-]{10,}\b/g, "[REDACTED]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/xi-api-key[:=]\s*\S+/gi, "xi-api-key=[REDACTED]")
    .replace(/[\r\n\t]+/g, " ")
    .trim();

  return redacted.length > 200 ? `${redacted.slice(0, 197)}...` : redacted;
}

interface ExpressErrorLike {
  status?: unknown;
  statusCode?: unknown;
  type?: unknown;
  code?: unknown;
  message?: unknown;
}

function resolveHttpErrorDetails(err: unknown): {
  status: number;
  code: string;
  clientMessage: string;
} {
  const record = (err && typeof err === "object" ? err : {}) as ExpressErrorLike;
  if (record.type === "entity.parse.failed") {
    return {
      status: 400,
      code: "INVALID_JSON",
      clientMessage: "JSON inválido no corpo da requisição.",
    };
  }
  if (record.type === "entity.too.large") {
    return {
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      clientMessage: "Corpo da requisição excede o limite permitido.",
    };
  }

  const rawStatus =
    typeof record.status === "number"
      ? record.status
      : typeof record.statusCode === "number"
        ? record.statusCode
        : 500;
  const status = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;

  if (status >= 500) {
    return {
      status,
      code: "INTERNAL_SERVER_ERROR",
      clientMessage: "Erro interno do servidor.",
    };
  }

  return {
    status,
    code: typeof record.code === "string" && record.code ? record.code : "BAD_REQUEST",
    clientMessage:
      typeof record.message === "string" && record.message
        ? record.message
        : "Requisição inválida.",
  };
}

/**
 * Global Express error handler producing standardized responses without crashing the process.
 */
export function createErrorHandlerMiddleware(logger?: ApiLogger) {
  return (err: unknown, req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
      next(err);
      return;
    }

    const requestId = getRequestId(res);
    const { status, code, clientMessage } = resolveHttpErrorDetails(err);

    if (status >= 500) {
      const msg = `[reqId=${requestId}] ${req.method} ${req.path} status=${status} ${sanitizeErrorForLog(err)}`;
      if (logger) {
        logger(msg, "error");
      } else {
        console.error(msg);
      }
    }

    res.status(status).json({
      error: {
        code,
        message: clientMessage,
        requestId,
      },
    });
  };
}
