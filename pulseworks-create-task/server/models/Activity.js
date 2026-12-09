import mongoose from "mongoose";

const activitySchema = new mongoose.Schema({
  type: { type: String, required: true, enum: ["admin", "team", "project", "task", "comment"] },
  message: { type: String, required: true, trim: true, maxlength: 500 },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  recipients: [{ type: mongoose.Schema.Types.ObjectId, ref: "User", index: true }],
  targetUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  targetTeam: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null },
  readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
}, { timestamps: true });

activitySchema.index({ recipients: 1, createdAt: -1 });
export const Activity = mongoose.model("Activity", activitySchema);
