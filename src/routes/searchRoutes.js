import { Router } from "express";
import { getProviders, searchVideos } from "../controllers/searchController.js";

const router = Router();

router.get("/providers", getProviders);
router.get("/search", searchVideos);

export default router;
