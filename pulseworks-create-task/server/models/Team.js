import mongoose from "mongoose";

const teamSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80, unique: true },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  leader: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
}, { timestamps: true });

export const Team = mongoose.model("Team", teamSchema);
