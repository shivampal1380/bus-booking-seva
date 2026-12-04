import { Router } from 'express';
import * as controller from '../controllers/passengers.js';
import { validatePassengerBody, validateBatchBody } from '../middleware/validatePassenger.js';
import { validateDateRangeQuery } from '../middleware/validateDateRange.js';
import { validateEventQuery } from '../middleware/validateEvent.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', validateEventQuery, controller.listPassengers);
router.get('/all', validateEventQuery, controller.listAllPassengers);
router.get('/stats', validateEventQuery, controller.getRegistrationStats);
router.get('/by-date', validateEventQuery, validateDateRangeQuery, controller.listPassengersByDate);
router.get('/:id', controller.getPassenger);
router.post('/batch', validateBatchBody, controller.createPassengersBatch);
router.post('/', validatePassengerBody, controller.createPassenger);
router.put('/:id', requireAdmin, validatePassengerBody, controller.updatePassenger);
router.delete('/:id', requireAdmin, controller.deletePassenger);

export default router;
