import "dotenv/config";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { User } from "./models/User.js";
import { activityRouter } from "./routes/activity.js";
import { aiRouter } from "./routes/ai.js";
import { authRouter } from "./routes/auth.js";
import { logsRouter } from "./routes/logs.js";
import { projectRouter } from "./routes/projects.js";
import { taskRouter } from "./routes/tasks.js";
import { teamRouter } from "./routes/teams.js";
import { userRouter } from "./routes/users.js";
import { initializeSocketServer } from "./realtime/socket.js";
import { isCloudinaryConfigured, verifyCloudinaryConnection } from "./utils/cloudinary.js";
import { logger, sanitizeLogInput } from "./utils/logger.js";

const app = express();
const port = Number(process.env.PORT) || 4000;

const configuredOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const allowedOrigins = new Set([
  ...configuredOrigins,
  ...(process.env.RENDER_EXTERNAL_URL ? [process.env.RENDER_EXTERNAL_URL.trim()] : []),
  `http://localhost:${port}`,
  `http://127.0.0.1:${port}`,
]);

const clientOrigin = (origin, callback) => {
  if (!origin || allowedOrigins.has(origin)) return callback(null, true);
  return callback(null, false);
};

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is required. Set it in backend/.env.");
}
if (
  process.env.NODE_ENV === "production" &&
  /^(mongodb:\/\/)?(127\.0\.0\.1|localhost)(:|\/)/i.test(process.env.MONGODB_URI)
) {
  throw new Error("MONGODB_URI must point to an external MongoDB database in production.");
}
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
}

const httpServer = createServer(app);
const io = initializeSocketServer(httpServer, clientOrigin);
app.locals.io = io;

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "img-src": ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
      "connect-src": ["'self'", "ws:", "wss:"],
      "upgrade-insecure-requests": process.env.NODE_ENV === "production" && process.env.FORCE_HTTPS === "true" ? [] : null,
    },
  },
}));
app.use(cors({ origin: clientOrigin, credentials: true }));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => res.json({
  status: "ok",
  uptime: Math.round(process.uptime()),
  cloudinary: isCloudinaryConfigured() ? "configured" : "not_configured",
}));
app.use("/api/auth", authRouter);
app.use("/api/tasks", taskRouter);
app.use("/api/users", userRouter);
app.use("/api/teams", teamRouter);
app.use("/api/projects", projectRouter);
app.use("/api/ai", aiRouter);
app.use("/api/activity", activityRouter);
app.use("/api/logs", logsRouter);
app.use("/api", (_req, res) => res.status(404).json({ message: "API route not found." }));

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(serverDir, "..", "frontend", "dist");
const indexHtml = path.join(distDir, "index.html");
app.use(express.static(distDir));
app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api")) return next();
  return res.sendFile(indexHtml);
});

app.use((error, req, res, _next) => {
  if (error?.name === "MulterError") {
    return res.status(400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "Uploaded image exceeds the file size limit." : "Invalid image upload." });
  }
  if (error?.name === "ValidationError") {
    return res.status(400).json({ message: "Please check the submitted details." });
  }
  if (error?.code === 11000) {
    return res.status(409).json({ message: "A record with this unique value already exists." });
  }
  logger.error("Unhandled server error.", {
    method: req.method,
    endpoint: (req.originalUrl || "").split("?")[0],
    status: error?.status || 500,
    error: sanitizeLogInput(error),
  });
  return res.status(error.status || 500).json({ message: error.status ? error.message : "The server could not complete this request." });
});

async function normalizeLegacyUsers() {
  await Promise.all([
    User.updateMany({ role: "admin" }, { $set: { role: "Admin" } }),
    User.updateMany({ role: "manager" }, { $set: { role: "Manager" } }),
    User.updateMany({ role: "employee" }, { $set: { role: "Employee" } }),
    User.updateMany({ active: { $exists: false } }, { $set: { active: true } }),
  ]);
}

try {
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15000,
  });
  await normalizeLegacyUsers();
  await verifyCloudinaryConnection();
  httpServer.listen(port, () => {
    logger.info(`PulseWorks API listening on http://localhost:${port}`, {
      env: process.env.NODE_ENV || "development",
      logLevel: logger.level,
    });
  });
} catch (error) {
  logger.error("PulseWorks API could not start.", {
    mongoUriConfigured: Boolean(process.env.MONGODB_URI),
    mongoUriUsesAtlas: process.env.MONGODB_URI?.includes("mongodb+srv://") === true,
    error: sanitizeLogInput(error),
  });
  process.exitCode = 1;
}
