import mongoose from "mongoose";

const taskSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null, index: true },
  comments: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now },
  }],
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000, default: "" },
  assignee: { type: String, trim: true, maxlength: 80, default: "" },
  priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
  dueDate: { type: Date, required: true },
  status: { type: String, enum: ["Pending", "In Progress", "In Review", "Completed"], default: "Pending" },
  image: {
    url: { type: String, default: "" },
    publicId: { type: String, default: "" },
  },
  statusImage: {
    url: { type: String, default: "" },
    publicId: { type: String, default: "" },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    uploadedAt: { type: Date, default: null },
  },
}, { timestamps: true });

export const Task = mongoose.model("Task", taskSchema);
