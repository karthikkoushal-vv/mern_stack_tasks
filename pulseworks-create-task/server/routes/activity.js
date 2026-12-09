import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { Activity } from "../models/Activity.js";

export const activityRouter = Router();
activityRouter.use(requireAuth);

activityRouter.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const filter = { $or: [{ recipients: req.user._id }, { performedBy: req.user._id }, { recipients: { $size: 0 } }] };
    if (req.user.role === "Admin") filter.$or.push({ type: "admin" });
    const activities = await Activity.find(filter).populate("performedBy", "name email").sort({ createdAt: -1 }).limit(limit);
    res.json({ activities });
  } catch (error) { next(error); }
});

activityRouter.post("/:id/read", async (req, res, next) => {
  try {
    await Activity.updateOne({ _id: req.params.id, recipients: req.user._id }, { $addToSet: { readBy: req.user._id } });
    res.json({ ok: true });
  } catch (error) { next(error); }
});
