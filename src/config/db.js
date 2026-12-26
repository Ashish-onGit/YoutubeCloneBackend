import mongoose from "mongoose";
import { env } from "./env.js";
import { ProviderError } from "../services/providerUtils.js";

// Cache connection across serverless invocations (e.g., Vercel)
const globalCache = globalThis.__studyFlowMongo || {
  conn: null,
  promise: null,
};
globalThis.__studyFlowMongo = globalCache;

const hasExplicitDbName = (uri) => {
  try {
    const parsed = new URL(uri.replace(/^mongodb\+srv:/, "https:").replace(/^mongodb:/, "http:"));
    return Boolean(parsed.pathname && parsed.pathname !== "/");
  } catch {
    return false;
  }
};

export const connectDatabase = async () => {
  if (!env.mongodbUri) {
    throw new ProviderError(
      "MongoDB is not configured. Set MONGODB_URI in server/.env (and in your hosting environment variables).",
      503,
      "MISSING_MONGODB_URI"
    );
  }

  if (globalCache.conn && mongoose.connection.readyState === 1) {
    return globalCache.conn;
  }

  if (!globalCache.promise) {
    const options = {
      serverSelectionTimeoutMS: 8000,
      maxPoolSize: 5,
    };

    if (!hasExplicitDbName(env.mongodbUri)) {
      options.dbName = "study_flow";
    }

    globalCache.promise = mongoose
      .connect(env.mongodbUri, options)
      .then((mongooseInstance) => {
        globalCache.conn = mongooseInstance.connection;
        return globalCache.conn;
      })
      .catch((error) => {
        globalCache.promise = null;
        throw error;
      });
  }

  try {
    return await globalCache.promise;
  } catch (error) {
    console.error("[StudyFlow] MongoDB connection failed:", error.message);
    throw new ProviderError(
      "Unable to connect to MongoDB. Verify MONGODB_URI and Atlas network access settings.",
      503,
      "DATABASE_UNAVAILABLE"
    );
  }
};
