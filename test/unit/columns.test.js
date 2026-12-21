import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { buildColumnModel, computeWidths, parseWidth } from "../../src/core/columns.js";
import { PyoGrid } from "../../src/grid.js";
import { mockLayout, unmockLayout } from "./helpers.js";

describe("buildColumnModel", () => {
  const defs = [
    { key: "a", label: "A" },
    { label: "G1", columns: [{ key: "b", label: "B" }, { label: "G2", columns: [{ key: "c", label: "C" }, { key: "d", label: "D" }] }] },
    { key: "e", label: "E", hidden: true },
    { label: "빈 묶음", columns: [] },
    { key: "f", label: "F" },
  ];
  const m = buildColumnModel(defs);

  it("잎 컬럼을 왼쪽부터 순서대로 모은다 (hidden, 빈 묶음 제외)", () => {
    expect(m.leaves.map((l) => l.key)).toEqual(["a", "b", "c", "d", "f"]);
    expect(m.leaves.map((l) => l.index)).toEqual([0, 1, 2, 3, 4]);
  });
  it("헤더 깊이와 칸의 colSpan·rowSpan", () => {
    expect(m.depth).toBe(3);
    const byLabel = Object.fromEntries(m.header.map((c) => [c.label, c]));
    expect(byLabel.A).toMatchObject({ row: 0, rowSpan: 3, colStart: 0, colSpan: 1 });
    expect(byLabel.G1).toMatchObject({ row: 0, rowSpan: 1, colStart: 1, colSpan: 3 });
    expect(byLabel.B).toMatchObject({ row: 1, rowSpan: 2, colStart: 1, colSpan: 1 });
    expect(byLabel.G2).toMatchObject({ row: 1, rowSpan: 1, colStart: 2, colSpan: 2 });
    expect(byLabel.C).toMatchObject({ row: 2, rowSpan: 1, colStart: 2 });
    expect(byLabel.F).toMatchObject({ row: 0, rowSpan: 3, colStart: 4 });
    expect(byLabel["빈 묶음"]).toBeUndefined();
  });
  it("묶음이 여러 개여도 colSpan을 정확히 센다", () => {
    const mm = buildColumnModel([
      { label: "X", columns: [{ label: "X1", columns: [{ key: "a" }, { key: "b" }] }, { label: "X2", columns: [{ key: "c" }] }] },
    ]);
    expect(mm.header.find((c) => c.label === "X").colSpan).toBe(3);
  });
});

describe("parseWidth / computeWidths", () => {
  it("parseWidth", () => {
    expect(parseWidth(80)).toEqual({ type: "px", value: 80 });
    expect(parseWidth("120")).toEqual({ type: "px", value: 120 });
    expect(parseWidth("50px")).toEqual({ type: "px", value: 50 });
    expect(parseWidth("*")).toEqual({ type: "auto", value: 0 });
    expect(parseWidth("30%")).toEqual({ type: "pct", value: 30 });
    expect(parseWidth(undefined)).toBeNull();
    expect(parseWidth("abc")).toBeNull();
  });
  const leaves = (widths) => widths.map((w, i) => ({ def: { width: w }, index: i, level: 0 }));
  it("고정·문자열·기본값(100)", () => {
    expect(computeWidths(leaves([80, "120", undefined]), 1000)).toEqual([80, 120, 100]);
    expect(computeWidths(leaves([undefined]), 1000, { defaultWidth: 70 })).toEqual([70]);
  });
  it("%는 사용 가능 너비 기준", () => {
    expect(computeWidths(leaves(["10%", "25%"]), 1000)).toEqual([100, 250]);
  });
  it('"*"는 남은 너비를 나누고 나머지 픽셀은 마지막이 가져간다', () => {
    expect(computeWidths(leaves([100, "*", "*"]), 401)).toEqual([100, 150, 151]);
  });
  it('"*" 최소 너비', () => {
    expect(computeWidths(leaves([500, "*"]), 300)).toEqual([500, 20]);
  });
  it("사용자 조절 너비가 우선", () => {
    expect(computeWidths(leaves([100, "*"]), 500, { override: { 0: 200 } })).toEqual([200, 300]);
  });
});

describe("같은 key의 컬럼은 한 번 알린다", () => {
  let host, warn;
  beforeEach(() => {
    mockLayout();
    host = document.createElement("div");
    document.body.append(host);
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    host.remove();
    unmockLayout();
    vi.restoreAllMocks();
  });
  const dupWarns = () => warn.mock.calls.filter((c) => String(c[0]).startsWith("[pyogrid] "));

  it("생성할 때 겹친 key가 있으면 key를 넣어 한 번 경고하고 동작은 그대로다", () => {
    const g = new PyoGrid(host, { columns: [{ key: "id" }, { key: "id" }, { key: "name" }] });
    expect(dupWarns().length).toBe(1);
    expect(dupWarns()[0][0]).toContain('"id"');
    expect(dupWarns()[0][0]).not.toContain('"name"');
    expect(g.getColumnOrder()).toEqual(["id", "id", "name"]);
    g.destroy();
  });

  it("setColumns로 겹친 key를 넣어도 경고하고, 같은 그리드에서 같은 key로 되풀이하지 않는다", () => {
    const g = new PyoGrid(host, { columns: [{ key: "a" }, { key: "b" }] });
    expect(dupWarns().length).toBe(0);
    g.setColumns([{ key: "id" }, { key: "id" }]);
    expect(dupWarns().length).toBe(1);
    expect(g.getColumnOrder()).toEqual(["id", "id"]);
    g.setColumns([{ key: "id" }, { key: "id" }]);
    g.setColumnOrder(["id", "id"]);
    g.layout();
    expect(dupWarns().length).toBe(1);
    // 다른 key가 겹치면 그 key는 새로 알린다
    g.setColumns([{ key: "id" }, { key: "id" }, { key: "x" }, { key: "x" }]);
    expect(dupWarns().length).toBe(2);
    expect(dupWarns()[1][0]).toContain('"x"');
    g.destroy();
  });

  it("묶음 안의 잎 컬럼끼리 겹쳐도 알린다", () => {
    const g = new PyoGrid(host, { columns: [{ key: "a" }, { label: "G", columns: [{ key: "a" }] }] });
    expect(dupWarns().length).toBe(1);
    g.destroy();
  });

  it("key가 유일하거나 없으면 알리지 않는다", () => {
    const g = new PyoGrid(host, { columns: [{ key: "a" }, { key: "b" }, { label: "x" }, { label: "y" }, { formatter: () => "" }, { formatter: () => "" }] });
    expect(dupWarns().length).toBe(0);
    g.destroy();
  });

  it("보이는 컬럼과 hidden 컬럼의 key가 같아도 한 번 알린다", () => {
    const g = new PyoGrid(host, { columns: [{ key: "id" }, { key: "id", hidden: true }, { key: "name" }] });
    expect(dupWarns().length).toBe(1);
    expect(dupWarns()[0][0]).toContain('"id"');
    expect(g.getColumnOrder()).toEqual(["id", "name"]);
    g.destroy();
  });

  it("hidden 묶음 안의 잎과 바깥 잎의 key가 같아도 한 번 알린다", () => {
    const g = new PyoGrid(host, { columns: [{ key: "a" }, { label: "G", hidden: true, columns: [{ key: "a" }, { key: "b" }] }] });
    expect(dupWarns().length).toBe(1);
    expect(dupWarns()[0][0]).toContain('"a"');
    expect(dupWarns()[0][0]).not.toContain('"b"');
    g.destroy();
  });

  it("hidden이 아닌 컬럼과 hidden 컬럼이 서로 다른 key면 알리지 않는다", () => {
    const g = new PyoGrid(host, { columns: [{ key: "a" }, { key: "b", hidden: true }, { label: "G", hidden: true, columns: [{ key: "c" }] }] });
    expect(dupWarns().length).toBe(0);
    g.destroy();
  });

  it("null·undefined 원소와 빈 묶음이 있어도 예외 없이 센다", () => {
    let g;
    expect(() => (g = new PyoGrid(host, { columns: [{ key: "a" }, null, undefined, { label: "빈 묶음", columns: [] }, { key: "a", hidden: true }] }))).not.toThrow();
    expect(dupWarns().length).toBe(1);
    g.destroy();
  });

  it("알린 뒤 updateColumn으로 hidden을 풀어도 같은 key로 다시 알리지 않는다", () => {
    const g = new PyoGrid(host, { columns: [{ key: "id" }, { key: "id", hidden: true }] });
    expect(dupWarns().length).toBe(1);
    g.updateColumn({ key: "id", hidden: false }, 1);
    expect(g.getColumnOrder()).toEqual(["id", "id"]);
    expect(dupWarns().length).toBe(1);
    g.destroy();
  });

  it("그리드마다 따로 센다", () => {
    const g1 = new PyoGrid(host, { columns: [{ key: "a" }, { key: "a" }] });
    const h2 = document.createElement("div");
    document.body.append(h2);
    const g2 = new PyoGrid(h2, { columns: [{ key: "a" }, { key: "a" }] });
    expect(dupWarns().length).toBe(2);
    g1.destroy();
    g2.destroy();
    h2.remove();
  });
});
