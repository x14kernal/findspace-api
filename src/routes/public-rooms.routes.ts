import { Router } from 'express';
import { validateRequest } from '../middleware/validate-request';
import { listPublicRoomsQuerySchema } from '../schemas/public-room.schema';
import { publicRoomsController } from '../modules/public-rooms/public-rooms.controller';
import { roomIdParamSchema } from '../schemas/room.schema';

const router = Router();

router.get('/', validateRequest(listPublicRoomsQuerySchema, 'query'), publicRoomsController.getAll);
router.get('/:roomId', validateRequest(roomIdParamSchema, 'params'), publicRoomsController.getOne);

export default router;
