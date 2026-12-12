import crypto from "node:crypto";
import mongoose from "mongoose";

export const ACTIVITY_LOG_LEVELS = ["error", "warn", "info", "debug"];
export const ACTIVITY_USER_ROLES = ["Admin", "Manager", "Employee", "Anonymous"];

export const LOG_ACTIONS = {
  LOGIN_SUCCESS: "LOGIN_SUCCESS",
  LOGIN_FAILED: "LOGIN_FAILED",
  REGISTER_SUCCESS: "REGISTER_SUCCESS",
  LOGOUT: "LOGOUT",
  UNAUTHORIZED_ACCESS: "UNAUTHORIZED_ACCESS",
  TASK_CREATED: "TASK_CREATED",
  TASK_ASSIGNED: "TASK_ASSIGNED",
  TASK_REASSIGNED: "TASK_REASSIGNED",
  TASK_STATUS_CHANGED: "TASK_STATUS_CHANGED",
  TASK_COMPLETED: "TASK_COMPLETED",
  TASK_UPDATED: "TASK_UPDATED",
  TASK_DELETED: "TASK_DELETED",
  TASK_COMMENTED: "TASK_COMMENTED",
  EMPLOYEE_CREATED: "EMPLOYEE_CREATED",
  EMPLOYEE_UPDATED: "EMPLOYEE_UPDATED",
  EMPLOYEE_DEACTIVATED: "EMPLOYEE_DEACTIVATED",
  EMPLOYEE_ACTIVATED: "EMPLOYEE_ACTIVATED",
  EMPLOYEE_DELETED: "EMPLOYEE_DELETED",
  TEAM_CREATED: "TEAM_CREATED",
  TEAM_UPDATED: "TEAM_UPDATED",
  TEAM_DELETED: "TEAM_DELETED",
  PROJECT_CREATED: "PROJECT_CREATED",
  PROJECT_UPDATED: "PROJECT_UPDATED",
  PROJECT_DELETED: "PROJECT_DELETED",
  AI_SUMMARY_GENERATED: "AI_SUMMARY_GENERATED",
};

const activityLogSchema = new mongoose.Schema({
  logId: {
    type: String,
    required: true,
    unique: true,
    immutable: true,
    default: () => `LOG-${crypto.randomUUID()}`,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
    immutable: true,
  },
  userName: {
    type: String,
    trim: true,
    maxlength: 120,
    default: "",
    immutable: true,
  },
  userEmail: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 254,
    default: "",
    immutable: true,
  },
  userRole: {
    type: String,
    enum: ACTIVITY_USER_ROLES,
    default: "Anonymous",
    required: true,
    immutable: true,
  },
  action: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
    immutable: true,
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 500,
    immutable: true,
  },
  taskId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Task",
    default: null,
    immutable: true,
  },
  taskTitle: {
    type: String,
    trim: true,
    maxlength: 140,
    default: "",
    immutable: true,
  },
  level: {
    type: String,
    enum: ACTIVITY_LOG_LEVELS,
    default: "info",
    required: true,
    immutable: true,
  },
  method: {
    type: String,
    trim: true,
    maxlength: 16,
    default: "",
    immutable: true,
  },
  endpoint: {
    type: String,
    trim: true,
    maxlength: 256,
    default: "",
    immutable: true,
  },
  ipAddress: {
    type: String,
    trim: true,
    maxlength: 64,
    default: "",
    immutable: true,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
    immutable: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
    required: true,
    immutable: true,
  },
}, {
  timestamps: true,
});

activityLogSchema.index({ userId: 1, timestamp: -1 });
activityLogSchema.index({ action: 1, timestamp: -1 });
activityLogSchema.index({ timestamp: -1 });
activityLogSchema.index({ userEmail: 1, timestamp: -1 });
activityLogSchema.index({ level: 1, timestamp: -1 });
activityLogSchema.index({ userRole: 1, timestamp: -1 });

function rejectMutation() {
  throw new Error("Audit logs are append-only and cannot be modified or deleted.");
}

for (const hook of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
]) {
  activityLogSchema.pre(hook, rejectMutation);
}

export const ActivityLog = mongoose.model("ActivityLog", activityLogSchema);
