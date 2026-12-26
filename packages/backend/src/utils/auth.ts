/// <reference types="@simplewebauthn/server" />
import {
  betterAuth,
  type BetterAuthPlugin,
  type GenericEndpointContext,
} from "better-auth";
import {
  createAuthMiddleware,
  getSessionFromCtx,
  isAPIError,
} from "better-auth/api";
import { prismaAdapter } from "@prisma/orm-better-auth";
import { createPrisma, type PrismaClientType } from "../create-prisma.ts";
import { config, IS_PROD } from "../config.ts";
import type { IEmailWorker } from "../service/email/email-worker.ts";
import { admin, genericOAuth, emailOTP, testUtils } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { apiKey } from "@better-auth/api-key";
import { toName } from "@nihalgonsalves/expenses-shared/text";
import { durationSeconds } from "./temporal.ts";

export const getBearerApiKey = (headers: Headers) => {
  const authorization = headers.get("authorization");
  if (authorization === null) return null;

  const [scheme, key] = authorization.split(" ");
  return scheme === "Bearer" && key !== undefined ? key : null;
};

/** Keeps the session that made the request, if it has one */
const revokeOtherSessions = async (
  ctx: GenericEndpointContext,
  userId: string,
) => {
  const current = await getSessionFromCtx(ctx);
  const sessions = await ctx.context.internalAdapter.listSessions(userId);

  await ctx.context.internalAdapter.deleteSessions(
    sessions
      .map(({ token }) => token)
      .filter((token) => token !== current?.session.token),
  );
};

const CREDENTIAL_REMOVAL_PATHS = new Set([
  "/passkey/delete-passkey",
  "/unlink-account",
]);

export const createAuth = (
  prismaClient: PrismaClientType,
  emailWorker: IEmailWorker,
) =>
  betterAuth({
    database: prismaAdapter(prismaClient, {
      transaction: true,
    }),
    baseURL: config.PUBLIC_ORIGIN,
    basePath: "/api/auth",
    secret: config.JWT_SECRET,
    session: {
      expiresIn: durationSeconds({ days: 30 }),
      updateAge: durationSeconds({ days: 1 }),
    },
    user: {
      changeEmail: {
        enabled: true,
      },
    },
    // Names are cleaned up instead of rejected, since they can also come from an
    // OAuth provider, or be empty for email OTP sign-ups
    databaseHooks: {
      user: {
        create: {
          before: async (user: { name?: string; email: string }) => ({
            data: {
              name:
                toName(user.name ?? "") ||
                toName(user.email.replace(/@.*$/, "")),
            },
          }),
        },
        update: {
          before: async (user) => ({
            data: { name: toName(user.name ?? "") || undefined },
          }),
          // The link in an email change can be opened without a session, so the
          // user is only known here and not in `hooks.after`
          after: async (user, ctx) => {
            if (ctx?.path === "/verify-email") {
              await revokeOtherSessions(ctx, user.id);
            }
          },
        },
      },
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (
          !CREDENTIAL_REMOVAL_PATHS.has(ctx.path) ||
          isAPIError(ctx.context.returned)
        ) {
          return;
        }

        const session = await getSessionFromCtx(ctx);
        if (session) await revokeOtherSessions(ctx, session.user.id);
      }),
    },
    account: {
      // Written by generic-oauth but missing from better-auth's account model
      additionalFields: {
        issuer: {
          type: "string",
          required: true,
          input: false,
        },
      },
    },
    emailAndPassword: { enabled: !IS_PROD },
    emailVerification: {
      sendVerificationEmail: async ({ user, url }) => {
        void emailWorker.sendEmail({
          to: {
            name: user.name,
            address: user.email,
          },
          subject: `Your verification link for ${config.APP_NAME}`,
          text: [
            "Click here to verify your email:",
            url,
            "",
            "---",
            "If you did not request this link, please ignore this email.",
          ].join("\n"),
        });
      },
    },
    advanced: {
      trustedProxyHeaders: config.TRUSTED_PROXY_HEADERS,
      trustedOrigins: config.TRUSTED_ORIGINS,
      disableOriginCheck: !IS_PROD,
      database: {
        // Patched to generate UUIDv7; @prisma/orm-better-auth requires "uuid" for @db.Uuid ids
        generateId: "uuid",
        joins: true,
      },
    },
    plugins: [
      admin(),
      emailOTP({
        async sendVerificationOTP({ email, otp, type }) {
          if (type === "sign-in") {
            void emailWorker
              .sendEmail({
                to: {
                  name: email,
                  address: email,
                },
                subject: `Your ${config.APP_NAME} verification code: ${otp}`,
                headers: {
                  // https://datatracker.ietf.org/doc/draft-goto-otp-token/
                  "OTP-Token": `"${otp}"; origin="${config.PUBLIC_ORIGIN}"`,
                },
                text: [
                  `Enter the code ${otp} to sign in to your account on ${config.PUBLIC_ORIGIN}.`,
                  "---",
                  `If you did not request this link and do not have an account on ${config.APP_NAME}, please ignore this email.`,
                ].join("\n"),
              })
              .catch((err) => {
                console.error(`Error sending OTP email to ${email}:`, err);
              });
          } else if (type === "email-verification") {
            // currently unused
          } else {
            // currently unused
          }
        },
      }),
      passkey(),
      apiKey({
        defaultPrefix: "exp_",
        requireName: true,
        rateLimit: {
          timeWindow: durationSeconds({ hours: 1 }) * 1000,
          maxRequests: 100,
        },
        customAPIKeyGetter: ({ request }) =>
          request === undefined ? null : getBearerApiKey(request.headers),
      }),
      genericOAuth({ config: config.OAUTH_PROVIDER_CONFIG }),
      ...((config.VITEST_WORKER_ID || config.VITE_INTEGRATION_TEST) && !IS_PROD
        ? // causes various issues with exact optional property types
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion
          ([testUtils()] as unknown as BetterAuthPlugin[])
        : []),
    ],
  });

/** @lintignore for the CLI - should not be used in the app */
export const auth: unknown = config.BETTER_AUTH_CLI
  ? createAuth(createPrisma(), { sendEmail: async () => Promise.resolve() })
  : undefined;

export type BetterAuthInstance = ReturnType<typeof createAuth>;
