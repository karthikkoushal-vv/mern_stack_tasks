import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import winston from "winston";

export const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const VALID_LEVELS = new Set(Object.keys(LOG_LEVELS));
const SENSITIVE_KEY_PATTERN = /(pass(word)?|pwd|secret|token|jwt|api[-_]?key|authorization|cookie|pw_session|private[-_]?key|cloudinary|gemini)/i;
const SENSITIVE_STRING_PATTERN = /(Bearer\s+[A-Za-z0-9\-._~+/]+=*|pw_session=[^;\s]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/gi;

const logsDirectory = fileURLToPath(new URL("../logs", import.meta.url));
mkdirSync(logsDirectory, { recursive: true });

export function resolveLogLevel() {
  const configured = typeof process.env.LOG_LEVEL === "string"
    ? process.env.LOG_LEVEL.trim().toLowerCase()
    : "";
  if (VALID_LEVELS.has(configured)) return configured;
  return process.env.NODE_ENV === "production" ? "info" : "debug";
}

export function normalizeIpAddress(rawIp) {
  if (typeof rawIp !== "string") return "";
  const first = rawIp.split(",")[0]?.trim() || "";
  if (first.startsWith("::ffff:")) return first.slice(7);
  return first.slice(0, 64);
}

export function extractRequestContext(req) {
  if (!req) return { method: "", endpoint: "", ipAddress: "" };
  const rawEndpoint = typeof req.originalUrl === "string"
    ? req.originalUrl
    : typeof req.url === "string"
      ? req.url
      : "";
  const endpoint = rawEndpoint.split("?")[0].slice(0, 256);
  const forwarded = typeof req.headers?.["x-forwarded-for"] === "string"
    ? req.headers["x-forwarded-for"]
    : "";
  const ipAddress = normalizeIpAddress(forwarded || req.ip || req.socket?.remoteAddress || "");
  return {
    method: typeof req.method === "string" ? req.method.toUpperCase().slice(0, 16) : "",
    endpoint,
    ipAddress,
  };
}

export function sanitizeString(value, maxLength = 500) {
  if (typeof value !== "string") return "";
  return value
    .replace(SENSITIVE_STRING_PATTERN, "[REDACTED]")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function sanitizeLogInput(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return sanitizeString(value, 500);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();

  if (value instanceof Error) {
    return {
      name: sanitizeString(value.name || "Error", 80),
      message: sanitizeString(value.message || "Unexpected error", 300),
    };
  }

  if (depth >= 4) return "[Truncated]";

  if (typeof value === "object") {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);

    if (Array.isArray(value)) {
      return value.slice(0, 25).map((item) => sanitizeLogInput(item, depth + 1, seen));
    }

    const sanitized = {};
    for (const [key, entryValue] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = "[REDACTED]";
        continue;
      }
      sanitized[key] = sanitizeLogInput(entryValue, depth + 1, seen);
    }
    return sanitized;
  }

  return String(value).slice(0, 200);
}

const redactFormat = winston.format((info) => {
  const cleaned = sanitizeLogInput(info);
  return Object.assign(info, cleaned);
});

const isProduction = process.env.NODE_ENV === "production";

const devConsoleFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  redactFormat(),
  winston.format.colorize({ level: true }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const cleanMeta = { ...meta };
    delete cleanMeta.splat;
    const metaKeys = Object.keys(cleanMeta);
    const metaSuffix = metaKeys.length ? ` ${JSON.stringify(cleanMeta)}` : "";
    return `[${timestamp}] ${level}: ${message}${metaSuffix}`;
  }),
);

const structuredFormat = winston.format.combine(
  winston.format.timestamp(),
  redactFormat(),
  winston.format.json(),
);

winston.addColors({
  error: "red",
  warn: "yellow",
  info: "cyan",
  debug: "gray",
});

export const logger = winston.createLogger({
  levels: LOG_LEVELS,
  level: resolveLogLevel(),
  defaultMeta: { service: "pulseworks-api" },
  transports: [
    new winston.transports.Console({
      format: isProduction ? structuredFormat : devConsoleFormat,
    }),
    new winston.transports.File({
      filename: resolve(logsDirectory, "error.log"),
      level: "error",
      format: structuredFormat,
      maxsize: 5 * 1024 * 1024,
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: resolve(logsDirectory, "combined.log"),
      format: structuredFormat,
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
    }),
  ],
  exitOnError: false,
});
