import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { server } from "./server";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => { server.resetHandlers(); cleanup(); localStorage.clear(); sessionStorage.clear(); vi.useRealTimers(); });
afterAll(() => server.close());

// jsdom lacks these browser APIs some components touch
globalThis.matchMedia ||= (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
// everything counts as on screen, so lazily mounted sections render in tests too
globalThis.IntersectionObserver = class {
  constructor(cb) { this.cb = cb; }
  observe(el) { setTimeout(() => this.cb([{ isIntersecting: true, intersectionRatio: 1, target: el }], this), 0); }
  unobserve() {} disconnect() {} takeRecords() { return []; }
};
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };
globalThis.scrollTo ||= () => {};
import "./canvas";
Element.prototype.scrollIntoView ||= function () {};
// SVG geometry that jsdom doesn't implement (used by line-drawing animations)
if (typeof SVGElement !== "undefined") {
  SVGElement.prototype.getTotalLength ||= () => 100;
  SVGElement.prototype.getPointAtLength ||= () => ({ x: 0, y: 0 });
  SVGElement.prototype.getBBox ||= () => ({ x: 0, y: 0, width: 100, height: 20 });
}
window.scrollTo = () => {};
Element.prototype.scrollTo ||= function () {};
