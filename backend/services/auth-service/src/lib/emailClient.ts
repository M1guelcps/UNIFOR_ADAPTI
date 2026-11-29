
interface PasswordResetEmail {
  to: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
  idempotencyKey: string;
}

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Variável de ambiente ${name} não definida.`);
  }

  return value;
}

export async function sendPasswordResetEmail(
  payload: PasswordResetEmail,
): Promise<void> {
  const baseUrl = requireEnv("EMAIL_SERVICE_URL").replace(/\/+$/, "");
  const apiKey = requireEnv("EMAIL_SERVICE_API_KEY");

  const response = await fetch(`${baseUrl}/emails/password-reset`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-key": apiKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`email-service respondeu ${response.status}.`);
  }
}
