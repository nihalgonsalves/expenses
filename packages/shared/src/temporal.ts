import { z } from "zod";

import { decodeWith } from "./decode-with.ts";

// `z.custom` instead of `z.instanceof`, which would read the `Temporal` global
// on import, before the browser polyfill is guaranteed to be installed

/** ISO 8601 string with an offset, e.g. `2026-01-01T00:00:00Z` */
export const ZInstant = z.codec(
  z.string(),
  z.custom<Temporal.Instant>((value) => value instanceof Temporal.Instant),
  {
    decode: decodeWith("datetime", (value) => Temporal.Instant.from(value)),
    encode: (instant) => instant.toString(),
  },
);

/** ISO 8601 string with a time zone, e.g. `2026-01-01T00:00:00+01:00[Europe/Berlin]` */
export const ZZonedDateTime = z.codec(
  z.string(),
  z.custom<Temporal.ZonedDateTime>(
    (value) => value instanceof Temporal.ZonedDateTime,
  ),
  {
    decode: decodeWith("datetime", (value) =>
      Temporal.ZonedDateTime.from(value),
    ),
    encode: (zonedDateTime) => zonedDateTime.toString(),
  },
);
