import { Router } from "express";
import mongoose from "mongoose";
import {
  ACTIVITY_LOG_LEVELS,
  ACTIVITY_USER_ROLES,
  ActivityLog,
  LOG_ACTIONS,
} from "../models/ActivityLog.js";
import { requireAuth } from "../middleware/auth.js";
import { authorize } from "../middleware/authorize.js";

export const logsRouter = Router();

logsRouter.use(requireAuth, authorize("Admin"));

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseDateBoundary(dateString, endOfDay = false) {
  if (typeof dateString !== "string" || !dateString.trim()) return null;
  const trimmed = dateString.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = endOfDay ? "T23:59:59.999Z" : "T00:00:00.000Z";
    const parsed = new Date(`${trimmed}${suffix}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

logsRouter.get("/", async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 120) : "";
    const roleRaw = typeof req.query.role === "string" ? req.query.role.trim() : "all";
    const action = typeof req.query.action === "string" ? req.query.action.trim() : "all";
    const level = typeof req.query.level === "string" ? req.query.level.trim().toLowerCase() : "all";
    const startDate = parseDateBoundary(req.query.startDate, false);
    const endDate = parseDateBoundary(req.query.endDate, true);

    if (req.query.startDate && !startDate) {
      return res.status(400).json({ message: "Invalid startDate filter." });
    }
    if (req.query.endDate && !endDate) {
      return res.status(400).json({ message: "Invalid endDate filter." });
    }
    if (startDate && endDate && startDate > endDate) {
      return res.status(400).json({ message: "Start date must be on or before end date." });
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 15));
    const skip = (page - 1) * limit;

    const query = {};
    if (roleRaw && roleRaw.toLowerCase() !== "all") {
      const matchedRole = ACTIVITY_USER_ROLES.find((item) => item.toLowerCase() === roleRaw.toLowerCase());
      if (!matchedRole) {
        return res.status(400).json({ message: "Invalid role filter." });
      }
      query.userRole = matchedRole;
    }

    if (level && level !== "all") {
      if (!ACTIVITY_LOG_LEVELS.includes(level)) {
        return res.status(400).json({ message: "Invalid log level filter." });
      }
      query.level = level;
    }

    if (action && action !== "all") {
      query.action = action;
    }

    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) query.timestamp.$gte = startDate;
      if (endDate) query.timestamp.$lte = endDate;
    }

    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      query.$or = [
        { userName: pattern },
        { userEmail: pattern },
        { action: pattern },
        { description: pattern },
        { taskTitle: pattern },
        { logId: pattern },
      ];
    }

    const [logs, total, distinctActions, levelBreakdown] = await Promise.all([
      ActivityLog.find(query)
        .sort({ timestamp: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(query),
      ActivityLog.distinct("action"),
      ActivityLog.aggregate([
        { $match: query },
        { $group: { _id: "$level", count: { $sum: 1 } } },
      ]),
    ]);

    const summary = { total, error: 0, warn: 0, info: 0, debug: 0 };
    for (const item of levelBreakdown) {
      if (item?._id && Object.hasOwn(summary, item._id)) {
        summary[item._id] = item.count;
      }
    }

    const availableActions = [...new Set([...Object.values(LOG_ACTIONS), ...distinctActions])]
      .filter(Boolean)
      .sort();

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return res.json({
      logs: logs.map((entry) => ({
        _id: String(entry._id),
        logId: entry.logId,
        userId: entry.userId ? String(entry.userId) : null,
        userName: entry.userName || "",
        userEmail: entry.userEmail || "",
        userRole: entry.userRole || "Anonymous",
        action: entry.action,
        description: entry.description,
        taskId: entry.taskId ? String(entry.taskId) : null,
        taskTitle: entry.taskTitle || "",
        level: entry.level,
        method: entry.method || "",
        endpoint: entry.endpoint || "",
        ipAddress: entry.ipAddress || "",
        metadata: entry.metadata || {},
        timestamp: entry.timestamp,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      filters: {
        actions: availableActions,
        levels: ACTIVITY_LOG_LEVELS,
        roles: ACTIVITY_USER_ROLES,
      },
      summary,
    });
  } catch (error) {
    return next(error);
  }
});

logsRouter.get("/:id", async (req, res, next) => {
  try {
    const idParam = req.params.id;
    const filter = mongoose.isValidObjectId(idParam)
      ? { $or: [{ _id: idParam }, { logId: idParam }] }
      : { logId: idParam };

    const log = await ActivityLog.findOne(filter).lean();
    if (!log) {
      return res.status(404).json({ message: "Activity log entry not found." });
    }

    return res.json({
      log: {
        _id: String(log._id),
        logId: log.logId,
        userId: log.userId ? String(log.userId) : null,
        userName: log.userName || "",
        userEmail: log.userEmail || "",
        userRole: log.userRole || "Anonymous",
        action: log.action,
        description: log.description,
        taskId: log.taskId ? String(log.taskId) : null,
        taskTitle: log.taskTitle || "",
        level: log.level,
        method: log.method || "",
        endpoint: log.endpoint || "",
        ipAddress: log.ipAddress || "",
        metadata: log.metadata || {},
        timestamp: log.timestamp,
      },
    });
  } catch (error) {
    return next(error);
  }
});

logsRouter.use((_req, res) => {
  return res.status(405).json({
    message: "Audit logs are read-only and cannot be created, modified, or deleted.",
  });
});
