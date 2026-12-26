import { describe, expect, it } from "vitest";

import { ZInstant, ZZonedDateTime } from "./temporal.ts";

describe("ZInstant", () => {
  it("decodes to an Instant and encodes back to a string", () => {
    const instant = ZInstant.decode("2026-01-01T01:00:00+01:00");

    expect(instant).toBeInstanceOf(Temporal.Instant);
    expect(ZInstant.encode(instant)).toBe("2026-01-01T00:00:00Z");
  });

  it.each(["", "not a date", "2026-01-01T00:00:00"])(
    "reports %j as a validation error",
    (value) => {
      expect(ZInstant.safeDecode(value).success).toBe(false);
    },
  );
});

describe("ZZonedDateTime", () => {
  it("keeps the time zone when decoding and encoding", () => {
    const value = "2026-01-01T00:00:00+01:00[Europe/Berlin]";
    const zonedDateTime = ZZonedDateTime.decode(value);

    expect(zonedDateTime.timeZoneId).toBe("Europe/Berlin");
    expect(ZZonedDateTime.encode(zonedDateTime)).toBe(value);
  });

  it.each(["", "not a date", "2026-01-01T00:00:00Z"])(
    "reports %j as a validation error",
    (value) => {
      expect(ZZonedDateTime.safeDecode(value).success).toBe(false);
    },
  );
});
