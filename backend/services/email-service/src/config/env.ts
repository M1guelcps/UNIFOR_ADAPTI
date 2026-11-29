import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3006),
  RESEND_API_KEY: z.string().startsWith("re_"),
  // Ex.: "Adapti <onboarding@resend.dev>" (sandbox) ou um endereço de domínio verificado.
  EMAIL_FROM: z.string().trim().min(3),
  // 16+ caracteres: uma chave curta de serviço-a-serviço é adivinhável.
  INTERNAL_API_KEY: z.string().min(16),
});

export interface AppConfig {
  port: number;
  resendApiKey: string;
  emailFrom: string;
  internalApiKey: string;
}

/**
 * Lê e valida as variáveis de ambiente na inicialização, para o serviço falhar de imediato
 * (e não no primeiro e-mail de recuperação) quando faltar algo.
 *
 * CUIDADO: a mensagem de erro cita apenas os NOMES das variáveis inválidas, nunca os valores,
 * porque o log do processo não pode vazar a RESEND_API_KEY nem a chave interna.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);

  if (!parsed.success) {
    const invalid = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração inválida no .env: ${invalid.join(", ")}. Veja o .env.example.`);
  }

  const values = parsed.data;
  return {
    port: values.PORT,
    resendApiKey: values.RESEND_API_KEY,
    emailFrom: values.EMAIL_FROM,
    internalApiKey: values.INTERNAL_API_KEY,
  };
}
