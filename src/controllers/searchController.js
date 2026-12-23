import { env } from "../config/env.js";
import { getProvider, listProviderIds, listProviders } from "../services/index.js";
import { ProviderError } from "../services/providerUtils.js";

const MAX_QUERY_LENGTH = 200;

export const getProviders = (_req, res) => {
  return res.json({
    success: true,
    providers: listProviders(),
  });
};

export const searchVideos = async (req, res) => {
  const rawProvider = typeof req.query.provider === "string" ? req.query.provider : "youtube";
  const rawQuery = typeof req.query.q === "string" ? req.query.q : "";
  const providerId = rawProvider.trim().toLowerCase();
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

  if (!provider.available) {
    const status = provider.getStatus();
    return res.status(503).json({
      success: false,
      provider: provider.id,
      code: "PROVIDER_UNAVAILABLE",
      error: status.reason || `${provider.name} search is currently unavailable.`,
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
    const results = await provider.search(query, env.searchMaxResults);
    return res.json({
      success: true,
      provider: provider.id,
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
