import { Router } from 'express';
import * as controller from '../controllers/users.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateUserBody } from '../middleware/validateUser.js';

const router = Router();

router.use(requireAdmin);

router.get('/', controller.listUsers);
router.post('/', validateUserBody, controller.createUser);
router.delete('/:id', controller.deleteUser);

export default router;
