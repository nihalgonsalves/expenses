import { z } from "zod";

// C0 control characters and DEL, including line breaks
// oxlint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]+/g;

const zSingleLine = (maxLength: number, schema = z.string().trim()) =>
  schema
    .max(maxLength, { error: `Must be at most ${maxLength} characters` })
    .refine((value) => value.search(CONTROL_CHARACTERS) === -1, {
      error: "Must be a single line without control characters",
    });

const NAME_MAX_LENGTH = 100;
const DESCRIPTION_MAX_LENGTH = 500;

export const ZName = zSingleLine(NAME_MAX_LENGTH).min(1, {
  error: "Name is required",
});
export const ZCategoryInput = zSingleLine(100).min(1, { error: "Required" });
/** Not trimmed, since stored categories are matched by their exact value */
export const ZCategory = zSingleLine(100, z.string()).min(1);
export const ZDescription = zSingleLine(DESCRIPTION_MAX_LENGTH);

const toSingleLine = (value: string, maxLength: number) =>
  value
    .replaceAll(CONTROL_CHARACTERS, " ")
    .trim()
    .slice(0, maxLength)
    .trimEnd();

/** Makes text from an external source, e.g. a CSV, fit `ZDescription` */
export const toDescription = (value: string) =>
  toSingleLine(value, DESCRIPTION_MAX_LENGTH);

/** Makes text from an external source fit `ZName`, unless it is blank */
export const toName = (value: string) => toSingleLine(value, NAME_MAX_LENGTH);
