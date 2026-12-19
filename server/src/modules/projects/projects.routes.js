import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './projects.controller.js';
import { createProjectBody, updateProjectBody } from './projects.schemas.js';

export const projectsRouter = Router();

projectsRouter.use(requireAuth);

projectsRouter.get('/', controller.list);
projectsRouter.post('/', validate({ body: createProjectBody }), controller.create);
projectsRouter.get('/:id', controller.get);
projectsRouter.patch('/:id', validate({ body: updateProjectBody }), controller.update);
projectsRouter.delete('/:id', controller.remove);
projectsRouter.post('/:id/rotate-key', controller.rotateKey);
