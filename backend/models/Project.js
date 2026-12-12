import mongoose from "mongoose";

const projectSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000, default: "" },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  teams: [{ type: mongoose.Schema.Types.ObjectId, ref: "Team" }],
  status: { type: String, enum: ["Planning", "Active", "On Hold", "Completed"], default: "Planning" },
}, { timestamps: true });

export const Project = mongoose.model("Project", projectSchema);
