import jwt from "jsonwebtoken";
import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { User } from "../models/User.js";
import { recordActivityLog } from "../utils/activityLogger.js";

export async function requireAuth(req, res, next) {
  const token = req.cookies.pw_session;
  const endpointPath = (req.originalUrl || "").split("?")[0];

  if (!token) {
    if (endpointPath !== "/api/auth/me") {
      void recordActivityLog({
        level: "warn",
        action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
        description: `Unauthenticated request blocked on ${req.method} ${endpointPath}.`,
        req,
        realtime: true,
      });
    }
    return res.status(401).json({ message: "Not authenticated." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("_id name email role active profileImage");
    if (!user) {
      void recordActivityLog({
        level: "warn",
        action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
        description: `Unauthorized access attempt for unknown account on ${req.method} ${endpointPath}.`,
        req,
        realtime: true,
      });
      return res.status(401).json({ message: "Not authenticated." });
    }
    if (user.active === false) {
      void recordActivityLog({
        level: "warn",
        user,
        action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
        description: `Inactive account ${user.email} blocked from ${req.method} ${endpointPath}.`,
        req,
        realtime: true,
      });
      return res.status(403).json({ message: "This account is inactive." });
    }
    req.user = user;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      void recordActivityLog({
        level: "warn",
        action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
        description: `Invalid or expired session token on ${req.method} ${endpointPath}.`,
        req,
        realtime: true,
      });
      return res.status(401).json({ message: "Not authenticated." });
    }
    return next(error);
  }
}
