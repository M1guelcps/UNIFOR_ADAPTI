import type { Request, Response } from "express";
import { EmailRateLimitedError, EmailRejectedError } from "../domain/emailErrors.js";
import { PasswordResetRequestSchema } from "../schemas/passwordResetRequest.js";
import type { EmailService } from "../services/emailService.js";

export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  sendPasswordReset = async (req: Request, res: Response) => {
    const parsed = PasswordResetRequestSchema.safeParse(req.body);

    // Só os nomes dos campos: os valores (e-mail, link com token) não voltam na resposta.
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))];
      return res.status(400).json({ error: "Dados inválidos para o e-mail de recuperação.", fields });
    }

    try {
      const { id } = await this.emailService.sendPasswordReset(parsed.data);
      return res.status(202).json({ id });
    } catch (error) {
      return sendError(res, error);
    }
  };
}

// O log nunca registra o destinatário nem o link: só o tipo de falha.
function sendError(res: Response, error: unknown) {
  if (error instanceof EmailRateLimitedError) {
    if (error.retryAfterSeconds) {
      res.set("Retry-After", String(error.retryAfterSeconds));
    }
    return res.status(429).json({ error: error.message });
  }

  if (error instanceof EmailRejectedError) {
    console.error("[EMAIL] Envio recusado:", error.message);
    return res.status(502).json({ error: "O provedor de e-mail recusou o envio." });
  }

  console.error("[EMAIL] Falha no envio:", error instanceof Error ? error.message : error);
  return res.status(503).json({ error: "Serviço de e-mail indisponível." });
}
