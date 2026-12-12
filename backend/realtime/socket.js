import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { User } from "../models/User.js";
import { recordActivityLog } from "../utils/activityLogger.js";
import { logger, normalizeIpAddress } from "../utils/logger.js";

let io;

export function userRoom(userId) {
  return `user:${userId}`;
}

export function roleRoom(role) {
  return `role:${role}`;
}

function getSocketIp(socket) {
  const forwarded = socket.handshake?.headers?.["x-forwarded-for"];
  return normalizeIpAddress(
    (typeof forwarded === "string" ? forwarded : "")
    || socket.handshake?.address
    || "",
  );
}

export function initializeSocketServer(httpServer, allowedOriginFn) {
  io = new Server(httpServer, {
    cors: {
      origin: allowedOriginFn,
      credentials: true,
    },
  });

  io.engine.use(cookieParser());
  io.use(async (socket, next) => {
    const ipAddress = getSocketIp(socket);
    try {
      const token = socket.request.cookies?.pw_session;
      if (!token) {
        void recordActivityLog({
          level: "warn",
          action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
          description: "Unauthorized Socket.IO connection attempt without session token.",
          method: "SOCKET",
          endpoint: "/socket.io",
          ipAddress,
          realtime: true,
        });
        return next(new Error("Not authenticated."));
      }

      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub).select("_id name email role active");
      if (!user) {
        void recordActivityLog({
          level: "warn",
          action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
          description: "Unauthorized Socket.IO connection attempt for unknown account.",
          method: "SOCKET",
          endpoint: "/socket.io",
          ipAddress,
          realtime: true,
        });
        return next(new Error("Not authenticated."));
      }

      if (user.active === false) {
        void recordActivityLog({
          level: "warn",
          user,
          action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
          description: `Inactive account ${user.email} attempted Socket.IO connection.`,
          method: "SOCKET",
          endpoint: "/socket.io",
          ipAddress,
          realtime: true,
        });
        return next(new Error("Account is inactive."));
      }

      socket.userId = String(user._id);
      socket.data.user = {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      };
      return next();
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
        void recordActivityLog({
          level: "warn",
          action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
          description: "Unauthorized Socket.IO connection attempt with invalid or expired token.",
          method: "SOCKET",
          endpoint: "/socket.io",
          ipAddress,
          realtime: true,
        });
        return next(new Error("Not authenticated."));
      }
      return next(error);
    }
  });

  io.on("connection", (socket) => {
    const { id, role, email } = socket.data.user;
    socket.join(userRoom(id));
    socket.join(roleRoom(role));
    logger.debug("Socket.IO client connected.", { userId: id, userEmail: email, userRole: role, socketId: socket.id });
    socket.on("disconnect", (reason) => {
      logger.debug("Socket.IO client disconnected.", { userId: id, userEmail: email, reason, socketId: socket.id });
    });
  });

  return io;
}

export function getRequestSocketId(req) {
  const socketId = req.get("X-Socket-ID");
  if (!socketId || !io) return undefined;
  const socket = io.sockets.sockets.get(socketId);
  return socket?.data.user?.id === String(req.user?._id) ? socketId : undefined;
}

export function emitNotificationToUsers(userIds = [], activity) {
  if (!io || !activity) return;
  const rooms = new Set(userIds.filter(Boolean).map((id) => userRoom(String(id))));
  for (const room of rooms) {
    io.to(room).emit("notification", activity);
  }
}

export function emitTaskRealtime(event, payload, targetUserIds = [], { roles = ["Admin", "Manager"], exceptSocketId } = {}) {
  if (!io) return;
  const rooms = new Set([
    ...targetUserIds.filter(Boolean).map((id) => userRoom(String(id))),
    ...roles.map((role) => roleRoom(role)),
  ]);
  for (const room of rooms) {
    const emitter = io.to(room);
    if (exceptSocketId) emitter.except(exceptSocketId).emit(event, payload);
    else emitter.emit(event, payload);
  }
}

export function emitWorkspaceRefresh(event, payload = {}, { roles = ["Admin", "Manager"], userIds = [] } = {}) {
  if (!io) return;
  const rooms = new Set([
    ...roles.map((role) => roleRoom(role)),
    ...userIds.filter(Boolean).map((id) => userRoom(String(id))),
  ]);
  for (const room of rooms) {
    io.to(room).emit(event, payload);
  }
}

export function emitAdminLogEvent(logEntry) {
  if (!io || !logEntry) return;
  io.to(roleRoom("Admin")).emit("log:new", { log: logEntry });
}
