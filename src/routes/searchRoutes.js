import { Router } from "express";
import {
  getChannelVideos,
  getMoreChannelPlaylists,
  getMoreChannelVideos,
  getPlaylistDetails,
  getProviders,
  getSearchSuggestions,
  searchChannelVideos,
  searchVideos,
} from "../controllers/searchController.js";

const router = Router();

router.get("/providers", getProviders);
router.get("/suggestions", getSearchSuggestions);
router.get("/search", searchVideos);
router.get("/channel", getChannelVideos);
router.get("/channel/videos", getMoreChannelVideos);
router.get("/channel/playlists", getMoreChannelPlaylists);
router.get("/channel/search", searchChannelVideos);
router.get("/playlist", getPlaylistDetails);

export default router;
