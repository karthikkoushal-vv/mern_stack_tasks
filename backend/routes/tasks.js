import { Router } from "express";
import multer from "multer";
import mongoose from "mongoose";
import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { Activity } from "../models/Activity.js";
import { Task } from "../models/Task.js";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { authorize } from "../middleware/authorize.js";
import {
  emitNotificationToUsers,
  emitTaskRealtime,
  getRequestSocketId,
} from "../realtime/socket.js";
import { recordActivityLog } from "../utils/activityLogger.js";
import { destroyCloudinaryAsset, uploadImageBuffer } from "../utils/cloudinary.js";
import { logger } from "../utils/logger.js";

export const taskRouter = Router();
const VALID_STATUSES = ["Pending", "In Progress", "In Review", "Completed"];
const VALID_PRIORITIES = ["Low", "Medium", "High"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, callback) => {
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.mimetype)) {
      return callback(Object.assign(new Error("Choose a PNG, JPEG, WebP, or GIF image."), { status: 400 }));
    }
    return callback(null, true);
  },
});

const taskUploadFields = upload.fields([
  { name: "image", maxCount: 1 },
  { name: "statusImage", maxCount: 1 },
]);

taskRouter.use(requireAuth);

function validateTask(body) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const assignee = typeof body.assignee === "string" ? body.assignee.trim() : "";
  const dateValue = typeof body.dueDate === "string" ? body.dueDate : "";
  const date = new Date(`${dateValue}T00:00:00.000Z`);

  if (title.length < 3 || title.length > 120) return "Task title must be between 3 and 120 characters.";
  if (description.length > 2000) return "Description must be 2000 characters or fewer.";
  if (assignee.length > 80) return "Assignee must be 80 characters or fewer.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateValue) {
    return "Choose a valid due date.";
  }
  if (!VALID_PRIORITIES.includes(body.priority)) return "Choose a valid priority.";
  if (!VALID_STATUSES.includes(body.status)) return "Choose a valid status.";
  return null;
}

function uploadImage(file, folder = "pulseworks/tasks") {
  return uploadImageBuffer(file.buffer, {
    folder,
    allowedFormats: ["jpg", "jpeg", "png", "webp", "gif"],
  });
}

async function removeCloudinaryImage(publicId) {
  await destroyCloudinaryAsset(publicId, "image");
}

async function populateTask(task) {
  return task.populate([
    { path: "assigneeId", select: "name email role" },
    { path: "team", select: "name" },
    { path: "project", select: "name status" },
    { path: "owner", select: "name email role" },
    { path: "comments.user", select: "name email role" },
    { path: "statusImage.uploadedBy", select: "name email role" },
  ]);
}

function collectTaskAudience(task, extraIds = []) {
  const ids = new Set(extraIds.filter(Boolean).map(String));
  if (task.owner) ids.add(String(task.owner._id || task.owner));
  if (task.assigneeId) ids.add(String(task.assigneeId._id || task.assigneeId));
  return [...ids];
}

taskRouter.get("/", async (req, res, next) => {
  try {
    const filter = req.user.role === "Employee"
      ? { assigneeId: req.user._id }
      : req.user.role === "Manager"
        ? { $or: [{ owner: req.user._id }, { assigneeId: req.user._id }] }
        : {};
    const tasks = await Task.find(filter)
      .populate("assigneeId", "name email role")
      .populate("team", "name")
      .populate("project", "name status")
      .populate("owner", "name email role")
      .populate("comments.user", "name email role")
      .populate("statusImage.uploadedBy", "name email role")
      .sort({ createdAt: -1 })
      .limit(200);
    return res.json({ tasks });
  } catch (error) {
    return next(error);
  }
});

taskRouter.post("/", authorize("Admin", "Manager"), taskUploadFields, async (req, res, next) => {
  let uploadedImage;
  let uploadedStatusImage;
  try {
    const validationError = validateTask(req.body);
    if (validationError) return res.status(400).json({ message: validationError });

    const assigneeId = mongoose.isValidObjectId(req.body.assigneeId) ? req.body.assigneeId : null;
    let assigneeName = req.body.assignee?.trim() || "";
    let assignedUser = null;

    if (assigneeId) {
      assignedUser = await User.findById(assigneeId).select("_id name email active");
      if (!assignedUser) return res.status(400).json({ message: "Selected assignee was not found." });
      if (!assigneeName) assigneeName = assignedUser.name;
    }

    const imageFile = req.files?.image?.[0];
    const statusImageFile = req.files?.statusImage?.[0];
    if (imageFile) uploadedImage = await uploadImage(imageFile, "pulseworks/tasks");
    if (statusImageFile) uploadedStatusImage = await uploadImage(statusImageFile, "pulseworks/status-proofs");

    const task = await Task.create({
      title: req.body.title.trim(),
      description: req.body.description?.trim() || "",
      assignee: assigneeName,
      priority: req.body.priority,
      status: req.body.status,
      dueDate: new Date(`${req.body.dueDate}T00:00:00.000Z`),
      owner: req.user._id,
      assigneeId,
      team: mongoose.isValidObjectId(req.body.team) ? req.body.team : null,
      project: mongoose.isValidObjectId(req.body.project) ? req.body.project : null,
      image: uploadedImage || undefined,
      statusImage: uploadedStatusImage
        ? { ...uploadedStatusImage, uploadedBy: req.user._id, uploadedAt: new Date() }
        : undefined,
    });

    const populated = await populateTask(task);
    const exceptSocketId = getRequestSocketId(req);
    const audience = collectTaskAudience(populated);

    emitTaskRealtime("task:created", { task: populated.toObject() }, audience, { exceptSocketId });

    if (assignedUser) {
      const activity = await Activity.create({
        type: "task",
        message: `Task "${task.title}" was assigned to ${assignedUser.name}`,
        performedBy: req.user._id,
        recipients: [assignedUser._id],
        targetUser: assignedUser._id,
      });
      emitNotificationToUsers([assignedUser._id], activity);
    }

    await recordActivityLog({
      level: "info",
      user: req.user,
      task,
      action: LOG_ACTIONS.TASK_CREATED,
      description: `Task "${task.title}" created by ${req.user.email}.`,
      req,
      metadata: { priority: task.priority, status: task.status, hasStatusImage: Boolean(uploadedStatusImage) },
    });

    if (assignedUser || assigneeName) {
      await recordActivityLog({
        level: "info",
        user: req.user,
        task,
        action: LOG_ACTIONS.TASK_ASSIGNED,
        description: `Task "${task.title}" assigned to ${assignedUser?.email || assigneeName}.`,
        req,
        metadata: {
          assigneeId: assignedUser ? String(assignedUser._id) : null,
          assigneeEmail: assignedUser?.email || "",
          assigneeName: assignedUser?.name || assigneeName,
        },
        realtime: true,
      });
    }

    if (task.status === "Completed") {
      await recordActivityLog({
        level: "info",
        user: req.user,
        task,
        action: LOG_ACTIONS.TASK_COMPLETED,
        description: `Task "${task.title}" created as Completed by ${req.user.email}.`,
        req,
        realtime: true,
      });
    }

    return res.status(201).json({ task: populated.toObject() });
  } catch (error) {
    if (uploadedImage) {
      await removeCloudinaryImage(uploadedImage.publicId).catch((cleanupError) =>
        logger.warn("Cloudinary cleanup failed.", { error: cleanupError?.message }),
      );
    }
    if (uploadedStatusImage) {
      await removeCloudinaryImage(uploadedStatusImage.publicId).catch((cleanupError) =>
        logger.warn("Cloudinary cleanup failed.", { error: cleanupError?.message }),
      );
    }
    return next(error);
  }
});

taskRouter.patch("/:id/status", upload.single("statusImage"), async (req, res, next) => {
  let uploadedStatusImage;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Task not found." });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found." });

    const isManagerial = req.user.role === "Admin" || req.user.role === "Manager";
    const isAssignee = task.assigneeId && String(task.assigneeId) === String(req.user._id);
    if (!isManagerial && !isAssignee) {
      await recordActivityLog({
        level: "warn",
        user: req.user,
        task,
        action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
        description: `${req.user.email} attempted to change status of unassigned task "${task.title}".`,
        req,
        realtime: true,
      });
      return res.status(403).json({ message: "You can only update tasks assigned to you." });
    }

    const nextStatus = req.body?.status || task.status;
    if (!VALID_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ message: "Choose a valid task status." });
    }

    const previousStatus = task.status;
    const previousStatusImageId = task.statusImage?.publicId;
    const removingStatusImage = req.body?.removeStatusImage === "true";

    if (req.file) {
      uploadedStatusImage = await uploadImage(req.file, "pulseworks/status-proofs");
      task.statusImage = {
        ...uploadedStatusImage,
        uploadedBy: req.user._id,
        uploadedAt: new Date(),
      };
    } else if (removingStatusImage) {
      task.statusImage = { url: "", publicId: "", uploadedBy: null, uploadedAt: null };
    }

    task.status = nextStatus;
    await task.save();

    if ((uploadedStatusImage || removingStatusImage) && previousStatusImageId) {
      await removeCloudinaryImage(previousStatusImageId).catch((cleanupError) =>
        logger.warn("Cloudinary cleanup failed.", { error: cleanupError?.message }),
      );
    }

    const populated = await populateTask(task);
    const statusChanged = previousStatus !== nextStatus;
    const proofUpdated = Boolean(uploadedStatusImage || removingStatusImage);

    if (statusChanged || proofUpdated) {
      const exceptSocketId = getRequestSocketId(req);
      const audience = collectTaskAudience(populated);
      emitTaskRealtime("task:updated", { task: populated.toObject() }, audience, { exceptSocketId });

      const admins = await User.find({ role: "Admin", active: true }).select("_id").lean();
      const recipientIds = [...new Set([
        ...audience,
        ...admins.map((admin) => String(admin._id)),
      ])].filter((id) => id !== String(req.user._id));

      if (recipientIds.length) {
        const message = statusChanged
          ? (nextStatus === "Completed"
            ? `${req.user.name} completed "${task.title}"`
            : `${req.user.name} moved "${task.title}" to ${nextStatus}`)
          : `${req.user.name} updated the status proof picture on "${task.title}"`;
        const activity = await Activity.create({
          type: "task",
          message,
          performedBy: req.user._id,
          recipients: recipientIds,
          targetUser: task.assigneeId || null,
        });
        emitNotificationToUsers(recipientIds, activity);
      }

      if (statusChanged || uploadedStatusImage) {
        await recordActivityLog({
          level: "info",
          user: req.user,
          task,
          action: LOG_ACTIONS.TASK_STATUS_CHANGED,
          description: statusChanged
            ? `Task "${task.title}" status changed from ${previousStatus} to ${nextStatus} by ${req.user.email}.`
            : `Status proof picture uploaded for "${task.title}" by ${req.user.email}.`,
          req,
          metadata: {
            previousStatus,
            newStatus: nextStatus,
            hasStatusImage: Boolean(task.statusImage?.url),
          },
          realtime: true,
        });
      }

      if (statusChanged && nextStatus === "Completed") {
        await recordActivityLog({
          level: "info",
          user: req.user,
          task,
          action: LOG_ACTIONS.TASK_COMPLETED,
          description: `Task "${task.title}" was completed by ${req.user.email}.`,
          req,
          metadata: {
            previousStatus,
            newStatus: nextStatus,
            hasStatusImage: Boolean(task.statusImage?.url),
          },
          realtime: true,
        });
      }
    }

    return res.json({ task: populated.toObject() });
  } catch (error) {
    if (uploadedStatusImage) {
      await removeCloudinaryImage(uploadedStatusImage.publicId).catch((cleanupError) =>
        logger.warn("Cloudinary cleanup failed.", { error: cleanupError?.message }),
      );
    }
    return next(error);
  }
});

taskRouter.put("/:id", taskUploadFields, async (req, res, next) => {
  let uploadedImage;
  let uploadedStatusImage;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Task not found." });
    }

    const canManage = req.user.role === "Admin" || req.user.role === "Manager";
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found." });

    const isAssignee = task.assigneeId && String(task.assigneeId) === String(req.user._id);
    if (!canManage) {
      if (!isAssignee) {
        await recordActivityLog({
          level: "warn",
          user: req.user,
          task,
          action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
          description: `Employee ${req.user.email} attempted to modify unassigned task "${task.title}".`,
          req,
          realtime: true,
        });
        return res.status(403).json({ message: "Forbidden." });
      }
      const nextStatus = req.body?.status;
      if (!VALID_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ message: "Choose a valid status." });
      }
      const previousStatus = task.status;
      task.status = nextStatus;
      const statusImageFile = req.files?.statusImage?.[0];
      const previousStatusImageId = task.statusImage?.publicId;
      if (statusImageFile) {
        uploadedStatusImage = await uploadImage(statusImageFile, "pulseworks/status-proofs");
        task.statusImage = { ...uploadedStatusImage, uploadedBy: req.user._id, uploadedAt: new Date() };
      }
      await task.save();
      if (uploadedStatusImage && previousStatusImageId) {
        await removeCloudinaryImage(previousStatusImageId).catch(() => {});
      }
      const populated = await populateTask(task);
      if (previousStatus !== nextStatus || uploadedStatusImage) {
        emitTaskRealtime("task:updated", { task: populated.toObject() }, collectTaskAudience(populated), {
          exceptSocketId: getRequestSocketId(req),
        });
        await recordActivityLog({
          level: "info",
          user: req.user,
          task,
          action: LOG_ACTIONS.TASK_STATUS_CHANGED,
          description: `Task "${task.title}" status changed from ${previousStatus} to ${nextStatus} by ${req.user.email}.`,
          req,
          metadata: { previousStatus, newStatus: nextStatus, hasStatusImage: Boolean(task.statusImage?.url) },
          realtime: true,
        });
        if (nextStatus === "Completed" && previousStatus !== "Completed") {
          await recordActivityLog({
            level: "info",
            user: req.user,
            task,
            action: LOG_ACTIONS.TASK_COMPLETED,
            description: `Task "${task.title}" was completed by ${req.user.email}.`,
            req,
            realtime: true,
          });
        }
      }
      return res.json({ task: populated.toObject() });
    }

    const validationError = validateTask(req.body);
    if (validationError) return res.status(400).json({ message: validationError });

    const previousAssigneeId = task.assigneeId ? String(task.assigneeId) : "";
    const previousAssigneeName = task.assignee || "";
    const previousStatus = task.status;
    const previousImageId = task.image?.publicId;
    const previousStatusImageId = task.statusImage?.publicId;

    let nextAssigneeId = task.assigneeId;
    if (req.body.assigneeId !== undefined) {
      nextAssigneeId = mongoose.isValidObjectId(req.body.assigneeId) ? req.body.assigneeId : null;
    }

    let nextAssigneeName = req.body.assignee?.trim() || "";
    let nextAssignedUser = null;
    if (nextAssigneeId) {
      nextAssignedUser = await User.findById(nextAssigneeId).select("_id name email");
      if (!nextAssignedUser) return res.status(400).json({ message: "Selected assignee was not found." });
      if (!nextAssigneeName) nextAssigneeName = nextAssignedUser.name;
    }

    const imageFile = req.files?.image?.[0];
    const statusImageFile = req.files?.statusImage?.[0];
    if (imageFile) uploadedImage = await uploadImage(imageFile, "pulseworks/tasks");
    if (statusImageFile) uploadedStatusImage = await uploadImage(statusImageFile, "pulseworks/status-proofs");

    task.title = req.body.title.trim();
    task.description = req.body.description?.trim() || "";
    task.assignee = nextAssigneeName;
    task.assigneeId = nextAssigneeId;
    task.priority = req.body.priority;
    task.status = req.body.status;
    if (req.body.team !== undefined) task.team = mongoose.isValidObjectId(req.body.team) ? req.body.team : null;
    if (req.body.project !== undefined) task.project = mongoose.isValidObjectId(req.body.project) ? req.body.project : null;
    task.dueDate = new Date(`${req.body.dueDate}T00:00:00.000Z`);
    if (uploadedImage) task.image = uploadedImage;
    else if (req.body.removeImage === "true") task.image = { url: "", publicId: "" };

    if (uploadedStatusImage) {
      task.statusImage = { ...uploadedStatusImage, uploadedBy: req.user._id, uploadedAt: new Date() };
    } else if (req.body.removeStatusImage === "true") {
      task.statusImage = { url: "", publicId: "", uploadedBy: null, uploadedAt: null };
    }
    await task.save();

    if ((uploadedImage || req.body.removeImage === "true") && previousImageId) {
      await removeCloudinaryImage(previousImageId).catch((cleanupError) =>
        logger.warn("Cloudinary cleanup failed.", { error: cleanupError?.message }),
      );
    }
    if ((uploadedStatusImage || req.body.removeStatusImage === "true") && previousStatusImageId) {
      await removeCloudinaryImage(previousStatusImageId).catch((cleanupError) =>
        logger.warn("Cloudinary cleanup failed.", { error: cleanupError?.message }),
      );
    }

    const populated = await populateTask(task);
    const exceptSocketId = getRequestSocketId(req);
    const audience = collectTaskAudience(populated, [previousAssigneeId]);
    emitTaskRealtime("task:updated", { task: populated.toObject() }, audience, { exceptSocketId });

    await recordActivityLog({
      level: "info",
      user: req.user,
      task,
      action: LOG_ACTIONS.TASK_UPDATED,
      description: `Task "${task.title}" updated by ${req.user.email}.`,
      req,
      metadata: { priority: task.priority, status: task.status, hasStatusImage: Boolean(task.statusImage?.url) },
    });

    const nextAssigneeIdStr = nextAssigneeId ? String(nextAssigneeId) : "";
    if (previousAssigneeId !== nextAssigneeIdStr || previousAssigneeName !== nextAssigneeName) {
      await recordActivityLog({
        level: "info",
        user: req.user,
        task,
        action: LOG_ACTIONS.TASK_REASSIGNED,
        description: `Task "${task.title}" reassigned to ${nextAssignedUser?.email || nextAssigneeName || "Unassigned"}.`,
        req,
        metadata: {
          previousAssigneeId: previousAssigneeId || null,
          newAssigneeId: nextAssigneeIdStr || null,
          newAssigneeName: nextAssigneeName,
        },
        realtime: true,
      });

      if (nextAssigneeIdStr && nextAssigneeIdStr !== String(req.user._id)) {
        const activity = await Activity.create({
          type: "task",
          message: `Task "${task.title}" was assigned to ${nextAssignedUser?.name || nextAssigneeName}`,
          performedBy: req.user._id,
          recipients: [nextAssigneeIdStr],
          targetUser: nextAssigneeIdStr,
        });
        emitNotificationToUsers([nextAssigneeIdStr], activity);
      }
    }

    if (previousStatus !== task.status) {
      await recordActivityLog({
        level: "info",
        user: req.user,
        task,
        action: LOG_ACTIONS.TASK_STATUS_CHANGED,
        description: `Task "${task.title}" status changed from ${previousStatus} to ${task.status} by ${req.user.email}.`,
        req,
        metadata: { previousStatus, newStatus: task.status },
        realtime: true,
      });
      if (task.status === "Completed") {
        await recordActivityLog({
          level: "info",
          user: req.user,
          task,
          action: LOG_ACTIONS.TASK_COMPLETED,
          description: `Task "${task.title}" marked Completed by ${req.user.email}.`,
          req,
          realtime: true,
        });
      }
    }

    return res.json({ task: populated.toObject() });
  } catch (error) {
    if (uploadedImage) {
      await removeCloudinaryImage(uploadedImage.publicId).catch((cleanupError) =>
        logger.warn("Cloudinary cleanup failed.", { error: cleanupError?.message }),
      );
    }
    if (uploadedStatusImage) {
      await removeCloudinaryImage(uploadedStatusImage.publicId).catch((cleanupError) =>
        logger.warn("Cloudinary cleanup failed.", { error: cleanupError?.message }),
      );
    }
    return next(error);
  }
});

taskRouter.delete("/:id", authorize("Admin"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Task not found." });
    }
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found." });

    if (task.image?.publicId) {
      await removeCloudinaryImage(task.image.publicId).catch((error) =>
        logger.warn("Cloudinary cleanup failed.", { error: error?.message }),
      );
    }
    if (task.statusImage?.publicId) {
      await removeCloudinaryImage(task.statusImage.publicId).catch((error) =>
        logger.warn("Cloudinary cleanup failed.", { error: error?.message }),
      );
    }

    const audience = collectTaskAudience(task);
    emitTaskRealtime("task:deleted", { taskId: String(task._id) }, audience, {
      exceptSocketId: getRequestSocketId(req),
    });

    await recordActivityLog({
      level: "warn",
      user: req.user,
      task,
      action: LOG_ACTIONS.TASK_DELETED,
      description: `Task "${task.title}" deleted by ${req.user.email}.`,
      req,
      metadata: { deletedTaskTitle: task.title, previousStatus: task.status },
      realtime: true,
    });

    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

taskRouter.post("/:id/comments", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Task not found." });
    }
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    if (!text || text.length > 1000) {
      return res.status(400).json({ message: "Comment must be between 1 and 1000 characters." });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found." });
    const allowed = req.user.role === "Admin" || req.user.role === "Manager" || task.assigneeId?.toString() === req.user._id.toString();
    if (!allowed) {
      await recordActivityLog({
        level: "warn",
        user: req.user,
        task,
        action: LOG_ACTIONS.UNAUTHORIZED_ACCESS,
        description: `${req.user.email} attempted to comment on restricted task "${task.title}".`,
        req,
        realtime: true,
      });
      return res.status(403).json({ message: "Forbidden." });
    }

    task.comments.push({ user: req.user._id, text });
    await task.save();
    const populated = await populateTask(task);
    const audience = collectTaskAudience(populated);
    const exceptSocketId = getRequestSocketId(req);

    emitTaskRealtime("task:updated", { task: populated.toObject() }, audience, { exceptSocketId });

    const recipientIds = audience.filter((id) => id !== String(req.user._id));
    if (recipientIds.length) {
      const activity = await Activity.create({
        type: "comment",
        message: `${req.user.name} commented on "${task.title}"`,
        performedBy: req.user._id,
        recipients: recipientIds,
        targetUser: task.assigneeId || null,
      });
      emitNotificationToUsers(recipientIds, activity);
    }

    await recordActivityLog({
      level: "info",
      user: req.user,
      task,
      action: LOG_ACTIONS.TASK_COMMENTED,
      description: `${req.user.email} commented on task "${task.title}".`,
      req,
      metadata: { commentLength: text.length },
    });

    return res.status(201).json({
      comment: populated.comments.at(-1),
      task: populated.toObject(),
    });
  } catch (error) {
    return next(error);
  }
});
