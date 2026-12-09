import jwt from "jsonwebtoken";
import { User } from "../models/User.js";

export async function requireAuth(req, res, next) {
  const token = req.cookies.pw_session;
  if (!token) return res.status(401).json({ message: "Not authenticated." });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("_id name email role active profileImage");
    if (!user) return res.status(401).json({ message: "Not authenticated." });
    if (!user.active) return res.status(403).json({ message: "This account is inactive." });
    req.user = user;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ message: "Not authenticated." });
    }
    return next(error);
  }
}
