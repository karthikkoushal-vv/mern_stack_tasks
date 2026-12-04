import { Router } from "express";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";

export const usersRouter = Router();

usersRouter.get("/", requireAuth, async (_req, res, next) => {
  try {
    const users = await User.find().select("_id name email").sort({ name: 1 }).lean();
    return res.json({
      users: users.map(({ _id, name, email }) => ({ id: _id, name, email })),
    });
  } catch (error) {
    return next(error);
  }
});
