import { Router } from "express";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { authorize } from "../middleware/authorize.js";
import { Activity } from "../models/Activity.js";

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
  return { id: user._id, name: user.name, email: user.email, role: user.role, active: user.active, profileImage: user.profileImage };
}

async function notifyAdmins(req, message, targetUser) {
  const admins = await User.find({ role: "Admin", active: true }).select("_id");
  const recipients = admins.map((admin) => admin._id);
  const activity = await Activity.create({ type: "admin", message, performedBy: req.user._id, recipients, targetUser });
  recipients.forEach((id) => req.app.locals.io.to(`user:${id}`).emit("notification", activity));
}

userRouter.use(requireAuth);

userRouter.get("/", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const query = {};
    if (typeof req.query.search === "string" && req.query.search.trim()) query.$or = [
      { name: { $regex: req.query.search.trim().slice(0, 100), $options: "i" } },
      { email: { $regex: req.query.search.trim().slice(0, 100), $options: "i" } },
    ];
    if (["Admin", "Manager", "Employee"].includes(req.query.role)) query.role = req.query.role;
    if (req.query.active === "true" || req.query.active === "false") query.active = req.query.active === "true";
    const [users, total] = await Promise.all([
      User.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(query),
    ]);
    res.json({ users: users.map(publicUser), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

userRouter.post("/", authorize("Admin"), async (req, res, next) => {
  try {
    const { name, email, password, role = "Employee" } = req.body;
    if (!["Admin", "Manager", "Employee"].includes(role)) return res.status(400).json({ message: "Invalid role." });
    if (typeof password !== "string" || password.length < 10) return res.status(400).json({ message: "Password must be at least 10 characters." });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email: email?.trim().toLowerCase(), passwordHash, role });
    await notifyAdmins(req, `User ${user.name} was created`, user._id);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) { next(error); }
});

userRouter.put("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid user ID." });
    const updates = {};
    if (typeof req.body.name === "string") updates.name = req.body.name;
    if (["Admin", "Manager", "Employee"].includes(req.body.role)) updates.role = req.body.role;
    if (typeof req.body.active === "boolean") updates.active = req.body.active;
    const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ message: "User not found." });
    await notifyAdmins(req, `User ${user.name} was ${typeof req.body.active === "boolean" ? (req.body.active ? "activated" : "deactivated") : "updated"}`, user._id);
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
});

userRouter.delete("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid user ID." });
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found." });
    await notifyAdmins(req, `User ${user.name} was deleted`, user._id);
    res.status(204).end();
  } catch (error) { next(error); }
});

async function uploadProfile(file) {
  if (!process.env.CLOUDINARY_CLOUD_NAME) throw Object.assign(new Error("Cloudinary is not configured."), { status: 503 });
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ folder: "pulseworks/profiles", resource_type: "image", allowed_formats: ["jpg", "jpeg", "png", "webp"] }, (error, result) => {
      if (error) return reject(Object.assign(new Error("Cloudinary could not upload the image."), { status: 502 }));
      resolve({ url: result.secure_url, publicId: result.public_id });
    });
    stream.end(file.buffer);
  });
}

userRouter.put("/profile/image", upload.single("image"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: "Image is required." });
    const profileImage = await uploadProfile(req.file);
    const previousId = req.user.profileImage?.publicId;
    req.user.profileImage = profileImage;
    await req.user.save();
    if (previousId) await cloudinary.uploader.destroy(previousId).catch(() => {});
    res.json({ user: publicUser(req.user) });
  } catch (error) { next(error); }
});

userRouter.delete("/profile/image", async (req, res, next) => {
  try {
    const publicId = req.user.profileImage?.publicId;
    if (publicId) await cloudinary.uploader.destroy(publicId).catch(() => {});
    req.user.profileImage = { url: "", publicId: "" };
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  } catch (error) { next(error); }
});
