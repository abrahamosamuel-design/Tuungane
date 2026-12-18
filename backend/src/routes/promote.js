import { Router } from 'express';
import {
  visit, attribute,
  getSummary, listCampaigns, getCampaign, joinCampaign, listMine, getWallet, requestWithdrawal, getLeaderboard,
  getProviderSettings, createCampaign, listProviderCampaigns, getProviderCampaign, getProviderReport,
  updateProviderCampaign, reportReward, confirmCustomer,
  requirePromoteAdmin, adminOverview, adminUpdateSettings, adminDecide, adminCampaign, adminWithdrawal,
} from '../controllers/promote.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';

const router = Router();

// Someone opened a promoter link (signed in or not)
router.post('/visit/:code', optionalAuth, visit);

router.use(requireAuth);
router.post('/attribute', attribute);

// Promoters
router.get('/summary', getSummary);
router.get('/campaigns', listCampaigns);
router.get('/campaigns/:id', getCampaign);
router.post('/campaigns/:id/join', joinCampaign);
router.get('/mine', listMine);
router.get('/wallet', getWallet);
router.post('/withdrawals', requestWithdrawal);
router.get('/leaderboard', getLeaderboard);

// Providers
router.get('/provider/settings', getProviderSettings);
router.get('/provider/campaigns', listProviderCampaigns);
router.post('/provider/campaigns', createCampaign);
router.get('/provider/campaigns/:id', getProviderCampaign);
router.get('/provider/campaigns/:id/report', getProviderReport);
router.patch('/provider/campaigns/:id', updateProviderCampaign);
router.post('/provider/rewards/:id/report', reportReward);
router.post('/provider/rewards/:id/confirm', confirmCustomer);

// Admin
router.get('/admin/overview', requirePromoteAdmin, adminOverview);
router.patch('/admin/settings', requirePromoteAdmin, adminUpdateSettings);
router.post('/admin/rewards/:id', requirePromoteAdmin, adminDecide);
router.post('/admin/campaigns/:id', requirePromoteAdmin, adminCampaign);
router.post('/admin/withdrawals/:id', requirePromoteAdmin, adminWithdrawal);

export default router;
