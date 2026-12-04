import { Router } from 'express';
import * as controller from '../controllers/areas.js';
import { validateAreaBody } from '../middleware/validateArea.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', controller.listAreas);
router.post('/', requireAdmin, validateAreaBody, controller.createArea);
router.delete('/:id', requireAdmin, controller.deleteArea);

export default router;
