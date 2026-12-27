import Papa from "papaparse";

// A formula at the start of the cell, or after a semicolon, which is the CSV
// separator in some locales. Plain numbers are not formulas.
const FORMULA_START =
  /(^|;)(?!\s*[+-]?\d+(?:\.\d+)?\s*(?:;|$))(?=[\s"]*[=+\-@＝＋－＠])/g;

const escapeFormulas = (value: string) => value.replace(FORMULA_START, "$1'");

export const unparseCsv = (
  data: Record<string, unknown>[],
  columns: readonly string[],
) =>
  Papa.unparse({
    fields: columns.map((column) => escapeFormulas(column)),
    data: data.map((row) =>
      columns.map((column) => {
        const value = row[column];
        return typeof value === "string" ? escapeFormulas(value) : value;
      }),
    ),
  });
