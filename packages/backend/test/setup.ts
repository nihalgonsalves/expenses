import { expect, vi } from "vitest";

vi.stubEnv("VAPID_PRIVATE_KEY", "<private-key>");
vi.stubEnv("VAPID_PUBLIC_KEY", "<public-key>");
// The provider for local development is not running in these tests
vi.stubEnv("OAUTH_PROVIDER_CONFIG", "[]");

// toMatchObject treats all Temporal instances as equal, as they have no own keys
expect.addEqualityTesters([
  (a, b) =>
    a instanceof Temporal.Instant && b instanceof Temporal.Instant
      ? a.equals(b)
      : undefined,
]);
