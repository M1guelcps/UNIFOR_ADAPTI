import { Router } from "express";
import type { RequestHandler } from "express";
import type { EmailController } from "../controllers/emailController.js";

export function createEmailRoutes(controller: EmailController, internalAuth: RequestHandler) {
  const router = Router();

  // Todas as rotas deste serviço são internas (chamadas só por outros serviços do Adapti).
  router.use(internalAuth);
  router.post("/password-reset", controller.sendPasswordReset);

  return router;
}
