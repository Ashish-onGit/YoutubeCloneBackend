const YOUTUBE_VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const YOUTUBE_STANDARD_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

const YOUTUBE_SHORT_HOSTS = new Set(["youtu.be", "www.youtu.be"]);

/**
 * Extracts the first HTTP(S) URL from freeform shared text (e.g., Android Share sheet).
 */
export const extractFirstUrl = (input = "") => {
  const value = String(input).trim();
  if (!value) return "";
  const match = value.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0] : value;
};

/**
 * Validates that a URL belongs to an accepted YouTube domain and extracts its 11-char video ID.
 * Returns { videoId, originalUrl } or null if invalid.
 */
export const parseYouTubeVideoUrl = (rawInput) => {
  const candidate = extractFirstUrl(rawInput);
  if (!candidate || candidate.length > 500) return null;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").filter(Boolean);
  let videoId = "";

  if (YOUTUBE_SHORT_HOSTS.has(host)) {
    // https://youtu.be/VIDEO_ID
    videoId = segments[0] || "";
  } else if (YOUTUBE_STANDARD_HOSTS.has(host)) {
    if (parsed.pathname === "/watch" || parsed.pathname === "/watch/") {
      // https://www.youtube.com/watch?v=VIDEO_ID
      videoId = parsed.searchParams.get("v") || "";
    } else if (
      segments[0] === "embed" ||
      segments[0] === "shorts" ||
      segments[0] === "live"
    ) {
      // /embed/VIDEO_ID, /shorts/VIDEO_ID, /live/VIDEO_ID
      videoId = segments[1] || "";
    }
  } else {
    return null;
  }

  videoId = videoId.trim();
  if (!YOUTUBE_VIDEO_ID_REGEX.test(videoId)) {
    return null;
  }

  return {
    videoId,
    originalUrl: candidate,
  };
};
