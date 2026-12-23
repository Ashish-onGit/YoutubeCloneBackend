import { Router } from "express";
import {
  getChannelVideos,
  getPlaylistDetails,
  getProviders,
  searchVideos,
} from "../controllers/searchController.js";

const router = Router();

router.get("/providers", getProviders);
router.get("/search", searchVideos);
router.get("/channel", getChannelVideos);
router.get("/playlist", getPlaylistDetails);

export default router;
