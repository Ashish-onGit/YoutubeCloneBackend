import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import searchRoutes from "./routes/searchRoutes.js";
import sharedVideoRoutes from "./routes/sharedVideoRoutes.js";

const app = express();

const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, "");

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "https://youtube-clone-rho-tan.vercel.app",
];

const configuredOrigins = env.clientOrigin
  .split(",")
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = new Set([
  ...DEFAULT_ALLOWED_ORIGINS,
  ...configuredOrigins,
]);

app.use(
  cors({
    origin(origin, callback) {
      // Allow requests without an Origin header (e.g., curl, health checks)
      if (!origin || allowedOrigins.has(normalizeOrigin(origin))) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);

app.use(express.json({ limit: "16kb" }));

app.get("/", (_req, res) => {
  res.json({
    success: true,
    name: "StudyFlow API",
    endpoints: {
      health: "/api/health",
      providers: "/api/providers",
      suggestions: "/api/suggestions?provider=youtube&q=react",
      search: "/api/search?provider=youtube&q=react%20tutorial",
      sharedVideos: "/api/shared-videos",
    },
  });
});

app.get("/api/health", (_req, res) => {
  res.json({ success: true, status: "ok" });
});

app.use("/api", searchRoutes);
app.use("/api/shared-videos", sharedVideoRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    code: "NOT_FOUND",
    error: "API endpoint not found.",
  });
});

app.use((err, _req, res, _next) => {
  console.error("[VideoHub] Server error:", err.message);
  res.status(500).json({
    success: false,
    code: "SERVER_ERROR",
    error: err.message || "Internal server error.",
  });
});

export default app;
