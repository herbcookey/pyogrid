// 행 넣기·빼기·지우기와 저장 뒤 정리
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { PyoGrid } from "../../src/grid.js";
import { mockLayout, unmockLayout, makeRows } from "./helpers.js";

describe("행 넣기·빼기·지우기", () => {
  // stage5.test.js의 공통 준비
  let host;
  beforeEach(() => {
    mockLayout();
    host = document.createElement("div");
    document.body.append(host);
  });
  afterEach(() => {
    host.remove();
    document.querySelectorAll(".pyo-popup").forEach((p) => p.remove());
    unmockLayout();
    vi.useRealTimers();
  });
  const cols = [
    { key: "team", label: "팀", width: 80 },
    { key: "name", label: "이름", width: 80 },
    { key: "qty", label: "수량", width: 80, editor: { type: "number" } },
  ];
  const data = () => [
    { team: "A", name: "가", qty: 10 },
    { team: "B", name: "나", qty: 20 },
    { team: "A", name: "다", qty: 30 },
    { team: "C", name: "라", qty: 40 },
  ];

  it("addRow first/last/위치, 넣은 행은 __modified__", () => {
    const grid = new PyoGrid(host, { columns: cols });
    grid.setData(data());
    grid.addRow({ name: "처음" }, "first");
    grid.addRow([{ name: "끝1" }, { name: "끝2" }]);
    grid.addRow({ name: "중간" }, 2);
    expect(grid.getRows().map((r) => r.name)).toEqual(["처음", "가", "중간", "나", "다", "라", "끝1", "끝2"]);
    expect(grid.getModifiedRows().map((r) => r.name)).toEqual(["처음", "중간", "끝1", "끝2"]);
  });

  it("addRow: 이미 있는 행 객체와 같은 호출 안에서 겹치는 행 객체는 건너뛴다", () => {
    const grid = new PyoGrid(host, { columns: cols });
    const r = { team: "A", name: "가", qty: 1 };
    grid.setData([r]);
    const added = [];
    grid.on("rowsadd", (e) => added.push(e.rows));
    grid.addRow(r);
    expect(grid.getAllRows()).toHaveLength(1);
    expect(r.__added__).toBeUndefined();
    expect(r.__modified__).toBeUndefined();
    expect(added).toEqual([]); // 넣을 행이 없으면 이벤트도 없다
    const n = { name: "새" };
    grid.addRow([n, r, n, { name: "새" }]);
    expect(grid.getAllRows().map((x) => x.name)).toEqual(["가", "새", "새"]); // 값만 같은 다른 객체는 넣는다
    expect(grid.getAllRows().filter((x) => x === n)).toHaveLength(1);
    expect(added).toHaveLength(1);
    expect(added[0]).toHaveLength(2);
    expect(r.__added__).toBeUndefined();
    expect(n.__added__).toBe(true);
    expect(grid.getAddedRows()).toHaveLength(2);
  });

  it("addRow: 넣을 행이 없으면 기록·편집·모든 것을 건드리지 않는다 (undoable 포함)", () => {
    const grid = new PyoGrid(host, { columns: cols, editable: true });
    const r = { name: "가" };
    grid.setData([r]);
    grid.startEdit(0, 2);
    expect(grid.isEditing).toBe(true);
    grid.addRow(r, "last", { undoable: true });
    expect(grid.isEditing).toBe(true); // 편집을 취소하지 않는다
    grid.cancelEdit();
    expect(grid.canUndo).toBe(false);
    expect(grid.getAllRows()).toHaveLength(1);
  });

  it("addRow focus: 넣은 행으로 이동", () => {
    const grid = new PyoGrid(host, { columns: cols });
    grid.setData(data());
    grid.addRow({ name: "새 행" }, "last", { focus: true });
    expect(grid.getRange().active).toEqual({ r: 4, c: 0 });
  });

  it("deleteRows는 getDeletedRows에 남기고 __deleted__, removeRows는 남기지 않는다, setData가 비운다", () => {
    const grid = new PyoGrid(host, { columns: cols, rowSelector: true });
    const rows = data();
    grid.setData(rows);
    grid.selectRow(1, true);
    grid.selectRow(3, true);
    grid.deleteRows(grid.getSelectedRows());
    expect(grid.getRows().map((r) => r.name)).toEqual(["가", "다"]);
    expect(grid.getDeletedRows()).toEqual([rows[1], rows[3]]);
    expect(rows[1].__deleted__).toBe(true);
    grid.removeRows(0);
    expect(grid.getRows().map((r) => r.name)).toEqual(["다"]);
    expect(grid.getDeletedRows()).toHaveLength(2);
    grid.setData(data());
    expect(grid.getDeletedRows()).toEqual([]);
  });

  it("트리: removeRows는 자손도 함께 빼고, rowsremove의 rows에 자손이 들어간다", () => {
    const grid = new PyoGrid(host, { columns: [{ key: "id", treeControl: true }], tree: {} });
    const rows = [{ id: 1 }, { id: 2, pid: 1 }, { id: 3, pid: 2 }, { id: 4 }];
    grid.setData(rows);
    const events = [];
    grid.on("rowsremove", (e) => events.push(e));
    grid.removeRows(0);
    expect(grid.getAllRows().map((r) => r.id)).toEqual([4]); // 자식이 최상위로 올라오지 않는다
    expect(events).toHaveLength(1);
    expect(events[0].rows.map((r) => r.id).sort()).toEqual([1, 2, 3]);
    expect(grid.getDeletedRows()).toEqual([]); // 지운 행 기록은 남기지 않는다
    expect(rows[1].__deleted__).toBeUndefined();
  });

  it("트리: 자식을 빼면 그 아래만 빠지고 deleteRows와 같은 행이 빠진다", () => {
    const make = () => {
      const grid = new PyoGrid(host, { columns: [{ key: "id", treeControl: true }], tree: {} });
      const rows = [{ id: 1 }, { id: 2, pid: 1 }, { id: 3, pid: 2 }, { id: 4, pid: 1 }];
      grid.setData(rows);
      return { grid, rows };
    };
    const a = make();
    a.grid.removeRows(a.rows[1]);
    expect(a.grid.getAllRows().map((r) => r.id)).toEqual([1, 4]);
    expect(a.grid.getTreeInfo(a.rows[3]).depth).toBe(1);
    const b = make();
    b.grid.deleteRows(b.rows[1]);
    expect(b.grid.getAllRows().map((r) => r.id)).toEqual(a.grid.getAllRows().map((r) => r.id));
  });

  it("트리가 아니면 고른 행만 뺀다", () => {
    const grid = new PyoGrid(host, { columns: [{ key: "id" }] });
    grid.setData([{ id: 1 }, { id: 2, pid: 1 }]);
    grid.removeRows(0);
    expect(grid.getAllRows().map((r) => r.id)).toEqual([2]);
  });

  it("replaceRow, 정렬 중 넣은 행도 정렬된 자리", () => {
    const grid = new PyoGrid(host, { columns: cols, sortable: true });
    grid.setData(data());
    grid.setSort([{ key: "qty", dir: "desc" }]);
    grid.addRow({ name: "큰", qty: 99 });
    expect(grid.getRow(0).name).toBe("큰");
    grid.replaceRow(1, { name: "바꿈", qty: 1 });
    expect(grid.getRows().map((r) => r.name)).toEqual(["큰", "다", "나", "가", "바꿈"]);
  });
});

describe("clearDeleted", () => {
  // rows.test.js의 공통 준비
  let host;
  beforeEach(() => {
    mockLayout();
    host = document.createElement("div");
    document.body.append(host);
  });
  afterEach(() => {
    host.remove();
    unmockLayout();
  });
  const cols = [{ key: "id" }, { key: "name" }];

  it("지운 행 목록만 비운다: 행은 돌아오지 않고, 수정 표시·실행 취소 기록은 그대로", () => {
    const grid = new PyoGrid(host, { columns: [{ key: "id" }, { key: "name", editor: { type: "text" } }] });
    const rows = makeRows(4);
    grid.setData(rows);
    grid.setRange(1, 1);
    grid.paste("고침");
    grid.deleteRows([rows[0], rows[3]]);
    expect(grid.getDeletedRows()).toEqual([rows[0], rows[3]]);
    expect(grid.clearDeleted()).toBe(grid);
    expect(grid.getDeletedRows()).toEqual([]);
    expect(grid.getAllRows()).toEqual([rows[1], rows[2]]);
    expect(grid.getModifiedRows()).toEqual([rows[1]]);
    expect(grid.canUndo).toBe(true);
  });

  it("비운 뒤에 지운 행은 다시 기록된다", () => {
    const grid = new PyoGrid(host, { columns: cols });
    const rows = makeRows(3);
    grid.setData(rows);
    grid.deleteRows(0);
    grid.clearDeleted();
    grid.deleteRows(0);
    expect(grid.getDeletedRows()).toEqual([rows[1]]);
  });
});
