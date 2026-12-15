// A do-nothing 2D/WebGL context so canvas animations can run in jsdom.
const noop = () => {};
const grad = { addColorStop: noop };
const ctx2d = new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === "createLinearGradient" || k === "createRadialGradient" || k === "createConicGradient" || k === "createPattern") return () => grad;
    if (k === "measureText") return () => ({ width: 10 });
    if (k === "getImageData") return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) });
    if (k === "canvas") return { width: 300, height: 150 };
    return noop;
  },
  set(t, k, v) { t[k] = v; return true; },
});
HTMLCanvasElement.prototype.getContext = function getContext(type) { return type === "2d" ? ctx2d : null; };
HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
HTMLMediaElement.prototype.play = function play() { return Promise.resolve(); };
HTMLMediaElement.prototype.pause = function pause() {};
HTMLMediaElement.prototype.load = function load() {};
