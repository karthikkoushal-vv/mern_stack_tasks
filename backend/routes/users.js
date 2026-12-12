import { Router } from "express";
import multer from "multer";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { Activity } from "../models/Activity.js";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { authorize } from "../middleware/authorize.js";
import { emitNotificationToUsers, emitWorkspaceRefresh } from "../realtime/socket.js";
import { recordActivityLog } from "../utils/activityLogger.js";
import { destroyCloudinaryAsset, uploadImageBuffer } from "../utils/cloudinary.js";

export const userRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    const extension = /\.(jpg|jpeg|png|webp)$/i.test(file.originalname);
    return allowed.includes(file.mimetype) && extension
      ? callback(null, true)
      : callback(Object.assign(new Error("Choose a JPG, JPEG, PNG, or WEBP image."), { status: 400 }));
  },
});

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    profileImage: user.profileImage,
    createdAt: user.createdAt,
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

async function notifyAdmins(req, message, targetUser) {
  const admins = await User.find({ role: "Admin", active: true }).select("_id").lean();
  const recipients = admins.map((admin) => admin._id);
  if (!recipients.length) return;
  const activity = await Activity.create({
    type: "admin",
    message,
    performedBy: req.user._id,
    recipients,
    targetUser,
  });
  emitNotificationToUsers(recipients, activity);
}

userRouter.use(requireAuth);

userRouter.get("/", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const query = {};
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const escaped = req.query.search.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
      ];
    }
    if (["Admin", "Manager", "Employee"].includes(req.query.role)) query.role = req.query.role;
    if (req.query.active === "true" || req.query.active === "false") query.active = req.query.active === "true";

    const [users, total] = await Promise.all([
      User.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(query),
    ]);
    res.json({
      users: users.map(publicUser),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    next(error);
  }
});

userRouter.post("/", authorize("Admin"), async (req, res, next) => {
  try {
    const { name, email, password, role = "Employee" } = req.body || {};
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 60) {
      return res.status(400).json({ message: "Name must be between 2 and 60 characters." });
    }
    if (typeof email !== "string" || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: "Enter a valid email address." });
    }
    if (!["Admin", "Manager", "Employee"].includes(role)) {
      return res.status(400).json({ message: "Invalid role." });
    }
    if (!validPassword(password)) {
      return res.status(400).json({ message: "Password must be 10–72 characters with uppercase, lowercase, and a number." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash, role });
    await notifyAdmins(req, `User ${user.name} (${user.role}) was created`, user._id);
    emitWorkspaceRefresh("workspace:usersChanged", { user: publicUser(user) });

    await recordActivityLog({
      level: "info",
      user: req.user,
      action: LOG_ACTIONS.EMPLOYEE_CREATED,
      description: `Admin ${req.user.email} created ${user.role} account ${user.email}.`,
      req,
      metadata: {
        targetUserId: String(user._id),
        targetEmail: user.email,
        targetRole: user.role,
      },
      realtime: true,
    });

    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

userRouter.put("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid user ID." });
    const existing = await User.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: "User not found." });

    const isSelf = String(existing._id) === String(req.user._id);
    if (isSelf && req.body.active === false) {
      return res.status(400).json({ message: "You cannot deactivate your own active Admin account." });
    }
    if (isSelf && req.body.role && req.body.role !== "Admin") {
      return res.status(400).json({ message: "You cannot downgrade your own Admin role." });
    }

    const updates = {};
    if (typeof req.body.name === "string") {
      if (req.body.name.trim().length < 2 || req.body.name.trim().length > 60) {
        return res.status(400).json({ message: "Name must be between 2 and 60 characters." });
      }
      updates.name = req.body.name.trim();
    }
    if (typeof req.body.email === "string") {
      const normalizedEmail = req.body.email.trim().toLowerCase();
      if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return res.status(400).json({ message: "Enter a valid email address." });
      }
      if (normalizedEmail !== existing.email) {
        if (await User.exists({ email: normalizedEmail, _id: { $ne: existing._id } })) {
          return res.status(409).json({ message: "An account with this email already exists." });
        }
        updates.email = normalizedEmail;
      }
    }
    if (["Admin", "Manager", "Employee"].includes(req.body.role)) updates.role = req.body.role;
    if (typeof req.body.active === "boolean") updates.active = req.body.active;

    const wasActive = existing.active;
    const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    await notifyAdmins(
      req,
      `User ${user.name} was ${typeof req.body.active === "boolean" && req.body.active !== wasActive ? (req.body.active ? "activated" : "deactivated") : "updated"}`,
      user._id,
    );
    emitWorkspaceRefresh("workspace:usersChanged", { user: publicUser(user) });

    if (typeof req.body.active === "boolean" && req.body.active !== wasActive) {
      await recordActivityLog({
        level: req.body.active ? "info" : "warn",
        user: req.user,
        action: req.body.active ? LOG_ACTIONS.EMPLOYEE_ACTIVATED : LOG_ACTIONS.EMPLOYEE_DEACTIVATED,
        description: `Admin ${req.user.email} ${req.body.active ? "activated" : "deactivated"} account ${user.email}.`,
        req,
        metadata: { targetUserId: String(user._id), targetEmail: user.email },
        realtime: true,
      });
    } else {
      await recordActivityLog({
        level: "info",
        user: req.user,
        action: LOG_ACTIONS.EMPLOYEE_UPDATED,
        description: `Admin ${req.user.email} updated user ${user.email}.`,
        req,
        metadata: { targetUserId: String(user._id), targetEmail: user.email, updatedFields: Object.keys(updates) },
      });
    }

    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

userRouter.delete("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid user ID." });
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: "You cannot delete your own Admin account." });
    }
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found." });
    await notifyAdmins(req, `User ${user.name} was deleted`, user._id);
    emitWorkspaceRefresh("workspace:usersChanged", { deletedUserId: String(user._id) });

    await recordActivityLog({
      level: "warn",
      user: req.user,
      action: LOG_ACTIONS.EMPLOYEE_DELETED,
      description: `Admin ${req.user.email} deleted account ${user.email}.`,
      req,
      metadata: { targetUserId: String(user._id), targetEmail: user.email },
      realtime: true,
    });

    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

function uploadProfile(file) {
  return uploadImageBuffer(file.buffer, {
    folder: "pulseworks/profiles",
    allowedFormats: ["jpg", "jpeg", "png", "webp"],
  });
}

userRouter.put("/profile/image", upload.single("image"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: "Image is required." });
    const profileImage = await uploadProfile(req.file);
    const previousId = req.user.profileImage?.publicId;
    req.user.profileImage = profileImage;
    await req.user.save();
    if (previousId) await destroyCloudinaryAsset(previousId, "image").catch(() => {});
    return res.json({ user: publicUser(req.user) });
  } catch (error) {
    return next(error);
  }
});

userRouter.delete("/profile/image", async (req, res, next) => {
  try {
    const publicId = req.user.profileImage?.publicId;
    if (publicId) await destroyCloudinaryAsset(publicId, "image").catch(() => {});
    req.user.profileImage = { url: "", publicId: "" };
    await req.user.save();
    return res.json({ user: publicUser(req.user) });
  } catch (error) {
    return next(error);
  }
});
