import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { recordActivityLog } from "../utils/activityLogger.js";

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      void recordActivityLog({
        level: "warn",
        action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
        description: `Unauthenticated access attempt on ${req.method} ${(req.originalUrl || "").split("?")[0]}.`,
        req,
        realtime: true,
      });
      return res.status(401).json({ message: "Not authenticated." });
    }
    if (!roles.includes(req.user.role)) {
      void recordActivityLog({
        level: "warn",
        user: req.user,
        action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
        description: `Forbidden access attempt by ${req.user.email} (${req.user.role}) on ${req.method} ${(req.originalUrl || "").split("?")[0]}.`,
        req,
        metadata: { requiredRoles: roles, actualRole: req.user.role },
        realtime: true,
      });
      return res.status(403).json({ message: "Forbidden." });
    }
    return next();
  };
}
