import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { createServer } from "node:http";
import { Server as SocketServer } from "socket.io";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import { authRouter } from "./routes/auth.js";
import { taskRouter } from "./routes/tasks.js";
import { userRouter } from "./routes/users.js";
import { teamRouter } from "./routes/teams.js";
import { projectRouter } from "./routes/projects.js";
import { aiRouter } from "./routes/ai.js";
import { activityRouter } from "./routes/activity.js";

const app = express();
const httpServer = createServer(app);
const io = new SocketServer(httpServer, { cors: { origin: clientOrigin, credentials: true } });
app.locals.io = io;

io.use(async (socket, next) => {
  const rawCookie = socket.handshake.headers.cookie || "";
  const token = Object.fromEntries(rawCookie.split(";").map((part) => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
  })).pw_session;
  if (!token) return next(new Error("Not authenticated"));
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = payload.sub;
    socket.join(`user:${payload.sub}`);
    return next();
  } catch {
    return next(new Error("Not authenticated"));
  }
});

io.on("connection", (socket) => {
  socket.on("disconnect", () => {});
});
const port = Number(process.env.PORT) || 4000;
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is required. Set it in the server .env file.");
}
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
}

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: clientOrigin, credentials: true }));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRouter);
app.use("/api/tasks", taskRouter);
app.use("/api/users", userRouter);
app.use("/api/teams", teamRouter);
app.use("/api/projects", projectRouter);
app.use("/api/ai", aiRouter);
app.use("/api/activity", activityRouter);
app.use("/api", (_req, res) => res.status(404).json({ message: "API route not found." }));

app.use((error, _req, res, _next) => {
  if (error?.name === "MulterError") {
    return res.status(400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "Image must be 5 MB or smaller." : "Invalid image upload." });
  }
  if (error?.name === "ValidationError") {
    return res.status(400).json({ message: "Please check the submitted task details." });
  }
  if (error?.code === 11000) {
    return res.status(409).json({ message: "An account with this email already exists." });
  }
  console.error(error);
  return res.status(error.status || 500).json({ message: error.status ? error.message : "The server could not complete this request." });
});

await mongoose.connect(process.env.MONGODB_URI);
httpServer.listen(port, () => console.log(`PulseWorks API listening on http://localhost:${port}`));
