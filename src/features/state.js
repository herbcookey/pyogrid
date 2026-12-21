// @ts-check
/**
 * 컬럼 너비·정렬·순서 기억 (localStorage). 화면 경로 + stateKey 기준.
 * 저장 모양: { widths: { 컬럼키: px }, sort: [{key, dir}], order?: [잎 key...] } (order가 없는 예전 값도 읽는다)
 */

/** @param {string|null|undefined} stateKey */
export function storageKey(stateKey) {
  if (!stateKey) return null;
  const path = typeof location !== "undefined" ? location.pathname : "";
  return "pyogrid:" + path + ":" + stateKey;
}

/**
 * 저장된 값이 {key: string, dir: "asc"|"desc"} 모양인가 (깨진 값이 생성자까지 가지 않게 읽을 때 거른다)
 * @param {any} x
 * @returns {boolean}
 */
function isSortItem(x) {
  return !!x && typeof x === "object" && typeof x.key === "string" && (x.dir === "asc" || x.dir === "desc");
}

/**
 * 너비는 {키: 유한한 숫자}인 항목만 남긴다. 배열·null·문자열은 빈 객체
 * @param {any} w
 * @returns {Record<string, number>}
 */
function cleanWidths(w) {
  /** @type {Record<string, number>} */
  const out = {};
  if (!w || typeof w !== "object" || Array.isArray(w)) return out;
  for (const k of Object.keys(w)) if (typeof w[k] === "number" && Number.isFinite(w[k])) out[k] = w[k];
  return out;
}
/**
 * @param {string|null} key
 * @returns {{widths: Record<string, number>, sort: {key: string, dir: "asc"|"desc"}[], order: string[]|null}|null}
 */
export function loadState(key) {
  if (!key) return null;
  try {
    const s = JSON.parse(window.localStorage.getItem(key) || "null");
    if (!s || typeof s !== "object") return null;
    return {
      widths: cleanWidths(s.widths),
      sort: Array.isArray(s.sort) ? s.sort.filter(isSortItem).map((/** @type {any} */ x) => ({ key: x.key, dir: x.dir })) : [],
      order: Array.isArray(s.order) ? s.order.filter((/** @type {any} */ k) => typeof k === "string") : null,
    };
  } catch (e) {
    return null;
  }
}

/**
 * @param {string|null} key
 * @param {any} state
 */
export function saveState(key, state) {
  if (!key) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch (e) {
    /* 저장 공간이 없거나 막힌 경우 무시 */
  }
}

/** @param {string|null} key */
export function removeState(key) {
  if (!key) return;
  try {
    window.localStorage.removeItem(key);
  } catch (e) {
    /* 무시 */
  }
}
