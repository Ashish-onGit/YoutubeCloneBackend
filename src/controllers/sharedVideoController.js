import mongoose from "mongoose";
import { connectDatabase } from "../config/db.js";
import { SharedVideo } from "../models/SharedVideo.js";
import { ProviderError } from "../services/providerUtils.js";
import { youtubeProvider } from "../services/youtubeService.js";
import { parseYouTubeVideoUrl } from "../utils/youtubeUrl.js";

const formatSharedVideo = (doc) => ({
  id: String(doc._id),
  videoId: doc.videoId,
  originalUrl: doc.originalUrl,
  title: doc.title || "Untitled video",
  description: doc.description || "",
  thumbnail:
    doc.thumbnail || `https://i.ytimg.com/vi/${doc.videoId}/hqdefault.jpg`,
  channelName: doc.channelName || "Unknown channel",
  provider: doc.provider || "youtube",
  createdAt: doc.createdAt,
});

const parsePagination = (query) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const rawLimit = Number.parseInt(query.limit, 10);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(rawLimit, 1), 50)
    : 24;
  return { page, limit, skip: (page - 1) * limit };
};

export const addSharedVideo = async (req, res) => {
  const rawUrl =
    typeof req.body?.url === "string" && req.body.url.trim()
      ? req.body.url
      : typeof req.body?.text === "string"
        ? req.body.text
        : "";

  const parsed = parseYouTubeVideoUrl(rawUrl);
  if (!parsed) {
    return res.status(400).json({
      success: false,
      code: "INVALID_YOUTUBE_URL",
      error:
        "Please enter a valid YouTube video URL (youtube.com/watch?v=..., youtu.be/..., /shorts/..., /embed/..., or m.youtube.com).",
    });
  }

  const { videoId, originalUrl } = parsed;

  try {
    await connectDatabase();

    const existing = await SharedVideo.findOne({ videoId }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_VIDEO",
        error: "This video has already been saved to Shared Videos.",
        video: formatSharedVideo(existing),
      });
    }

    // Fetch metadata via existing YouTube service; fall back gracefully if unavailable
    let metadata = {
      title: "Untitled video",
      description: "",
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      channelName: "Unknown channel",
      provider: "youtube",
    };

    try {
      const fetched = await youtubeProvider.getVideoById(videoId);
      if (fetched) {
        metadata = {
          title: fetched.title || metadata.title,
          description: fetched.description || "",
          thumbnail: fetched.thumbnail || metadata.thumbnail,
          channelName: fetched.channelName || metadata.channelName,
          provider: fetched.provider || "youtube",
        };
      }
    } catch (metaError) {
      console.warn(
        `[StudyFlow] Metadata fetch skipped for ${videoId}:`,
        metaError.message
      );
    }

    const saved = await SharedVideo.create({
      videoId,
      originalUrl,
      title: metadata.title,
      description: metadata.description,
      thumbnail: metadata.thumbnail,
      channelName: metadata.channelName,
      provider: metadata.provider,
    });

    return res.status(201).json({
      success: true,
      message: "Video saved to Shared Videos.",
      video: formatSharedVideo(saved),
    });
  } catch (error) {
    if (error instanceof ProviderError) {
      return res.status(error.statusCode).json({
        success: false,
        code: error.code,
        error: error.message,
      });
    }

    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_VIDEO",
        error: "This video has already been saved to Shared Videos.",
      });
    }

    console.error("[StudyFlow] Error saving shared video:", error);
    return res.status(500).json({
      success: false,
      code: "INTERNAL_ERROR",
      error: "An unexpected error occurred while saving the video.",
    });
  }
};

export const getSharedVideos = async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);

  try {
    await connectDatabase();

    const [docs, total] = await Promise.all([
      SharedVideo.find({})
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SharedVideo.countDocuments({}),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return res.json({
      success: true,
      videos: docs.map(formatSharedVideo),
      total,
      page,
      limit,
      totalPages,
      hasMore: skip + docs.length < total,
    });
  } catch (error) {
    if (error instanceof ProviderError) {
      return res.status(error.statusCode).json({
        success: false,
        code: error.code,
        error: error.message,
      });
    }

    console.error("[StudyFlow] Error fetching shared videos:", error);
    return res.status(500).json({
      success: false,
      code: "INTERNAL_ERROR",
      error: "An unexpected error occurred while loading shared videos.",
    });
  }
};

export const deleteSharedVideo = async (req, res) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_ID",
      error: "Invalid shared video ID.",
    });
  }

  try {
    await connectDatabase();

    const deleted = await SharedVideo.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({
        success: false,
        code: "NOT_FOUND",
        error: "Shared video not found.",
      });
    }

    return res.json({
      success: true,
      message: "Shared video deleted.",
      id: String(deleted._id),
    });
  } catch (error) {
    if (error instanceof ProviderError) {
      return res.status(error.statusCode).json({
        success: false,
        code: error.code,
        error: error.message,
      });
    }

    console.error("[StudyFlow] Error deleting shared video:", error);
    return res.status(500).json({
      success: false,
      code: "INTERNAL_ERROR",
      error: "An unexpected error occurred while deleting the shared video.",
    });
  }
};
