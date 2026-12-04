import { Router } from 'express';
import * as controller from '../controllers/fares.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateEventQuery } from '../middleware/validateEvent.js';
import { validateFareBody } from '../middleware/validateFare.js';

const router = Router();

router.get('/', validateEventQuery, controller.getFareConfig);
router.put('/', requireAdmin, validateEventQuery, validateFareBody, controller.updateFareConfig);

export default router;
