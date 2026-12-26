import mongoose from "mongoose";

const sharedVideoSchema = new mongoose.Schema(
  {
    videoId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    originalUrl: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      default: "Untitled video",
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    thumbnail: {
      type: String,
      default: "",
      trim: true,
    },
    channelName: {
      type: String,
      default: "Unknown channel",
      trim: true,
    },
    provider: {
      type: String,
      default: "youtube",
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    versionKey: false,
  }
);

export const SharedVideo =
  mongoose.models.SharedVideo ||
  mongoose.model("SharedVideo", sharedVideoSchema);
