import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { LOG_ACTIONS } from "../models/ActivityLog.js";
import { requireAuth } from "../middleware/auth.js";
import { recordActivityLog } from "../utils/activityLogger.js";
import { logger } from "../utils/logger.js";

export const aiRouter = Router();
const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "AI rate limit exceeded. Try again shortly." },
});

aiRouter.use(requireAuth, limiter);

aiRouter.post("/summarize", async (req, res) => {
  const text = typeof req.body.description === "string" ? req.body.description.trim() : "";
  if (!text) return res.status(400).json({ message: "Task description is required." });
  if (text.length > 10000) return res.status(400).json({ message: "Task description is too long." });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ message: "AI summarization is not configured." });

  try {
    const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Summarize this task in 2 concise sentences, highlighting objective and key activities:\n\n${text}`,
            }],
          }],
        }),
        signal: AbortSignal.timeout(25000),
      },
    );
    if (!response.ok) {
      logger.warn("Gemini API request failed.", { status: response.status, userEmail: req.user.email });
      return res.status(502).json({ message: "AI summarization failed." });
    }
    const data = await response.json();
    const summary = data?.candidates?.[0]?.content?.parts?.map((part) => part.text).join(" ").trim();
    if (!summary) return res.status(502).json({ message: "The AI returned no summary." });

    await recordActivityLog({
      level: "info",
      user: req.user,
      action: LOG_ACTIONS.AI_SUMMARY_GENERATED,
      description: `${req.user.email} generated an AI task summary.`,
      req,
    });

    return res.json({ summary });
  } catch (error) {
    logger.error("Gemini summarization error.", { error: error?.message || "Unknown error" });
    return res.status(502).json({ message: "AI summarization failed." });
  }
});
