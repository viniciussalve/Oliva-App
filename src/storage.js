import { boot, saveSpace } from "./spaces";
export const start = boot;
export const persist = saveSpace;
export const mobile =
  "(max-width: 760px), (pointer: coarse) and (max-height: 540px)";
export function loadPosition(key) {
  try {
    return Number(localStorage.getItem("ol-position-" + key)) || 0;
  } catch {
    return 0;
  }
}
export function savePosition(key, v) {
  try {
    localStorage.setItem("ol-position-" + key, String(v));
  } catch {}
}
