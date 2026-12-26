import { describe, expect, it, vi } from "vitest";
import { splitWideColumns } from "./exportPdf";

// the grid package loads a .css file, which the test runner cannot
vi.mock("./ReportGrid", () => ({ fmtNum: String, reportTotalLevel: () => null }));

const single = (n: number) => Array.from({ length: n }, (_, start) => ({ start, span: 1 }));

describe("splitWideColumns", () => {
  it("keeps a table that fits in one part", () => {
    expect(splitWideColumns([20, 30, 40], single(3), 1, 100)).toEqual([[0, 1, 2]]);
  });

  it("repeats the leading columns on every part and prints each other column once", () => {
    const parts = splitWideColumns([10, 20, 30, 30, 30, 30], single(6), 2, 100);
    expect(parts).toEqual([
      [0, 1, 2, 3],
      [0, 1, 4, 5],
    ]);
  });

  it("does not split the columns of a merged heading", () => {
    const bands = [{ start: 0, span: 1 }, { start: 1, span: 2 }, { start: 3, span: 2 }];
    expect(splitWideColumns([20, 25, 25, 25, 25], bands, 1, 100)).toEqual([
      [0, 1, 2],
      [0, 3, 4],
    ]);
  });

  it("repeats only the leading columns that leave room for the others", () => {
    const parts = splitWideColumns([20, 30, 40, 40], single(4), 2, 100);
    expect(parts).toEqual([
      [0, 1, 2],
      [0, 3],
    ]);
  });
});
