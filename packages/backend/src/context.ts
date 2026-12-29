/// <reference types="@simplewebauthn/server" />
import { UAParser } from "ua-parser-js";

import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import { config } from "./config.ts";
import type { PrismaClientType } from "./create-prisma.ts";
import type { IEmailWorker } from "./service/email/email-worker.ts";
import { FrankfurterService } from "./service/frankfurter/frankfurter-service.ts";
import type { INotificationDispatchWorker } from "./service/notification/notification-dispatch-worker.ts";
import { NotificationService } from "./service/notification/notification-service.ts";
import { SheetService } from "./service/sheet/sheet-service.ts";
import { TransactionDraftService } from "./service/transaction-draft/transaction-draft-service.ts";
import { TransactionService } from "./service/transaction/transaction-service.ts";
import { UserService } from "./service/user/user-service.ts";
import { createAuth } from "./utils/auth.ts";

export const makeCreateContext = (
  prisma: PrismaClientType,
  services: {
    emailWorker: IEmailWorker;
    notificationDispatchService: INotificationDispatchWorker;
  },
) => {
  const betterAuth = createAuth(prisma, services.emailWorker);

  const userService = new UserService(prisma, betterAuth, services.emailWorker);

  const notificationSubscriptionService = new NotificationService(prisma);

  const transactionDraftService = new TransactionDraftService(
    prisma,
    services.notificationDispatchService,
  );
  const transactionService = new TransactionService(
    prisma,
    services.notificationDispatchService,
    transactionDraftService,
  );
  const sheetService = new SheetService(
    prisma,
    transactionService,
    userService,
  );

  const frankfurterService = new FrankfurterService(
    config.FRANKFURTER_BASE_URL,
  );

  return async ({
    req,
    resHeaders,
  }: {
    req: Request;
    resHeaders: Headers;
  }): Promise<ContextObj> => {
    const appendResponseHeaders = (headers: Headers) => {
      for (const [key, value] of headers.entries()) {
        if (key === "set-cookie") continue;
        resHeaders.append(key, value);
      }

      for (const cookie of headers.getSetCookie()) {
        resHeaders.append("set-cookie", cookie);
      }
    };

    const clearSiteData = () => {
      resHeaders.set("clear-site-data", '"*"');
    };

    const { response: session, headers: sessionHeaders } =
      await betterAuth.api.getSession({
        headers: req.headers,
        returnHeaders: true,
      });

    appendResponseHeaders(sessionHeaders);

    // TODO: not return full user
    const user: User | null = session
      ? await userService.findActiveById(session.user.id)
      : null;

    return {
      betterAuth,
      prisma,
      user,
      get userAgent() {
        return new UAParser(
          req.headers.get("user-agent") ?? undefined,
        ).getResult();
      },
      userService,
      sheetService,
      transactionService,
      transactionDraftService,
      frankfurterService,
      notificationSubscriptionService,
      headers: req.headers,
      appendResponseHeaders,
      clearSiteData,
    };
  };
};

// Declared explicitly (not inferred) so declaration output references them by
// name. Inferred, the frontend's server functions make tsc expand the
// better-auth and prisma client types, which hangs `tsc --build`.
export type ContextObj = {
  betterAuth: ReturnType<typeof createAuth>;
  prisma: PrismaClientType;
  user: User | null;
  readonly userAgent: ReturnType<UAParser["getResult"]>;
  userService: UserService;
  sheetService: SheetService;
  transactionService: TransactionService;
  transactionDraftService: TransactionDraftService;
  frankfurterService: FrankfurterService;
  notificationSubscriptionService: NotificationService;
  headers: Headers;
  appendResponseHeaders: (headers: Headers) => void;
  clearSiteData: () => void;
};

export type AuthenticatedContextObj = {
  user: User;
} & ContextObj;
