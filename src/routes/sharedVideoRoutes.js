import { Router } from "express";
import {
  addSharedVideo,
  deleteSharedVideo,
  getSharedVideos,
} from "../controllers/sharedVideoController.js";

const router = Router();

router.get("/", getSharedVideos);
router.post("/", addSharedVideo);
router.delete("/:id", deleteSharedVideo);

export default router;
