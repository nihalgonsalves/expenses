import { z } from "zod";

/** Zod doesn't catch errors thrown by a codec, so this reports them as issues */
export const decodeWith =
  <T>(format: string, decode: (value: string) => T) =>
  (value: string, ctx: z.core.ParsePayload) => {
    try {
      return decode(value);
    } catch (err) {
      ctx.issues.push({
        code: "invalid_format",
        format,
        input: value,
        message: err instanceof Error ? err.message : "",
      });
      return z.NEVER;
    }
  };
