import { Router } from 'express';
import {
  trackClick, getSummary, listProducts, createLink, listMyLinks, getLink,
  addSocialPost, updateSocialPostViews, listPayouts, requestPayout,
  listMyProducts, createProduct, updateMyProductStatus,
  requireAffiliateAdmin, adminOverview, adminSetProductStatus, adminReviewPost, adminProcessPayout,
} from '../controllers/affiliate.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Public: tracking-link redirect support
router.post('/click/:code', trackClick);

router.use(requireAuth);
router.get('/summary', getSummary);
router.get('/products', listProducts);
router.get('/products/mine', listMyProducts);
router.post('/products', createProduct);
router.patch('/products/:id/status', updateMyProductStatus);
router.get('/links', listMyLinks);
router.post('/links', createLink);
router.get('/links/:id', getLink);
router.post('/links/:id/posts', addSocialPost);
router.patch('/posts/:postId', updateSocialPostViews);
router.get('/payouts', listPayouts);
router.post('/payouts', requestPayout);

// Admin
router.get('/admin/overview', requireAffiliateAdmin, adminOverview);
router.patch('/admin/products/:id', requireAffiliateAdmin, adminSetProductStatus);
router.patch('/admin/posts/:id', requireAffiliateAdmin, adminReviewPost);
router.patch('/admin/payouts/:id', requireAffiliateAdmin, adminProcessPayout);

export default router;
