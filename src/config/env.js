import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const env = {
  port: parsePositiveInt(process.env.PORT, 5000),
  clientOrigin: (process.env.CLIENT_ORIGIN || "http://localhost:5173").trim(),
  youtubeApiKey: (process.env.YOUTUBE_API_KEY || "").trim(),
  mongodbUri: (process.env.MONGODB_URI || "").trim(),
  searchMaxResults: Math.min(parsePositiveInt(process.env.SEARCH_MAX_RESULTS, 12), 50),
};
