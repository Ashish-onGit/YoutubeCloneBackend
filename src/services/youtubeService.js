import { env } from "../config/env.js";
import { ProviderError, decodeHtmlEntities } from "./providerUtils.js";

const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";
const REQUEST_TIMEOUT_MS = 10000;

const ALLOWED_SEARCH_TYPES = new Set(["all", "video", "playlist", "channel"]);

const formatIsoDuration = (iso = "") => {
  const match = String(iso).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return "";
  const hours = Number.parseInt(match[1] || "0", 10);
  const minutes = Number.parseInt(match[2] || "0", 10);
  const seconds = Number.parseInt(match[3] || "0", 10);
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

const pickThumbnail = (thumbnails = {}) =>
  thumbnails.maxres?.url ||
  thumbnails.standard?.url ||
  thumbnails.high?.url ||
  thumbnails.medium?.url ||
  thumbnails.default?.url ||
  "";

const fetchYouTubeJson = async (endpoint, params) => {
  if (!env.youtubeApiKey) {
    throw new ProviderError(
      "YouTube API key is missing. Set YOUTUBE_API_KEY in server/.env and restart the backend server.",
      503,
      "MISSING_API_KEY"
    );
  }

  const queryParams = new URLSearchParams({
    ...params,
    key: env.youtubeApiKey,
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${YOUTUBE_API_BASE}/${endpoint}?${queryParams.toString()}`,
      { signal: controller.signal }
    );
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw parseYouTubeError(response.status, data);
    }

    return data || {};
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (error?.name === "AbortError") {
      throw new ProviderError(
        "YouTube request timed out. Please try again.",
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

const fetchVideoDetailsMap = async (videoIds) => {
  const uniqueIds = Array.from(new Set(videoIds.filter(Boolean))).slice(0, 50);
  if (uniqueIds.length === 0) return new Map();

  const data = await fetchYouTubeJson("videos", {
    part: "contentDetails,statistics",
    id: uniqueIds.join(","),
  });

  const map = new Map();
  for (const item of data.items || []) {
    map.set(item.id, {
      duration: formatIsoDuration(item.contentDetails?.duration),
      viewCount: item.statistics?.viewCount || null,
    });
  }
  return map;
};

const mapPlaylistItemToVideo = (item, fallbackChannel = "") => {
  const snippet = item?.snippet || {};
  const videoId =
    item?.contentDetails?.videoId || snippet?.resourceId?.videoId || "";
  if (!videoId) return null;

  const title = decodeHtmlEntities(snippet.title || "Untitled video");
  if (title === "Private video" || title === "Deleted video") return null;

  return {
    id: videoId,
    type: "video",
    title,
    description: decodeHtmlEntities(snippet.description || ""),
    thumbnail: pickThumbnail(snippet.thumbnails),
    channelName: decodeHtmlEntities(
      snippet.videoOwnerChannelTitle || snippet.channelTitle || fallbackChannel
    ),
    publishedAt: snippet.publishedAt || null,
    provider: "youtube",
  };
};

const mapPlaylistSummary = (item) => {
  const snippet = item?.snippet || {};
  return {
    id: item.id,
    type: "playlist",
    title: decodeHtmlEntities(snippet.title || "Untitled playlist"),
    description: decodeHtmlEntities(snippet.description || ""),
    thumbnail: pickThumbnail(snippet.thumbnails),
    channelName: decodeHtmlEntities(snippet.channelTitle || ""),
    itemCount: item.contentDetails?.itemCount ?? null,
    publishedAt: snippet.publishedAt || null,
    provider: "youtube",
  };
};

const enrichVideos = async (videos) => {
  const detailsMap = await fetchVideoDetailsMap(videos.map((v) => v.id));
  return videos.map((video) => {
    const extra = detailsMap.get(video.id);
    return extra
      ? { ...video, duration: extra.duration, viewCount: extra.viewCount }
      : video;
  });
};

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
  const data = await fetchYouTubeJson("search", {
    part: "snippet",
    ...params,
  });
  const items = Array.isArray(data?.items) ? data.items : [];
  return {
    items: items.map(mapYouTubeItem).filter((item) => Boolean(item.id)),
    nextPageToken: data.nextPageToken || null,
  };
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
  async search(
    query,
    maxResults = env.searchMaxResults,
    type = "video",
    pageToken = ""
  ) {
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
    if (pageToken) {
      params.pageToken = pageToken;
    }

    const { items, nextPageToken } = await executeYouTubeSearch(params);
    const filtered =
      normalizedType === "all"
        ? items
        : items.filter((item) => item.type === normalizedType);
    return { results: filtered, nextPageToken };
  },
  async getChannelDetails(channelId, maxResults = env.searchMaxResults) {
    const [channelData, playlistData] = await Promise.all([
      fetchYouTubeJson("channels", {
        part: "snippet,statistics,brandingSettings,contentDetails",
        id: channelId,
      }),
      fetchYouTubeJson("playlists", {
        part: "snippet,contentDetails",
        channelId,
        maxResults: String(Math.min(maxResults, 24)),
      }).catch(() => ({ items: [] })),
    ]);

    const channelItem = channelData.items?.[0];
    if (!channelItem) {
      throw new ProviderError("Channel not found.", 404, "CHANNEL_NOT_FOUND");
    }

    const snippet = channelItem.snippet || {};
    const stats = channelItem.statistics || {};
    const rawBanner =
      channelItem.brandingSettings?.image?.bannerExternalUrl || "";

    const channel = {
      id: channelItem.id,
      type: "channel",
      title: decodeHtmlEntities(snippet.title || "Untitled channel"),
      handle: snippet.customUrl || "",
      description: decodeHtmlEntities(snippet.description || ""),
      thumbnail: pickThumbnail(snippet.thumbnails),
      bannerUrl: rawBanner
        ? `${rawBanner}=w1707-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj`
        : "",
      subscriberCount: stats.hiddenSubscriberCount
        ? null
        : stats.subscriberCount || null,
      videoCount: stats.videoCount || null,
      viewCount: stats.viewCount || null,
      provider: "youtube",
    };

    const uploadsPlaylistId =
      channelItem.contentDetails?.relatedPlaylists?.uploads || null;

    let rawVideos = [];
    let videosNextPageToken = null;
    if (uploadsPlaylistId) {
      const uploadsData = await fetchYouTubeJson("playlistItems", {
        part: "snippet,contentDetails",
        playlistId: uploadsPlaylistId,
        maxResults: String(Math.min(maxResults, 24)),
      }).catch(() => ({ items: [] }));

      rawVideos = (uploadsData.items || [])
        .map((item) => mapPlaylistItemToVideo(item, channel.title))
        .filter(Boolean);
      videosNextPageToken = uploadsData.nextPageToken || null;
    }

    const playlists = (playlistData.items || [])
      .map(mapPlaylistSummary)
      .filter((p) => p.itemCount === null || p.itemCount > 0);
    const playlistsNextPageToken = playlistData.nextPageToken || null;

    // Build up to 2 featured playlist shelves for the Home tab
    const shelfSources = playlists.slice(0, 2);
    const shelfRawEntries = await Promise.all(
      shelfSources.map(async (playlist) => {
        try {
          const itemsData = await fetchYouTubeJson("playlistItems", {
            part: "snippet,contentDetails",
            playlistId: playlist.id,
            maxResults: "10",
          });
          const items = (itemsData.items || [])
            .map((item) => mapPlaylistItemToVideo(item, channel.title))
            .filter(Boolean);
          return { playlist, items };
        } catch {
          return { playlist, items: [] };
        }
      })
    );

    // Enrich channel videos + shelf videos with a single batched videos.list call
    const allIds = [
      ...rawVideos.map((v) => v.id),
      ...shelfRawEntries.flatMap((s) => s.items.map((v) => v.id)),
    ];
    const detailsMap = await fetchVideoDetailsMap(allIds).catch(() => new Map());
    const attachDetails = (video) => {
      const extra = detailsMap.get(video.id);
      return extra
        ? { ...video, duration: extra.duration, viewCount: extra.viewCount }
        : video;
    };

    const videos = rawVideos.map(attachDetails);
    const shelves = shelfRawEntries
      .filter((s) => s.items.length > 0)
      .map((s) => ({
        playlist: s.playlist,
        videos: s.items.map(attachDetails),
      }));

    return {
      channel,
      uploadsPlaylistId,
      videos,
      videosNextPageToken,
      playlists,
      playlistsNextPageToken,
      shelves,
    };
  },
  async getMoreChannelVideos(
    uploadsPlaylistId,
    pageToken = "",
    maxResults = env.searchMaxResults
  ) {
    const params = {
      part: "snippet,contentDetails",
      playlistId: uploadsPlaylistId,
      maxResults: String(Math.min(maxResults, 24)),
    };
    if (pageToken) {
      params.pageToken = pageToken;
    }

    const uploadsData = await fetchYouTubeJson("playlistItems", params);
    const rawVideos = (uploadsData.items || [])
      .map((item) => mapPlaylistItemToVideo(item))
      .filter(Boolean);
    const results = await enrichVideos(rawVideos).catch(() => rawVideos);
    return {
      results,
      nextPageToken: uploadsData.nextPageToken || null,
    };
  },
  async getMoreChannelPlaylists(
    channelId,
    pageToken = "",
    maxResults = env.searchMaxResults
  ) {
    const params = {
      part: "snippet,contentDetails",
      channelId,
      maxResults: String(Math.min(maxResults, 24)),
    };
    if (pageToken) {
      params.pageToken = pageToken;
    }

    const playlistData = await fetchYouTubeJson("playlists", params);
    const results = (playlistData.items || [])
      .map(mapPlaylistSummary)
      .filter((p) => p.itemCount === null || p.itemCount > 0);
    return {
      results,
      nextPageToken: playlistData.nextPageToken || null,
    };
  },
  async searchChannelVideos(
    channelId,
    query,
    maxResults = env.searchMaxResults,
    pageToken = ""
  ) {
    const params = {
      channelId,
      q: query,
      type: "video",
      videoEmbeddable: "true",
      maxResults: String(Math.min(maxResults, 24)),
    };
    if (pageToken) {
      params.pageToken = pageToken;
    }

    const { items, nextPageToken } = await executeYouTubeSearch(params);
    const videosOnly = items.filter((item) => item.type === "video");
    const results = await enrichVideos(videosOnly).catch(() => videosOnly);
    return { results, nextPageToken };
  },
  async getSuggestions(query, limit = 8) {
    const url = new URL("https://suggestqueries.google.com/complete/search");
    url.searchParams.set("client", "firefox");
    url.searchParams.set("ds", "yt");
    url.searchParams.set("q", query);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    try {
      const response = await fetch(url.toString(), { signal: controller.signal });
      if (!response.ok) return [];
      const data = await response.json().catch(() => null);
      if (!Array.isArray(data) || !Array.isArray(data[1])) return [];
      return data[1]
        .filter((entry) => typeof entry === "string" && entry.trim())
        .map((entry) => entry.trim())
        .slice(0, limit);
    } catch {
      return [];
    } finally {
      clearTimeout(timeoutId);
    }
  },
  async getVideoById(videoId) {
    const data = await fetchYouTubeJson("videos", {
      part: "snippet,contentDetails,statistics",
      id: videoId,
    });

    const item = data.items?.[0];
    if (!item) return null;

    const snippet = item.snippet || {};
    return {
      videoId: item.id,
      title: decodeHtmlEntities(snippet.title || "Untitled video"),
      description: decodeHtmlEntities(snippet.description || ""),
      thumbnail:
        pickThumbnail(snippet.thumbnails) ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      channelName: decodeHtmlEntities(snippet.channelTitle || "Unknown channel"),
      duration: formatIsoDuration(item.contentDetails?.duration),
      viewCount: item.statistics?.viewCount || null,
      publishedAt: snippet.publishedAt || null,
      provider: "youtube",
    };
  },
  async getPlaylistDetails(playlistId, maxResults = 25) {
    const [playlistData, itemsData] = await Promise.all([
      fetchYouTubeJson("playlists", {
        part: "snippet,contentDetails",
        id: playlistId,
      }),
      fetchYouTubeJson("playlistItems", {
        part: "snippet,contentDetails",
        playlistId,
        maxResults: String(Math.min(maxResults, 50)),
      }),
    ]);

    const playlistItem = playlistData.items?.[0];
    if (!playlistItem) {
      throw new ProviderError("Playlist not found.", 404, "PLAYLIST_NOT_FOUND");
    }

    const playlist = mapPlaylistSummary(playlistItem);
    const rawVideos = (itemsData.items || [])
      .map((item) => mapPlaylistItemToVideo(item, playlist.channelName))
      .filter(Boolean);
    const videos = await enrichVideos(rawVideos).catch(() => rawVideos);

    return { playlist, videos };
  },
};
