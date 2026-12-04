import { Router } from "express";
import { Project } from "../models/Project.js";
import { requireAuth } from "../middleware/auth.js";

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

function validateProject(body) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (name.length < 3 || name.length > 120) return "Project name must be between 3 and 120 characters.";
  if (description.length > 1000) return "Description must be 1000 characters or fewer.";
  if (!Array.isArray(body.teammates) || body.teammates.length < 1 || body.teammates.length > 20) {
    return "Add between 1 and 20 teammates.";
  }

  const emails = new Set();
  for (const teammate of body.teammates) {
    const teammateName = typeof teammate?.name === "string" ? teammate.name.trim() : "";
    const email = typeof teammate?.email === "string" ? teammate.email.trim().toLowerCase() : "";
    if (teammateName.length < 2 || teammateName.length > 60) return "Each teammate name must be between 2 and 60 characters.";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address for each teammate.";
    if (emails.has(email)) return "Each teammate must have a unique email address.";
    emails.add(email);
  }
  return null;
}

projectsRouter.get("/", async (req, res, next) => {
  try {
    const projects = await Project.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(100);
    return res.json({ projects });
  } catch (error) {
    return next(error);
  }
});

projectsRouter.post("/", async (req, res, next) => {
  try {
    const validationError = validateProject(req.body);
    if (validationError) return res.status(400).json({ message: validationError });

    const project = await Project.create({
      owner: req.user._id,
      name: req.body.name.trim(),
      description: req.body.description?.trim() || "",
      teammates: req.body.teammates.map(({ name, email }) => ({
        name: name.trim(),
        email: email.trim().toLowerCase(),
      })),
    });
    return res.status(201).json({ project });
  } catch (error) {
    return next(error);
  }
});
