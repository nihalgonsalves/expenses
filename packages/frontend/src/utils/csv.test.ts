import Papa from "papaparse";
import { describe, expect, it } from "vitest";

import { unparseCsv } from "./csv";

const cell = (value: string) =>
  Papa.parse<string[]>(unparseCsv([{ value }], ["value"]), { delimiter: "," })
    .data[1]?.[0];

describe("unparseCsv", () => {
  it.each([
    ["=1+1", "'=1+1"],
    [
      '=HYPERLINK("https://evil.example","x")',
      `'=HYPERLINK("https://evil.example","x")`,
    ],
    ["+cmd|' /C calc'!A0", "'+cmd|' /C calc'!A0"],
    ["-2+3", "'-2+3"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["\t=1", "'\t=1"],
    [" =1+1", "' =1+1"],
    ["＝1+1", "'＝1+1"],
    ["x;=1+1", "x;'=1+1"],
    ["x; =1+1;-2+3", "x;' =1+1;'-2+3"],
    ['x;"=1+1"', `x;'"=1+1"`],
  ])("escapes formula-like cell %j", (value, expected) => {
    expect(cell(value)).toBe(expected);
  });

  it.each(["-12.50", "+3", "12.50", "0", "Lunch", "a=b", "a; b", "a;-5", ""])(
    "leaves %j as-is",
    (value) => {
      expect(cell(value)).toBe(value);
    },
  );

  it("escapes column names", () => {
    expect(unparseCsv([{ "=a": "1" }], ["=a"])).toBe("'=a\r\n1");
  });

  it("writes the column names if there are no rows", () => {
    expect(unparseCsv([], ["a", "b"])).toBe("a,b\r\n");
  });
});
