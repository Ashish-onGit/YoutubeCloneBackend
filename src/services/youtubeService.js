import { env } from "../config/env.js";
import { ProviderError, decodeHtmlEntities } from "./providerUtils.js";

const YOUTUBE_SEARCH_URL = "https://www.googleapis.com/youtube/v3/search";
const REQUEST_TIMEOUT_MS = 10000;

const ALLOWED_SEARCH_TYPES = new Set(["all", "video", "playlist", "channel"]);

const getItemType = (item) => {
  const kind = item?.id?.kind || "";
  if (kind === "youtube#playlist" || item?.id?.playlistId) return "playlist";
  if (kind === "youtube#channel" || item?.id?.channelId) return "channel";
  return "video";
};

const getItemId = (item, type) => {
  if (type === "playlist") return item?.id?.playlistId || "";
  if (type === "channel") return item?.id?.channelId || "";
  return item?.id?.videoId || "";
};

const mapYouTubeItem = (item) => {
  const snippet = item?.snippet || {};
  const thumbnails = snippet.thumbnails || {};
  const type = getItemType(item);
  const id = getItemId(item, type);

  return {
    id,
    type,
    title: decodeHtmlEntities(
      snippet.title ||
        (type === "channel"
          ? snippet.channelTitle || "Untitled channel"
          : type === "playlist"
            ? "Untitled playlist"
            : "Untitled video")
    ),
    description: decodeHtmlEntities(snippet.description || ""),
    thumbnail:
      thumbnails.high?.url || thumbnails.medium?.url || thumbnails.default?.url || "",
    channelName: decodeHtmlEntities(snippet.channelTitle || "Unknown channel"),
    provider: "youtube",
  };
};

const parseYouTubeError = (status, data) => {
  const apiError = data?.error || {};
  const reason = apiError?.errors?.[0]?.reason || "";
  const message = apiError?.message || "YouTube API request failed.";

  if (
    reason === "quotaExceeded" ||
    reason === "dailyLimitExceeded" ||
    reason === "rateLimitExceeded"
  ) {
    return new ProviderError(
      "YouTube API quota has been exceeded. Please try again later or check your Google Cloud quota settings.",
      429,
      "QUOTA_EXCEEDED"
    );
  }

  if (
    reason === "keyInvalid" ||
    reason === "API_KEY_INVALID" ||
    message.toLowerCase().includes("api key not valid")
  ) {
    return new ProviderError(
      "The configured YOUTUBE_API_KEY is invalid. Verify your key in server/.env and ensure YouTube Data API v3 is enabled.",
      401,
      "INVALID_API_KEY"
    );
  }

  if (status === 403 || reason === "accessNotConfigured" || reason === "forbidden") {
    return new ProviderError(
      "YouTube API access was denied. Confirm that YouTube Data API v3 is enabled for this key and check any API key restrictions.",
      403,
      "API_ACCESS_DENIED"
    );
  }

  return new ProviderError(`YouTube search failed: ${message}`, 502, "YOUTUBE_API_ERROR");
};

const executeYouTubeSearch = async (params) => {
  if (!env.youtubeApiKey) {
    throw new ProviderError(
      "YouTube API key is missing. Set YOUTUBE_API_KEY in server/.env and restart the backend server.",
      503,
      "MISSING_API_KEY"
    );
  }

  const queryParams = new URLSearchParams({
    part: "snippet",
    ...params,
    key: env.youtubeApiKey,
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${YOUTUBE_SEARCH_URL}?${queryParams.toString()}`, {
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw parseYouTubeError(response.status, data);
    }

    const items = Array.isArray(data?.items) ? data.items : [];
    return items.map(mapYouTubeItem).filter((item) => Boolean(item.id));
  } catch (error) {
    if (error instanceof ProviderError) {
      throw error;
    }

    if (error?.name === "AbortError") {
      throw new ProviderError(
        "YouTube search request timed out. Please try again.",
        504,
        "UPSTREAM_TIMEOUT"
      );
    }

    throw new ProviderError(
      "Unable to reach the YouTube API. Check your internet connection or network settings.",
      502,
      "NETWORK_ERROR"
    );
  } finally {
    clearTimeout(timeoutId);
  }
};

export const youtubeProvider = {
  id: "youtube",
  name: "YouTube",
  available: true,
  getStatus() {
    return {
      id: this.id,
      name: this.name,
      available: true,
      configured: Boolean(env.youtubeApiKey),
      reason: env.youtubeApiKey
        ? null
        : "YOUTUBE_API_KEY is not configured in server/.env.",
    };
  },
  async search(query, maxResults = env.searchMaxResults, type = "video") {
    const normalizedType = ALLOWED_SEARCH_TYPES.has(type) ? type : "video";
    const apiType =
      normalizedType === "all" ? "video,playlist,channel" : normalizedType;

    const params = {
      type: apiType,
      maxResults: String(maxResults),
      q: query,
    };

    // YouTube API rejects videoEmbeddable unless type is strictly "video"
    if (normalizedType === "video") {
      params.videoEmbeddable = "true";
    }

    const results = await executeYouTubeSearch(params);
    return normalizedType === "all"
      ? results
      : results.filter((item) => item.type === normalizedType);
  },
  async getChannelVideos(channelId, maxResults = env.searchMaxResults) {
    return executeYouTubeSearch({
      channelId,
      type: "video",
      order: "date",
      videoEmbeddable: "true",
      maxResults: String(maxResults),
    });
  },
};
