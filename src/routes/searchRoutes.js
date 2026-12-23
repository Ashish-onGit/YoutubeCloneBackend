import { Router } from "express";
import {
  getChannelVideos,
  getProviders,
  searchVideos,
} from "../controllers/searchController.js";

const router = Router();

router.get("/providers", getProviders);
router.get("/search", searchVideos);
router.get("/channel", getChannelVideos);

export default router;
