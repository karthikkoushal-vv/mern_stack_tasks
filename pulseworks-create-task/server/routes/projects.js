import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/auth.js";
import { authorize } from "../middleware/authorize.js";
import { Project } from "../models/Project.js";
import { Team } from "../models/Team.js";
import { Task } from "../models/Task.js";
import { Activity } from "../models/Activity.js";

export const projectRouter = Router();
projectRouter.use(requireAuth);

projectRouter.get("/", async (req, res, next) => {
  try {
    const filter = req.user.role === "Employee" ? {} : {};
    const projects = await Project.find(filter).populate("manager teams", "name role members").sort({ createdAt: -1 });
    const withProgress = await Promise.all(projects.map(async (project) => {
      const [total, completed] = await Promise.all([Task.countDocuments({ project: project._id }), Task.countDocuments({ project: project._id, status: "Completed" })]);
      return { ...project.toObject(), progress: total ? Math.round((completed / total) * 100) : 0 };
    }));
    res.json({ projects: withProgress });
  } catch (error) { next(error); }
});

projectRouter.post("/", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    const teams = (req.body.teams || []).filter((id) => mongoose.isValidObjectId(id));
    const project = await Project.create({
      name: req.body.name, description: req.body.description,
      startDate: req.body.startDate, endDate: req.body.endDate,
      manager: mongoose.isValidObjectId(req.body.manager) ? req.body.manager : null,
      teams, status: req.body.status,
    });
    const teamDocs = await Team.find({ _id: { $in: teams } }).select("members");
    const recipients = [...new Set(teamDocs.flatMap((team) => team.members.map((id) => id.toString())))];
    const activity = await Activity.create({ type: "project", message: `Project ${project.name} was created`, performedBy: req.user._id, recipients });
    recipients.forEach((id) => req.app.locals.io.to(`user:${id}`).emit("notification", activity));
    res.status(201).json({ project });
  } catch (error) { next(error); }
});

projectRouter.put("/:id", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid project ID." });
    const allowed = ["name", "description", "startDate", "endDate", "status"];
    const updates = {};
    allowed.forEach((key) => { if (req.body[key] !== undefined) updates[key] = req.body[key]; });
    if (mongoose.isValidObjectId(req.body.manager)) updates.manager = req.body.manager;
    if (Array.isArray(req.body.teams)) updates.teams = req.body.teams.filter((id) => mongoose.isValidObjectId(id));
    const project = await Project.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!project) return res.status(404).json({ message: "Project not found." });
    const teamDocs = await Team.find({ _id: { $in: project.teams } }).select("members");
    const recipients = [...new Set(teamDocs.flatMap((team) => team.members.map((id) => id.toString())))];
    const activity = await Activity.create({ type: "project", message: `Project ${project.name} was updated`, performedBy: req.user._id, recipients });
    recipients.forEach((id) => req.app.locals.io.to(`user:${id}`).emit("notification", activity));
    res.json({ project });
  } catch (error) { next(error); }
});

projectRouter.delete("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid project ID." });
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found." });
    await Task.updateMany({ project: project._id }, { $set: { project: null } });
    res.status(204).end();
  } catch (error) { next(error); }
});
