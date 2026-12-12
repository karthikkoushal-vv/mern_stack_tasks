import mongoose from "mongoose";
import { ACTIVITY_LOG_LEVELS, ACTIVITY_USER_ROLES, ActivityLog } from "../models/ActivityLog.js";
import { emitAdminLogEvent } from "../realtime/socket.js";
import {
  extractRequestContext,
  logger,
  normalizeIpAddress,
  sanitizeLogInput,
  sanitizeString,
} from "./logger.js";

function toValidObjectId(value) {
  if (!value) return null;
  if (value instanceof mongoose.Types.ObjectId) return value;
  const str = String(value);
  return mongoose.isValidObjectId(str) ? new mongoose.Types.ObjectId(str) : null;
}

function normalizeUserRole(role) {
  if (typeof role !== "string") return "Anonymous";
  const matched = ACTIVITY_USER_ROLES.find((item) => item.toLowerCase() === role.trim().toLowerCase());
  return matched || "Anonymous";
}

function normalizeLevel(level) {
  if (typeof level !== "string") return "info";
  const normalized = level.trim().toLowerCase();
  return ACTIVITY_LOG_LEVELS.includes(normalized) ? normalized : "info";
}

function serializeLogEntry(doc) {
  const plain = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    _id: String(plain._id),
    logId: plain.logId,
    userId: plain.userId ? String(plain.userId) : null,
    userName: plain.userName || "",
    userEmail: plain.userEmail || "",
    userRole: plain.userRole || "Anonymous",
    action: plain.action,
    description: plain.description,
    taskId: plain.taskId ? String(plain.taskId) : null,
    taskTitle: plain.taskTitle || "",
    level: plain.level,
    method: plain.method || "",
    endpoint: plain.endpoint || "",
    ipAddress: plain.ipAddress || "",
    metadata: plain.metadata || {},
    timestamp: plain.timestamp,
  };
}

/**
 * Records an immutable application audit log entry via Winston and MongoDB,
 * and broadcasts critical events to connected Admin clients via Socket.IO.
 */
export async function recordActivityLog({
  level = "info",
  user = null,
  userId = null,
  userName = "",
  userEmail = "",
  userRole = "",
  action,
  description,
  task = null,
  taskId = null,
  taskTitle = "",
  req = null,
  method = "",
  endpoint = "",
  ipAddress = "",
  metadata = {},
  realtime = false,
} = {}) {
  const safeLevel = normalizeLevel(level);
  const safeAction = sanitizeString(action || "UNKNOWN_ACTION", 80);
  const safeDescription = sanitizeString(description || safeAction, 500);
  const reqContext = extractRequestContext(req);

  const resolvedUserId = toValidObjectId(user?._id ?? user?.id ?? userId);
  const resolvedUserName = sanitizeString(user?.name ?? userName ?? "", 120);
  const resolvedUserEmail = sanitizeString(user?.email ?? userEmail ?? "", 254).toLowerCase();
  const resolvedUserRole = normalizeUserRole(user?.role ?? userRole);

  const resolvedTaskId = toValidObjectId(task?._id ?? task?.id ?? taskId);
  const resolvedTaskTitle = sanitizeString(task?.title ?? taskTitle ?? "", 140);

  const resolvedMethod = sanitizeString(method || reqContext.method || "", 16).toUpperCase();
  const resolvedEndpoint = sanitizeString(endpoint || reqContext.endpoint || "", 256);
  const resolvedIpAddress = normalizeIpAddress(ipAddress || reqContext.ipAddress || "");
  const safeMetadata = sanitizeLogInput(metadata && typeof metadata === "object" ? metadata : {});

  logger.log(safeLevel, safeDescription, {
    action: safeAction,
    userId: resolvedUserId ? String(resolvedUserId) : null,
    userEmail: resolvedUserEmail || undefined,
    userRole: resolvedUserRole,
    taskId: resolvedTaskId ? String(resolvedTaskId) : undefined,
    method: resolvedMethod || undefined,
    endpoint: resolvedEndpoint || undefined,
    ipAddress: resolvedIpAddress || undefined,
    metadata: safeMetadata,
  });

  try {
    if (mongoose.connection.readyState !== 1) {
      return null;
    }

    const created = await ActivityLog.create({
      userId: resolvedUserId,
      userName: resolvedUserName,
      userEmail: resolvedUserEmail,
      userRole: resolvedUserRole,
      action: safeAction,
      description: safeDescription,
      taskId: resolvedTaskId,
      taskTitle: resolvedTaskTitle,
      level: safeLevel,
      method: resolvedMethod,
      endpoint: resolvedEndpoint,
      ipAddress: resolvedIpAddress,
      metadata: safeMetadata,
      timestamp: new Date(),
    });

    const serialized = serializeLogEntry(created);
    if (realtime) {
      emitAdminLogEvent(serialized);
    }
    return serialized;
  } catch (error) {
    logger.error("Failed to persist activity log entry.", {
      action: safeAction,
      error: sanitizeLogInput(error),
    });
    return null;
  }
}
