# Plano de Integração — Email Service (Resend) para Recuperação de Senha

> **Status:** `email-service` implementado e testado (seção 7; diferenças em 7.12). Pendentes, com os donos de cada módulo: `auth-service` (seção 8), `frontend-react` (seção 9), `compose.yml` (seção 11) e README.
> **Escopo:** novo microsserviço `email-service` + fluxo de recuperação de senha no `auth-service` + telas do `frontend-react`.
> **Ambiente:** desenvolvimento, usando o remetente de testes do Resend (`onboarding@resend.dev`).

---

## Sumário

1. [Objetivo](#1-objetivo)
2. [Contexto atual do repositório](#2-contexto-atual-do-repositório)
3. [Decisões de arquitetura](#3-decisões-de-arquitetura)
4. [Arquitetura e fluxos](#4-arquitetura-e-fluxos)
5. [Contratos HTTP](#5-contratos-http)
6. [Modelo de dados](#6-modelo-de-dados)
7. [Email Service — estrutura e código de referência](#7-email-service--estrutura-e-código-de-referência)
8. [Auth Service — mudanças](#8-auth-service--mudanças)
9. [Frontend — mudanças](#9-frontend--mudanças)
10. [Variáveis de ambiente](#10-variáveis-de-ambiente)
11. [Deploy (compose.yml)](#11-deploy-composeyml)
12. [Boas práticas do Resend aplicadas](#12-boas-práticas-do-resend-aplicadas)
13. [Segurança](#13-segurança)
14. [Testes](#14-testes)
15. [Plano de commits](#15-plano-de-commits)
16. [Riscos e limitações conhecidas](#16-riscos-e-limitações-conhecidas)
17. [Referências](#17-referências)

---

## 1. Objetivo

Permitir que o usuário que esqueceu a senha receba um **link de uso único** por e-mail e defina uma nova senha, sem intervenção do administrador.

Hoje as telas `/esqueci-senha` e `/redefinir-senha` existem no frontend, mas apenas exibem a mensagem "ainda não disponível" (`frontend-react/src/pages/auth/Senha.jsx`, linhas 6–9).

---

## 2. Contexto atual do repositório

| Item | Situação | Onde |
|---|---|---|
| Senha (hash bcrypt) | Fica **somente** no `auth-service`, banco `adapti_auth` | `auth-service/prisma/schema.prisma` |
| Login | Valida o hash no `auth-service` | `auth-service/src/services/authService.ts` |
| Gateway | Proxy por prefixo; bloqueia `/auth/internal` e `/users/internal` | `gateway/src/server.ts` |
| Serviço interno de referência | `ai-tutor-service`: Ports & Adapters, Zod no `.env`, `x-internal-api-key`, testes com `node:test` | `backend/services/ai-tutor-service` |
| Rede do compose | `backend` com `internal: true` (**sem saída para a internet**) | `compose.yml` |

**Conclusão:** o token de recuperação pertence ao `auth-service` (dono da senha). O novo serviço apenas **monta e envia** o e-mail.

---

## 3. Decisões de arquitetura

### ADR-01 — Criar um `email-service` interno e sem banco

- **Decisão:** novo microsserviço `backend/services/email-service` (porta **3006**), chamado apenas por outros serviços, fora do Gateway.
- **Motivo:** separa *transporte de e-mail* de *regra de autenticação*. Novos e-mails (boas-vindas, avisos) viram apenas novos templates.
- **Alternativa descartada:** colocar o SDK do Resend dentro do `auth-service`. Mais rápido, mas mistura responsabilidades e acopla o serviço de autenticação a um fornecedor externo.

### ADR-02 — O token vive no `auth-service`, guardado como hash

- **Decisão:** gerar 32 bytes aleatórios, enviar o valor puro só no link e gravar **apenas o SHA-256** no banco.
- **Motivo:** se o banco vazar, os links continuam inúteis (mesma lógica de não guardar senha em texto plano).

### ADR-03 — Seguir o padrão do `ai-tutor-service`

- **Decisão:** mesma organização (`config`, `ports`, `adapters`, `domain`, `schemas`, `controllers`, `routes`, `app.ts`, `server.ts`), ESM e `tsx --test`.
- **Motivo:** é o serviço mais recente e testável do projeto; o professor reconhece a mesma estrutura nos dois.

### ADR-04 — Resposta neutra no "esqueci a senha"

- **Decisão:** `POST /auth/password/forgot` responde **sempre 202 com a mesma mensagem**, exista ou não o e-mail, e o envio acontece em segundo plano.
- **Motivo:** impede descobrir quais e-mails têm conta (enumeração de usuários), inclusive pelo tempo de resposta.

---

## 4. Arquitetura e fluxos

### 4.1 Visão geral

```mermaid
flowchart LR
    FE[Frontend React] --> GW[Gateway :3000]
    GW --> AUTH[auth-service :3001]
    AUTH --> DB[(adapti_auth)]
    AUTH -- "x-internal-api-key" --> EMAIL[email-service :3006]
    EMAIL -- "HTTPS + RESEND_API_KEY" --> RESEND[Resend API]
    RESEND --> INBOX[Caixa do usuário]
```

> O `email-service` **não** é exposto pelo Gateway, assim como o `ai-tutor-service`.

### 4.2 Solicitar recuperação

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant AU as auth-service
    participant DB as adapti_auth
    participant EM as email-service
    participant RS as Resend

    U->>FE: informa e-mail
    FE->>AU: POST /auth/password/forgot
    AU-->>FE: 202 (mensagem neutra)
    Note over AU: segue em segundo plano
    AU->>DB: busca usuário pelo e-mail
    alt usuário existe e sem pedido no último minuto
        AU->>DB: apaga tokens antigos + grava hash do novo token
        AU->>EM: POST /emails/password-reset
        EM->>RS: emails.send (idempotencyKey)
        RS-->>U: e-mail com o link
    end
```

### 4.3 Redefinir a senha

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant AU as auth-service
    participant DB as adapti_auth

    U->>FE: abre /redefinir-senha?token=...
    FE->>FE: guarda o token e remove da URL
    U->>FE: nova senha
    FE->>AU: POST /auth/password/reset
    AU->>DB: transação: marca token como usado + troca hash da senha
    alt token válido
        AU-->>FE: 204
        FE->>U: redireciona para /login
    else inválido, expirado ou já usado
        AU-->>FE: 400
        FE->>U: oferece pedir novo link
    end
```

---

## 5. Contratos HTTP

### 5.1 Públicos (via Gateway → `auth-service`)

| Método | Rota | Corpo | Respostas |
|---|---|---|---|
| `POST` | `/auth/password/forgot` | `{ "email": "aluno@exemplo.com" }` | `202` sempre que o e-mail tiver formato válido · `400` formato inválido |
| `POST` | `/auth/password/reset` | `{ "token": "...", "newPassword": "..." }` | `204` senha trocada · `400` dados inválidos ou link inválido/expirado |

Mensagem do `202`:

```json
{ "message": "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha." }
```

### 5.2 Interno (`auth-service` → `email-service`)

`POST /emails/password-reset` — header obrigatório `x-internal-api-key`.

```json
{
  "to": "aluno@exemplo.com",
  "name": "Maria",
  "resetUrl": "https://frontend.exemplo.com/redefinir-senha?token=...",
  "expiresInMinutes": 30,
  "idempotencyKey": "password-reset/3f1c2a9e-..."
}
```

| Status | Significado | Quem resolve |
|---|---|---|
| `202` | `{ "id": "<id do e-mail no Resend>" }` | — |
| `400` | Corpo fora do contrato ou JSON malformado; `{ "error", "fields": [...] }` lista só os **nomes** dos campos inválidos | Quem chamou |
| `401` | Chave interna ausente ou errada | Configuração |
| `413` | Corpo acima de 10 kb | Quem chamou |
| `429` | Limite ou cota do Resend (com `Retry-After` quando houver) | Tentar mais tarde |
| `502` | Resend recusou o e-mail (ex.: remetente não permitido no modo de teste) | Configuração |
| `503` | Resend fora do ar, rede, chave inválida ou pedido com a mesma `idempotencyKey` ainda em andamento | Tentar mais tarde / configuração |

---

## 6. Modelo de dados

Acréscimo em `backend/services/auth-service/prisma/schema.prisma`:

```prisma
model User {
  id        String   @id @default(uuid())
  name      String
  email     String   @unique
  password  String
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  passwordResetTokens PasswordResetToken[]

  @@map("users")
}

model PasswordResetToken {
  id        String    @id @default(uuid())
  userId    String    @map("user_id")
  tokenHash String    @unique @map("token_hash") @db.Char(64)
  expiresAt DateTime  @map("expires_at")
  usedAt    DateTime? @map("used_at")
  createdAt DateTime  @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("password_reset_tokens")
}
```

- `tokenHash` tem 64 caracteres porque é o SHA-256 em hexadecimal.
- `onDelete: Cascade`: quando o admin exclui um usuário (`DELETE /auth/internal/users/:id`), os tokens dele somem junto.
- Migration: `npx prisma migrate dev --name add_password_reset_tokens` (dentro de `auth-service`).

---

## 7. Email Service — estrutura e código de referência

### 7.1 Estrutura de pastas

```
backend/services/email-service/
├── .env.example
├── .dockerignore
├── Dockerfile
├── package.json
├── tsconfig.json
├── tsconfig.build.json
└── src/
    ├── app.ts                         # monta o Express (sem abrir porta)
    ├── server.ts                      # composition root
    ├── config/env.ts                  # valida o .env com Zod
    ├── ports/emailSender.ts           # interface (o domínio depende dela)
    ├── adapters/resendEmailSender.ts  # único arquivo que conhece o SDK do Resend
    ├── domain/emailErrors.ts          # erros pela necessidade de quem chama
    ├── templates/passwordReset.ts     # assunto + HTML + texto puro
    ├── schemas/passwordResetRequest.ts
    ├── services/emailService.ts
    ├── controllers/emailController.ts
    ├── routes/emailRoutes.ts
    ├── middlewares/internalAuth.ts    # mesma lógica do ai-tutor-service
    └── testing/fakes.ts               # FakeEmailSender para os testes
```

Dependências: `express`, `resend`, `zod`, `dotenv` (dev: `typescript`, `tsx`, `@types/express`, `@types/node`).
A única dependência **nova** no projeto é `resend` (SDK oficial).

### 7.2 `src/config/env.ts`

```ts
import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3006),
  RESEND_API_KEY: z.string().startsWith("re_"),
  EMAIL_FROM: z.string().min(3),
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
 * Valida o .env na subida para o serviço falhar logo, e não no primeiro envio.
 * CUIDADO: a mensagem cita só os NOMES das variáveis, nunca os valores (não vazar a chave no log).
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);

  if (!parsed.success) {
    const invalid = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração inválida no .env: ${invalid.join(", ")}. Veja o .env.example.`);
  }

  return {
    port: parsed.data.PORT,
    resendApiKey: parsed.data.RESEND_API_KEY,
    emailFrom: parsed.data.EMAIL_FROM,
    internalApiKey: parsed.data.INTERNAL_API_KEY,
  };
}
```

### 7.3 `src/ports/emailSender.ts`

```ts
export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendOptions {
  /** Mesmo valor em uma nova tentativa = o Resend não envia de novo (válido por 24 h). */
  idempotencyKey: string;
}

/**
 * Porta de envio de e-mail. O serviço depende desta interface, não do SDK do Resend (DIP):
 * trocar de fornecedor ou testar sem rede é só passar outra implementação.
 */
export interface EmailSender {
  /** @throws EmailRateLimitedError | EmailRejectedError | EmailUnavailableError */
  send(message: EmailMessage, options: SendOptions): Promise<{ id: string }>;
}
```

### 7.4 `src/domain/emailErrors.ts`

```ts
/** Limite de requisições ou cota do Resend atingido. Quem chama deve tentar mais tarde. */
export class EmailRateLimitedError extends Error {
  constructor(readonly retryAfterSeconds?: number) {
    super("Limite de envio de e-mails atingido.");
    this.name = "EmailRateLimitedError";
  }
}

/** O Resend recusou o e-mail (dados ou remetente inválidos). Erro de configuração, não do usuário. */
export class EmailRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailRejectedError";
  }
}

/** Resend fora do ar, rede ou chave de API inválida. */
export class EmailUnavailableError extends Error {
  constructor(message = "Serviço de e-mail indisponível.") {
    super(message);
    this.name = "EmailUnavailableError";
  }
}
```

### 7.5 `src/adapters/resendEmailSender.ts`

```ts
import type { ErrorResponse, Resend } from "resend";
import { EmailRateLimitedError, EmailRejectedError, EmailUnavailableError } from "../domain/emailErrors.js";
import type { EmailMessage, EmailSender, SendOptions } from "../ports/emailSender.js";

/** Só a parte do SDK que usamos: facilita o teste com um objeto falso. */
export type ResendEmailsClient = Pick<Resend["emails"], "send">;

const RATE_LIMIT_ERRORS: ReadonlySet<string> = new Set([
  "rate_limit_exceeded",
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
]);

export class ResendEmailSender implements EmailSender {
  constructor(
    private readonly client: ResendEmailsClient,
    private readonly from: string
  ) {}

  async send(message: EmailMessage, { idempotencyKey }: SendOptions): Promise<{ id: string }> {
    const result = await this.callResend(message, idempotencyKey);

    if (result.error !== null) {
      throw toEmailError(result.error, result.headers);
    }

    return { id: result.data.id };
  }

  // O SDK não lança erro da API (devolve { data, error }); try/catch só cobre falha de rede.
  private async callResend(message: EmailMessage, idempotencyKey: string) {
    try {
      return await this.client.send({ from: this.from, ...message }, { idempotencyKey });
    } catch (error) {
      throw new EmailUnavailableError(`Falha de rede ao chamar o Resend: ${String(error)}`);
    }
  }
}

function toEmailError(error: ErrorResponse, headers: Record<string, string> | null): Error {
  if (RATE_LIMIT_ERRORS.has(error.name)) {
    return new EmailRateLimitedError(parseRetryAfter(headers));
  }

  // statusCode null = erro gerado localmente pelo SDK; 401 = chave inválida (erro de configuração).
  if (error.statusCode === null || error.statusCode === 401 || error.statusCode >= 500) {
    return new EmailUnavailableError(`Resend: ${error.name}`);
  }

  // Ex.: 403 validation_error no modo de teste (destinatário diferente do dono da conta).
  return new EmailRejectedError(`Resend recusou o e-mail: ${error.name} - ${error.message}`);
}

function parseRetryAfter(headers: Record<string, string> | null): number | undefined {
  const seconds = Number(headers?.["retry-after"]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}
```

### 7.6 `src/templates/passwordReset.ts`

```ts
export interface PasswordResetData {
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Monta o e-mail em HTML e em texto puro (o Resend recomenda enviar os dois). */
export function renderPasswordResetEmail({ name, resetUrl, expiresInMinutes }: PasswordResetData): RenderedEmail {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);

  return {
    subject: "Adapti - Redefinição de senha",
    html: `
      <p>Olá, ${safeName}!</p>
      <p>Recebemos um pedido para redefinir a senha da sua conta no Adapti.</p>
      <p><a href="${safeUrl}">Clique aqui para criar uma nova senha</a></p>
      <p>O link vale por ${expiresInMinutes} minutos e só pode ser usado uma vez.</p>
      <p>Se você não fez esse pedido, ignore este e-mail. Sua senha continua a mesma.</p>
    `,
    text: [
      `Olá, ${name}!`,
      "",
      "Recebemos um pedido para redefinir a senha da sua conta no Adapti.",
      `Acesse o link para criar uma nova senha: ${resetUrl}`,
      "",
      `O link vale por ${expiresInMinutes} minutos e só pode ser usado uma vez.`,
      "Se você não fez esse pedido, ignore este e-mail. Sua senha continua a mesma.",
    ].join("\n"),
  };
}

// CUIDADO: o nome vem do cadastro do usuário; sem escapar, alguém poderia injetar HTML no e-mail.
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
```

### 7.7 `src/schemas/passwordResetRequest.ts`

```ts
import { z } from "zod";

export const PasswordResetRequestSchema = z.object({
  to: z.email(),
  name: z.string().trim().min(1).max(120),
  resetUrl: z.url({ protocol: /^https?$/ }),
  expiresInMinutes: z.number().int().positive().max(1440),
  idempotencyKey: z.string().min(1).max(256),
});

export type PasswordResetRequest = z.infer<typeof PasswordResetRequestSchema>;
```

### 7.8 `src/services/emailService.ts`

```ts
import type { EmailSender } from "../ports/emailSender.js";
import type { PasswordResetRequest } from "../schemas/passwordResetRequest.js";
import { renderPasswordResetEmail } from "../templates/passwordReset.js";

export class EmailService {
  constructor(private readonly sender: EmailSender) {}

  sendPasswordReset(request: PasswordResetRequest): Promise<{ id: string }> {
    const email = renderPasswordResetEmail(request);

    return this.sender.send({ to: request.to, ...email }, { idempotencyKey: request.idempotencyKey });
  }
}
```

### 7.9 `src/controllers/emailController.ts`

```ts
import type { Request, Response } from "express";
import { EmailRateLimitedError, EmailRejectedError } from "../domain/emailErrors.js";
import { PasswordResetRequestSchema } from "../schemas/passwordResetRequest.js";
import type { EmailService } from "../services/emailService.js";

export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  sendPasswordReset = async (req: Request, res: Response) => {
    const parsed = PasswordResetRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: "Dados inválidos para o e-mail de recuperação." });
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

  console.error("[EMAIL] Falha no envio:", error);
  return res.status(503).json({ error: "Serviço de e-mail indisponível." });
}
```

### 7.10 `src/routes/emailRoutes.ts`

```ts
import { Router } from "express";
import type { RequestHandler } from "express";
import type { EmailController } from "../controllers/emailController.js";

export function createEmailRoutes(controller: EmailController, internalAuth: RequestHandler) {
  const router = Router();

  // Todas as rotas deste serviço são internas.
  router.use(internalAuth);
  router.post("/password-reset", controller.sendPasswordReset);

  return router;
}
```

### 7.11 `src/app.ts` e `src/server.ts`

```ts
// app.ts — monta o app sem abrir porta (os testes sobem em porta efêmera).
import express from "express";
import { EmailController } from "./controllers/emailController.js";
import { createInternalAuth } from "./middlewares/internalAuth.js";
import { createEmailRoutes } from "./routes/emailRoutes.js";
import type { EmailService } from "./services/emailService.js";

export interface AppDependencies {
  emailService: EmailService;
  internalApiKey: string;
}

export function createApp({ emailService, internalApiKey }: AppDependencies) {
  const app = express();

  app.use(express.json({ limit: "10kb" }));

  app.get("/health", (_req, res) => {
    res.status(200).json({ service: "email-service", status: "online" });
  });

  const controller = new EmailController(emailService);
  app.use("/emails", createEmailRoutes(controller, createInternalAuth(internalApiKey)));

  return app;
}
```

```ts
// server.ts — composition root: único lugar que conhece as implementações concretas.
import "dotenv/config";
import { Resend } from "resend";
import { ResendEmailSender } from "./adapters/resendEmailSender.js";
import { createApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { EmailService } from "./services/emailService.js";

const config = loadConfig();

const resend = new Resend(config.resendApiKey);
const emailSender = new ResendEmailSender(resend.emails, config.emailFrom);
const emailService = new EmailService(emailSender);

const app = createApp({ emailService, internalApiKey: config.internalApiKey });

app.listen(config.port, () => {
  console.log(`📧 Email Service rodando na porta ${config.port}`);
});
```

O `middlewares/internalAuth.ts` é uma cópia do `ai-tutor-service` (comparação em tempo constante com `timingSafeEqual`). A duplicação foi aceita porque o projeto não tem uma biblioteca compartilhada entre serviços.

### 7.12 Diferenças da implementação em relação ao código acima

O código está em `backend/services/email-service`; o texto acima continua como referência do desenho.

| Mudança | Motivo |
|---|---|
| `409 concurrent_idempotent_requests` vira `EmailUnavailableError` (`503`), não `EmailRejectedError` (`502`) | É passageiro (a mesma chave ainda está em andamento); repetir depois resolve. Não é erro de configuração. |
| A mensagem dos erros do adapter guarda só `name` e `statusCode` (ex.: `Resend: validation_error (status 403)`), sem o texto do Resend | O texto do Resend pode citar endereços de e-mail, e essa mensagem vai para o log. O motivo completo fica no painel do Resend (Logs). |
| O `400` devolve `fields` com os nomes dos campos inválidos | Ajuda quem chama a corrigir o pedido sem ecoar valores (e-mail, link com token). |
| `app.ts` trata erro do body parser (JSON malformado → `400` JSON; > 10 kb → `413`) | Mesmo tratamento do `ai-tutor-service`; sem ele o Express responde com uma página HTML. |

**Comportamento observado na API real:** com uma chave inválida, o Resend respondeu `validation_error` com status **401** (e não `invalid_api_key`). Por isso o mapeamento usa o **status** 401 → `503`, e não o nome do erro.

**Como rodar:**

```bash
cd backend/services/email-service
npm install
cp .env.example .env   # preencher RESEND_API_KEY, EMAIL_FROM e INTERNAL_API_KEY
npm test               # 35 testes, sem rede e sem chave
npm run dev            # porta 3006
```

O `Dockerfile` ainda **não foi testado**: não havia Docker nem Podman na máquina de desenvolvimento.

---

## 8. Auth Service — mudanças

O `auth-service` mantém o seu estilo atual (classes com métodos estáticos e Prisma direto), para a mudança ficar pequena e coerente com o resto do serviço.

### 8.1 Novos arquivos

```
auth-service/src/
├── lib/resetToken.ts                 # gerar token e calcular hash
├── lib/emailClient.ts                # chamada HTTP ao email-service
└── services/passwordResetService.ts  # regras do fluxo
```

### 8.2 `src/lib/resetToken.ts`

```ts
import { createHash, randomBytes } from "node:crypto";

/** 32 bytes aleatórios em base64url: seguro para ir na URL sem codificação extra. */
export function generateResetToken(): string {
  return randomBytes(32).toString("base64url");
}

/** O banco guarda só o hash; o token puro existe apenas no link enviado por e-mail. */
export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
```

### 8.3 `src/lib/emailClient.ts`

```ts
interface PasswordResetEmail {
  to: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
  idempotencyKey: string;
}

export async function sendPasswordResetEmail(payload: PasswordResetEmail): Promise<void> {
  const response = await fetch(`${requireEnv("EMAIL_SERVICE_URL")}/emails/password-reset`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-api-key": requireEnv("EMAIL_SERVICE_API_KEY"),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`email-service respondeu ${response.status}.`);
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variável de ambiente ${name} não definida.`);
  }
  return value;
}
```

### 8.4 `src/services/passwordResetService.ts`

```ts
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";
import { sendPasswordResetEmail } from "../lib/emailClient.js";
import { generateResetToken, hashResetToken } from "../lib/resetToken.js";

const TOKEN_TTL_MINUTES = Number(process.env.PASSWORD_RESET_TTL_MINUTES || 30);
const REQUEST_COOLDOWN_MS = 60_000;

export class InvalidResetTokenError extends Error {
  constructor() {
    super("Link de redefinição inválido ou expirado.");
    this.name = "InvalidResetTokenError";
  }
}

export class PasswordResetService {
  static async requestReset(email: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return;
    }

    // Evita que alguém dispare dezenas de e-mails para a mesma pessoa (e gaste a cota do Resend).
    if (await PasswordResetService.hasRecentRequest(user.id)) {
      return;
    }

    const token = generateResetToken();
    const resetToken = await PasswordResetService.replaceToken(user.id, hashResetToken(token));

    await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl: `${process.env.APP_URL}/redefinir-senha?token=${token}`,
      expiresInMinutes: TOKEN_TTL_MINUTES,
      idempotencyKey: `password-reset/${resetToken.id}`,
    });
  }

  static async resetPassword(token: string, newPassword: string): Promise<void> {
    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashResetToken(token) },
    });

    if (!resetToken || resetToken.usedAt || resetToken.expiresAt < new Date()) {
      throw new InvalidResetTokenError();
    }

    const password = await bcrypt.hash(newPassword, 10);

    await prisma.$transaction(async (tx) => {
      // "usedAt: null" no filtro garante uso único mesmo com duas requisições simultâneas.
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: resetToken.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      if (count === 0) {
        throw new InvalidResetTokenError();
      }

      await tx.user.update({ where: { id: resetToken.userId }, data: { password } });
    });
  }

  private static async hasRecentRequest(userId: string): Promise<boolean> {
    const recent = await prisma.passwordResetToken.findFirst({
      where: { userId, createdAt: { gt: new Date(Date.now() - REQUEST_COOLDOWN_MS) } },
    });
    return recent !== null;
  }

  // Um pedido novo invalida os links anteriores: só o último e-mail funciona.
  private static async replaceToken(userId: string, tokenHash: string) {
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60_000);

    const [, resetToken] = await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: { userId } }),
      prisma.passwordResetToken.create({ data: { userId, tokenHash, expiresAt } }),
    ]);

    return resetToken;
  }
}
```

### 8.5 Controller e rotas

```ts
// authController.ts (novos métodos)
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72; // o bcrypt ignora o que passa de 72 bytes

static forgotPassword(req: Request, res: Response) {
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";

  if (!EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ error: "Informe um e-mail válido." });
  }

  // Sem await: a resposta é a mesma e chega no mesmo tempo, exista ou não a conta.
  PasswordResetService.requestReset(email).catch((error) => {
    console.error("[AUTH FORGOT PASSWORD ERROR]:", error.message);
  });

  return res.status(202).json({
    message: "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.",
  });
}

static async resetPassword(req: Request, res: Response) {
  const { token, newPassword } = req.body ?? {};

  if (typeof token !== "string" || typeof newPassword !== "string") {
    return res.status(400).json({ error: "Token e nova senha são obrigatórios." });
  }

  if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
    return res.status(400).json({ error: "A nova senha precisa ter entre 8 e 72 caracteres." });
  }

  try {
    await PasswordResetService.resetPassword(token, newPassword);
    return res.status(204).send();
  } catch (error) {
    if (error instanceof InvalidResetTokenError) {
      return res.status(400).json({ error: error.message });
    }
    console.error("[AUTH RESET PASSWORD ERROR]:", error);
    return res.status(500).json({ error: "Erro interno no Auth Service." });
  }
}
```

```ts
// authRoutes.ts (novas rotas públicas)
router.post("/password/forgot", AuthController.forgotPassword);
router.post("/password/reset", AuthController.resetPassword);
```

> O Gateway **não muda**: `/auth/password/*` já passa pelo proxy de `/auth`.

---

## 9. Frontend — mudanças

Arquivo: `frontend-react/src/pages/auth/Senha.jsx`.

1. Remover a constante `SEM_SUPORTE`.
2. **`EsqueciSenha`:** chamar `api("/auth/password/forgot", { method: "POST", body: { email }, auth: false })` e exibir a mensagem neutra do `202`. Tratar os estados de *enviando*, *erro* e *sucesso*.
3. **`RedefinirSenha`:**
   - ler o token com `useSearchParams()`, guardá-lo no estado e removê-lo da URL com `navigate("/redefinir-senha", { replace: true })` (o token não fica no histórico do navegador);
   - sem token → mensagem "Link inválido" com atalho para `/esqueci-senha`;
   - enviar `api("/auth/password/reset", { method: "POST", body: { token, newPassword: senha }, auth: false })`;
   - `204` → aviso de sucesso e redirecionamento para `/login`;
   - `400` → mensagem do backend com atalho para pedir um novo link.
4. A validação local (mínimo de 8 caracteres e confirmação igual) já existe e continua.

---

## 10. Variáveis de ambiente

> Os `.env` **não são versionados** (ver `.gitignore`). Os valores reais ficam só na máquina de cada pessoa.

### `email-service/.env.example`

```
PORT=3006
# Chave do Resend com permissão "Sending access" (nunca Full access).
RESEND_API_KEY=
# Desenvolvimento: "Adapti <onboarding@resend.dev>". Produção: endereço de um domínio verificado.
EMAIL_FROM=
# Mínimo de 16 caracteres. Igual a EMAIL_SERVICE_API_KEY do auth-service.
INTERNAL_API_KEY=
```

### `auth-service/.env.example` (acréscimos)

```
EMAIL_SERVICE_URL=http://localhost:3006
# Igual a INTERNAL_API_KEY do email-service (valor diferente da chave do ai-tutor-service).
EMAIL_SERVICE_API_KEY=
# Endereço do frontend, usado para montar o link do e-mail.
APP_URL=http://localhost:5173
PASSWORD_RESET_TTL_MINUTES=30
```

Gerar a chave interna:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 11. Deploy (`compose.yml`)

**Ponto crítico:** a rede `backend` está com `internal: true`, o que **bloqueia a saída para a internet**. Sem uma rede extra, o `email-service` não alcança `api.resend.com`.

```yaml
  # ==========================================
  # EMAIL SERVICE
  # ==========================================
  email-service:
    image: localhost/adapti-email-service:latest
    restart: unless-stopped

    environment:
      PORT: "3006"
      RESEND_API_KEY: ${RESEND_API_KEY}
      EMAIL_FROM: ${EMAIL_FROM}
      INTERNAL_API_KEY: ${EMAIL_SERVICE_API_KEY}

    networks:
      - backend
      - egress   # única saída para a internet (Resend)
```

No `auth-service`, acrescentar em `environment`:

```yaml
      EMAIL_SERVICE_URL: "http://email-service:3006"
      EMAIL_SERVICE_API_KEY: ${EMAIL_SERVICE_API_KEY}
      APP_URL: ${APP_URL}
```

Na seção de redes:

```yaml
networks:
  backend:
    driver: bridge
    internal: true
  egress:
    driver: bridge
```

O `email-service` **não** publica porta (`ports:`): ele só é acessado de dentro da rede `backend`.

---

## 12. Boas práticas do Resend aplicadas

| Prática (documentação oficial) | Como foi aplicada |
|---|---|
| Guardar a chave em `RESEND_API_KEY`, nunca no código, no Git ou no navegador | `.env` fora do Git; só o `email-service` conhece a chave |
| Chave com o menor privilégio | Chave `sending_access` exclusiva deste serviço |
| Rotacionar a chave pelo menos a cada 90 dias; apagar chaves sem uso; em vazamento, apagar na hora | Registrado em [Riscos](#16-riscos-e-limitações-conhecidas) |
| O SDK não lança erro da API; ele devolve `{ data, error }`. `try/catch` só para falha de rede | `ResendEmailSender.send` + `callResend` |
| Chave de idempotência (1 a 256 caracteres, válida por 24 h), no formato `<evento>/<id>` | `password-reset/<id do token>` |
| Mesma chave com outro corpo → `409 invalid_idempotent_request` | Cada token tem um id novo, então a chave nunca se repete com outro corpo |
| Limite padrão de 10 requisições/s por time; `429` com `retry-after` | `EmailRateLimitedError` repassa o `Retry-After`; o cooldown de 60 s no auth reduz o volume |
| `429` também para cota diária (reinicia à meia-noite UTC) ou mensal | Mesmo tratamento do limite de requisições |
| `403 validation_error` no modo de teste: só envia para o e-mail da própria conta | Mapeado para `EmailRejectedError` (`502`), com log explícito |
| Enviar versão em texto puro junto do HTML | Template devolve `html` **e** `text` |
| Rastreamento de cliques e aberturas prejudica e-mails transacionais | Rastreamento desligado (o link com token não passa por redirecionador) |
| `onboarding@resend.dev` só para testes; produção exige domínio verificado | Desenvolvimento usa o sandbox; a troca é só no `EMAIL_FROM` |
| Endereços de teste (`delivered@`, `bounced@`, `complained@resend.dev`) | Usados nos testes manuais (ver seção 14) |

---

## 13. Segurança

- **Token:** 256 bits aleatórios, uso único, expira em 30 minutos, só o hash fica no banco.
- **Enumeração de usuários:** resposta `202` idêntica e envio em segundo plano.
- **Abuso:** cooldown de 60 s por usuário antes de gerar outro token.
- **Concorrência:** `updateMany ... where usedAt: null` dentro da transação impede usar o mesmo link duas vezes.
- **Injeção de HTML:** o nome do usuário é escapado no template.
- **Logs:** nunca registram token, link, chave ou destinatário.
- **Serviço interno:** `x-internal-api-key` com comparação em tempo constante; fora do Gateway e sem porta publicada.
- **Senha:** de 8 a 72 caracteres (limite do bcrypt).

---

## 14. Testes

### 14.1 Automatizados (`npm test` no `email-service`, sem rede nem chave)

| Arquivo | O que prova |
|---|---|
| `config/env.test.ts` | Falha sem `RESEND_API_KEY`/`INTERNAL_API_KEY` e não vaza valores na mensagem |
| `templates/passwordReset.test.ts` | Escapa `<script>` no nome; gera `html` e `text` com o link |
| `schemas/passwordResetRequest.test.ts` | Recusa e-mail inválido, URL não HTTP(S) e `idempotencyKey` vazia |
| `adapters/resendEmailSender.test.ts` | Mapeia `rate_limit_exceeded` → 429 (com `Retry-After`), `401`/`5xx`/`null` → indisponível, `403` → recusado; repassa `idempotencyKey` |
| `app.test.ts` | `401` sem chave interna; `400` com corpo inválido; `202` no caminho feliz (com `FakeEmailSender`) |

No `auth-service`: testes de `resetToken.ts` (o token gerado é diferente a cada chamada; o hash é determinístico e tem 64 caracteres) e um script `"test": "tsx --test \"src/**/*.test.ts\""`.

### 14.2 Manuais (modo sandbox)

1. Cadastrar um usuário de teste com **o mesmo e-mail da conta do Resend** (no sandbox, é o único destinatário que recebe de verdade).
2. `POST /auth/password/forgot` → conferir o e-mail recebido e o log no painel do Resend.
3. Abrir o link, trocar a senha, fazer login com a nova senha.
4. Reusar o mesmo link → deve responder `400`.
5. Pedir duas vezes em menos de 60 s → só um e-mail chega.
6. Testes de envio sem caixa real: `delivered@resend.dev` (entregue), `bounced@resend.dev` (rejeitado), `complained@resend.dev` (marcado como spam). Esses envios também contam na cota.

---

## 15. Plano de commits

Branch: `feat/email-service` para a etapa 1 (nunca direto na `main`). As etapas 2 a 5 dependem dos donos de cada módulo.

| # | Commit | Conteúdo |
|---|---|---|
| 1 | `feat(email-service): cria serviço interno de envio de e-mail via Resend` | **Feito.** Todo o `backend/services/email-service` + testes |
| 2 | `feat(api/auth): adiciona recuperação de senha por token de uso único` | Schema, migration, `resetToken`, `emailClient`, `passwordResetService`, controller, rotas, testes |
| 3 | `feat(web/auth): conecta telas de esqueci e redefinir senha à API` | `Senha.jsx` |
| 4 | `build(deploy): adiciona email-service ao compose com rede de saída` | `compose.yml` |
| 5 | `docs: documenta fluxo de recuperação de senha e variáveis` | `README.md` (tabela de serviços, variáveis, diagrama) |

Cada commit leva o corpo com **Arquivos / Lógica / Funcionalidades / Motivo / Verificação**, e o staging é explícito (sem `git add .`).

---

## 16. Riscos e limitações conhecidas

1. **Sessões antigas continuam válidas:** um JWT emitido antes da troca de senha vale até expirar (`JWT_EXPIRES_IN: "1d"`), porque cada serviço valida o token localmente e não existe revogação. Aceito neste escopo. A correção completa seria um claim `pwdChangedAt` checado em todos os serviços.
2. **Modo sandbox:** com `onboarding@resend.dev`, só o e-mail dono da conta do Resend recebe. Usuários reais exigem domínio próprio verificado.
3. **Cota do plano gratuito:** 100 e-mails por dia e 3.000 por mês.
4. **Envio em segundo plano:** se o `email-service` falhar, o usuário não recebe aviso (só o log registra). É o preço de não revelar se o e-mail existe.
5. **Chave da API:** rotacionar a cada 90 dias; apagar na hora se vazar.
6. **Problema anterior, fora deste escopo:** o `auth-service` assina o JWT com `"default_secret"` se `JWT_SECRET` faltar (`authService.ts`). Com a recuperação de senha, vale corrigir em um `fix` separado.
7. **Coluna antiga:** `user-service` tem uma coluna `password` que parece não ser usada; o reset **não** a altera.

---

## 17. Referências

- [Resend — Send emails with Node.js](https://resend.com/docs/send-with-nodejs)
- [Resend — Errors](https://resend.com/docs/api-reference/errors)
- [Resend — Rate limit](https://resend.com/docs/api-reference/rate-limit)
- [Resend — Idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)
- [Resend — Send test emails](https://resend.com/docs/dashboard/emails/send-test-emails)
- [Resend — How to handle API keys](https://resend.com/docs/knowledge-base/how-to-handle-api-keys)
- [Resend — 403 error with resend.dev domain](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)
- [Resend — Deliverability insights](https://resend.com/docs/dashboard/emails/deliverability-insights)
- [Resend — Top 10 email deliverability tips](https://resend.com/blog/top-10-email-deliverability-tips)
- Projeto: `backend/services/ai-tutor-service` (padrão de arquitetura seguido)
