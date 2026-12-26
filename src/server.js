import app from "./app.js";
import { connectDatabase } from "./config/db.js";
import { env } from "./config/env.js";

app.listen(env.port, () => {
  console.log(`StudyFlow server running on http://localhost:${env.port}`);
  if (!env.youtubeApiKey) {
    console.warn(
      "[StudyFlow] YOUTUBE_API_KEY is not set in server/.env. YouTube searches will return a configuration error until it is added."
    );
  }
  if (!env.mongodbUri) {
    console.warn(
      "[StudyFlow] MONGODB_URI is not set in server/.env. Shared Videos endpoints will return a configuration error until it is added."
    );
  } else {
    connectDatabase()
      .then(() => console.log("[StudyFlow] Connected to MongoDB"))
      .catch((error) =>
        console.warn("[StudyFlow] MongoDB startup connection warning:", error.message)
      );
  }
});
