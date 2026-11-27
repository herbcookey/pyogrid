// 셀·헤더·합계 글자 그리기
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { PyoGrid } from "../../src/grid.js";
import { buildExportData } from "../../src/features/excel.js";
import { mockLayout, unmockLayout, cellsOf } from "./helpers.js";

describe("9. formatter·label·합계 label·cellClass는 기본으로 이스케이프한다", () => {
  // review-fixes4.test.js의 공통 준비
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
  });

  const evil = '<img src=x onerror="window.__x=1">';
  it("헤더 label, 합계 label·formatter, cellClass, headerClass", () => {
    const grid = new PyoGrid(host, {
      columns: [
        { key: "a", label: evil, cellClass: () => '" onmouseover="x', headerClass: '"><b>' },
        { key: "b", label: "<b>B</b>", html: true },
      ],
      footSum: [[{ label: evil }, { key: "b", collector: "sum", formatter: () => evil }]],
      grouping: { by: ["a"], columns: [{ label() { return this.groupBy.labels[0]; } }] },
    });
    grid.setData([{ a: evil, b: 1 }]);
    const root = grid.el.root;
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector(".pyo-hlabel").textContent).toBe(evil);
    expect(root.querySelectorAll(".pyo-hlabel")[1].querySelector("b").textContent).toBe("B");
    expect(grid.el.foot.textContent).toContain(evil);
    expect(root.querySelector(".pyo-group-row").textContent).toContain(evil);
    const cell = cellsOf(grid, 0)[0];
    expect(cell.getAttribute("onmouseover")).toBeNull();
    expect(root.querySelector(".pyo-hcell b")).toBe(root.querySelectorAll(".pyo-hlabel")[1].querySelector("b"));
  });

  it("align·headerAlign은 left·center·right만 받고 다른 값은 속성 밖으로 새지 않는다", () => {
    const bad = '" onmouseover="window.__x=1" data-x="';
    const grid = new PyoGrid(host, {
      columns: [
        { key: "a", label: "A", align: bad, headerAlign: bad, editor: { type: "text" } },
        { key: "b", label: "B", align: "right", headerAlign: "center" },
        { key: "c", label: "C", align: "<b>" },
        { key: "g", label: "G", columns: [{ key: "g1", label: "G1", headerAlign: bad }] },
      ],
      align: bad,
      headerAlign: bad,
      footSum: [[{ label: "합", align: bad }, { key: "b", collector: "sum", align: "right" }, { label: "x", align: "<i>" }]],
    });
    grid.setData([{ a: 1, b: 2, c: 3, g1: 4 }]);
    const root = grid.el.root;
    expect(root.querySelector("[onmouseover]")).toBeNull();
    expect(root.querySelector("[data-x]")).toBeNull();
    expect(root.querySelector("b, i")).toBeNull();
    const cls = (el) => [...el.classList].filter((c) => c.startsWith("pyo-al-"));
    const heads = [...root.querySelectorAll(".pyo-hcell[data-key]")];
    expect(heads.map((h) => [h.dataset.key, cls(h)])).toEqual([["a", []], ["b", ["pyo-al-center"]], ["c", []], ["g1", []]]);
    const cells = cellsOf(grid, 0);
    expect(cls(cells[0])).toEqual([]);
    expect(cls(cells[1])).toEqual(["pyo-al-right"]);
    expect(cls(cells[2])).toEqual([]);
    expect(grid.el.foot.querySelectorAll("[onmouseover]")).toHaveLength(0);
    const sums = [...grid.el.foot.querySelectorAll(".pyo-sum-cell")];
    expect(sums.slice(0, 3).map(cls)).toEqual([[], ["pyo-al-right"], []]);
    // 잘못된 컬럼 align은 무시하고 그리드 옵션을 보되, 옵션도 잘못이면 아무것도 붙이지 않는다. 올바른 옵션은 쓴다
    grid.destroy();
    const g2 = new PyoGrid(host, { columns: [{ key: "a", align: bad, editor: { type: "text" } }, { key: "b" }], align: "center" });
    g2.setData([{ a: 1, b: 2 }]);
    expect(cellsOf(g2, 0).map(cls)).toEqual([["pyo-al-center"], ["pyo-al-center"]]);
    // 편집 입력칸의 data-align도 같은 값을 쓴다
    g2.startEdit(0, 0);
    expect(g2.editing.input.dataset.align).toBe("center");
  });

  it("합계 칸 html: true만 HTML로, 내보내기는 화면 글자 그대로", () => {
    const grid = new PyoGrid(host, {
      columns: [{ key: "a", label: "<u>A</u>" }],
      footSum: [[{ label: "<b>T</b>", html: true }]],
    });
    grid.setData([{ a: "<i>x</i>" }]);
    expect(grid.el.foot.querySelector("b").textContent).toBe("T");
    const data = buildExportData(grid);
    expect(data.rows[0][0].v).toBe("<u>A</u>");
    expect(data.rows[1][0].v).toBe("<i>x</i>");
    expect(data.rows[2][0].v).toBe("T");
  });
});
