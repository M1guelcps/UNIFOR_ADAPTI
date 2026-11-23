import express from "express";
import type { NextFunction, Request, Response } from "express";
import { EmailController } from "./controllers/emailController.js";
import { createInternalAuth } from "./middlewares/internalAuth.js";
import { createEmailRoutes } from "./routes/emailRoutes.js";
import type { EmailService } from "./services/emailService.js";

export interface AppDependencies {
  emailService: EmailService;
  internalApiKey: string;
}

// Um pedido de e-mail tem poucos campos curtos; acima disso é abuso.
const BODY_LIMIT = "10kb";

/**
 * Monta o app Express sem abrir porta, para os testes subirem em porta efêmera.
 * Sem CORS de propósito: este serviço é INTERNO (chamado pelo auth-service) e não passa pelo gateway.
 */
export function createApp({ emailService, internalApiKey }: AppDependencies) {
  const app = express();

  app.use(express.json({ limit: BODY_LIMIT }));

  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({ service: "email-service", status: "online" });
  });

  const controller = new EmailController(emailService);
  app.use("/emails", createEmailRoutes(controller, createInternalAuth(internalApiKey)));

  app.use(handleBodyParserError);

  return app;
}

// JSON malformado ou grande demais vira resposta JSON clara (e não a página HTML padrão do Express).
function handleBodyParserError(err: unknown, _req: Request, res: Response, next: NextFunction) {
  const type = (err as { type?: string } | null)?.type;

  if (type === "entity.parse.failed") {
    return res.status(400).json({ error: "Corpo da requisição não é um JSON válido." });
  }
  if (type === "entity.too.large") {
    return res.status(413).json({ error: "Corpo da requisição grande demais." });
  }

  return next(err);
}
