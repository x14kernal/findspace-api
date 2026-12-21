import { Router } from 'express';
import authRouter from './auth.routes.js';
import meRouter from './me.routes.js';
import countriesRouter from './countries.routes.js';
import featuresRouter from './features.routes.js';
import workspacesRouter from './workspaces.routes.js';
import roomsRouter from './rooms.routes.js';
import pubRoomsRouter from './public-rooms.routes.js';
import bookingsRouter from './bookings.routes.js';
import adminRouter from './admin.routes.js';

const router = Router();

router.use('/me', meRouter);
router.use('/auth', authRouter);
router.use('/countries', countriesRouter);
router.use('/features', featuresRouter);
router.use('/rooms', pubRoomsRouter);
router.use(bookingsRouter);

router.use('/owner/workspace', workspacesRouter);
router.use('/owner/rooms', roomsRouter);

router.use('/admin', adminRouter);

export default router;
