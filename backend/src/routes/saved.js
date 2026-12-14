import { Router } from 'express';
import { getSaved, getSavedIds, saveService, unsaveService, importSavedServices } from '../controllers/saved.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);
router.get('/', getSaved);
router.get('/ids', getSavedIds);
router.post('/services/import', importSavedServices);
router.put('/services/:id', saveService);
router.delete('/services/:id', unsaveService);
export default router;
