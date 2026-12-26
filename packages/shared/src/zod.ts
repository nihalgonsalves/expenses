import { z } from "zod";

import { decodeWith } from "./decode-with.ts";

export const IS_PROD = process.env["NODE_ENV"] === "production";

export const jsonCodec = <T extends z.core.$ZodType>(schema: T) =>
  z.codec(z.string(), schema, {
    // oxlint-disable-next-line typescript/no-unsafe-return
    decode: decodeWith("json", (value) => JSON.parse(value)),
    encode: (value) => JSON.stringify(value),
  });
