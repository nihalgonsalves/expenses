import { randomUUID } from "crypto";

export const getUserData = () => {
  const userId = randomUUID();
  const name = `E2E User`;
  const email = `${userId}@example.com`;
  const password = randomUUID();

  return { userId, name, email, password };
};
