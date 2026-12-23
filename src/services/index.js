import { youtubeProvider } from "./youtubeService.js";
import { bingProvider } from "./bingService.js";

/**
 * Registry of supported video search providers.
 * To add a new provider, create a service with { id, name, available, getStatus(), search(query, maxResults) }
 * and register it here.
 */
const providers = new Map([
  [youtubeProvider.id, youtubeProvider],
  [bingProvider.id, bingProvider],
]);

export const getProvider = (providerId) => {
  if (!providerId) return null;
  return providers.get(String(providerId).trim().toLowerCase()) || null;
};

export const listProviders = () =>
  Array.from(providers.values()).map((provider) => provider.getStatus());

export const listProviderIds = () => Array.from(providers.keys());
