import { Router } from 'express';
import { getStatus, submitReview } from '../controllers/service_reviews.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);
router.get('/status', getStatus);
router.post('/', submitReview);

export default router;
