import app from "./app.js";
import { env } from "./config/env.js";

app.listen(env.port, () => {
  console.log(`VideoHub server running on http://localhost:${env.port}`);
  if (!env.youtubeApiKey) {
    console.warn(
      "[VideoHub] YOUTUBE_API_KEY is not set in server/.env. YouTube searches will return a configuration error until it is added."
    );
  }
});
