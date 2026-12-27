import { once } from "node:events";
import { createServer } from "node:http";
import type { Duplex } from "node:stream";

import { afterAll, expect, it, vi } from "vitest";

import { makeWaitForQueueSuccess } from "../../../test/bull-mq-utils.ts";
import {
  notificationSubscriptionFactory,
  userFactory,
} from "../../../test/factories.ts";
import { FakeEmailWorker } from "../../../test/fake-email-worker.ts";
import { getBullMQPool } from "../../../test/get-bullmq.ts";
import { getPrisma } from "../../../test/get-prisma.ts";
import { getVapidDetails } from "../../../test/web-push-utils.ts";
import { NOTIFICATION_BULLMQ_QUEUE } from "../../config.ts";
import { closeWorker } from "../../start-workers.ts";
import { createAuth } from "../../utils/auth.ts";

import { NotificationDispatchWorker } from "./notification-dispatch-worker.ts";

const requestedHosts: (string | undefined)[] = [];
let onConnect = (socket: Duplex) => {
  socket.end(
    "HTTP/1.1 407 Proxy Authentication Required\r\nContent-Length: 0\r\n\r\n",
  );
};
const proxy = createServer().on("connect", ({ url }, socket) => {
  requestedHosts.push(url);
  onConnect(socket);
});
proxy.listen(0, "127.0.0.1");
await once(proxy, "listening");
const address = proxy.address();
if (address === null || typeof address === "string") {
  throw new Error("Expected the proxy to listen on a port");
}

const prisma = getPrisma();
const pool = getBullMQPool();
const worker = new NotificationDispatchWorker(
  prisma,
  pool,
  getVapidDetails(),
  `http://127.0.0.1:${address.port}`,
);

afterAll(async () => {
  await closeWorker(worker);
  proxy.close();
});

const sendTestNotification = async (userId: string) =>
  makeWaitForQueueSuccess(
    NOTIFICATION_BULLMQ_QUEUE,
    pool,
  )(async () =>
    worker.sendNotifications({ [userId]: { type: "TEST", message: "test" } }),
  );

const createSubscription = async () => {
  const { user } = await userFactory(
    prisma,
    createAuth(prisma, new FakeEmailWorker()),
  );
  return notificationSubscriptionFactory(
    prisma,
    user,
    "https://push.example.test/subscription",
  );
};

it("sends through the proxy, and keeps the subscription if it refuses", async () => {
  const { id, userId } = await createSubscription();

  const { returnvalue } = await sendTestNotification(userId);

  expect(requestedHosts).toStrictEqual(["push.example.test:443"]);
  expect(returnvalue).toMatchObject({ success: false });
  await expect(
    prisma.orm.public.NotificationSubscription.where({ id }).first(),
  ).resolves.not.toBeNull();
});

it("closes a request that takes too long", async () => {
  const { userId } = await createSubscription();
  vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(
    AbortSignal.timeout(200),
  );
  const ended = new Promise((resolve) => {
    onConnect = (socket) => {
      socket.write("HTTP/1.1 200 OK\r\n\r\n");
      socket.on("end", resolve).resume();
    };
  });

  const { returnvalue } = await sendTestNotification(userId);

  expect(returnvalue).toMatchObject({ success: false });
  await ended;
});
