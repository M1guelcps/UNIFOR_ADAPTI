import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";
import { sendPasswordResetEmail } from "../lib/emailClient.js";
import {
  generateResetToken,
  hashResetToken,
} from "../lib/resetToken.js";

const REQUEST_COOLDOWN_MS = 60_000;
const DEFAULT_TOKEN_TTL_MINUTES = 30;
const MAX_TOKEN_TTL_MINUTES = 1440;

export class InvalidResetTokenError extends Error {
  constructor() {
    super("Link de redefinição inválido ou expirado.");
    this.name = "InvalidResetTokenError";
  }
}

function getTokenTtlMinutes(): number {
  const configured = process.env.PASSWORD_RESET_TTL_MINUTES;

  if (!configured) {
    return DEFAULT_TOKEN_TTL_MINUTES;
  }

  const minutes = Number(configured);

  if (
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > MAX_TOKEN_TTL_MINUTES
  ) {
    throw new Error("PASSWORD_RESET_TTL_MINUTES inválido.");
  }

  return minutes;
}

function getResetUrl(token: string): string {
  const appUrl = process.env.APP_URL;

  if (!appUrl) {
    throw new Error("APP_URL não foi definida.");
  }

  const url = new URL("/redefinir-senha", appUrl);

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("APP_URL precisa utilizar HTTP ou HTTPS.");
  }

  url.searchParams.set("token", token);

  return url.toString();
}

export class PasswordResetService {
  static async requestReset(email: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return;
    }

    const recentRequest = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        createdAt: {
          gt: new Date(Date.now() - REQUEST_COOLDOWN_MS),
        },
      },
    });

    if (recentRequest) {
      return;
    }

    const token = generateResetToken();
    const tokenHash = hashResetToken(token);
    const ttlMinutes = getTokenTtlMinutes();

    const expiresAt = new Date(
      Date.now() + ttlMinutes * 60_000,
    );

    const [, resetToken] = await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({
        where: { userId: user.id },
      }),

      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);

    try {
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl: getResetUrl(token),
        expiresInMinutes: ttlMinutes,
        idempotencyKey: `password-reset/${resetToken.id}`,
      });
    } catch (error) {
      await prisma.passwordResetToken.deleteMany({
        where: {
          id: resetToken.id,
        },
      });

      throw error;
    }
  }

  static async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<void> {
    const tokenHash = hashResetToken(token);
    const now = new Date();

    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (
      !resetToken ||
      resetToken.usedAt ||
      resetToken.expiresAt <= now
    ) {
      throw new InvalidResetTokenError();
    }

    const password = await bcrypt.hash(newPassword, 10);

    await prisma.$transaction(async (tx) => {
      const result = await tx.passwordResetToken.updateMany({
        where: {
          id: resetToken.id,
          usedAt: null,
          expiresAt: {
            gt: new Date(),
          },
        },
        data: {
          usedAt: new Date(),
        },
      });

      if (result.count !== 1) {
        throw new InvalidResetTokenError();
      }

      await tx.user.update({
        where: {
          id: resetToken.userId,
        },
        data: {
          password,
        },
      });
    });
  }
}
