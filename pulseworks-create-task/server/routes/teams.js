import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/auth.js";
import { authorize } from "../middleware/authorize.js";
import { Team } from "../models/Team.js";
import { Activity } from "../models/Activity.js";

export const teamRouter = Router();
teamRouter.use(requireAuth);

teamRouter.get("/", async (req, res, next) => {
  try {
    const filter = req.user.role === "Employee" ? { members: req.user._id } : {};
    res.json({ teams: await Team.find(filter).populate("leader members", "name email role").sort({ createdAt: -1 }) });
  } catch (error) { next(error); }
});

teamRouter.post("/", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    const team = await Team.create({
      name: req.body.name,
      description: req.body.description,
      leader: mongoose.isValidObjectId(req.body.leader) ? req.body.leader : null,
      members: [...new Set((req.body.members || []).filter((id) => mongoose.isValidObjectId(id)))],
    });
    const populated = await team.populate("leader members", "name email role");
    const recipients = [...new Set(populated.members.map((member) => member._id.toString()))];
    const activity = await Activity.create({ type: "team", message: `Team ${team.name} was created`, performedBy: req.user._id, recipients, targetTeam: team._id });
    recipients.forEach((id) => req.app.locals.io.to(`user:${id}`).emit("notification", activity));
    res.status(201).json({ team: populated });
  } catch (error) { next(error); }
});

teamRouter.put("/:id", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid team ID." });
    const updates = {};
    for (const key of ["name", "description"]) if (typeof req.body[key] === "string") updates[key] = req.body[key];
    if (mongoose.isValidObjectId(req.body.leader)) updates.leader = req.body.leader;
    if (Array.isArray(req.body.members)) updates.members = [...new Set(req.body.members.filter((id) => mongoose.isValidObjectId(id)))];
    const team = await Team.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true }).populate("leader members", "name email role");
    if (!team) return res.status(404).json({ message: "Team not found." });
    const recipients = team.members.map((member) => member._id.toString());
    const activity = await Activity.create({ type: "team", message: `Team ${team.name} was updated`, performedBy: req.user._id, recipients, targetTeam: team._id });
    recipients.forEach((id) => req.app.locals.io.to(`user:${id}`).emit("notification", activity));
    res.json({ team });
  } catch (error) { next(error); }
});

teamRouter.delete("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid team ID." });
    const team = await Team.findByIdAndDelete(req.params.id);
    if (!team) return res.status(404).json({ message: "Team not found." });
    res.status(204).end();
  } catch (error) { next(error); }
});
