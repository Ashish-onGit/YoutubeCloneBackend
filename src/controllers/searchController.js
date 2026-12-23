import { env } from "../config/env.js";
import { getProvider, listProviderIds, listProviders } from "../services/index.js";
import { ProviderError } from "../services/providerUtils.js";

const MAX_QUERY_LENGTH = 200;
const ALLOWED_TYPES = new Set(["all", "video", "playlist", "channel"]);

export const getProviders = (_req, res) => {
  return res.json({
    success: true,
    providers: listProviders(),
  });
};

export const searchVideos = async (req, res) => {
  const rawProvider = typeof req.query.provider === "string" ? req.query.provider : "youtube";
  const rawQuery = typeof req.query.q === "string" ? req.query.q : "";
  const rawType = typeof req.query.type === "string" ? req.query.type : "video";
  const providerId = rawProvider.trim().toLowerCase();
  const query = rawQuery.trim();
  const type = rawType.trim().toLowerCase();

  const provider = getProvider(providerId);
  if (!provider) {
    return res.status(400).json({
      success: false,
      provider: providerId,
      code: "INVALID_PROVIDER",
      error: `Unsupported provider "${providerId}". Available providers: ${listProviderIds().join(", ")}.`,
    });
  }

  if (!provider.available) {
    const status = provider.getStatus();
    return res.status(503).json({
      success: false,
      provider: provider.id,
      code: "PROVIDER_UNAVAILABLE",
      error: status.reason || `${provider.name} search is currently unavailable.`,
    });
  }

  if (!ALLOWED_TYPES.has(type)) {
    return res.status(400).json({
      success: false,
      provider: provider.id,
      code: "INVALID_TYPE",
      error: `Unsupported search type "${type}". Allowed types: all, video, playlist, channel.`,
    });
  }

  if (!query) {
    return res.status(400).json({
      success: false,
      provider: provider.id,
      code: "EMPTY_QUERY",
      error: "Please enter a search keyword.",
    });
  }

  if (query.length > MAX_QUERY_LENGTH) {
    return res.status(400).json({
      success: false,
      provider: provider.id,
      code: "QUERY_TOO_LONG",
      error: `Search query must be ${MAX_QUERY_LENGTH} characters or fewer.`,
    });
  }

  try {
    const results = await provider.search(query, env.searchMaxResults, type);
    return res.json({
      success: true,
      provider: provider.id,
      type,
      results,
    });
  } catch (error) {
    if (error instanceof ProviderError) {
      return res.status(error.statusCode).json({
        success: false,
        provider: provider.id,
        code: error.code,
        error: error.message,
      });
    }

    console.error(`[VideoHub] Unexpected error in ${provider.id} search:`, error);
    return res.status(500).json({
      success: false,
      provider: provider.id,
      code: "INTERNAL_ERROR",
      error: "An unexpected error occurred while searching for videos.",
    });
  }
};

export const getChannelVideos = async (req, res) => {
  const rawProvider = typeof req.query.provider === "string" ? req.query.provider : "youtube";
  const rawChannelId = typeof req.query.id === "string" ? req.query.id : "";
  const providerId = rawProvider.trim().toLowerCase();
  const channelId = rawChannelId.trim();

  const provider = getProvider(providerId);
  if (!provider) {
    return res.status(400).json({
      success: false,
      provider: providerId,
      code: "INVALID_PROVIDER",
      error: `Unsupported provider "${providerId}". Available providers: ${listProviderIds().join(", ")}.`,
    });
  }

  if (!provider.available || typeof provider.getChannelDetails !== "function") {
    const status = provider.getStatus();
    return res.status(503).json({
      success: false,
      provider: provider.id,
      code: "PROVIDER_UNAVAILABLE",
      error: status.reason || `Channel details are not available for ${provider.name}.`,
    });
  }

  if (!channelId) {
    return res.status(400).json({
      success: false,
      provider: provider.id,
      code: "MISSING_CHANNEL_ID",
      error: "A valid channel ID is required.",
    });
  }

  try {
    const details = await provider.getChannelDetails(channelId, env.searchMaxResults);
    return res.json({
      success: true,
      provider: provider.id,
      channelId,
      ...details,
      results: details.videos,
    });
  } catch (error) {
    if (error instanceof ProviderError) {
      return res.status(error.statusCode).json({
        success: false,
        provider: provider.id,
        code: error.code,
        error: error.message,
      });
    }

    console.error(`[VideoHub] Unexpected error loading ${provider.id} channel:`, error);
    return res.status(500).json({
      success: false,
      provider: provider.id,
      code: "INTERNAL_ERROR",
      error: "An unexpected error occurred while loading channel details.",
    });
  }
};

export const searchChannelVideos = async (req, res) => {
  const rawProvider = typeof req.query.provider === "string" ? req.query.provider : "youtube";
  const rawChannelId = typeof req.query.id === "string" ? req.query.id : "";
  const rawQuery = typeof req.query.q === "string" ? req.query.q : "";
  const providerId = rawProvider.trim().toLowerCase();
  const channelId = rawChannelId.trim();
  const query = rawQuery.trim();

  const provider = getProvider(providerId);
  if (!provider) {
    return res.status(400).json({
      success: false,
      provider: providerId,
      code: "INVALID_PROVIDER",
      error: `Unsupported provider "${providerId}". Available providers: ${listProviderIds().join(", ")}.`,
    });
  }

  if (!provider.available || typeof provider.searchChannelVideos !== "function") {
    const status = provider.getStatus();
    return res.status(503).json({
      success: false,
      provider: provider.id,
      code: "PROVIDER_UNAVAILABLE",
      error: status.reason || `In-channel search is not available for ${provider.name}.`,
    });
  }

  if (!channelId) {
    return res.status(400).json({
      success: false,
      provider: provider.id,
      code: "MISSING_CHANNEL_ID",
      error: "A valid channel ID is required.",
    });
  }

  if (!query) {
    return res.status(400).json({
      success: false,
      provider: provider.id,
      code: "EMPTY_QUERY",
      error: "Please enter a search keyword.",
    });
  }

  if (query.length > MAX_QUERY_LENGTH) {
    return res.status(400).json({
      success: false,
      provider: provider.id,
      code: "QUERY_TOO_LONG",
      error: `Search query must be ${MAX_QUERY_LENGTH} characters or fewer.`,
    });
  }

  try {
    const results = await provider.searchChannelVideos(
      channelId,
      query,
      env.searchMaxResults
    );
    return res.json({
      success: true,
      provider: provider.id,
      channelId,
      query,
      results,
    });
  } catch (error) {
    if (error instanceof ProviderError) {
      return res.status(error.statusCode).json({
        success: false,
        provider: provider.id,
        code: error.code,
        error: error.message,
      });
    }

    console.error(
      `[VideoHub] Unexpected error searching ${provider.id} channel:`,
      error
    );
    return res.status(500).json({
      success: false,
      provider: provider.id,
      code: "INTERNAL_ERROR",
      error: "An unexpected error occurred while searching this channel.",
    });
  }
};

export const getPlaylistDetails = async (req, res) => {
  const rawProvider = typeof req.query.provider === "string" ? req.query.provider : "youtube";
  const rawPlaylistId = typeof req.query.id === "string" ? req.query.id : "";
  const providerId = rawProvider.trim().toLowerCase();
  const playlistId = rawPlaylistId.trim();

  const provider = getProvider(providerId);
  if (!provider) {
    return res.status(400).json({
      success: false,
      provider: providerId,
      code: "INVALID_PROVIDER",
      error: `Unsupported provider "${providerId}". Available providers: ${listProviderIds().join(", ")}.`,
    });
  }

  if (!provider.available || typeof provider.getPlaylistDetails !== "function") {
    const status = provider.getStatus();
    return res.status(503).json({
      success: false,
      provider: provider.id,
      code: "PROVIDER_UNAVAILABLE",
      error: status.reason || `Playlist details are not available for ${provider.name}.`,
    });
  }

  if (!playlistId) {
    return res.status(400).json({
      success: false,
      provider: provider.id,
      code: "MISSING_PLAYLIST_ID",
      error: "A valid playlist ID is required.",
    });
  }

  try {
    const details = await provider.getPlaylistDetails(playlistId, 25);
    return res.json({
      success: true,
      provider: provider.id,
      playlistId,
      ...details,
    });
  } catch (error) {
    if (error instanceof ProviderError) {
      return res.status(error.statusCode).json({
        success: false,
        provider: provider.id,
        code: error.code,
        error: error.message,
      });
    }

    console.error(`[VideoHub] Unexpected error loading ${provider.id} playlist:`, error);
    return res.status(500).json({
      success: false,
      provider: provider.id,
      code: "INTERNAL_ERROR",
      error: "An unexpected error occurred while loading playlist details.",
    });
  }
};
