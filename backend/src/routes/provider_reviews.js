import { Router } from 'express';
import { getMyReviews, replyToReview } from '../controllers/provider_reviews.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);
router.get('/me', getMyReviews);
router.put('/:source/:id/reply', replyToReview);
export default router;
