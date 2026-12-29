import { describe, expect, it } from "vitest";

import { ZCreateGroupSheetTransactionInput } from "@nihalgonsalves/expenses-shared/types/transaction";

import {
  groupSheetFactory,
  notificationSubscriptionFactory,
  userFactory,
} from "../../../test/factories.ts";
import { FakeEmailWorker } from "../../../test/fake-email-worker.ts";
import { getPrisma } from "../../../test/get-prisma.ts";
import { createGroupSheetTransactionInput } from "../../../test/input.ts";
import {
  FakeNotificationDispatchService,
  type FakeNotificationItem,
} from "../../../test/web-push-utils.ts";
import { createAuth } from "../../utils/auth.ts";
import { TransactionDraftService } from "../transaction-draft/transaction-draft-service.ts";

import { TransactionService } from "./transaction-service.ts";

const prisma = getPrisma();
const betterAuth = createAuth(prisma, new FakeEmailWorker());

const currencyCode = "EUR";

const subscribedUser = async () => {
  const { user } = await userFactory(prisma, betterAuth);
  await notificationSubscriptionFactory(prisma, user);
  return user;
};

const useSetup = async () => {
  const notificationDispatchService = new FakeNotificationDispatchService();
  const transactionService = new TransactionService(
    prisma,
    notificationDispatchService,
    new TransactionDraftService(prisma, notificationDispatchService),
  );

  const [user1, user2, user3] = await Promise.all([
    subscribedUser(),
    subscribedUser(),
    subscribedUser(),
  ]);

  const groupSheet = await groupSheetFactory(prisma, {
    withParticipantIds: [user1.id, user2.id, user3.id],
    currencyCode,
  });

  return {
    notificationDispatchService,
    transactionService,
    user1,
    user2,
    user3,
    groupSheet: {
      ...groupSheet,
      participants: [user1, user2, user3].map(({ id }) => ({ id })),
    },
  };
};

describe("TransactionService", () => {
  describe("createGroupSheetExpense", () => {
    it("does not send notifications if the draft can't be deleted", async () => {
      const {
        notificationDispatchService: webPushService,
        transactionService,
        groupSheet,
        user1: creator,
        user2: otherParticipant,
      } = await useSetup();

      const input = ZCreateGroupSheetTransactionInput.parse(
        createGroupSheetTransactionInput(
          "EXPENSE",
          groupSheet.id,
          currencyCode,
          creator.id,
          otherParticipant.id,
        ),
      );

      await expect(
        transactionService.createGroupSheetTransaction(
          creator,
          { ...input, draftId: "nonexistent" },
          groupSheet,
        ),
      ).rejects.toThrow("Draft not found");

      expect(webPushService.messages).toStrictEqual([]);
    });

    it("sends a notification to all transaction participants except the creator", async () => {
      const {
        notificationDispatchService: webPushService,
        transactionService,
        groupSheet,
        user1: creator,
        user2: otherParticipant,
        // user3 ignored, but important because it tests that the notification is not sent to them
      } = await useSetup();

      const input = ZCreateGroupSheetTransactionInput.parse(
        createGroupSheetTransactionInput(
          "EXPENSE",
          groupSheet.id,
          currencyCode,
          creator.id,
          otherParticipant.id,
        ),
      );

      const { id } = await transactionService.createGroupSheetTransaction(
        creator,
        input,
        groupSheet,
      );

      expect(webPushService.messages).toStrictEqual<FakeNotificationItem[]>([
        {
          userId: otherParticipant.id,
          payload: {
            type: "EXPENSE",
            action: "created",
            transaction: {
              id,
              category: "other",
              description: "test group expense",
              money: {
                currencyCode: groupSheet.currencyCode,
                amount: 100_00,
                scale: 2,
              },
              yourShare: {
                currencyCode: groupSheet.currencyCode,
                amount: -75_00,
                scale: 2,
              },
            },
            groupSheet: {
              id: groupSheet.id,
              name: groupSheet.name,
            },
          },
        },
      ]);
    });
  });

  describe("createSettlement", () => {
    it("sends a notification to the receiver when created by the sender", async () => {
      const {
        notificationDispatchService,
        transactionService,
        groupSheet,
        user1: fromUser,
        user2: toUser,
      } = await useSetup();

      const { id } = await transactionService.createSettlement(
        fromUser,
        {
          money: {
            amount: 100_00,
            scale: 2,
            currencyCode: groupSheet.currencyCode,
          },
          fromId: fromUser.id,
          toId: toUser.id,
        },
        groupSheet,
      );

      expect(notificationDispatchService.messages).toStrictEqual<
        FakeNotificationItem[]
      >([
        {
          userId: toUser.id,
          payload: {
            type: "TRANSFER",
            transaction: {
              id,
              type: "received",
              category: "transfer",
              description: "",
              money: {
                currencyCode: groupSheet.currencyCode,
                amount: 100_00,
                scale: 2,
              },
            },
            groupSheet: {
              id: groupSheet.id,
              name: groupSheet.name,
            },
          },
        },
      ]);
    });

    it("doesn't notify a former member", async () => {
      const {
        notificationDispatchService,
        transactionService,
        groupSheet,
        user1: member,
        user2: formerMember,
      } = await useSetup();

      await transactionService.createSettlement(
        member,
        {
          money: {
            amount: 100_00,
            scale: 2,
            currencyCode: groupSheet.currencyCode,
          },
          fromId: formerMember.id,
          toId: member.id,
        },
        { ...groupSheet, participants: [{ id: member.id }] },
      );

      expect(notificationDispatchService.messages).toStrictEqual([]);
    });

    it("sends a notification to the sender when created by the receiver", async () => {
      const {
        notificationDispatchService: webPushService,
        transactionService,
        groupSheet,
        user1: fromUser,
        user2: toUser,
      } = await useSetup();

      const { id } = await transactionService.createSettlement(
        toUser,
        {
          money: {
            amount: 100_00,
            scale: 2,
            currencyCode: groupSheet.currencyCode,
          },
          fromId: fromUser.id,
          toId: toUser.id,
        },
        groupSheet,
      );

      expect(webPushService.messages).toStrictEqual<FakeNotificationItem[]>([
        {
          userId: fromUser.id,
          payload: {
            type: "TRANSFER",
            transaction: {
              id,
              type: "sent",
              category: "transfer",
              description: "",
              money: {
                currencyCode: groupSheet.currencyCode,
                amount: 100_00,
                scale: 2,
              },
            },
            groupSheet: {
              id: groupSheet.id,
              name: groupSheet.name,
            },
          },
        },
      ]);
    });
  });
});
