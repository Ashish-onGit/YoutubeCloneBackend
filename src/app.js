import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import searchRoutes from "./routes/searchRoutes.js";

const app = express();

const allowedOrigins = env.clientOrigin
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow requests without an Origin header (e.g., curl, health checks)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS.`));
    },
  })
);

app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    success: true,
    name: "VideoHub API",
    endpoints: {
      health: "/api/health",
      providers: "/api/providers",
      search: "/api/search?provider=youtube&q=react%20tutorial",
    },
  });
});

app.get("/api/health", (_req, res) => {
  res.json({ success: true, status: "ok" });
});

app.use("/api", searchRoutes);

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
