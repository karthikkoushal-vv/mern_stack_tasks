import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { recordActivityLog } from "../utils/activityLogger.js";

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many sign-in attempts. Try again in 15 minutes." },
});

function isHttpsRequest(req) {
  return Boolean(req.secure || req.headers["x-forwarded-proto"] === "https");
}

function setSessionCookie(req, res, userId) {
  const token = jwt.sign({}, process.env.JWT_SECRET, { subject: userId.toString(), expiresIn: "7d" });
  res.cookie("pw_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && isHttpsRequest(req),
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    profileImage: user.profileImage,
  };
}

function validPassword(password) {
  return typeof password === "string"
    && Buffer.byteLength(password, "utf8") <= 72
    && password.length >= 10
    && /[a-z]/.test(password)
    && /[A-Z]/.test(password)
    && /\d/.test(password);
}

authRouter.post("/register", authLimiter, async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 60) {
      return res.status(400).json({ message: "Name must be between 2 and 60 characters." });
    }
    if (typeof email !== "string" || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: "Enter a valid email address." });
    }
    if (!validPassword(password)) {
      return res.status(400).json({ message: "Password must be 10–72 characters with uppercase, lowercase, and a number." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const role = (await User.countDocuments()) === 0 ? "Admin" : "Employee";
    const user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash, role });
    setSessionCookie(req, res, user._id);

    await recordActivityLog({
      level: "info",
      user,
      action: LOG_ACTIONS.REGISTER_SUCCESS,
      description: `${role} account registered (${user.email}).`,
      req,
    });

    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

authRouter.post("/login", authLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password.length || password.length > 72) {
      return res.status(400).json({ message: "Enter your email and password." });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");
    if (!user || !(await user.verifyPassword(password))) {
      await recordActivityLog({
        level: "warn",
        user: user || null,
        userName: user?.name || "",
        userEmail: normalizedEmail,
        userRole: user?.role || "Anonymous",
        action: LOG_ACTIONS.LOGIN_FAILED,
        description: `Failed login attempt for ${normalizedEmail}.`,
        req,
        metadata: { reason: user ? "Invalid password" : "Account not found" },
        realtime: true,
      });
      return res.status(401).json({ message: "Email or password is incorrect." });
    }
    if (user.active === false) {
      await recordActivityLog({
        level: "warn",
        user,
        action: LOG_ACTIONS.LOGIN_FAILED,
        description: `Login blocked for inactive account ${user.email}.`,
        req,
        metadata: { reason: "Account inactive" },
        realtime: true,
      });
      return res.status(403).json({ message: "This account is inactive." });
    }

    setSessionCookie(req, res, user._id);
    await recordActivityLog({
      level: "info",
      user,
      action: LOG_ACTIONS.LOGIN_SUCCESS,
      description: `${user.role} signed in (${user.email}).`,
      req,
    });

    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

authRouter.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

authRouter.post("/logout", async (req, res) => {
  const token = req.cookies?.pw_session;
  if (token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub).select("_id name email role");
      await recordActivityLog({
        level: "info",
        user: user || null,
        userId: user?._id || payload.sub,
        userRole: user?.role || "Anonymous",
        action: LOG_ACTIONS.LOGOUT,
        description: user ? `${user.email} signed out.` : "User session signed out.",
        req,
      });
    } catch {
      await recordActivityLog({
        level: "info",
        action: LOG_ACTIONS.LOGOUT,
        description: "Session cleared on sign-out.",
        req,
      });
    }
  }

  res.clearCookie("pw_session", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && isHttpsRequest(req),
    sameSite: "lax",
    path: "/",
  });
  return res.status(204).end();
});
