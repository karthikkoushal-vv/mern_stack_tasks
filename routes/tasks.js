import { Router } from "express";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { Task } from "../models/Task.js";
import { requireAuth } from "../middleware/auth.js";

export const taskRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, callback) => {
    const acceptedTypes = file.fieldname === "image"
      ? ["image/jpeg", "image/png", "image/webp", "image/gif"]
      : file.fieldname === "report"
        ? ["image/jpeg", "image/png", "application/pdf"]
        : [];
    if (!acceptedTypes.includes(file.mimetype)) {
      const message = file.fieldname === "report"
        ? "Choose a JPG, PNG, or PDF completion report."
        : "Choose a PNG, JPEG, WebP, or GIF image.";
      return callback(Object.assign(new Error(message), { status: 400 }));
    }
    return callback(null, true);
  },
});
const taskUploads = upload.fields([
  { name: "image", maxCount: 1 },
  { name: "report", maxCount: 1 },
]);

taskRouter.use(requireAuth);

function validateTask(body) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const assignee = typeof body.assignee === "string" ? body.assignee.trim() : "";
  const assignees = parseAssignees(body);
  const dateValue = typeof body.dueDate === "string" ? body.dueDate : "";
  const date = new Date(`${dateValue}T00:00:00.000Z`);

  if (title.length < 3 || title.length > 120) return "Task title must be between 3 and 120 characters.";
  if (description.length > 2000) return "Description must be 2000 characters or fewer.";
  if (assignee.length > 80) return "Assignee must be 80 characters or fewer.";
  if (!Array.isArray(assignees) || assignees.length < 1 || assignees.length > 20) return "Select between 1 and 20 teammates for this task.";
  const emails = new Set();
  for (const teammate of assignees) {
    const name = typeof teammate?.name === "string" ? teammate.name.trim() : "";
    const email = typeof teammate?.email === "string" ? teammate.email.trim().toLowerCase() : "";
    if (name.length < 2 || name.length > 80) return "Each assignee name must be between 2 and 80 characters.";
    if (teammate?.email !== undefined && teammate.email !== "" && typeof teammate.email !== "string") return "Each assignee must have a valid email address.";
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return "Each assignee must have a valid email address.";
    if (email && emails.has(email)) return "Each teammate can only be assigned once.";
    if (email) emails.add(email);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateValue) {
    return "Choose a valid due date.";
  }
  if (!["Low", "Medium", "High"].includes(body.priority)) return "Choose a valid priority.";
  if (!["Pending", "In Progress", "Completed"].includes(body.status)) return "Choose a valid status.";
  return null;
}

function parseAssignees(body) {
  if (body.assignees === undefined) {
    const legacyAssignee = typeof body.assignee === "string" ? body.assignee.trim() : "";
    return legacyAssignee ? [{ name: legacyAssignee, email: "" }] : [];
  }

  let assignees = body.assignees;
  if (typeof assignees === "string") {
    try {
      assignees = JSON.parse(assignees);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(assignees)) return null;
  if (!assignees.length && typeof body.assignee === "string" && body.assignee.trim()) {
    return [{ name: body.assignee.trim(), email: "" }];
  }
  return assignees;
}

function cloudinaryReady() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

function uploadImage(file) {
  if (!cloudinaryReady()) {
    throw Object.assign(new Error("Image uploads need Cloudinary credentials in server/.env."), { status: 503 });
  }
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder: "pulseworks/tasks",
      resource_type: "image",
      allowed_formats: ["jpg", "jpeg", "png", "webp", "gif"],
    }, (error, result) => {
      if (error) return reject(Object.assign(new Error("Cloudinary could not upload this image."), { status: 502, cause: error }));
      return resolve({ url: result.secure_url, publicId: result.public_id });
    });
    stream.end(file.buffer);
  });
}

function uploadReport(file) {
  if (!cloudinaryReady()) {
    throw Object.assign(new Error("Report uploads need Cloudinary credentials in server/.env."), { status: 503 });
  }
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  const resourceType = file.mimetype === "application/pdf" ? "raw" : "image";
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder: "pulseworks/reports",
      resource_type: resourceType,
      allowed_formats: ["jpg", "jpeg", "png", "pdf"],
    }, (error, result) => {
      if (error) return reject(Object.assign(new Error("Cloudinary could not upload this report."), { status: 502, cause: error }));
      return resolve({
        url: result.secure_url,
        publicId: result.public_id,
        originalName: file.originalname,
        mimetype: file.mimetype,
        resourceType: result.resource_type || resourceType,
      });
    });
    stream.end(file.buffer);
  });
}

async function removeCloudinaryAsset(publicId, resourceType = "image") {
  if (!publicId || !cloudinaryReady()) return;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}

function taskResponse(task) {
  return task.toObject();
}

taskRouter.get("/", async (req, res, next) => {
  try {
    const tasks = await Task.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(200);
    return res.json({ tasks });
  } catch (error) {
    return next(error);
  }
});

taskRouter.post("/", taskUploads, async (req, res, next) => {
  let uploadedImage;
  let uploadedReport;
  try {
    const validationError = validateTask(req.body);
    if (validationError) return res.status(400).json({ message: validationError });
    const assignees = parseAssignees(req.body).map(({ name, email }) => ({
      name: name.trim(),
      email: typeof email === "string" ? email.trim().toLowerCase() : "",
    }));

    const imageFile = req.files?.image?.[0];
    const reportFile = req.files?.report?.[0];
    if (req.body.status === "Completed" && !reportFile) {
      return res.status(400).json({ message: "Attach a completion report before marking this task Completed." });
    }

    if (imageFile) uploadedImage = await uploadImage(imageFile);
    if (reportFile) uploadedReport = await uploadReport(reportFile);
    const task = await Task.create({
      ...req.body,
      title: req.body.title.trim(),
      description: req.body.description?.trim() || "",
      assignee: assignees[0]?.name || "",
      assignees,
      dueDate: new Date(`${req.body.dueDate}T00:00:00.000Z`),
      owner: req.user._id,
      image: uploadedImage || undefined,
      report: uploadedReport || undefined,
    });
    return res.status(201).json({ task: taskResponse(task) });
  } catch (error) {
    if (uploadedImage) await removeCloudinaryAsset(uploadedImage.publicId).catch((cleanupError) => console.error("Cloudinary cleanup failed:", cleanupError));
    if (uploadedReport) await removeCloudinaryAsset(uploadedReport.publicId, uploadedReport.resourceType).catch((cleanupError) => console.error("Cloudinary cleanup failed:", cleanupError));
    return next(error);
  }
});

taskRouter.put("/:id", taskUploads, async (req, res, next) => {
  let uploadedImage;
  let uploadedReport;
  try {
    const validationError = validateTask(req.body);
    if (validationError) return res.status(400).json({ message: validationError });
    const assignees = parseAssignees(req.body).map(({ name, email }) => ({
      name: name.trim(),
      email: typeof email === "string" ? email.trim().toLowerCase() : "",
    }));

    const task = await Task.findOne({ _id: req.params.id, owner: req.user._id });
    if (!task) return res.status(404).json({ message: "Task not found." });

    const imageFile = req.files?.image?.[0];
    const reportFile = req.files?.report?.[0];
    const removingReport = req.body.removeReport === "true";
    if (req.body.status === "Completed" && !reportFile && !task.report?.publicId) {
      return res.status(400).json({ message: "Attach a completion report before marking this task Completed." });
    }
    if (req.body.status === "Completed" && removingReport && !reportFile) {
      return res.status(400).json({ message: "A Completed task must have a completion report." });
    }

    const previousImageId = task.image?.publicId;
    const previousReport = task.report;
    if (imageFile) uploadedImage = await uploadImage(imageFile);
    if (reportFile) uploadedReport = await uploadReport(reportFile);
    task.title = req.body.title.trim();
    task.description = req.body.description?.trim() || "";
    task.assignee = assignees[0]?.name || "";
    task.assignees = assignees;
    task.priority = req.body.priority;
    task.status = req.body.status;
    task.dueDate = new Date(`${req.body.dueDate}T00:00:00.000Z`);
    if (uploadedImage) task.image = uploadedImage;
    else if (req.body.removeImage === "true") task.image = { url: "", publicId: "" };
    if (uploadedReport) task.report = uploadedReport;
    else if (removingReport) task.report = { url: "", publicId: "", originalName: "", mimetype: "", resourceType: "" };
    await task.save();

    if ((uploadedImage || req.body.removeImage === "true") && previousImageId) {
      await removeCloudinaryAsset(previousImageId).catch((cleanupError) => console.error("Cloudinary cleanup failed:", cleanupError));
    }
    if ((uploadedReport || removingReport) && previousReport?.publicId) {
      await removeCloudinaryAsset(previousReport.publicId, previousReport.resourceType || "raw").catch((cleanupError) => console.error("Cloudinary cleanup failed:", cleanupError));
    }
    return res.json({ task: taskResponse(task) });
  } catch (error) {
    if (uploadedImage) await removeCloudinaryAsset(uploadedImage.publicId).catch((cleanupError) => console.error("Cloudinary cleanup failed:", cleanupError));
    if (uploadedReport) await removeCloudinaryAsset(uploadedReport.publicId, uploadedReport.resourceType).catch((cleanupError) => console.error("Cloudinary cleanup failed:", cleanupError));
    return next(error);
  }
});

taskRouter.delete("/:id", async (req, res, next) => {
  try {
    const task = await Task.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!task) return res.status(404).json({ message: "Task not found." });
    if (task.image?.publicId) {
      await removeCloudinaryAsset(task.image.publicId).catch((error) => console.error("Cloudinary cleanup failed:", error));
    }
    if (task.report?.publicId) {
      await removeCloudinaryAsset(task.report.publicId, task.report.resourceType || "raw").catch((error) => console.error("Cloudinary cleanup failed:", error));
    }
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});
