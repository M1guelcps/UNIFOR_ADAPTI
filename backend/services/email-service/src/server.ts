import "dotenv/config";
import { Resend } from "resend";
import { ResendEmailSender } from "./adapters/resendEmailSender.js";
import { createApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { EmailService } from "./services/emailService.js";

// Composition root: único lugar que conhece as implementações concretas e as liga umas às outras.
const config = loadConfig();

const resend = new Resend(config.resendApiKey);
const emailSender = new ResendEmailSender(resend.emails, config.emailFrom);
const emailService = new EmailService(emailSender);

const app = createApp({ emailService, internalApiKey: config.internalApiKey });

app.listen(config.port, () => {
  console.log(`📧 Email Service rodando na porta ${config.port}`);
});
