import { Router } from "express";
import mongoose from "mongoose";
import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { Activity } from "../models/Activity.js";
import { Project } from "../models/Project.js";
import { Task } from "../models/Task.js";
import { Team } from "../models/Team.js";
import { requireAuth } from "../middleware/auth.js";
import { authorize } from "../middleware/authorize.js";
import { emitNotificationToUsers, emitWorkspaceRefresh } from "../realtime/socket.js";
import { recordActivityLog } from "../utils/activityLogger.js";

export const projectRouter = Router();
projectRouter.use(requireAuth);

const VALID_PROJECT_STATUSES = ["Planning", "Active", "On Hold", "Completed"];

projectRouter.get("/", async (req, res, next) => {
  try {
    let filter = {};
    if (req.user.role === "Employee") {
      const [memberTeams, assignedTasks] = await Promise.all([
        Team.find({ members: req.user._id }).select("_id").lean(),
        Task.find({ assigneeId: req.user._id, project: { $ne: null } }).select("project").lean(),
      ]);
      const teamIds = memberTeams.map((team) => team._id);
      const taskProjectIds = assignedTasks.map((task) => task.project);
      filter = {
        $or: [
          { teams: { $in: teamIds } },
          { _id: { $in: taskProjectIds } },
        ],
      };
    }

    const projects = await Project.find(filter)
      .populate("manager", "name email role")
      .populate("teams", "name members")
      .sort({ createdAt: -1 });

    const withProgress = await Promise.all(projects.map(async (project) => {
      const [total, completed] = await Promise.all([
        Task.countDocuments({ project: project._id }),
        Task.countDocuments({ project: project._id, status: "Completed" }),
      ]);
      return {
        ...project.toObject(),
        taskCount: total,
        completedTaskCount: completed,
        progress: total ? Math.round((completed / total) * 100) : 0,
      };
    }));
    res.json({ projects: withProgress });
  } catch (error) {
    next(error);
  }
});

projectRouter.post("/", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
    const startDate = new Date(req.body.startDate);
    const endDate = new Date(req.body.endDate);
    const status = VALID_PROJECT_STATUSES.includes(req.body.status) ? req.body.status : "Planning";

    if (name.length < 2 || name.length > 120) {
      return res.status(400).json({ message: "Project name must be between 2 and 120 characters." });
    }
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return res.status(400).json({ message: "Choose valid start and end dates." });
    }
    if (startDate > endDate) {
      return res.status(400).json({ message: "End date must be on or after the start date." });
    }

    const teams = (req.body.teams || []).filter((id) => mongoose.isValidObjectId(id));
    const project = await Project.create({
      name,
      description,
      startDate,
      endDate,
      manager: mongoose.isValidObjectId(req.body.manager) ? req.body.manager : req.user._id,
      teams,
      status,
    });

    const populated = await project.populate([
      { path: "manager", select: "name email role" },
      { path: "teams", select: "name members" },
    ]);
    const teamDocs = await Team.find({ _id: { $in: teams } }).select("members");
    const recipients = [...new Set(teamDocs.flatMap((team) => team.members.map((id) => id.toString())))];
    if (recipients.length) {
      const activity = await Activity.create({
        type: "project",
        message: `Project ${project.name} was created`,
        performedBy: req.user._id,
        recipients,
      });
      emitNotificationToUsers(recipients, activity);
    }
    emitWorkspaceRefresh("workspace:projectsChanged", { project: populated.toObject() }, { userIds: recipients });

    await recordActivityLog({
      level: "info",
      user: req.user,
      action: LOG_ACTIONS.PROJECT_CREATED,
      description: `Project "${project.name}" created by ${req.user.email}.`,
      req,
      metadata: { projectId: String(project._id), projectName: project.name, status: project.status },
    });

    return res.status(201).json({
      project: { ...populated.toObject(), taskCount: 0, completedTaskCount: 0, progress: 0 },
    });
  } catch (error) {
    return next(error);
  }
});

projectRouter.put("/:id", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid project ID." });
    const updates = {};
    if (typeof req.body.name === "string") {
      const name = req.body.name.trim();
      if (name.length < 2 || name.length > 120) {
        return res.status(400).json({ message: "Project name must be between 2 and 120 characters." });
      }
      updates.name = name;
    }
    if (typeof req.body.description === "string") updates.description = req.body.description.trim();
    if (req.body.startDate) updates.startDate = new Date(req.body.startDate);
    if (req.body.endDate) updates.endDate = new Date(req.body.endDate);
    if (VALID_PROJECT_STATUSES.includes(req.body.status)) updates.status = req.body.status;
    if (req.body.manager !== undefined) {
      updates.manager = mongoose.isValidObjectId(req.body.manager) ? req.body.manager : null;
    }
    if (Array.isArray(req.body.teams)) {
      updates.teams = req.body.teams.filter((id) => mongoose.isValidObjectId(id));
    }

    const project = await Project.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true })
      .populate("manager", "name email role")
      .populate("teams", "name members");
    if (!project) return res.status(404).json({ message: "Project not found." });

    const teamDocs = await Team.find({ _id: { $in: project.teams } }).select("members");
    const recipients = [...new Set(teamDocs.flatMap((team) => team.members.map((id) => id.toString())))];
    if (recipients.length) {
      const activity = await Activity.create({
        type: "project",
        message: `Project ${project.name} was updated`,
        performedBy: req.user._id,
        recipients,
      });
      emitNotificationToUsers(recipients, activity);
    }
    emitWorkspaceRefresh("workspace:projectsChanged", { project: project.toObject() }, { userIds: recipients });

    await recordActivityLog({
      level: "info",
      user: req.user,
      action: LOG_ACTIONS.PROJECT_UPDATED,
      description: `Project "${project.name}" updated by ${req.user.email}.`,
      req,
      metadata: { projectId: String(project._id), projectName: project.name, status: project.status },
    });

    return res.json({ project });
  } catch (error) {
    return next(error);
  }
});

projectRouter.delete("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid project ID." });
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found." });
    await Task.updateMany({ project: project._id }, { $set: { project: null } });
    emitWorkspaceRefresh("workspace:projectsChanged", { deletedProjectId: String(project._id) });

    await recordActivityLog({
      level: "warn",
      user: req.user,
      action: LOG_ACTIONS.PROJECT_DELETED,
      description: `Project "${project.name}" deleted by ${req.user.email}.`,
      req,
      metadata: { projectId: String(project._id), projectName: project.name },
      realtime: true,
    });

    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});
