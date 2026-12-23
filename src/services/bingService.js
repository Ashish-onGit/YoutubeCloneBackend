import { ProviderError } from "./providerUtils.js";

const BING_UNAVAILABLE_REASON =
  "Microsoft officially retired the standalone Bing Search APIs (including Bing Video Search API) on August 11, 2025. The replacement service, Grounding with Bing Search in Azure AI Foundry, is designed for LLM grounding rather than returning raw video lists or embeddable video metadata. StudyFlow does not scrape Bing pages or use unofficial extraction.";

export const bingProvider = {
  id: "bing",
  name: "Bing",
  available: false,
  getStatus() {
    return {
      id: this.id,
      name: this.name,
      available: false,
      configured: false,
      reason: BING_UNAVAILABLE_REASON,
    };
  },
  async search() {
    throw new ProviderError(
      BING_UNAVAILABLE_REASON,
      503,
      "PROVIDER_UNAVAILABLE"
    );
  },
};
