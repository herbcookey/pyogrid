// 테스트 파일 사이에 상태가 새지 않게 파일이 끝날 때마다 치운다 (vitest.config.js의 setupFiles).
// vitest는 isolate: false라서 같은 워커가 jsdom 환경과 모듈을 여러 파일에 걸쳐 쓴다.
// 이 파일이 치우는 것: 가짜 타이머, 레이아웃 흉내, DOM(그리드·팝업), localStorage·sessionStorage, 전역 PyoGrid,
// 등록 객체(locales, editorTypes, userCollectors, formatters)에 테스트가 더한 항목.
// 새 테스트가 다른 곳에 전역 상태를 남기면 여기에 치우는 코드를 더한다 (CONTRIBUTING.md의 "테스트 격리").
import { afterAll, vi } from "vitest";
import { unmockLayout } from "./helpers.js";
import { locales } from "../../src/core/locales.js";
import { editorTypes } from "../../src/editors/types.js";
import { userCollectors } from "../../src/features/summary.js";
import { formatters } from "../../src/core/formatters.js";

/** 파일이 시작할 때의 등록 객체 내용 */
const registries = [locales, editorTypes, userCollectors, formatters].map((obj) => ({ obj, initial: { ...obj } }));

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  unmockLayout();
  for (const { obj, initial } of registries) {
    for (const k of Object.keys(obj)) if (!(k in initial)) delete obj[k];
    Object.assign(obj, initial);
  }
  if (typeof document === "undefined") return; // tools-*.test.js는 node 환경이다
  document.querySelectorAll(".pyo-popup").forEach((el) => el.remove());
  document.body.replaceChildren();
  document.title = "";
  localStorage.clear();
  sessionStorage.clear();
  delete globalThis.window.PyoGrid;
});
