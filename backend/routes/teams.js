import { Router } from "express";
import mongoose from "mongoose";
import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { Activity } from "../models/Activity.js";
import { Team } from "../models/Team.js";
import { requireAuth } from "../middleware/auth.js";
import { authorize } from "../middleware/authorize.js";
import { emitNotificationToUsers, emitWorkspaceRefresh } from "../realtime/socket.js";
import { recordActivityLog } from "../utils/activityLogger.js";

export const teamRouter = Router();
teamRouter.use(requireAuth);

teamRouter.get("/", async (req, res, next) => {
  try {
    const filter = req.user.role === "Employee" ? { members: req.user._id } : {};
    const teams = await Team.find(filter)
      .populate("leader members", "name email role active")
      .sort({ createdAt: -1 });
    res.json({ teams });
  } catch (error) {
    next(error);
  }
});

teamRouter.post("/", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ message: "Team name must be between 2 and 80 characters." });
    }
    if (await Team.exists({ name })) {
      return res.status(409).json({ message: "A team with this name already exists." });
    }

    const team = await Team.create({
      name,
      description,
      leader: mongoose.isValidObjectId(req.body.leader) ? req.body.leader : null,
      members: [...new Set((req.body.members || []).filter((id) => mongoose.isValidObjectId(id)))],
    });
    const populated = await team.populate("leader members", "name email role active");
    const recipients = [...new Set(populated.members.map((member) => member._id.toString()))];
    if (recipients.length) {
      const activity = await Activity.create({
        type: "team",
        message: `Team ${team.name} was created`,
        performedBy: req.user._id,
        recipients,
        targetTeam: team._id,
      });
      emitNotificationToUsers(recipients, activity);
    }
    emitWorkspaceRefresh("workspace:teamsChanged", { team: populated.toObject() }, { userIds: recipients });

    await recordActivityLog({
      level: "info",
      user: req.user,
      action: LOG_ACTIONS.TEAM_CREATED,
      description: `Team "${team.name}" created by ${req.user.email}.`,
      req,
      metadata: { teamId: String(team._id), teamName: team.name, memberCount: recipients.length },
    });

    return res.status(201).json({ team: populated });
  } catch (error) {
    return next(error);
  }
});

teamRouter.put("/:id", authorize("Admin", "Manager"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid team ID." });
    const updates = {};
    if (typeof req.body.name === "string") {
      const name = req.body.name.trim();
      if (name.length < 2 || name.length > 80) {
        return res.status(400).json({ message: "Team name must be between 2 and 80 characters." });
      }
      updates.name = name;
    }
    if (typeof req.body.description === "string") updates.description = req.body.description.trim();
    if (req.body.leader !== undefined) {
      updates.leader = mongoose.isValidObjectId(req.body.leader) ? req.body.leader : null;
    }
    if (Array.isArray(req.body.members)) {
      updates.members = [...new Set(req.body.members.filter((id) => mongoose.isValidObjectId(id)))];
    }

    const team = await Team.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true })
      .populate("leader members", "name email role active");
    if (!team) return res.status(404).json({ message: "Team not found." });

    const recipients = team.members.map((member) => member._id.toString());
    if (recipients.length) {
      const activity = await Activity.create({
        type: "team",
        message: `Team ${team.name} was updated`,
        performedBy: req.user._id,
        recipients,
        targetTeam: team._id,
      });
      emitNotificationToUsers(recipients, activity);
    }
    emitWorkspaceRefresh("workspace:teamsChanged", { team: team.toObject() }, { userIds: recipients });

    await recordActivityLog({
      level: "info",
      user: req.user,
      action: LOG_ACTIONS.TEAM_UPDATED,
      description: `Team "${team.name}" updated by ${req.user.email}.`,
      req,
      metadata: { teamId: String(team._id), teamName: team.name, memberCount: recipients.length },
    });

    return res.json({ team });
  } catch (error) {
    return next(error);
  }
});

teamRouter.delete("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid team ID." });
    const team = await Team.findByIdAndDelete(req.params.id);
    if (!team) return res.status(404).json({ message: "Team not found." });
    const recipients = team.members.map((id) => id.toString());
    emitWorkspaceRefresh("workspace:teamsChanged", { deletedTeamId: String(team._id) }, { userIds: recipients });

    await recordActivityLog({
      level: "warn",
      user: req.user,
      action: LOG_ACTIONS.TEAM_DELETED,
      description: `Team "${team.name}" deleted by ${req.user.email}.`,
      req,
      metadata: { teamId: String(team._id), teamName: team.name },
      realtime: true,
    });

    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});
