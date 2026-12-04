import { Router } from 'express';
import * as controller from '../controllers/areas.js';
import { validateAreaBody } from '../middleware/validateArea.js';
import { validateEventQuery } from '../middleware/validateEvent.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', validateEventQuery, controller.listAreas);
router.post('/', requireAdmin, validateEventQuery, validateAreaBody, controller.createArea);
router.delete('/:id', requireAdmin, validateEventQuery, controller.deleteArea);

export default router;
