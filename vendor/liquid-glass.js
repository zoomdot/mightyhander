/* @glass-hq/liquid-glass (MIT) https://github.com/Glass-HQ/liquid-glass, commit 611e138 — tools/glass-entry.ts로 필요한 부분만 묶음 */

// src/capture/live.ts
var ids = 0;
var newId = () => ++ids;
var sourceOf = (element) => element instanceof HTMLVideoElement ? element.currentSrc : "";
var isRestless = (element) => element instanceof HTMLCanvasElement && !element.closest("[data-lg-still]");
var closed = /* @__PURE__ */ new WeakMap();
var isOpen = (element) => closed.get(element) !== sourceOf(element);
var Live = class {
  #renderer;
  /** Called when a video shows its next picture. */
  #changed;
  #watched = /* @__PURE__ */ new Map();
  constructor(renderer, changed) {
    this.#renderer = renderer;
    this.#changed = changed;
  }
  /** Whether something under glass may change without telling. */
  get restless() {
    return [...this.#watched.keys()].some(isRestless);
  }
  idOf(element) {
    return this.#watched.get(element).id;
  }
  /** Watches these, and lets go of the others. */
  watch(elements) {
    const gone = new Set(this.#watched.keys());
    for (const element of elements) {
      if (gone.delete(element) || this.#watched.has(element)) continue;
      const watched = { id: newId(), fresh: true, callback: 0 };
      this.#watched.set(element, watched);
      if (element instanceof HTMLVideoElement) {
        watched.fresh = element.readyState >= element.HAVE_CURRENT_DATA;
        this.#follow(element, watched);
      }
    }
    for (const element of gone) this.#drop(element);
  }
  /** The renderer lost its pictures: the next `watch` starts over. */
  reset() {
    this.watch([]);
  }
  /** Hands over what changed. */
  send() {
    for (const [element, watched] of this.#watched) {
      if (!watched.fresh) continue;
      watched.fresh = isRestless(element);
      const { width: width2, height: height2 } = sizeOf(element);
      if (width2 === 0 || height2 === 0) continue;
      try {
        this.#renderer.setImage(watched.id, element, width2, height2);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
        closed.set(element, sourceOf(element));
        this.#drop(element);
        console.warn(
          "[liquid-glass] This can't be shown under glass, because it shows something of another site that doesn't allow it (CORS). Set `crossorigin` where that is loaded:",
          element
        );
      }
    }
  }
  #drop(element) {
    const { id, callback } = this.#watched.get(element);
    if (element instanceof HTMLVideoElement) element.cancelVideoFrameCallback(callback);
    this.#renderer.dropImage(id);
    this.#watched.delete(element);
  }
  #follow(video, watched) {
    watched.callback = video.requestVideoFrameCallback(() => {
      watched.fresh = true;
      this.#follow(video, watched);
      this.#changed();
    });
  }
};
var sizeOf = (element) => element instanceof HTMLVideoElement ? { width: element.videoWidth, height: element.videoHeight } : { width: element.width, height: element.height };

// src/capture/css.ts
var px = (value) => Number.parseFloat(value) || 0;
var overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
var inset = (box, [top, right, bottom, left]) => ({
  x: box.x + left,
  y: box.y + top,
  width: Math.max(0, box.width - left - right),
  height: Math.max(0, box.height - top - bottom)
});
var sides = (style, name) => ["Top", "Right", "Bottom", "Left"].map(
  (side2) => px(name === "border" ? style[`border${side2}Width`] : style[`padding${side2}`])
);
function split(text, separator) {
  const parts = [];
  let depth = 0;
  let quote = "";
  let part = "";
  for (const char of text) {
    if (quote) quote = char === quote ? "" : quote;
    else if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    if (char === separator && depth === 0 && !quote) {
      if (part.trim()) parts.push(part.trim());
      part = "";
    } else part += char;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}
var keywords = {
  left: "0%",
  top: "0%",
  center: "50%",
  right: "100%",
  bottom: "100%"
};
function length(value, basis) {
  let sum = 0;
  let sign4 = 1;
  for (const [token, number, unit] of (keywords[value] ?? value).matchAll(
    /(-?[\d.]+(?:e-?\d+)?)(px|%)?|\s[+-]\s/g
  )) {
    if (number === void 0) sign4 = token.includes("-") ? -1 : 1;
    else sum += sign4 * Number(number) * (unit === "%" ? basis / 100 : 1);
  }
  return sum;
}
function radiiOf(style, { width: width2, height: height2 }, zoom) {
  const corners = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius
  ];
  if (corners.every((corner) => corner === "0px")) return [];
  const radii = corners.map((corner) => {
    const [x = "0", y = x] = corner.split(" ");
    const scale = (value) => value.endsWith("%") ? 1 : zoom;
    return [length(x, width2) * scale(x), length(y, height2) * scale(y)];
  });
  const [a, b, c, d] = radii;
  const fit = Math.min(
    1,
    width2 / Math.max(a[0] + b[0], c[0] + d[0], 1e-6),
    height2 / Math.max(a[1] + d[1], b[1] + c[1], 1e-6)
  );
  return radii.map(([x, y]) => [x * fit, y * fit]);
}
var growRadii = (radii, by) => radii.map(([x, y]) => [x > 0 ? Math.max(0, x + by) : 0, y > 0 ? Math.max(0, y + by) : 0]);
function shadowsOf(value, zoom) {
  if (value === "none") return [];
  return split(value, ",").map((layer) => {
    const lengths = [];
    const color = [];
    let isInset = false;
    for (const token of split(layer, " ")) {
      if (token === "inset") isInset = true;
      else if (/^-?[\d.]/.test(token)) lengths.push(px(token) * zoom);
      else color.push(token);
    }
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    return { inset: isInset, x, y, blur, spread, color: color.join(" ") };
  });
}
var isClear = (color) => color === "transparent" || /^rgba\(.*,\s*0\)$|\/\s*0(?:\.0+)?%?\s*\)$/.test(color);
var isOpaque = (color) => color.startsWith("rgb(") && !color.includes("/");
function scaleAndAngle(style) {
  let scale = Number(style.zoom) || 1;
  let angle = 0;
  if (style.transform !== "none") {
    const { a, b } = new DOMMatrixReadOnly(style.transform);
    scale *= Math.hypot(a, b);
    angle += Math.atan2(b, a);
  }
  if (style.scale !== "none") scale *= px(style.scale);
  if (style.rotate !== "none") angle += px(style.rotate) * Math.PI / 180;
  return { scale, angle };
}
function backdropFilterOf(style) {
  const value = style.backdropFilter || style.getPropertyValue("-webkit-backdrop-filter");
  if (!value || value === "none") return null;
  let radius = 0;
  let color = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  for (const [, name, argument = ""] of value.matchAll(/([a-z-]+)\(([^)]*)\)/g)) {
    const amount = Number.parseFloat(argument) / (argument.endsWith("%") ? 100 : 1);
    if (name === "blur") radius = amount;
    else if (name === "brightness") color = color.map((it) => it * amount);
    else if (name === "contrast")
      color = color.map((it, index) => it * amount + (index % 4 === 3 ? (1 - amount) / 2 : 0));
    else if (name === "saturate" || name === "grayscale") {
      const keep = name === "saturate" ? amount : 1 - amount;
      const luma2 = (at2) => 0.213 * color[at2] + 0.715 * color[at2 + 4] + 0.072 * color[at2 + 8];
      const lumas = [luma2(0), luma2(1), luma2(2), luma2(3)];
      color = color.map((it, index) => it * keep + lumas[index % 4] * (1 - keep));
    }
  }
  return { radius, color };
}

// src/capture/pictures.ts
var loaded = /* @__PURE__ */ new Map();
var warned = /* @__PURE__ */ new Set();
var onLoad = () => {
};
function whenPicturesLoad(listener) {
  onLoad = listener;
}
function picture(source) {
  const known = loaded.get(source);
  if (known !== void 0) return known;
  if (loaded.size > 500) for (const old of [...loaded.keys()].slice(0, 100)) loaded.delete(old);
  loaded.set(source, null);
  const image = new Image();
  if (!source.startsWith("data:")) image.crossOrigin = "anonymous";
  image.src = source;
  image.decode().then(
    () => {
      if (!isReadable(image)) return warn(source, "it holds a <foreignObject>");
      loaded.set(source, image);
      onLoad();
    },
    () => warn(source, "its server doesn't allow it (CORS)")
  );
  return null;
}
function warn(source, reason) {
  if (warned.has(source)) return;
  warned.add(source);
  console.warn(
    `[liquid-glass] This image can't be shown under glass, because ${reason}: ` + source.slice(0, 200)
  );
}
var readable = /* @__PURE__ */ new WeakMap();
function isReadable(image) {
  const source = image.currentSrc;
  const known = readable.get(image);
  if (known?.source === source) return known.ok;
  const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0, 1, 1);
  let ok = true;
  try {
    context.getImageData(0, 0, 1, 1);
  } catch {
    ok = false;
  }
  readable.set(image, { source, ok });
  return ok;
}
function pictureOf(image) {
  if (!image.complete || image.naturalWidth === 0) return null;
  return isReadable(image) ? image : picture(image.currentSrc);
}
function fitted(style, box, width2, height2) {
  const contain = Math.min(box.width / width2, box.height / height2);
  const cover = Math.max(box.width / width2, box.height / height2);
  const scale = {
    contain,
    cover,
    none: 1,
    "scale-down": Math.min(1, contain)
  }[style.objectFit];
  if (scale === void 0) return box;
  const [x = "50%", y = "50%"] = split(style.objectPosition, " ");
  const size = { width: width2 * scale, height: height2 * scale };
  return {
    x: box.x + length(x, box.width - size.width),
    y: box.y + length(y, box.height - size.height),
    ...size
  };
}
var paint = "fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset opacity color stop-color stop-opacity clip-rule visibility font-family font-size font-weight text-anchor".split(
  " "
);
var drawings = /* @__PURE__ */ new WeakMap();
function forgetDrawing(node) {
  const svg = node instanceof Element ? node : node.parentElement;
  for (let at2 = svg?.closest("svg"); at2; at2 = at2.parentElement?.closest("svg")) drawings.delete(at2);
}
function drawing(svg, style) {
  const width2 = svg.clientWidth || svg.getBoundingClientRect().width;
  const height2 = svg.clientHeight || svg.getBoundingClientRect().height;
  const look = [width2, height2, style.color, style.fill, style.stroke, style.strokeWidth].join();
  let known = drawings.get(svg);
  if (known?.look !== look) {
    known = { look, source: serialize(svg, width2, height2) };
    drawings.set(svg, known);
  }
  return picture(known.source);
}
function serialize(svg, width2, height2) {
  const copy = svg.cloneNode(true);
  const from = [svg, ...svg.querySelectorAll("*")];
  for (const [index, element] of [copy, ...copy.querySelectorAll("*")].entries()) {
    const original = from[index];
    const style = getComputedStyle(original);
    if (index === 0) element.removeAttribute("style");
    for (const name of paint) element.style.setProperty(name, style.getPropertyValue(name));
    if (style.display === "none") element.style.display = "none";
    if (index > 0 && !original.hasAttribute("transform") && style.transform !== "none") {
      element.style.transform = style.transform;
      element.style.transformOrigin = style.transformOrigin;
      element.style.transformBox = style.transformBox;
    }
  }
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width2));
  copy.setAttribute("height", String(height2));
  copy.style.opacity = "1";
  const wanted = new Set(
    [...copy.outerHTML.matchAll(/(?:url\(["'&quot;]*|href=")#([\w-]+)/g)].map((match) => match[1])
  );
  for (const id of wanted) {
    const found = document.getElementById(id);
    if (found && !svg.contains(found) && !found.contains(svg)) copy.prepend(found.cloneNode(true));
  }
  const markup = new XMLSerializer().serializeToString(copy);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

// src/capture/spaces.ts
var count = 0;
var Space = class {
  id = ++count;
  /** Where its zero is on screen, and screen pixels per pixel of its own. */
  x = 0;
  y = 0;
  scaleX = 1;
  scaleY = 1;
  opacity = 1;
  /** How far it may scroll before what comes into view must be drawn. */
  slackX = 0;
  slackY = 0;
  /** It moves or fades by itself, so its opacity is read along with its place. */
  moving = false;
  outer;
  /** Turned, so its size on screen doesn't tell its scale. */
  turned = false;
  /** Where it was when the page was last drawn. */
  drawnX = 0;
  drawnY = 0;
  drawnScaleX = 1;
  drawnScaleY = 1;
  element;
  #scrolls;
  constructor(element, scrolls) {
    this.element = element;
    this.#scrolls = scrolls;
  }
  /** Whether its pixels are its element's own, before any scaling. */
  get own() {
    return this.element instanceof HTMLElement && !this.turned;
  }
  measure() {
    const { element } = this;
    const rect = element.getBoundingClientRect();
    const scale = (shown, laid) => laid > 0 && Math.abs(laid - shown) > 0.5 ? shown / laid : 1;
    if (this.own) {
      this.scaleX = scale(rect.width, element.offsetWidth);
      this.scaleY = scale(rect.height, element.offsetHeight);
    }
    this.x = rect.x;
    this.y = rect.y;
    if (this.#scrolls && element !== document.documentElement) {
      this.x += (element.clientLeft - element.scrollLeft) * this.scaleX;
      this.y += (element.clientTop - element.scrollTop) * this.scaleY;
    }
    this.opacity = (this.outer?.opacity ?? 1) * (this.moving ? Number(getComputedStyle(element).opacity) : 1);
  }
  into(box) {
    return {
      x: (box.x - this.x) / this.scaleX,
      y: (box.y - this.y) / this.scaleY,
      width: box.width / this.scaleX,
      height: box.height / this.scaleY
    };
  }
  outOf(box) {
    return {
      x: box.x * this.scaleX + this.x,
      y: box.y * this.scaleY + this.y,
      width: box.width * this.scaleX,
      height: box.height * this.scaleY
    };
  }
  /**
   * Whether it went so far that content without a drawing may be in view, or grew so much that
   * what is in it was measured too small to be exact.
   */
  get strayed() {
    if (this.scaleX > 2 * this.drawnScaleX || this.scaleY > 2 * this.drawnScaleY) return true;
    const far = (moved, slack2) => Math.abs(moved) > Math.max(1, slack2 - 96);
    return this.#scrolls || this.moving ? far(this.x - this.drawnX, this.slackX) || far(this.y - this.drawnY, this.slackY) : false;
  }
};
var slack = 256;
var SpaceMap = class {
  /** Elements known to move by themselves: pills, panels, and whatever is animating. */
  moving = /* @__PURE__ */ new Set();
  #used = /* @__PURE__ */ new Set();
  #own = /* @__PURE__ */ new WeakMap();
  #content = /* @__PURE__ */ new WeakMap();
  #overhang = /* @__PURE__ */ new WeakMap();
  /** The spaces the last walk ran into. */
  get used() {
    return this.#used;
  }
  begin() {
    this.#used = /* @__PURE__ */ new Set();
  }
  root() {
    const element = document.documentElement;
    const space = this.#use(this.#content, element, true, void 0, false);
    space.slackX = element.scrollWidth > element.clientWidth ? slack : 0;
    space.slackY = element.scrollHeight > element.clientHeight ? slack : 0;
    return space;
  }
  /** The space an element is drawn in. */
  of(element, style, outer, turned2) {
    const moving = this.moving.has(element);
    if (!moving && style.position !== "fixed" && style.position !== "sticky") return outer;
    const space = this.#use(this.#own, element, false, outer, turned2, moving);
    const fixed = style.position === "fixed" && !moving;
    space.slackX = fixed ? 0 : outer.slackX + (moving ? slack : 0);
    space.slackY = fixed ? 0 : outer.slackY + (moving ? slack : 0);
    return space;
  }
  /** The space of what is in an element, if it scrolls. */
  content(element, style, outer, turned2) {
    const scrolls = (overflow) => overflow === "auto" || overflow === "scroll";
    const x = scrolls(style.overflowX) && element.scrollWidth > element.clientWidth;
    const y = scrolls(style.overflowY) && element.scrollHeight > element.clientHeight;
    if (!x && !y || element === document.documentElement || element === document.scrollingElement)
      return outer;
    const space = this.#use(this.#content, element, true, outer, turned2);
    space.slackX = outer.slackX + (x ? slack : 0);
    space.slackY = outer.slackY + (y ? slack : 0);
    return space;
  }
  #use(from, element, scrolls, outer, turned2, moving = false) {
    let space = from.get(element);
    if (!space) {
      space = new Space(element, scrolls);
      from.set(element, space);
    }
    space.moving = moving;
    space.turned = turned2;
    space.outer = outer;
    space.measure();
    space.drawnX = space.x;
    space.drawnY = space.y;
    space.drawnScaleX = space.scaleX;
    space.drawnScaleY = space.scaleY;
    this.#used.add(space);
    return space;
  }
  /** The box around an element and all that is in it, or null when that can't be known. */
  reachOf(element, rect) {
    const out = this.#overhangOf(element, rect);
    if (!out) return null;
    return {
      x: rect.x - out[3],
      y: rect.y - out[0],
      width: rect.width + out[1] + out[3],
      height: rect.height + out[0] + out[2]
    };
  }
  /** Forgets what is known about an element that changed, and all it is in. */
  forget(node) {
    for (let at2 = node; at2; at2 = at2.parentNode ?? (at2 instanceof ShadowRoot ? at2.host : null))
      if (at2 instanceof Element) this.#overhang.delete(at2);
  }
  forgetAll() {
    this.#overhang = /* @__PURE__ */ new WeakMap();
  }
  #overhangOf(element, rect) {
    const known = this.#overhang.get(element);
    if (known && known.width === rect.width && known.height === rect.height) return known.out;
    const out = this.#sum(element, rect);
    this.#overhang.set(element, { width: rect.width, height: rect.height, out });
    return out;
  }
  #sum(element, rect) {
    const nothing2 = [0, 0, 0, 0];
    const style = getComputedStyle(element);
    if (style.display === "none" || element instanceof SVGElement) return nothing2;
    if (style.position === "fixed" || style.display === "contents" || this.moving.has(element))
      return null;
    if (style.overflowX !== "visible" && style.overflowY !== "visible") return nothing2;
    let [top, right, bottom, left] = [0, 0, 0, 0];
    if (element instanceof HTMLElement) {
      right = Math.max(0, element.scrollWidth - element.clientWidth);
      bottom = Math.max(0, element.scrollHeight - element.clientHeight);
    }
    let known = true;
    for (const child of (element.shadowRoot ?? element).children) {
      const inner = child.getBoundingClientRect();
      const out = this.#overhangOf(child, inner);
      if (!out) {
        known = false;
        continue;
      }
      if (inner.width === 0 && inner.height === 0) continue;
      top = Math.max(top, rect.y - inner.y + out[0]);
      right = Math.max(right, inner.right - rect.x - rect.width + out[1]);
      bottom = Math.max(bottom, inner.bottom - rect.y - rect.height + out[2]);
      left = Math.max(left, rect.x - inner.x + out[3]);
    }
    return known ? [top, right, bottom, left] : null;
  }
};

// src/capture/gradient.ts
var isGradient = (image) => image.includes("gradient(");
var { PI, SQRT2, abs, cos, hypot, max, min, sin } = Math;
var units = { deg: PI / 180, grad: PI / 200, rad: 1, turn: 2 * PI };
var isNumber = (token = "") => /^-?[\d.]/.test(token);
function radians(token) {
  return Number.parseFloat(token) * (units[token.replace(/^[-\d.e]+/, "")] ?? 1);
}
var probe;
var colors = /* @__PURE__ */ new Map();
function parseColor(css) {
  let color = colors.get(css);
  if (!color) {
    probe ??= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
    color = [r / 255, g / 255, b / 255, a / 255];
    if (colors.size > 1e3) colors.clear();
    colors.set(css, color);
  }
  return color;
}
var toLinear = (c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
var toGamma = (c) => c <= 31308e-7 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
var times = (matrix, v) => matrix.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
var toCone = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005]
];
var toLab = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766]
];
var fromLab = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548]
];
var fromCone = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701]
];
var oklab = (color) => times(toLab, times(toCone, color.slice(0, 3).map(toLinear)).map(Math.cbrt));
var srgb = (lab) => times(
  fromCone,
  times(fromLab, lab).map((c) => c ** 3)
).map((c) => toGamma(max(0, c)));
function blend(from, to, t, inOklab) {
  const alpha = from[3] + (to[3] - from[3]) * t;
  const [a, b] = inOklab ? [oklab(from), oklab(to)] : [from, to];
  const mixed = [0, 1, 2].map(
    (i) => (a[i] * from[3] * (1 - t) + b[i] * to[3] * t) / max(alpha, 1e-6)
  );
  const [r, g, bl] = (inOklab ? srgb(mixed) : mixed).map((c) => c * 255);
  return `rgb(${r} ${g} ${bl} / ${alpha})`;
}
function parseStops(args, size, turn) {
  const stops = [];
  for (const arg of args) {
    const tokens = split(arg, " ");
    const places = tokens.filter(isNumber);
    const color = tokens.find((token) => !isNumber(token));
    if (!color) continue;
    const position = (token) => turn && !token.endsWith("%") ? radians(token) / (2 * PI) : length(token, size) / size;
    const at2 = places.length > 0 ? places.map(position) : [void 0];
    for (const place of at2) stops.push({ color: parseColor(color), at: place });
  }
  if (stops.length === 0) return [];
  stops[0].at ??= 0;
  stops.at(-1).at ??= 1;
  let last = 0;
  for (let index = 1; index < stops.length; index++) {
    const stop = stops[index];
    if (stop.at === void 0) continue;
    const from = stops[last].at;
    stop.at = max(stop.at, from);
    for (let between = last + 1; between < index; between++)
      stops[between].at = from + (stop.at - from) * (between - last) / (index - last);
    last = index;
  }
  return stops;
}
function gradientFill(context, css, box) {
  const { width: width2, height: height2 } = box;
  const [, repeating, type, body = ""] = /^(repeating-)?(\w+)-gradient\((.*)\)$/s.exec(css.trim()) ?? [];
  if (!type || width2 <= 0 || height2 <= 0) return null;
  const args = split(body, ",");
  const first = split(args[0] ?? "", " ");
  const leads = isNumber(first[0]) || /^(to|at|from|in|circle|ellipse|closest|farthest)/.test(args[0]);
  const prelude = leads ? first : [];
  if (leads) args.shift();
  const space = prelude.indexOf("in");
  const inOklab = space >= 0 && /^okl/.test(prelude[space + 1] ?? "");
  if (space >= 0) prelude.splice(space, prelude[space + 3] === "hue" ? 4 : 2);
  const at2 = prelude.indexOf("at");
  const [atX = "center", atY = "center"] = at2 < 0 ? [] : prelude.slice(at2 + 1);
  const cx = box.x + length(atX, width2);
  const cy = box.y + length(atY, height2);
  const shape = at2 < 0 ? prelude : prelude.slice(0, at2);
  let size;
  let squash = 1;
  let make2;
  if (type === "linear") {
    let angle = PI;
    if (shape[0] === "to") {
      const x = shape.includes("right") ? 1 : shape.includes("left") ? -1 : 0;
      const y = shape.includes("bottom") ? 1 : shape.includes("top") ? -1 : 0;
      angle = x && y ? Math.atan2(x * height2, -y * width2) : Math.atan2(x, -y);
    } else if (shape[0]) angle = radians(shape[0]);
    size = abs(width2 * sin(angle)) + abs(height2 * cos(angle));
    make2 = (from2, to2) => {
      const point = (t) => [
        box.x + width2 / 2 + sin(angle) * size * (t - 0.5),
        box.y + height2 / 2 - cos(angle) * size * (t - 0.5)
      ];
      return context.createLinearGradient(...point(from2), ...point(to2));
    };
  } else if (type === "conic") {
    size = 1;
    const start = shape[0] === "from" ? radians(shape[1] ?? "0") : 0;
    make2 = () => context.createConicGradient(start - PI / 2, cx, cy);
  } else {
    const lengths = shape.filter(isNumber);
    const circle = shape.includes("circle") || lengths.length === 1 && !shape.includes("ellipse");
    const farthest = !shape.some((token) => token.startsWith("closest"));
    const toSide = shape.some((token) => token.endsWith("side"));
    const pick = farthest ? max : min;
    const dx = pick(abs(cx - box.x), abs(box.x + width2 - cx));
    const dy = pick(abs(cy - box.y), abs(box.y + height2 - cy));
    let ry;
    if (lengths[0]) {
      size = length(lengths[0], width2);
      ry = circle ? size : length(lengths[1] ?? lengths[0], height2);
    } else if (circle) size = ry = toSide ? pick(dx, dy) : hypot(dx, dy);
    else [size, ry] = toSide ? [dx, dy] : [dx * SQRT2, dy * SQRT2];
    size = max(size, 1e-3);
    squash = max(ry, 1e-3) / size;
    make2 = (from2, to2) => context.createRadialGradient(cx, cy, max(0, from2) * size, cx, cy, to2 * size);
  }
  let stops = parseStops(args, size, type === "conic");
  if (stops.length === 0) return null;
  let from = min(0, stops[0].at);
  let to = max(1, stops.at(-1).at);
  if (repeating) {
    const start = stops[0].at;
    const period = stops.at(-1).at - start;
    if (type === "radial") to = hypot(width2, height2 * squash) / size;
    [from, to] = [0, max(1, to)];
    if (period > 1e-4 && to / period < 2e3) {
      const once = stops;
      stops = [];
      for (let turn = Math.floor(-start / period); start + turn * period < to; turn++)
        for (const stop of once) stops.push({ color: stop.color, at: stop.at + turn * period });
    }
  }
  if (type === "conic") [from, to] = [0, 1];
  const style = make2(from, to);
  const add = (place, color) => {
    const offset = (place - from) / (to - from);
    if (offset >= 0 && offset <= 1) style.addColorStop(offset, color);
  };
  for (const [index, stop] of stops.entries()) {
    const next = stops[index + 1];
    add(stop.at, blend(stop.color, stop.color, 0, false));
    if (!next) continue;
    const plain = !inOklab && stop.color[3] === next.color[3];
    for (let step = 1; !plain && step < 8; step++)
      add(
        stop.at + (next.at - stop.at) * step / 8,
        blend(stop.color, next.color, step / 8, inOklab)
      );
  }
  return { style, squash, centre: cy };
}
function paintGradient(context, css, box) {
  const fill = gradientFill(context, css, box);
  if (!fill) return;
  const { style, squash, centre } = fill;
  context.save();
  context.beginPath();
  context.rect(box.x, box.y, box.width, box.height);
  context.clip();
  context.translate(0, centre);
  context.scale(1, squash);
  context.translate(0, -centre);
  context.fillStyle = style;
  context.fillRect(box.x, centre + (box.y - centre) / squash, box.width, box.height / squash);
  context.restore();
}

// src/capture/text.ts
var stretches = {
  "50%": "ultra-condensed",
  "62.5%": "extra-condensed",
  "75%": "condensed",
  "87.5%": "semi-condensed",
  "112.5%": "semi-expanded",
  "125%": "expanded",
  "150%": "extra-expanded",
  "200%": "ultra-expanded"
};
function decorate(style, inherited) {
  const line = style.textDecorationLine;
  if (line === "none" || line === "") return inherited;
  return [
    ...inherited,
    {
      line,
      color: style.textDecorationColor,
      thickness: style.textDecorationThickness,
      offset: px(style.textUnderlineOffset)
    }
  ];
}
function textStyle(style, decorations) {
  const size = px(style.fontSize);
  const text = {
    font: `${style.fontStyle.split(" ")[0]} ${style.fontWeight} ${size}px ${style.fontFamily}`,
    size,
    color: style.webkitTextFillColor || style.color,
    direction: style.direction,
    letterSpacing: style.letterSpacing === "normal" ? "0px" : style.letterSpacing,
    wordSpacing: px(style.wordSpacing),
    kerning: style.fontKerning,
    stretch: stretches[style.fontStretch] ?? "normal",
    caps: style.fontVariantCaps,
    transform: style.textTransform,
    keepsSpace: /pre|break-spaces/.test(style.whiteSpace) && style.whiteSpace !== "pre-line",
    tabSize: px(style.tabSize) || 8,
    justified: style.textAlign === "justify",
    hyphenates: style.hyphens === "auto",
    shadows: shadowsOf(style.textShadow, 1).filter((shadow) => !isClear(shadow.color)),
    decorations
  };
  return { ...text, key: JSON.stringify(text) };
}
var ruler;
var rule = () => ruler ??= new OffscreenCanvas(1, 1).getContext("2d");
var metrics = /* @__PURE__ */ new Map();
function forgetFonts() {
  metrics.clear();
  lines = /* @__PURE__ */ new WeakMap();
}
function metricsOf({ font }) {
  let known = metrics.get(font);
  if (!known) {
    rule().font = font;
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = rule().measureText("x");
    known = { ascent, descent };
    metrics.set(font, known);
  }
  return known;
}
function useStyle(context, style) {
  context.font = style.font;
  context.direction = style.direction;
  context.letterSpacing = style.letterSpacing;
  context.wordSpacing = `${style.wordSpacing}px`;
  context.fontKerning = style.kerning;
  context.fontStretch = style.stretch;
  context.fontVariantCaps = style.caps;
}
function measure(text, style) {
  useStyle(rule(), style);
  return rule().measureText(text).width;
}
function displayText(raw, style) {
  let text = raw;
  if (style.keepsSpace) text = text.replace(/\r?\n/g, "").replace(/\t/g, " ".repeat(style.tabSize));
  else text = text.replace(/[\t\n\r\f ]+/g, " ").trim();
  text = text.replaceAll("­", "");
  switch (style.transform) {
    case "uppercase":
      return text.toUpperCase();
    case "lowercase":
      return text.toLowerCase();
    case "capitalize":
      return text.replace(
        new RegExp("(^|[\\s\\p{P}])(\\p{Ll})", "gu"),
        (_, a, b) => a + b.toUpperCase()
      );
    default:
      return text;
  }
}
var range;
var lines = /* @__PURE__ */ new WeakMap();
function linesOf(node, style, space, zoom) {
  range ??= document.createRange();
  range.selectNodeContents(node);
  const boxes = [];
  for (const rect of range.getClientRects()) {
    if (rect.width <= 0 || rect.height <= 0) continue;
    const last = boxes.at(-1);
    if (last && min2(last.bottom, rect.bottom) - max2(last.top, rect.top) > rect.height / 2) {
      last.left = min2(last.left, rect.left);
      last.right = max2(last.right, rect.right);
      last.top = min2(last.top, rect.top);
      last.bottom = max2(last.bottom, rect.bottom);
    } else {
      const { left, right, top, bottom } = rect;
      boxes.push({ left, right, top, bottom });
    }
  }
  if (boxes.length === 0) return [];
  const { data } = node;
  const width2 = (box) => ((box.right - box.left) / space.scaleX / zoom).toFixed(1);
  const shape = `${data} ${boxes.map(width2).join()} ${style.key}`;
  let known = lines.get(node);
  if (known?.shape !== shape) {
    const starts = boxes.length === 1 ? [0] : startsOf(node, boxes);
    known = {
      shape,
      texts: starts.map((start, index) => {
        const raw = data.slice(start, starts[index + 1]);
        const text = displayText(raw, style);
        if (index === 0 && !style.keepsSpace && /^\s/.test(raw) && widthAt(node, 0) > 0)
          return ` ${text}`;
        const next = data[starts[index + 1] ?? -1] ?? "";
        const broken = raw.endsWith("­") || style.hyphenates && new RegExp("\\p{L}$", "u").test(raw);
        return broken && new RegExp("\\p{L}", "u").test(next) ? `${text}-` : text;
      })
    };
    lines.set(node, known);
  }
  return boxes.map(({ left, right, top, bottom }, index) => ({
    ...space.into({ x: left, y: top, width: right - left, height: bottom - top }),
    text: known.texts[index]
  }));
}
function widthAt(node, offset) {
  range.setStart(node, offset);
  range.setEnd(node, offset + 1);
  return range.getBoundingClientRect().width;
}
function startsOf(node, boxes) {
  const { data } = node;
  const lineOf = (offset) => {
    for (let index = offset; index < data.length; index++) {
      if (/\s/.test(data[index])) continue;
      const wide = data.codePointAt(index) > 65535 ? 2 : 1;
      range.setStart(node, index);
      range.setEnd(node, min2(data.length, index + wide));
      const rect = range.getBoundingClientRect();
      if (rect.height <= 0) continue;
      const middle = (rect.top + rect.bottom) / 2;
      const line = boxes.findIndex((box) => middle < box.bottom);
      return line < 0 ? boxes.length - 1 : line;
    }
    return boxes.length;
  };
  const starts = [0];
  for (let line = 1; line < boxes.length; line++) {
    let low = starts[line - 1];
    let high = data.length;
    while (low < high) {
      const middle = low + high >> 1;
      if (lineOf(middle) >= line) high = middle;
      else low = middle + 1;
    }
    starts.push(low);
  }
  return starts;
}
function ellipsize(text, style, width2) {
  if (measure(text, style) <= width2 + 1) return text;
  const points = [...text];
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = low + high + 1 >> 1;
    if (measure(`${points.slice(0, middle).join("")}…`, style) <= width2) low = middle;
    else high = middle - 1;
  }
  return `${points.slice(0, low).join("")}…`;
}
var { max: max2, min: min2 } = Math;
function paintLine(context, line, style, zoom, fill) {
  const { ascent, descent } = metricsOf(style);
  const width2 = line.width / zoom;
  const height2 = line.height / zoom;
  const baseline = (height2 - ascent - descent) / 2 + ascent;
  context.save();
  context.translate(line.x, line.y);
  context.scale(zoom, zoom);
  useStyle(context, style);
  const gaps = style.justified ? line.text.split(" ").length - 1 : 0;
  if (gaps > 0) {
    const spare = (width2 - context.measureText(line.text).width) / gaps;
    if (spare > 0) context.wordSpacing = `${style.wordSpacing + spare}px`;
  }
  context.textBaseline = "alphabetic";
  context.textAlign = "left";
  context.fillStyle = style.color;
  const scale = context.getTransform().a;
  for (const shadow of style.shadows.toReversed()) {
    context.shadowColor = shadow.color;
    context.shadowBlur = shadow.blur * scale;
    context.shadowOffsetX = (shadow.x + 9999) * scale;
    context.shadowOffsetY = shadow.y * scale;
    context.fillText(line.text, -9999, baseline);
  }
  context.shadowColor = "transparent";
  const gradient = fill && gradientFill(context, fill.css, {
    x: (fill.box.x - line.x) / zoom,
    y: (fill.box.y - line.y) / zoom,
    width: fill.box.width / zoom,
    height: fill.box.height / zoom
  });
  if (gradient) context.fillStyle = gradient.style;
  context.fillText(line.text, 0, baseline);
  for (const { line: kind, color, thickness, offset } of style.decorations) {
    context.fillStyle = color;
    const thick = thickness.endsWith("px") ? px(thickness) : max2(1, style.size / 10);
    const draw = (y) => context.fillRect(0, y, width2, thick);
    if (kind.includes("underline")) draw(baseline + offset + max2(1, Math.ceil(thick / 2)));
    if (kind.includes("overline")) draw(baseline - ascent);
    if (kind.includes("line-through")) draw(baseline - ascent / 3 - thick / 2);
  }
  context.restore();
}

// src/capture/tiles.ts
var side = 384;
var keptFor = 30;
var Tiles = class {
  #renderer;
  #tiles = /* @__PURE__ */ new Map();
  #live;
  #context = new OffscreenCanvas(side + 2, side + 2).getContext("2d", {
    willReadFrequently: true
  });
  #clock = 0;
  #pixelRatio = 1;
  constructor(renderer, live) {
    this.#renderer = renderer;
    this.#context.imageSmoothingQuality = "high";
    this.#live = live;
  }
  /** The renderer lost its pictures. */
  reset() {
    this.#tiles.clear();
  }
  /** Lists the page as layers, drawing the tiles that are new. `place` numbers the spaces. */
  layers(entries, glass2, place, pixelRatio) {
    this.#clock++;
    this.#pixelRatio = pixelRatio;
    const layers = [];
    for (const group of groups(entries, glass2)) {
      if ("surface" in group) {
        const { density } = glass2.get(group.surface);
        layers.push({ kind: "glass", surface: group.surface, density });
        continue;
      }
      const [first] = group.items;
      const images = first.live ? [{ id: this.#live.idOf(first.live), ...first.box, inset: 0, density: 0 }] : first.frost ? [{ id: 0, ...first.box, inset: 0, density: 0 }] : this.#tiled(group);
      if (images.length === 0) continue;
      layers.push({
        kind: "images",
        space: place(first.space),
        opacity: first.opacity,
        only: first.only,
        except: first.except,
        front: first.front,
        content: first.content,
        clips: first.cuts.filter((cut) => alone(first) || cut.space !== first.space).map(({ space, x, y, width: width2, height: height2, radius }) => ({
          space: place(space),
          x,
          y,
          width: width2,
          height: height2,
          radius
        })),
        images,
        frost: first.frost
      });
    }
    for (const [key, tile] of this.#tiles) {
      if (this.#clock - tile.used < keptFor) continue;
      this.#renderer.dropImage(tile.id);
      this.#tiles.delete(key);
    }
    return layers;
  }
  #tiled({ items, under }) {
    if (items[0].front) return this.#tile(items, under, this.#pixelRatio, 0);
    return [...Map.groupBy(under, (it) => it.density)].flatMap(
      ([density, those]) => this.#tile(items, those, density, density)
    );
  }
  /** What `under` shows of these. Only glass of that density gets to see it, or any if it is 0. */
  #tile(items, under, density, shownAt) {
    const { space } = items[0];
    const size = side / density;
    const cells = /* @__PURE__ */ new Set();
    const cellAt = (value) => Math.floor(value / size);
    const { left, top, right, bottom } = around(items);
    for (const { region, space: own } of under) {
      const { x, y, width: width2, height: height2 } = space.into(region);
      const slackX = own === space ? 0 : space.slackX / space.scaleX;
      const slackY = own === space ? 0 : space.slackY / space.scaleY;
      const [firstRow, lastRow] = [
        cellAt(Math.max(top, y - slackY)),
        cellAt(Math.min(bottom, y + height2 + slackY))
      ];
      const [first, last] = [
        cellAt(Math.max(left, x - slackX)),
        cellAt(Math.min(right, x + width2 + slackX))
      ];
      for (let row = firstRow; row <= lastRow; row++)
        for (let column = first; column <= last; column++) cells.add(`${column} ${row}`);
    }
    const placed = [];
    for (const cell of cells) {
      const [column, row] = cell.split(" ").map(Number);
      const box = { x: column * size, y: row * size, width: size, height: size };
      let inside = items.filter(
        (item) => overlaps(item.box, box) && item.cuts.every((cut) => cut.space !== space || overlaps(cut, box))
      );
      const cover = inside.findLastIndex((item) => item.solid && contains(item, box));
      if (cover > 0) inside = inside.slice(cover);
      if (inside.length === 0) continue;
      const flat = inside.length === 1 && !!inside[0].solid && contains(inside[0], box);
      const key = flat ? `flat ${inside[0].solid}` : `${cell} ${density} ${inside.map(hashOf).join(" ")}`;
      const drawn = flat ? box : trimmed(box, around(inside), density);
      let tile = this.#tiles.get(key);
      if (!tile) {
        tile = { id: newId(), used: 0 };
        this.#tiles.set(key, tile);
        this.#draw(tile.id, inside, drawn, density, flat);
      }
      tile.used = this.#clock;
      placed.push({ id: tile.id, ...drawn, inset: flat ? 0 : 1, density: shownAt });
    }
    return placed;
  }
  /** Draws one tile; `flat` is one colour all over, which takes a single texel. */
  #draw(id, items, box, density, flat) {
    const context = this.#context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, side + 2, side + 2);
    const edge = flat ? 0 : 1;
    for (const item of items) {
      context.setTransform(density, 0, 0, density, edge - box.x * density, edge - box.y * density);
      context.save();
      for (const cut of item.cuts) {
        if (cut.space !== item.space) continue;
        context.beginPath();
        context.roundRect(cut.x, cut.y, cut.width, cut.height, cut.radius);
        context.clip();
      }
      item.paint(context);
      context.restore();
    }
    const across = (length2) => flat ? 1 : Math.round(length2 * density) + 2;
    this.#renderer.setImage(id, context.canvas, across(box.width), across(box.height));
  }
};
var alone = (item) => Boolean(item.live ?? item.frost);
var contains = (item, box) => {
  const holds = (outer) => outer.x <= box.x && outer.y <= box.y && outer.x + outer.width >= box.x + box.width && outer.y + outer.height >= box.y + box.height;
  return holds(item.box) && item.cuts.every((cut) => cut.space !== item.space || cut.radius === 0 && holds(cut));
};
var around = (items) => ({
  left: Math.min(...items.map(({ box }) => box.x)),
  top: Math.min(...items.map(({ box }) => box.y)),
  right: Math.max(...items.map(({ box }) => box.x + box.width)),
  bottom: Math.max(...items.map(({ box }) => box.y + box.height))
});
function trimmed(box, to, density) {
  const texels = (length2) => Math.min(side, Math.max(0, length2 * density));
  const left = Math.floor(texels(to.left - box.x)) / density;
  const top = Math.floor(texels(to.top - box.y)) / density;
  const right = Math.ceil(texels(to.right - box.x)) / density;
  const bottom = Math.ceil(texels(to.bottom - box.y)) / density;
  return { x: box.x + left, y: box.y + top, width: right - left, height: bottom - top };
}
var cutsKey = (item, own) => item.cuts.filter((cut) => cut.space === item.space === own).map((cut) => [cut.space.id, cut.x, cut.y, cut.width, cut.height, cut.radius].join()).join(";");
var hashes = /* @__PURE__ */ new WeakMap();
function hashOf(item) {
  let hash = hashes.get(item);
  if (hash === void 0) hashes.set(item, hash = digest(`${item.key}${cutsKey(item, true)}`));
  return hash;
}
function digest(text) {
  let a = 3735928559;
  let b = 1103547991;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
  b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
function groups(entries, glass2) {
  const result = [];
  const above = [];
  let last;
  for (const entry of entries.toReversed()) {
    if (entry.kind === "glass") {
      const surface = glass2.get(entry.surface);
      if (!surface) continue;
      above.push({ ...surface, space: entry.space });
      result.push(entry);
      last = void 0;
      continue;
    }
    const { space } = entry;
    const box = space.outOf(entry.box);
    const near2 = {
      x: box.x - space.slackX,
      y: box.y - space.slackY,
      width: box.width + 2 * space.slackX,
      height: box.height + 2 * space.slackY
    };
    const shown = above.some(
      ({ id, region }) => id !== entry.except && (!entry.only || entry.only === id) && overlaps(region, near2)
    );
    if (!shown) continue;
    const signature = `${space.id} ${entry.opacity} ${entry.only} ${entry.except} ${entry.front} ${entry.content} ${cutsKey(entry, false)}`;
    if (last?.signature === signature && !alone(entry)) last.group.items.unshift(entry);
    else {
      const group = {
        items: [entry],
        under: above.filter(({ id }) => id !== entry.except && (!entry.only || entry.only === id))
      };
      result.push(group);
      last = alone(entry) ? void 0 : { signature, group };
    }
  }
  return result.reverse();
}

// src/capture/walk.ts
var skipped = /* @__PURE__ */ new Set([
  "SCRIPT",
  "STYLE",
  "LINK",
  "META",
  "TITLE",
  "HEAD",
  "NOSCRIPT",
  "TEMPLATE",
  "BR"
]);
var bleed = 64;
var Walk = class {
  #input;
  #regions;
  /** Whether something under glass moves by itself, and has to be shown every frame. */
  live = [];
  #top = new Set(document.querySelectorAll(":modal, :popover-open"));
  constructor(input) {
    this.#input = input;
    this.#regions = [...input.glass.values()].map((glass2) => glass2.region);
  }
  run() {
    const { root, spaces, backdrop } = this.#input;
    if (this.#regions.length === 0) return [];
    const space = spaces.root();
    const state = {
      space,
      cuts: [],
      opacity: 1,
      only: 0,
      except: 0,
      front: false,
      content: 0,
      zoom: 1,
      angle: 0,
      decorations: []
    };
    const page = { x: -1e6, y: -1e6, width: 2e6, height: 2e6 };
    const color = pageColor(root) ?? backdrop;
    const under = this.#fill(state, page, color);
    const fragments = [];
    const entries = [];
    this.#element(root, state, entries, fragments);
    const all = [under, ...stack(entries, fragments)];
    for (const element of this.#top) {
      const above = [];
      const style = getComputedStyle(element, "::backdrop");
      this.#top.delete(element);
      if (!isClear(style.backgroundColor))
        all.push({ ...this.#fill(state, page, style.backgroundColor), solid: void 0 });
      this.#element(element, state, all, above);
      all.push(...stack([], above));
    }
    return all;
  }
  #fill(state, box, color) {
    return {
      ...scope(state),
      kind: "item",
      box,
      key: `fill ${color}`,
      solid: color,
      paint(context) {
        context.fillStyle = color;
        context.fillRect(box.x, box.y, box.width, box.height);
      }
    };
  }
  /** Whether glass could show any of `box` in this space, now or after a little scrolling. */
  #seen(box, space) {
    const x = box.x - bleed - space.slackX;
    const y = box.y - bleed - space.slackY;
    const width2 = box.width + 2 * (bleed + space.slackX);
    const height2 = box.height + 2 * (bleed + space.slackY);
    const wide = { x, y, width: width2, height: height2 };
    return this.#regions.some((region) => overlaps(region, wide));
  }
  /** The same for a box in the space's own pixels. */
  #near(box, space) {
    return this.#seen(space.outOf(box), space);
  }
  #children(node, state, entries, fragments, style) {
    const parent = node.shadowRoot ?? node;
    let text;
    const nodes = node instanceof HTMLSlotElement ? node.assignedNodes({ flatten: true }) : [];
    for (const child of nodes.length > 0 ? nodes : parent.childNodes) {
      if (child instanceof Element) this.#element(child, state, entries, fragments);
      else if (child instanceof Text && child.data.trim() && style.visibility === "visible")
        this.#text(
          child,
          text ??= textStyle(style, state.decorations),
          state,
          entries,
          node,
          style
        );
    }
  }
  #element(element, outer, entries, fragments) {
    if (skipped.has(element.tagName) || element.hasAttribute("data-lg-ignore") || this.#top.has(element))
      return;
    const { spaces, glass: glass2, roles } = this.#input;
    const rect = element.getBoundingClientRect();
    const reach2 = spaces.reachOf(element, rect);
    if (reach2 && !this.#seen(reach2, outer.space)) return;
    const style = getComputedStyle(element);
    if (style.display === "none") return;
    const role = roles.get(element);
    const opacity = role?.only ? 1 : Number(style.opacity);
    const own = scaleAndAngle(style);
    const angle = outer.angle + own.angle;
    const space = spaces.of(element, style, outer.space, angle !== 0);
    if (opacity === 0 && !space.moving) return;
    if (style.contentVisibility === "hidden") return;
    const { position, zIndex } = style;
    const placed = position !== "static";
    let state = {
      ...outer,
      space,
      opacity: outer.opacity * (space.moving && space !== outer.space ? 1 : opacity),
      ...role,
      zoom: space !== outer.space && space.own ? 1 : outer.zoom * own.scale,
      angle,
      decorations: placed || style.display.startsWith("inline-") ? [] : outer.decorations,
      cuts: position === "fixed" ? [] : outer.cuts
    };
    state = { ...state, decorations: decorate(style, state.decorations) };
    const box = space.into(rect);
    const frosted = backdropFilterOf(style);
    const contextual = placed && zIndex !== "auto" || position === "fixed" || position === "sticky" || opacity < 1 || style.transform !== "none" || style.scale !== "none" || style.translate !== "none" || style.rotate !== "none" || style.filter !== "none" || style.isolation === "isolate" || style.mixBlendMode !== "normal" || frosted !== null || style.willChange === "transform" || style.containerType !== "normal";
    if (!placed && !contextual && zIndex === "auto") {
      this.#paint(element, box, style, state, entries, fragments);
      return;
    }
    const mine = [];
    const inner = [];
    fragments.push({ z: zIndex === "auto" ? 0 : Number(zIndex), entries: mine });
    this.#paint(
      element,
      box,
      style,
      state,
      mine,
      contextual ? inner : fragments,
      glass2.get(element)
    );
    if (contextual) mine.splice(0, mine.length, ...stack(mine, inner));
  }
  #paint(element, rect, style, state, entries, fragments, glass2) {
    const { space, zoom } = state;
    const visible = style.visibility === "visible";
    const [side2, size] = (element.getAttribute("data-lg-blur") ?? "").split(" ");
    const filter = size ? { radius: Number(size), color: unchanged } : backdropFilterOf(style);
    if (filter && visible && this.#near(rect, space)) {
      const frost = {
        radius: filter.radius * zoom,
        color: filter.color,
        side: blurSides[side2] ?? 0
      };
      const radius = Math.max(0, ...radiiOf(style, rect, zoom).map(([x]) => x));
      const cuts = [...state.cuts, { ...rect, space, radius }];
      entries.push({
        ...scope({ ...state, cuts }),
        kind: "item",
        box: rect,
        key: "frost",
        paint() {
        },
        frost
      });
    }
    if (size) return;
    if (style.display !== "contents" && visible) this.#box(element, rect, style, state, entries);
    if (glass2) entries.push({ kind: "glass", surface: glass2.id, space });
    if (visible && style.display === "list-item")
      this.#marker(element, rect, style, state, entries);
    if (visible) this.#pseudo(element, "::before", rect, style, state, entries);
    let inner = state;
    if (style.overflow !== "visible" || style.clipPath.startsWith("inset(")) {
      const borders = sides(style, "border").map((side3) => side3 * zoom);
      const box = this.#cut(rect, borders, style, zoom);
      const radii = growRadii(radiiOf(style, rect, zoom), -Math.max(...borders));
      const radius = Math.max(0, ...radii.map(([x, y]) => Math.min(x, y)));
      inner = { ...state, cuts: [...state.cuts, { ...snapped(box), space, radius }] };
    }
    const content = this.#input.spaces.content(element, style, space, state.angle !== 0);
    if (content !== space) inner = { ...inner, space: content, zoom: content.own ? 1 : zoom };
    if (element instanceof HTMLImageElement) this.#image(element, rect, style, state, entries);
    else if (element instanceof HTMLVideoElement || element instanceof HTMLCanvasElement)
      this.#live(element, rect, style, state, entries);
    else if (element instanceof SVGSVGElement) this.#drawing(element, rect, style, state, entries);
    else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement)
      this.#field(element, rect, style, { ...state, cuts: inner.cuts }, entries);
    else if (!(element instanceof HTMLIFrameElement))
      this.#children(element, inner, entries, fragments, style);
    if (visible) this.#pseudo(element, "::after", rect, style, state, entries);
  }
  #cut(rect, borders, style, zoom) {
    if (style.overflow !== "visible") {
      const box = inset(rect, borders);
      if (style.overflowX === "visible") return { ...box, x: -1e6, width: 2e6 };
      if (style.overflowY === "visible") return { ...box, y: -1e6, height: 2e6 };
      return box;
    }
    const [values = ""] = style.clipPath.slice(6, -1).split(" round ");
    const [top = "0px", right = top, bottom = top, left = right] = split(values, " ");
    const by = (value, basis) => length(value, basis / zoom) * zoom;
    return inset(rect, [
      by(top, rect.height),
      by(right, rect.width),
      by(bottom, rect.height),
      by(left, rect.width)
    ]);
  }
  /** Adds something painted in `box`, and up to `spread` around it. `paint` draws it there. */
  #add(state, entries, box, look, paint2, extra, spread = 0) {
    const { space, angle } = state;
    if (box.width <= 0 || box.height <= 0 || !this.#near(box, space)) return;
    const here = snapped(box);
    const { x, y, width: width2, height: height2 } = here;
    entries.push({
      ...scope(state),
      kind: "item",
      box: grow(angle ? turned(here, angle) : here, spread),
      key: `${x},${y},${width2},${height2} ${state.zoom} ${angle} ${look}`,
      paint(context) {
        if (!angle) return paint2(context, here);
        const cx = x + width2 / 2;
        const cy = y + height2 / 2;
        context.save();
        context.translate(cx, cy);
        context.rotate(angle);
        const [w, h] = unturned(width2, height2, angle);
        paint2(context, { x: -w / 2, y: -h / 2, width: w, height: h });
        context.restore();
      },
      ...extra
    });
  }
  #box(element, rect, style, state, entries) {
    const { zoom } = state;
    const image = style.backgroundImage;
    const color = style.backgroundColor;
    const widths = sides(style, "border");
    const lines2 = ["Top", "Right", "Bottom", "Left"].map((side2, index) => ({
      width: style[`border${side2}Style`] === "none" ? 0 : widths[index] * zoom,
      color: style[`border${side2}Color`],
      style: style[`border${side2}Style`]
    }));
    const bordered = lines2.some((line) => line.width > 0 && !isClear(line.color));
    const shadows = shadowsOf(style.boxShadow, zoom).filter((shadow) => !isClear(shadow.color));
    const clipsText = style.backgroundClip.includes("text");
    const filled = !clipsText && !isClear(color);
    const pictured = !clipsText && image !== "none";
    if (!filled && !bordered && shadows.length === 0 && !pictured) return;
    const isPage = element === document.body || element === document.documentElement;
    if (isPage && !bordered && !pictured && color === pageColor(this.#input.root)) return;
    const radii = radiiOf(style, rect, zoom);
    const images = pictured ? backgrounds(style, rect, zoom) : null;
    const spread = Math.max(
      0,
      ...shadows.map(
        (it) => it.inset ? 0 : it.blur + it.spread + Math.max(Math.abs(it.x), Math.abs(it.y))
      )
    );
    const look = [
      color,
      image,
      style.boxShadow,
      JSON.stringify(lines2),
      JSON.stringify(radii),
      images?.key
    ].join("|");
    const plain = filled && !bordered && !pictured && shadows.length === 0 && radii.length === 0 && !state.angle && isOpaque(color);
    this.#add(
      state,
      entries,
      rect,
      look,
      (context, box) => {
        const path = (at2, corners) => {
          context.beginPath();
          context.roundRect(
            at2.x,
            at2.y,
            at2.width,
            at2.height,
            corners.length ? corners.map(([x, y]) => ({ x, y })) : 0
          );
        };
        const scale = Math.hypot(context.getTransform().a, context.getTransform().b);
        const shade = (shadow, draw) => {
          context.save();
          context.shadowColor = shadow.color;
          context.shadowBlur = shadow.blur * scale;
          context.shadowOffsetX = (shadow.x + 9999) * scale;
          context.shadowOffsetY = shadow.y * scale;
          draw();
          context.restore();
        };
        for (const shadow of shadows.toReversed()) {
          if (shadow.inset) continue;
          context.save();
          context.beginPath();
          context.rect(box.x - 9e3, box.y - 9e3, 18e3 + box.width, 18e3 + box.height);
          context.roundRect(
            box.x,
            box.y,
            box.width,
            box.height,
            radii.length ? radii.map(([x, y]) => ({ x, y })) : 0
          );
          context.clip("evenodd");
          shade(shadow, () => {
            const by = shadow.spread;
            path(inset({ ...box, x: box.x - 9999 }, [-by, -by, -by, -by]), growRadii(radii, by));
            context.fill();
          });
          context.restore();
        }
        if (filled) {
          context.fillStyle = color;
          path(box, radii);
          context.fill();
        }
        const inside = inset(
          box,
          lines2.map((line) => line.width)
        );
        const innerRadii = growRadii(radii, -Math.max(...lines2.map((line) => line.width)));
        if (images) {
          context.save();
          path(box, radii);
          context.clip();
          images.paint(context, box);
          context.restore();
        }
        for (const shadow of shadows) {
          if (!shadow.inset) continue;
          context.save();
          path(inside, innerRadii);
          context.clip();
          shade(shadow, () => {
            const by = shadow.spread;
            const hole = inset({ ...inside, x: inside.x - 9999 }, [by, by, by, by]);
            const corners = growRadii(innerRadii, -by);
            context.beginPath();
            context.rect(hole.x - 999, hole.y - 999, hole.width + 1998, hole.height + 1998);
            context.roundRect(
              hole.x,
              hole.y,
              hole.width,
              hole.height,
              corners.length ? corners.map(([x, y]) => ({ x, y })) : 0
            );
            context.fill("evenodd");
          });
          context.restore();
        }
        if (bordered) paintBorder(context, box, inside, radii, innerRadii, lines2);
      },
      plain ? { solid: style.backgroundColor } : void 0,
      spread
    );
  }
  /** `::before` and `::after` that are placed boxes: scrims, dots, underlines. */
  #pseudo(element, which, rect, parent, state, entries) {
    const style = getComputedStyle(element, which);
    if (style.content === "none" || style.content === "normal" || style.display === "none") return;
    if (style.position !== "absolute" || parent.position === "static" || style.visibility !== "visible")
      return;
    const { zoom } = state;
    const inside = inset(
      rect,
      sides(parent, "border").map((side2) => side2 * zoom)
    );
    const box = {
      x: inside.x + px(style.left) * zoom,
      y: inside.y + px(style.top) * zoom,
      width: px(style.width) * zoom,
      height: px(style.height) * zoom
    };
    if (style.transform !== "none") {
      const { e, f } = new DOMMatrixReadOnly(style.transform);
      box.x += e * zoom;
      box.y += f * zoom;
    }
    const opacity = Number(style.opacity);
    if (opacity > 0)
      this.#box(element, box, style, { ...state, opacity: state.opacity * opacity }, entries);
  }
  /** The dot or number beside a list item. */
  #marker(element, rect, style, state, entries) {
    const type = style.listStyleType;
    if (type === "none" || style.listStylePosition === "inside") return;
    const { zoom } = state;
    const look = textStyle(getComputedStyle(element, "::marker"), []);
    const dots = { disc: "•", circle: "◦", square: "▪" };
    const number = [...element.parentElement.children].indexOf(element) + (Number(element.parentElement.getAttribute("start")) || 1);
    const text = dots[type] ?? `${number}.`;
    const width2 = measure(text, look) * zoom;
    const height2 = (px(style.lineHeight) || look.size * 1.2) * zoom;
    const x = rect.x - width2 - look.size * 0.5 * zoom;
    const y = rect.y + px(style.paddingTop) * zoom;
    this.#add(
      state,
      entries,
      { x, y, width: width2, height: height2 },
      `${text}|${look.key}`,
      (context, box) => paintLine(context, { ...box, text }, look, zoom)
    );
  }
  #text(node, text, state, entries, parent, style) {
    const gradient = style.backgroundClip.includes("text") && isGradient(style.backgroundImage) ? style.backgroundImage : "";
    if (isClear(text.color) && !gradient && text.shadows.length === 0) return;
    const { zoom } = state;
    const frame = state.space.into(parent.getBoundingClientRect());
    for (const line of linesOf(node, text, state.space, zoom)) {
      if (!line.text) continue;
      let { text: shown, width: width2 } = line;
      if (style.textOverflow === "ellipsis" && line.x + line.width > frame.x + frame.width + 1) {
        width2 = frame.x + frame.width - line.x - px(style.paddingRight) * zoom;
        shown = ellipsize(shown, text, width2 / zoom);
      }
      this.#add(
        state,
        entries,
        { ...line, width: width2 },
        `${shown}|${text.key}|${gradient}`,
        (context, box) => {
          const fill = gradient ? {
            css: gradient,
            box: {
              x: box.x + frame.x - line.x,
              y: box.y + frame.y - line.y,
              width: frame.width,
              height: frame.height
            }
          } : void 0;
          paintLine(context, { ...box, text: shown }, text, zoom, fill);
        },
        {
          box: grow(
            line,
            text.size * 0.4 + Math.max(0, ...text.shadows.map((it) => it.blur + Math.abs(it.y)))
          )
        }
      );
    }
  }
  #content(rect, style, zoom) {
    const borders = sides(style, "border");
    return inset(
      rect,
      sides(style, "padding").map((side2, index) => (side2 + borders[index]) * zoom)
    );
  }
  #image(image, rect, style, state, entries) {
    const source = style.visibility === "visible" && pictureOf(image);
    if (!source) return;
    const radii = radiiOf(style, rect, state.zoom);
    this.#add(
      state,
      entries,
      rect,
      `${image.currentSrc}|${style.objectFit}|${style.objectPosition}|${JSON.stringify(radii)}`,
      (context, box) => {
        const content = this.#content(box, style, state.zoom);
        const at2 = fitted(style, content, image.naturalWidth, image.naturalHeight);
        context.save();
        context.beginPath();
        context.roundRect(
          content.x,
          content.y,
          content.width,
          content.height,
          radii.length ? radii.map(([x, y]) => ({ x, y })) : 0
        );
        context.clip();
        context.drawImage(source, at2.x, at2.y, at2.width, at2.height);
        context.restore();
      }
    );
  }
  #live(element, rect, style, state, entries) {
    const { width: width2, height: height2 } = sizeOf(element);
    if (width2 === 0 || height2 === 0 || !isOpen(element) || !this.#near(rect, state.space)) return;
    const content = this.#content(rect, style, state.zoom);
    const { space } = state;
    const radius = Math.max(0, ...radiiOf(style, rect, state.zoom).map(([x]) => x));
    this.live.push(element);
    const cut = { ...content, space, radius };
    const box = fitted(style, content, width2, height2);
    entries.push({
      ...scope({ ...state, cuts: [...state.cuts, cut] }),
      kind: "item",
      box,
      key: "live",
      paint() {
      },
      live: element
    });
  }
  #drawing(svg, rect, style, state, entries) {
    if (style.visibility !== "visible" || !this.#near(rect, state.space)) return;
    const source = drawing(svg, style);
    if (!source) return;
    this.#add(state, entries, rect, source.src, (context, box) => {
      const content = this.#content(box, style, state.zoom);
      context.drawImage(source, content.x, content.y, content.width, content.height);
    });
  }
  #field(field, rect, style, state, entries) {
    if (style.visibility !== "visible") return;
    if (field instanceof HTMLInputElement && /^(checkbox|radio|range|file|color|hidden)$/.test(field.type))
      return;
    const empty = field.value === "";
    const placeholder = "placeholder" in field ? field.placeholder : "";
    let value = field instanceof HTMLSelectElement ? field.selectedOptions[0]?.text ?? "" : field.value || placeholder;
    if (!value) return;
    if (!empty && field instanceof HTMLInputElement && field.type === "password")
      value = "•".repeat(value.length);
    const look = textStyle(
      empty && placeholder ? getComputedStyle(field, "::placeholder") : style,
      []
    );
    const { zoom } = state;
    const content = this.#content(rect, style, zoom);
    const lineHeight = (px(style.lineHeight) || look.size * 1.2) * zoom;
    const many = field instanceof HTMLTextAreaElement;
    for (const [index, raw] of (many ? value.split("\n") : [value]).entries()) {
      const y = many ? content.y + index * lineHeight - field.scrollTop * zoom : content.y + (content.height - lineHeight) / 2;
      const text = displayText(raw, look);
      if (!text) continue;
      this.#add(
        state,
        entries,
        { ...content, y, height: lineHeight },
        `${text}|${look.key}`,
        (context, box) => paintLine(context, { ...box, text }, look, zoom)
      );
    }
  }
};
var unchanged = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
var blurSides = { top: 1, right: 2, bottom: 3, left: 4 };
var scope = ({ space, cuts, opacity, only, except, front, content }) => ({
  space,
  cuts,
  opacity,
  only,
  except,
  front,
  content
});
var snapped = ({ x, y, width: width2, height: height2 }) => {
  const snap = (value) => Math.round(value * 16) / 16;
  return { x: snap(x), y: snap(y), width: snap(width2), height: snap(height2) };
};
var grow = (box, by) => inset(box, [-by, -by, -by, -by]);
function pageColor(root) {
  for (const element of [root.ownerDocument.documentElement, root.ownerDocument.body]) {
    const { backgroundColor } = getComputedStyle(element);
    if (!isClear(backgroundColor)) return backgroundColor;
  }
  return void 0;
}
function stack(content, fragments) {
  const sorted = fragments.toSorted((a, b) => a.z - b.z);
  const split2 = sorted.findIndex((fragment) => fragment.z >= 0);
  const behind = split2 < 0 ? sorted : sorted.slice(0, split2);
  const front = split2 < 0 ? [] : sorted.slice(split2);
  return [...behind.flatMap((it) => it.entries), ...content, ...front.flatMap((it) => it.entries)];
}
function turned(box, angle) {
  return grow(box, Math.abs(Math.sin(angle)) * 4);
}
function unturned(width2, height2, angle) {
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  const d = c * c - s * s;
  if (Math.abs(d) < 0.05) return [width2 / (c + s), height2 / (c + s)];
  return [(width2 * c - height2 * s) / d, (height2 * c - width2 * s) / d];
}
function paintBorder(context, box, inside, radii, innerRadii, lines2) {
  const corners = (list) => list.length ? list.map(([x, y]) => ({ x, y })) : 0;
  const first = lines2[0];
  const uniform = lines2.every((line) => line.color === first.color && line.style === first.style);
  if (uniform && first.style !== "dashed" && first.style !== "dotted") {
    context.fillStyle = first.color;
    context.beginPath();
    context.roundRect(box.x, box.y, box.width, box.height, corners(radii));
    context.roundRect(inside.x, inside.y, inside.width, inside.height, corners(innerRadii));
    context.fill("evenodd");
    return;
  }
  context.save();
  context.beginPath();
  context.roundRect(box.x, box.y, box.width, box.height, corners(radii));
  context.clip();
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const edges = [
    [box.x, box.y, right, box.y],
    [right, box.y, right, bottom],
    [right, bottom, box.x, bottom],
    [box.x, bottom, box.x, box.y]
  ];
  for (const [index, line] of lines2.entries()) {
    if (line.width <= 0) continue;
    const [x0, y0, x1, y1] = edges[index];
    context.strokeStyle = line.color;
    context.lineWidth = line.width * 2;
    context.setLineDash(
      line.style === "dashed" ? [line.width * 2, line.width * 2] : line.style === "dotted" ? [line.width, line.width] : []
    );
    context.beginPath();
    context.moveTo(x0, y0);
    context.lineTo(x1, y1);
    context.stroke();
  }
  context.restore();
}
function backgrounds(style, rect, zoom) {
  const list = (value) => split(value, ",");
  const [sizes, xs, ys, repeats, origins] = [
    list(style.backgroundSize),
    list(style.backgroundPositionX),
    list(style.backgroundPositionY),
    list(style.backgroundRepeat),
    list(style.backgroundOrigin)
  ];
  const borders = sides(style, "border");
  const paddings = sides(style, "padding");
  const layers = list(style.backgroundImage).map((image, index) => {
    const from = (values) => values[index % values.length];
    const url = /^url\(["']?(.*?)["']?\)$/s.exec(image)?.[1];
    return {
      image,
      size: from(sizes),
      x: from(xs),
      y: from(ys),
      repeat: from(repeats),
      origin: from(origins),
      source: url ? picture(url) : null
    };
  }).filter((layer) => layer.source || isGradient(layer.image));
  return {
    key: `${layers.map((layer) => layer.source?.src ?? "").join()} ${style.backgroundSize} ${style.backgroundPosition} ${style.backgroundRepeat} ${rect.width}`,
    paint(context, box) {
      for (const layer of layers.toReversed()) {
        const { source } = layer;
        const edge = layer.origin === "border-box" ? [0, 0, 0, 0] : layer.origin === "content-box" ? borders.map((side2, i) => side2 + paddings[i]) : borders;
        const area = inset(
          box,
          edge.map((side2) => side2 * zoom)
        );
        const natural = {
          width: (source?.naturalWidth || area.width) * (source ? zoom : 1),
          height: (source?.naturalHeight || area.height) * (source ? zoom : 1)
        };
        let width2;
        let height2;
        if (layer.size === "cover" || layer.size === "contain") {
          const fit = layer.size === "cover" ? Math.max : Math.min;
          const scale = source ? fit(area.width / natural.width, area.height / natural.height) : 1;
          width2 = natural.width * scale;
          height2 = natural.height * scale;
        } else {
          const [w = "auto", h = "auto"] = split(layer.size, " ");
          const along = (value, basis) => length(value, basis / zoom) * zoom;
          width2 = w === "auto" ? h === "auto" || !source ? natural.width : along(h, area.height) * natural.width / natural.height : along(w, area.width);
          height2 = h === "auto" ? w === "auto" || !source ? natural.height : width2 * natural.height / natural.width : along(h, area.height);
        }
        if (width2 < 0.5 || height2 < 0.5) continue;
        const place = (value, basis, size) => length(value, (basis - size) / zoom) * zoom;
        const x = area.x + place(layer.x, area.width, width2);
        const y = area.y + place(layer.y, area.height, height2);
        const [repeatX, repeatY = repeatX] = { "repeat-x": ["repeat", "no-repeat"], "repeat-y": ["no-repeat", "repeat"] }[layer.repeat] ?? layer.repeat.split(" ");
        const startX = repeatX === "no-repeat" ? x : x - Math.ceil((x - box.x) / width2) * width2;
        const startY = repeatY === "no-repeat" ? y : y - Math.ceil((y - box.y) / height2) * height2;
        const endX = repeatX === "no-repeat" ? x + width2 : box.x + box.width;
        const endY = repeatY === "no-repeat" ? y + height2 : box.y + box.height;
        const pattern = (endX - startX) / width2 * ((endY - startY) / height2) > 16;
        const draw = (to, at2) => {
          if (source) to.drawImage(source, at2.x, at2.y, at2.width, at2.height);
          else paintGradient(to, layer.image, at2);
        };
        if (pattern) {
          const density = context.getTransform().a;
          const tile = new OffscreenCanvas(
            Math.max(1, Math.round(width2 * density)),
            Math.max(1, Math.round(height2 * density))
          );
          const tileContext = tile.getContext("2d");
          tileContext.scale(tile.width / width2, tile.height / height2);
          draw(tileContext, { x: 0, y: 0, width: width2, height: height2 });
          const fill = context.createPattern(tile, "repeat");
          fill.setTransform(
            new DOMMatrix().translate(startX, startY).scale(width2 / tile.width, height2 / tile.height)
          );
          context.fillStyle = fill;
          context.fillRect(startX, startY, endX - startX, endY - startY);
          continue;
        }
        for (let top = startY; top < endY - 0.01; top += height2)
          for (let left = startX; left < endX - 0.01; left += width2)
            draw(context, { x: left, y: top, width: width2, height: height2 });
      }
    }
  };
}

// src/optics/recipe.ts
var fields = [
  // The ray through the bevel: how far it is bent, and how wide the bevel is.
  "innerAmount",
  "innerHeight",
  // A second ray, mixed in over the last point of the edge.
  "outerAmount",
  "outerHeight",
  "outerOpacity",
  // Blur of the bent backdrop: a radius, and its share at four depths from the edge.
  "blur",
  "blurDepth",
  "blurAt0",
  "blurAt1",
  "blurAt2",
  "blurAt3",
  // An unbent, blurred fill that lifts (light) or lowers (dark) the backdrop's contrast.
  "fillBlur",
  "fillDarken",
  "fillLighten",
  "fillNormal",
  // The face's tone: luma is mapped to black..white, chroma is scaled, white is laid over.
  "faceWhite",
  "faceBlack",
  "faceSaturation",
  "faceVeil",
  "maxLuma",
  // Colour bleeding in from beyond the edge, on large glass.
  "bleed",
  "bleedBlur",
  "bleedOpacity",
  "bleedWhite",
  "bleedBlack",
  "bleedSaturation",
  "bleedDarkens",
  /** How far refraction leans from the edge's normal towards the centre. */
  "ovalization",
  // The soft inner shadow.
  "ringWidth",
  "ringBlur",
  "ringOffset",
  "ringOpacity",
  "ringMask",
  // The drop shadow.
  "shadowOpacity",
  "shadowRadius",
  "shadowOffset",
  "shadowRed",
  "shadowGreen",
  "shadowBlue",
  "shadowAlpha",
  // The hairline around the edge, from the left and right.
  "rimAmount",
  "rimHeight",
  "rimSpread",
  "rimOffset",
  "rimBias",
  // The highlight along the top and bottom.
  "highlight",
  "highlightSpread",
  // It brightens what is under it: chroma and luma scaled, then lifted.
  "highlightSaturation",
  "highlightGain",
  "highlightLift",
  // Lenses only: colour fringes; how what is behind them is drawn in from around; and how the
  // control's own labels bend, once by themselves and once with the glass.
  "fringe",
  "fringeAngle",
  "fringeBand",
  "warpAmount",
  "warpHeight",
  "labelAmount",
  "labelHeight",
  "contentAmount",
  "contentHeight",
  // Ours: a colour wash (straight rgb and amount), light under a finger, and the whole's opacity.
  "tintRed",
  "tintGreen",
  "tintBlue",
  "tintAmount",
  /** How much the light under a finger multiplies what is there, up to white. */
  "glowGain",
  "glow",
  "glowFill",
  "glowX",
  "glowY",
  "glowRadius",
  "opacity",
  /** 1 where the backdrop is drawn at the display's own resolution. */
  "sharp"
];
var recipeLength = fields.length;
var at = Object.fromEntries(fields.map((name, index) => [name, index]));
function pack(recipe) {
  return Float32Array.from(fields, (name) => recipe[name]);
}
function mixRecipes(from, to, amount) {
  if (amount <= 0) return from;
  return from.map((value, index) => value + (to[index] - value) * amount);
}
var { PI: PI2, min: min3, max: max3 } = Math;
var clamp01 = (value) => min3(1, max3(0, value));
var lerp = (a, b, t) => a + (b - a) * t;
var none = {
  ...Object.fromEntries(fields.map((name) => [name, 0])),
  innerHeight: 1,
  outerHeight: 1,
  blurDepth: -10,
  blurAt0: 1,
  blurAt1: 1,
  blurAt2: 1,
  blurAt3: 1,
  faceWhite: 1,
  faceSaturation: 1,
  maxLuma: 1,
  bleedWhite: 1,
  bleedSaturation: 1,
  ringBlur: 1,
  ringMask: 1,
  shadowRadius: 1,
  shadowOffset: 8,
  shadowAlpha: 1,
  rimAmount: 0.4,
  rimSpread: 5 * PI2 / 12,
  highlightSpread: 80 * PI2 / 180,
  highlightSaturation: 1.1765,
  highlightGain: 0.9118,
  highlightLift: 0.1471,
  fringeAngle: PI2 / 2,
  fringeBand: 1,
  warpHeight: 1,
  contentHeight: 1,
  glowGain: 1.67,
  opacity: 1,
  sharp: 1
};
function rim(pixelRatio) {
  const pixel = 1 / pixelRatio;
  return pixel < 0.5 ? { rimHeight: 1.6 * pixel, rimOffset: -1.6 * pixel, rimBias: -0.3 } : { rimHeight: pixel, rimOffset: -pixel, rimBias: -0.25 };
}
var highlightSpread = (side2) => lerp(80 * PI2 / 180, PI2 / 2, clamp01((side2 - 96) / 96));
function regular(side2, dark, pixelRatio) {
  const large = clamp01((side2 - 64) / 96);
  return {
    ...none,
    ...rim(pixelRatio),
    innerAmount: -min3(side2 / 2, 60),
    innerHeight: min3(side2 / 4, 20),
    outerAmount: max3(16, side2 / 4),
    outerHeight: max3(16, side2 / 5),
    outerOpacity: 0.6,
    blur: 5,
    blurDepth: -side2 / 2,
    blurAt0: 0.8 * large,
    blurAt1: 0.4 * large,
    blurAt2: 0.5,
    blurAt3: 1,
    fillBlur: 8,
    fillDarken: dark ? 0.9 : 0,
    fillLighten: dark ? 0 : 0.9,
    fillNormal: 0.5,
    faceWhite: dark ? 1.125 : 1.03,
    faceBlack: dark ? 0.125 : 0.4,
    faceSaturation: dark ? 1.3 : 1.2,
    faceVeil: dark ? 0 : 0.2,
    maxLuma: dark ? max3(0.35, 0.6 * (1 - large)) : 0.94,
    bleed: 0.35 * side2,
    bleedBlur: large > 0 ? min3(0.35 * side2, 160) : 0,
    bleedOpacity: (dark ? 0.8 : 0.5) * large,
    bleedWhite: dark ? 0.5 : 1,
    bleedBlack: dark ? 0.125 : 0.9,
    bleedSaturation: dark ? 1 : 1.2,
    bleedDarkens: dark ? 0 : 1,
    ovalization: large > 0 ? 0.5 : 0,
    ringWidth: 4,
    ringBlur: 5,
    ringOffset: 8,
    ringOpacity: 0.06,
    ringMask: 1,
    shadowOpacity: lerp(0.04, dark ? 0.6 : 0.4, large),
    shadowRadius: lerp(4, 24, large),
    shadowAlpha: 0.3,
    rimSpread: dark ? 5 * PI2 / 12 : 106 * PI2 / 180,
    highlight: 1,
    highlightSpread: highlightSpread(side2),
    glowGain: dark ? 4 : 1.67,
    sharp: 0
  };
}
function clear(side2, pixelRatio) {
  return {
    ...none,
    ...rim(pixelRatio),
    innerAmount: -min3(0.65 * side2, 60),
    innerHeight: min3(0.36 * side2, 20),
    outerAmount: 0.2 * side2,
    outerHeight: 0.125 * side2,
    blur: 0.75,
    blurDepth: -side2 / 2,
    blurAt0: 1,
    blurAt1: 0.5,
    blurAt2: 0.5,
    blurAt3: 1,
    faceWhite: 1.08,
    faceBlack: 0.125,
    faceSaturation: 1.06,
    ringMask: 0,
    shadowAlpha: 0.1,
    highlight: 1,
    highlightSpread: highlightSpread(side2),
    highlightSaturation: 1.3333,
    highlightGain: 1.2667,
    highlightLift: 0.2
  };
}
function lifted(side2, kind, dark, pixelRatio) {
  const knob = kind !== "lens";
  return {
    ...none,
    innerAmount: -min3((knob ? 0.3 : 0.15) * side2, 60),
    innerHeight: min3((knob ? 0.18 : 0.1) * side2, 20),
    faceBlack: knob ? 0.1 : 0,
    bleedDarkens: dark ? 0 : 1,
    ringWidth: 4,
    ringBlur: 3,
    ringOffset: 8,
    ringOpacity: knob ? dark ? 0.4 : 0.15 : 0.1,
    ringMask: 0,
    shadowOpacity: knob ? 18e-4 : 1e-3,
    shadowRadius: 8,
    shadowOffset: 7,
    rimAmount: 0.5,
    rimHeight: 1,
    rimSpread: 2 * PI2 / 3,
    rimOffset: -2 / pixelRatio,
    rimBias: rim(pixelRatio).rimBias,
    highlight: 1,
    highlightSpread: highlightSpread(side2),
    fringe: knob ? 0 : side2 / 19,
    fringeAngle: -PI2 / 12,
    fringeBand: 14,
    // Everything but a slider's thumb shows a little of what is around it.
    warpAmount: kind === "thumb" ? 0 : 9,
    warpHeight: 36,
    labelAmount: -17.5,
    labelHeight: 11.2,
    contentAmount: knob ? 0 : -0.2 * side2,
    contentHeight: knob ? 1 : 0.16 * side2
  };
}
function recipeFor(material, options) {
  const key = `${material} ${options.side} ${options.dark} ${options.pixelRatio}`;
  let recipe = recipes.get(key);
  if (!recipe) {
    if (recipes.size > 200) recipes.clear();
    recipes.set(key, recipe = make(material, options));
  }
  return recipe;
}
var recipes = /* @__PURE__ */ new Map();
function make(material, { side: side2, dark, pixelRatio }) {
  switch (material) {
    case "regular":
      return pack(regular(side2, dark, pixelRatio));
    case "clear":
      return pack(clear(side2, pixelRatio));
    default:
      return pack(lifted(side2, material, dark, pixelRatio));
  }
}
var lowered = {
  lens: pack(none),
  knob: pack({ ...none, blur: 6, warpAmount: 50, warpHeight: 36 }),
  thumb: pack({ ...none, blur: 6 })
};
function outset(recipe) {
  const shadow = recipe[at.shadowOpacity] > 2e-3 ? recipe[at.shadowRadius] * 1.7 + recipe[at.shadowOffset] : 0;
  const ring = recipe[at.ringMask] < 1 && recipe[at.ringOpacity] > 0 ? recipe[at.ringBlur] * 2 + recipe[at.ringOffset] + recipe[at.ringWidth] : 0;
  return Math.ceil(max3(shadow, ring, 2));
}
function reach(recipe) {
  const bleed2 = recipe[at.bleedOpacity] > 0 ? recipe[at.bleed] : 0;
  const outer = recipe[at.outerOpacity] > 0 ? recipe[at.outerAmount] : 0;
  const blurred = max3(recipe[at.blur], recipe[at.fillBlur], recipe[at.bleedBlur] / 2);
  return max3(bleed2, outer) + 2 * blurred + 2;
}

// src/optics/area.ts
var shapeSize = 8;
function backdropDensity(recipe, pixelRatio) {
  if (recipe[at.sharp] > 0.5) return pixelRatio;
  return recipe[at.blurAt0] > 0.4 ? 0.75 : Math.min(1.5, Math.max(1, pixelRatio));
}
function pageDensity(recipe, pixelRatio) {
  const density = backdropDensity(recipe, pixelRatio);
  return density < 1 ? 2 * density : density;
}
function backdropArea(frame, pixelRatio) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const { shapes } = frame;
  for (let index = 0; index < shapes.length; index += shapeSize) {
    left = Math.min(left, shapes[index] - shapes[index + 2]);
    right = Math.max(right, shapes[index] + shapes[index + 2]);
    top = Math.min(top, shapes[index + 1] - shapes[index + 3]);
    bottom = Math.max(bottom, shapes[index + 1] + shapes[index + 3]);
  }
  const margin = reach(frame.recipe);
  const density = backdropDensity(frame.recipe, pixelRatio);
  const snap = (value) => Math.floor(value * density) / density;
  return {
    x: snap(frame.x + (frame.originX + left - margin) * frame.scaleX),
    y: snap(frame.y + (frame.originY + top - margin) * frame.scaleY),
    width: Math.ceil((right - left + 2 * margin) * frame.scaleX) + 2,
    height: Math.ceil((bottom - top + 2 * margin) * frame.scaleY) + 2
  };
}

// src/render/page.ts
var spaceSize = 5;

// src/optics/color.ts
var lumaWeights = [0.2126, 0.7152, 0.0722];
function toneMatrix(white, black, saturation, veil) {
  const keep = 1 - veil;
  const matrix = new Float32Array(12);
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++)
      matrix[row * 4 + column] = keep * (lumaWeights[column] * (white - black - saturation) + (row === column ? saturation : 0));
    matrix[row * 4 + 3] = keep * black + veil;
  }
  return matrix;
}
function shifted(color, vividness, lightness) {
  const high = Math.max(...color);
  const low = Math.min(...color);
  const light = (high + low) / 2;
  const chroma = high - low;
  const range2 = (at2) => 1 - Math.abs(2 * at2 - 1);
  const goal = light * lightness;
  const scale = vividness * range2(goal) / Math.max(range2(light), 1e-6);
  return color.map((channel) => goal + (chroma > 0 ? (channel - light) * scale : 0));
}
function tintMatrix(red, green, blue, dark) {
  const color = [red, green, blue];
  const high = Math.max(...color);
  const matrix = new Float32Array(12);
  if (high - Math.min(...color) < 1 / 512) {
    const white = Math.max(high + (1 - high) * 0.8, 1 / 256);
    const black = Math.min(high * 0.2, 255 / 256);
    for (let row = 0; row < 3; row++) {
      matrix[row * 5] = 0.25 / white / (1 - black);
      matrix[row * 4 + 3] = (0.75 * high / white + 1 - 1 / white) / (1 - black);
    }
    return matrix;
  }
  const from = 0.15;
  const to = dark ? 0.75 : 1;
  const deep = dark ? color : shifted(color, 1.2, 0.6).map((it) => Math.min(1, Math.max(0, it)));
  const pale = dark ? shifted(color, 0.95, 1.1) : color;
  for (let row = 0; row < 3; row++) {
    const slope = (pale[row] - deep[row]) / (to - from);
    for (let column = 0; column < 3; column++)
      matrix[row * 4 + column] = slope * lumaWeights[column];
    matrix[row * 4 + 3] = deep[row] - slope * from;
  }
  return matrix;
}

// src/render/blur.frag?raw
var blur_default = "#version 300 es\n// One level of the blur chain: a 13 tap diamond over the level above, whose repeated use is a\n// Gaussian. The weights are QuartzCore's.\nprecision highp float;\nuniform sampler2D uImage;\nuniform vec2 uTexel;\nuniform float uLevel;\nin vec2 vUnit;\nout vec4 color;\nvec4 tap(float x, float y) { return textureLod(uImage, vUnit + vec2(x, y) * uTexel, uLevel); }\nvoid main() {\n  color = tap(0.0, 0.0) * 0.105004\n    + (tap(-1.0, 0.0) + tap(1.0, 0.0) + tap(0.0, -1.0) + tap(0.0, 1.0)) * 0.089989\n    + (tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0)) * 0.077120\n    + (tap(-2.0, 0.0) + tap(2.0, 0.0) + tap(0.0, -2.0) + tap(0.0, 2.0)) * 0.056640;\n}\n";

// src/render/frost.frag?raw
var frost_default = "#version 300 es\n// What an element that filters the page behind it does to a backdrop, by `backdrop-filter` or as\n// GlassProgressiveBlur. Copies the rest.\nprecision highp float;\nuniform sampler2D uImage;\n// The element's box in target pixels, and the centre, half size and corners of what shows of it.\nuniform vec4 uBox;\nuniform vec4 uClip;\nuniform float uClipRadius;\nuniform float uOpacity;\n// The blur's radius in target pixels, and where it comes from: 0 all over, or from the top,\n// right, bottom or left.\nuniform float uBlur;\nuniform int uSide;\nuniform vec4 uColor[3];\nin vec2 vUnit;\nout vec4 color;\n\n// GlassProgressiveBlur's five blurs, each reaching less far than the one before.\nconst float share[5] = float[](0.0625, 0.125, 0.25, 0.5, 1.0);\nconst float reach[5] = float[](1.0, 0.82, 0.66, 0.5, 0.36);\n\nvoid main() {\n  vec2 q = abs(gl_FragCoord.xy - uClip.xy) - uClip.zw + uClipRadius;\n  float distance = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uClipRadius;\n  float inside = clamp(0.5 - distance, 0.0, 1.0) * uOpacity;\n  float radius = uBlur;\n  if (uSide > 0) {\n    vec2 depth = (gl_FragCoord.xy - uBox.xy) / uBox.zw;\n    float away = uSide == 1 ? depth.y : uSide == 2 ? 1.0 - depth.x : uSide == 3 ? 1.0 - depth.y : depth.x;\n    float sum = 0.0;\n    for (int i = 0; i < 5; i++) {\n      float part = share[i] * (1.0 - smoothstep(0.0, reach[i], away));\n      sum += part * part;\n    }\n    radius *= sqrt(sum);\n  }\n  float texels = radius * 1.6;\n  float level = max(0.0, log2(texels < 2.0 ? texels * 0.5 + 1.0 : texels));\n  vec4 soft = textureLod(uImage, vUnit, level);\n  vec4 c = vec4(soft.rgb / max(soft.a, 1e-4), 1.0);\n  c.rgb = clamp(vec3(dot(uColor[0], c), dot(uColor[1], c), dot(uColor[2], c)), 0.0, 1.0);\n  color = mix(textureLod(uImage, vUnit, 0.0), vec4(c.rgb * soft.a, soft.a), inside);\n}\n";

// src/render/gl.ts
var Program = class {
  #gl;
  #program;
  #parallel;
  #uniforms;
  constructor(gl, vertex, fragment) {
    this.#gl = gl;
    this.#parallel = gl.getExtension("KHR_parallel_shader_compile");
    this.#program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.#program, shader);
    }
    gl.linkProgram(this.#program);
  }
  get ready() {
    const { COMPLETION_STATUS_KHR: done } = this.#parallel ?? {};
    return !done || this.#gl.getProgramParameter(this.#program, done);
  }
  #link() {
    const gl = this.#gl;
    if (!gl.getProgramParameter(this.#program, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(this.#program).map((it) => gl.getShaderInfoLog(it));
      throw new Error(`Shader failed: ${logs.join(" ")} ${gl.getProgramInfoLog(this.#program)}`);
    }
    const uniforms = /* @__PURE__ */ new Map();
    const count2 = gl.getProgramParameter(this.#program, gl.ACTIVE_UNIFORMS);
    for (let index = 0; index < count2; index++) {
      const { name, type } = gl.getActiveUniform(this.#program, index);
      const location = gl.getUniformLocation(this.#program, name);
      uniforms.set(name.replace("[0]", ""), { location, type });
    }
    return uniforms;
  }
  /** Draws one rectangle. */
  draw(uniforms) {
    const gl = this.#gl;
    this.#uniforms ??= this.#link();
    gl.useProgram(this.#program);
    for (const [name, value] of Object.entries(uniforms)) {
      const uniform = this.#uniforms.get(name);
      if (!uniform) continue;
      const { location, type } = uniform;
      if (typeof value === "number") {
        if (type === gl.FLOAT) gl.uniform1f(location, value);
        else gl.uniform1i(location, value);
      } else if (type === gl.FLOAT) gl.uniform1fv(location, value);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, value);
      else gl.uniform4fv(location, value);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
};
function createTarget(gl, width2, height2, levels = 1) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, width2, height2);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR
  );
  const framebuffers = Array.from({ length: levels }, (_, level) => {
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, level);
    return framebuffer;
  });
  return { texture, width: width2, height: height2, levels, framebuffers };
}
function deleteTarget(gl, target) {
  gl.deleteTexture(target.texture);
  for (const framebuffer of target.framebuffers) gl.deleteFramebuffer(framebuffer);
}
var TargetPool = class {
  #gl;
  #targets = /* @__PURE__ */ new Map();
  #clock = 0;
  constructor(gl) {
    this.#gl = gl;
  }
  /** `other` is one of the same size that is still in use. */
  get(width2, height2, levels, other) {
    const size = `${width2} ${height2} ${levels}`;
    const key = other && this.#targets.get(size)?.target === other ? `${size} other` : size;
    let entry = this.#targets.get(key);
    if (!entry) {
      entry = { target: createTarget(this.#gl, width2, height2, levels), used: 0 };
      this.#targets.set(key, entry);
    }
    entry.used = this.#clock;
    return entry.target;
  }
  /** Lets go of sizes that haven't been drawn for a while. */
  sweep() {
    this.#clock++;
    for (const [key, { target, used }] of this.#targets) {
      if (this.#clock - used < 240) continue;
      deleteTarget(this.#gl, target);
      this.#targets.delete(key);
    }
  }
};

// src/render/glass.frag?raw
var glass_default = "#version 300 es\n// Liquid Glass: Apple's `glassBackground` filter and the highlight layer above it, in one pass.\n//\n// The optics follow QuartzCore as documented by ktiays in IPR (MIT, github.com/ktiays/IPR), and\n// the names below are the recipe's (optics/recipe.ts). Distances are CSS pixels, negative inside.\nprecision highp float;\n\n#define SHAPES 8\n\nuniform sampler2D uBackdrop;\n// A lens's own content (its labels), which it bends apart from the page behind it.\nuniform sampler2D uContent;\nuniform bool uHasContent;\n// Pixels to CSS pixels in the surface's own space: scale xy, offset zw.\nuniform vec4 uFragment;\n// The surface's space to the backdrop's texture: scale xy, offset zw.\nuniform vec4 uMap;\n// Texels of the backdrop per CSS pixel.\nuniform float uDensity;\nuniform float uPixel;\n\nuniform int uCount;\n// Centre and half size, then the four corner radii (tl, tr, br, bl).\nuniform vec4 uShape[SHAPES];\nuniform vec4 uRadii[SHAPES];\nuniform float uMelt;\nuniform float uSoft;\n\nuniform float uRecipe[RECIPE_LENGTH];\nuniform vec4 uFace[3];\nuniform vec4 uBleed[3];\nuniform vec4 uTint[3];\n// On light glass the tint reaches as far out as the hairline does.\nuniform bool uTintOut;\n\nout vec4 color;\n\nconst vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);\nconst float EXPANSION = 1.516390;\n\nfloat unit(float value) { return clamp(value, 0.0, 1.0); }\nvec2 unit2(vec2 value) { return clamp(value, 0.0, 1.0); }\nvec3 apply(vec4 rows[3], vec3 c) {\n  vec4 v = vec4(c, 1.0);\n  return vec3(dot(rows[0], v), dot(rows[1], v), dot(rows[2], v));\n}\n\n// ---- The shape: distance to the edge and the direction away from it ----\n\n// A corner whose curvature eases into the straight sides, as Apple draws them. `side` is 1 on an\n// axis too short for the ease, where the corner turns into a circle's.\nvec3 corner(vec2 p, vec2 halfSize, float radius) {\n  float extent = max(radius, 0.001) * EXPANSION;\n  vec2 circle = clamp((EXPANSION - halfSize / max(radius, 0.001)) / (EXPANSION - 1.0), 0.0, 1.0);\n  float inset = mix(extent, radius, max(circle.x, circle.y));\n  vec2 q = p - halfSize + inset;\n  vec2 u = max(vec2(0.0), (p - halfSize + extent) / extent);\n  float along = length(u);\n  float high = max(u.x, u.y);\n  float t = high > 0.0 ? min(u.x, u.y) / high : 0.0;\n  float ease = (((-0.5398552 * t + 1.8142069) * t - 1.9336953) * t + 0.3369532) * t + 0.4460091;\n  float smooth_ = along + 1.0 - 1.0 / (1.0 - t * t * unit(along) * ease);\n  float round_ = length(max(EXPANSION * u - (EXPANSION - 1.0), 0.0)) / EXPANSION\n    + 1.0 - 1.0 / EXPANSION;\n  vec2 mixed = mix(vec2(smooth_), vec2(round_), circle);\n  float turn = u.y > u.x ? 1.0 : -1.0;\n  float contour = mix(mixed.x, mixed.y, unit(0.5 - turn + turn * t)) - 1.0;\n  vec2 outside = max(vec2(0.0), q);\n  vec2 normal = dot(outside, outside) > 0.0\n    ? normalize(outside)\n    : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));\n  return vec3(min(max(q.x, q.y), 0.0) + extent * contour, normal);\n}\n\nvec3 field(vec2 p) {\n  vec3 result = vec3(1e4, 0.0, 0.0);\n  vec2 slope = vec2(0.0);\n  for (int i = 0; i < SHAPES; i++) {\n    if (i >= uCount) break;\n    vec2 local = p - uShape[i].xy;\n    vec2 halfSize = uShape[i].zw;\n    vec2 side = vec2(local.x < 0.0 ? -1.0 : 1.0, local.y < 0.0 ? -1.0 : 1.0);\n    vec4 radii = uRadii[i];\n    float radius = side.y < 0.0\n      ? (side.x < 0.0 ? radii.x : radii.y)\n      : (side.x < 0.0 ? radii.w : radii.z);\n    vec3 shape = corner(abs(local), halfSize, radius);\n    vec2 normal = shape.yz * side;\n    vec2 ellipse = vec2(local.x, halfSize.x * local.y / halfSize.y);\n    if (uRecipe[ovalization] > 0.0 && dot(ellipse, ellipse) > 0.0)\n      normal = normalize(mix(normal, normalize(ellipse), uRecipe[ovalization]));\n    vec2 steep = normal;\n    if (uSoft > 0.0) {\n      // A round shape shrinks as its distances are blurred, and a small one is gone. `cut.ts` cuts\n      // a menu's list to what is left.\n      float half_ = min(halfSize.x, halfSize.y);\n      float middle = max(0.0, shape.x + half_);\n      float round_ = unit(radius / half_) * uSoft;\n      float blurred = sqrt(middle * middle + 1.57 * round_ * round_);\n      steep *= middle / max(blurred, 1e-3);\n      shape.x = blurred - half_;\n    }\n    if (i == 0) {\n      slope = steep;\n      result = vec3(shape.x, normal);\n    } else if (uSoft > 0.0) {\n      // The nearer of two distances, both blurred. They are straight enough for Clark's formula.\n      float spread = max(uSoft * distance(steep, slope), 1e-3);\n      float a = (result.x - shape.x) / spread;\n      float t = 1.0 / (1.0 + exp(-1.702 * a));\n      result = vec3(\n        mix(result.x, shape.x, t) - spread * 0.3989 * exp(-0.5 * a * a),\n        mix(result.yz, normal, t)\n      );\n      slope = mix(slope, steep, t);\n    } else {\n      // Neighbouring shapes melt together, more where they face each other.\n      float width = max(unit(0.5 - 0.5 * dot(normal, result.yz)) * uMelt, 1e-4);\n      float t = unit((result.x - shape.x) * 0.5 / width + 0.5);\n      result = vec3(\n        mix(result.x, shape.x, t) - width * t * (1.0 - t),\n        mix(result.yz, normal, t)\n      );\n    }\n  }\n  return result;\n}\n\n// ---- The backdrop ----\n\nfloat level(float radius) {\n  float texels = radius * uDensity * 1.6;\n  return max(0.0, log2(texels < 2.0 ? texels * 0.5 + 1.0 : texels));\n}\nvec3 page(vec2 p, float radius) {\n  vec4 c = textureLod(uBackdrop, p * uMap.xy + uMap.zw, level(radius));\n  return c.rgb / max(c.a, 1e-4);\n}\n\n// A quarter circle's worth of bend, strongest at the edge and gone at `height`.\nfloat bend(float depth, float amount, float height) {\n  float s = unit(depth / height);\n  return amount * (1.0 - sqrt((2.0 - s) * s));\n}\n\n// The blur's radius at a distance from the edge.\nfloat blurAt(float distance) {\n  float inner = unit((distance - uRecipe[blurDepth]) / (-1.0 - uRecipe[blurDepth]));\n  float edge = unit(distance + 1.0);\n  float share = mix(uRecipe[blurAt0], uRecipe[blurAt1], inner);\n  share -= (uRecipe[blurAt1] - uRecipe[blurAt2]) * edge;\n  share -= distance >= 0.0 ? uRecipe[blurAt2] - uRecipe[blurAt3] : 0.0;\n  return uRecipe[blur] * share;\n}\n\n// What a lens shows at `p`: the page behind it, drawn in from around the lens, and on that its own\n// content, pushed out.\nvec3 lens(vec2 p, vec3 shape) {\n  vec2 normal = shape.yz;\n  float depth = -shape.x;\n  if (depth < 0.0) return page(p, 0.0);\n  vec2 local = p - uShape[0].xy;\n  vec2 ellipse = vec2(local.x, uShape[0].z * local.y / uShape[0].w);\n  vec2 lean = normalize(mix(normal, ellipse / max(length(ellipse), 1e-4), 0.5));\n  float inner = bend(depth, uRecipe[innerAmount], uRecipe[innerHeight]);\n  float warp = bend(depth - inner, uRecipe[warpAmount], uRecipe[warpHeight]);\n  // It looks no further than its own box: past that, the box's edge goes on.\n  vec2 half_ = uShape[0].zw - 0.5 * uPixel;\n  vec2 from = clamp(local + inner * normal + warp * lean, -half_, half_);\n  vec3 c = page(uShape[0].xy + from, uRecipe[blur]);\n  if (uHasContent) {\n    float outer = bend(depth, uRecipe[contentAmount], uRecipe[contentHeight]);\n    float label = bend(depth - outer, uRecipe[labelAmount], uRecipe[labelHeight]);\n    vec2 at = p + outer * normal + label * lean;\n    vec4 content = textureLod(uContent, at * uMap.xy + uMap.zw, 0.0);\n    c = c * (1.0 - content.a) + content.rgb;\n  }\n  return c;\n}\n\n// Over its outer band, a lens splits white into its colours along the edge.\nvec3 fringed(vec2 p, vec3 shape) {\n  float band = uRecipe[fringe] != 0.0 ? unit(1.0 + shape.x / uRecipe[fringeBand]) : 0.0;\n  vec3 c = lens(p, shape);\n  if (band <= 0.0) return c;\n  float a = uRecipe[fringeAngle];\n  vec2 spread = uRecipe[fringe] * vec2(\n    sin(a) * shape.y + cos(a) * shape.z,\n    cos(a) * shape.y - sin(a) * shape.z\n  );\n  vec3 sum = vec3(0.0);\n  for (int i = -3; i <= 3; i++) {\n    float s = float(i) / 3.0;\n    vec2 q = p + s * spread;\n    sum += (i == 0 ? c : lens(q, field(q))) * vec3(max(0.0, s), 1.0 - abs(s), max(0.0, -s));\n  }\n  return mix(c, sum * vec3(0.5, 1.0 / 3.0, 0.5), band);\n}\n\nvec3 tone(vec3 c) {\n  float complement = 1.0 - unit(uRecipe[maxLuma]);\n  if (complement > 0.0) {\n    float luma = dot(LUMA, c);\n    float scale = unit(1.0 - luma * complement);\n    c = mix(vec3(scale * luma), scale * c, 1.0 + 0.3 * (1.0 - scale));\n  }\n  return apply(uFace, c);\n}\n\nvec3 face(vec2 p, float distance, vec2 normal) {\n  if (uRecipe[labelHeight] > 0.0) return tone(fringed(p, vec3(distance, normal)));\n  float depth = -distance;\n  float inner = bend(depth, uRecipe[innerAmount], uRecipe[innerHeight]);\n  vec3 c = page(p + inner * normal, blurAt(inner + distance));\n\n  if (uRecipe[fillNormal] > 0.0) {\n    vec3 fill = page(p, uRecipe[fillBlur]);\n    float light = uRecipe[fillLighten];\n    float dark = uRecipe[fillDarken];\n    c = light * max(c, fill) + dark * min(c, fill) + (1.0 - light - dark) * c;\n    c = mix(c, fill, uRecipe[fillNormal]);\n  }\n\n  float edge = unit(distance + 1.0);\n  if (uRecipe[outerOpacity] * edge > 0.0) {\n    float outer = bend(depth, uRecipe[outerAmount], uRecipe[outerHeight]);\n    c = mix(c, page(p + outer * normal, blurAt(outer + distance)), uRecipe[outerOpacity] * edge);\n  }\n\n  c = tone(c);\n\n  if (uRecipe[bleedOpacity] > 0.0) {\n    // Runs from the edge (0) to one point outside (1), so inside it is always whole.\n    float shift = bend(depth, uRecipe[bleed], uRecipe[bleed]);\n    vec3 beyond = apply(uBleed, page(p + shift * normal, uRecipe[bleedBlur] * 0.5));\n    float luma = unit(dot(c, LUMA));\n    float amount = mix(1.0 - luma, luma, uRecipe[bleedDarkens]);\n    amount *= amount;\n    c = mix(c, beyond, amount * amount * uRecipe[bleedOpacity] * unit(1.0 - distance));\n  }\n  return c;\n}\n\n// ---- Light and shadow ----\n\nfloat falloff(float z) {\n  z = clamp(z, -2.0, 2.0);\n  float s = z * z;\n  return unit(0.5 + z * ((((-0.0005269 * s + 0.0076296) * s - 0.0482727) * s + 0.1836938) * s - 0.565899));\n}\n\n// A lit band along the edge, for the light and its opposite.\nfloat lobe(float depth, float height, float cosine, float facing, bool hard) {\n  float t = unit(depth / height);\n  float band = hard ? mix(t < 1.0 ? 1.0 : 0.0, 1.0 - t, 0.75) : 1.0 - t;\n  band *= unit(depth / uPixel + 0.5) * unit((height - depth) / uPixel + 0.5);\n  return band * unit((facing - cosine) / max(1.0 - cosine, 1e-4));\n}\nfloat shine(float value, float amount) {\n  return value / ((1.0 - value) * (1.0 / amount - 2.0) + 1.0);\n}\n\nfloat rim(float distance, vec2 normal) {\n  float height = uRecipe[rimHeight];\n  if (height <= 0.0) return 0.0;\n  float shifted = distance + uRecipe[rimOffset];\n  float depth = -shifted;\n  bool stroke = uRecipe[rimOffset] < 0.0 && abs(height + uRecipe[rimOffset]) < 0.001;\n  float covered = unit(0.5 - distance / uPixel);\n  float radial = 1.0;\n  float inner = 1.0 - covered;\n  if (!stroke) {\n    float t = 1.0 - unit(depth / height);\n    radial = mix(t != 0.0 ? 1.0 : 0.0, t, 0.75);\n    inner = unit((shifted + height) / uPixel + 0.5);\n  }\n  float envelope = radial * inner * unit(depth / uPixel + 0.5);\n  float cosine = cos(uRecipe[rimSpread]);\n  vec2 lobes = unit2((vec2(normal.x, -normal.x) - cosine) / max(1.0 - cosine, 1e-4)) * envelope;\n  return shine(lobes.x, uRecipe[rimAmount]) + shine(lobes.y, uRecipe[rimAmount]);\n}\n\nvec3 tinted(vec3 c) {\n  float amount = uRecipe[tintAmount];\n  return amount > 0.0 ? mix(c, clamp(apply(uTint, c), 0.0, 1.0), amount) : c;\n}\n\nvec3 deepen(vec3 c, float hairline) {\n  return c * (1.0 + uRecipe[rimBias] * hairline * (3.0 - 2.0 * c));\n}\n\nvoid main() {\n  vec2 p = gl_FragCoord.xy * uFragment.xy + uFragment.zw;\n  vec3 shape = field(p);\n  float distance = shape.x;\n  vec2 normal = shape.yz;\n  float covered = unit(0.5 - distance / uPixel);\n\n  vec4 result = vec4(0.0);\n  if (covered < 1.0 && uRecipe[shadowOpacity] > 0.0) {\n    float d = field(p - vec2(0.0, uRecipe[shadowOffset])).x;\n    float a = falloff(d / uRecipe[shadowRadius]) * uRecipe[shadowOpacity];\n    result = vec4(vec3(uRecipe[shadowRed], uRecipe[shadowGreen], uRecipe[shadowBlue]), 1.0)\n      * (uRecipe[shadowAlpha] * a);\n  }\n\n  if (covered > 0.0) {\n    vec3 c = face(p, distance, normal);\n    result = mix(result, vec4(tinted(c), 1.0), covered);\n  }\n\n  if (uRecipe[ringOpacity] > 0.0 && (covered > 0.0 || uRecipe[ringMask] < 1.0)) {\n    float d = field(p - vec2(0.0, uRecipe[ringOffset])).x / uRecipe[ringBlur];\n    float band = unit(\n      falloff(d * 0.70710678) - falloff((d + uRecipe[ringWidth] / uRecipe[ringBlur]) * 0.70710678)\n    );\n    float ring = uRecipe[ringOpacity] * band * mix(1.0, covered, uRecipe[ringMask]);\n    result = result * (1.0 - ring) + vec4(0.0, 0.0, 0.0, ring);\n  }\n\n  float hairline = rim(distance, normal);\n  if (hairline > 1e-5) {\n    // Partly outside the glass, where it deepens the page itself.\n    vec3 behind = vec3(0.0);\n    vec3 c = result.rgb;\n    float over = hairline;\n    if (result.a < 1.0) {\n      behind = page(p, 0.0);\n      vec3 toned = tone(behind);\n      toned = uRecipe[rimBias] < 0.0 ? min(toned, behind) : max(toned, behind);\n      toned = deepen(mix(behind, toned, hairline), hairline);\n      if (uTintOut && uRecipe[tintAmount] > 0.0) {\n        float reached = unit(0.5 - (distance + uRecipe[rimOffset]) / uPixel);\n        toned = mix(toned, tinted(toned), reached);\n        over = max(over, reached * uRecipe[tintAmount]);\n      }\n      c = deepen(c, hairline) + toned * (1.0 - result.a);\n    } else c = deepen(c, hairline);\n    float a = result.a + (1.0 - result.a) * over;\n    result = vec4(c - (1.0 - a) * behind, a);\n  }\n\n  if (uRecipe[highlight] > 0.0 && distance < uPixel) {\n    float cosine = cos(uRecipe[highlightSpread]);\n    float soft = cos(uRecipe[highlightSpread] * 0.65);\n    float light = 0.0;\n    for (float up = -1.0; up < 2.0; up += 2.0) {\n      light += shine(lobe(-distance, 1.0, cosine, normal.y * up, true), 0.5);\n      light += shine(lobe(-distance, 8.0, soft, normal.y * up, false), 0.5 * 0.15);\n    }\n    light = unit(light * uRecipe[highlight]);\n    // Brightens what is there and deepens its colour rather than laying white over it.\n    float luma = dot(result.rgb, LUMA);\n    vec3 vivid = uRecipe[highlightSaturation] * (result.rgb - luma) + uRecipe[highlightGain] * luma\n      + uRecipe[highlightLift] * result.a;\n    result.rgb = mix(result.rgb, clamp(vivid, 0.0, result.a), light);\n  }\n\n  if (uRecipe[glowFill] + uRecipe[glow] > 0.0 && covered > 0.0) {\n    // Light under a finger: some all over, more around the finger.\n    float luma = dot(result.rgb, LUMA);\n    result.rgb = mix(result.rgb, luma + 1.2 * (result.rgb - luma) + 0.05, uRecipe[glowFill] * covered);\n    float d = length(p - vec2(uRecipe[glowX], uRecipe[glowY])) / uRecipe[glowRadius];\n    vec3 lit = (luma + 1.5 * (result.rgb - luma)) * uRecipe[glowGain];\n    result.rgb = mix(result.rgb, clamp(lit, 0.0, 1.0), uRecipe[glow] * covered * 0.393 * exp(-1.2 * d * d));\n  }\n\n  color = clamp(result, 0.0, 1.0) * uRecipe[opacity];\n}\n";

// src/render/glass.vert?raw
var glass_default2 = "#version 300 es\n// One rectangle, given in the target's pixels.\nuniform vec4 uRect;\nuniform vec2 uTarget;\nout vec2 vUnit;\nvoid main() {\n  vUnit = vec2(gl_VertexID & 1, gl_VertexID >> 1);\n  vec2 position = (uRect.xy + vUnit * uRect.zw) / uTarget * 2.0 - 1.0;\n  gl_Position = vec4(position, 0.0, 1.0);\n}\n";

// src/render/tile.frag?raw
var tile_default = "#version 300 es\n// Draws one piece of the page into a backdrop, inside its scroller's rounded clip.\nprecision highp float;\nuniform sampler2D uImage;\nuniform vec4 uSource;\n// The clip's centre and half size in target pixels, and its radius.\nuniform vec4 uClip;\nuniform float uClipRadius;\nuniform float uOpacity;\nin vec2 vUnit;\nout vec4 color;\nvoid main() {\n  vec2 q = abs(gl_FragCoord.xy - uClip.xy) - uClip.zw + uClipRadius;\n  float distance = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uClipRadius;\n  float inside = clamp(0.5 - distance, 0.0, 1.0);\n  vec4 texel = texture(uImage, uSource.xy + vUnit * uSource.zw);\n  color = texel * (uOpacity * inside);\n}\n";

// src/render/renderer.ts
var maxShapes = 8;
var keptFor2 = 240;
var defines = `${Object.entries(at).map(([name, index]) => `#define ${name} ${index}`).join("\n")}
#define RECIPE_LENGTH ${recipeLength}
`;
var intersect = (a, b) => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.min(a.x + a.width, b.x + b.width) - x,
    height: Math.min(a.y + a.height, b.y + b.height) - y
  };
};
var isEmpty = (rect) => rect.width <= 0 || rect.height <= 0;
var Renderer = class {
  #canvas = new OffscreenCanvas(1, 1);
  #gl;
  #tile;
  #blur;
  #frost;
  #glass;
  #pool;
  #images = /* @__PURE__ */ new Map();
  #surfaces = /* @__PURE__ */ new Map();
  #changed;
  #readings = [];
  #layers = [];
  #version = 0;
  #clock = 0;
  #compiled = false;
  /** The GPU went away, and may come back. */
  lost = false;
  /** `restored` is called when all pictures have to be set again, `changed` to be drawn again. */
  constructor(restored, changed) {
    this.#changed = changed;
    this.#canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.lost = true;
    });
    this.#canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this.#start();
      restored();
    });
    const gl = this.#canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      powerPreference: "high-performance"
    });
    if (!gl) throw new Error("WebGL2 isn't available in this browser");
    this.#gl = gl;
    this.#start();
  }
  #start() {
    const gl = this.#gl;
    this.#compiled = false;
    this.#images.clear();
    this.#readings = [];
    for (const surface of this.#surfaces.values()) {
      surface.signature = [];
      surface.output = null;
    }
    this.#tile = new Program(gl, glass_default2, tile_default);
    this.#blur = new Program(gl, glass_default2, blur_default);
    this.#frost = new Program(gl, glass_default2, frost_default);
    this.#glass = new Program(
      gl,
      glass_default2,
      glass_default.replace("precision highp float;", `precision highp float;
${defines}`)
    );
    this.#pool = new TargetPool(gl);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
  }
  /** Whether the shaders are compiled. Until then the page goes on without glass. */
  get ready() {
    this.#compiled ||= [this.#tile, this.#blur, this.#frost, this.#glass].every((it) => it.ready);
    return this.#compiled && !this.lost;
  }
  addSurface(id, canvas) {
    const surface = {
      id,
      canvas,
      context: canvas.getContext("2d"),
      signature: [],
      measured: false,
      frame: null,
      output: null,
      outputUsed: 0,
      version: 0
    };
    canvas.addEventListener("contextrestored", () => {
      surface.signature = [];
      this.#changed();
    });
    this.#surfaces.set(id, surface);
  }
  removeSurface(id) {
    const output = this.#surfaces.get(id)?.output;
    if (output) deleteTarget(this.#gl, output);
    this.#surfaces.delete(id);
  }
  /** Keeps what a canvas or video shows now, from its top left corner on. */
  setImage(id, source, width2, height2) {
    const gl = this.#gl;
    let image = this.#images.get(id);
    if (!image) {
      image = { texture: gl.createTexture(), version: 0, width: 0, height: 0 };
      gl.bindTexture(gl.TEXTURE_2D, image.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      this.#images.set(id, image);
    }
    gl.bindTexture(gl.TEXTURE_2D, image.texture);
    const { RGBA, UNSIGNED_BYTE } = gl;
    gl.texImage2D(gl.TEXTURE_2D, 0, RGBA, width2, height2, 0, RGBA, UNSIGNED_BYTE, source);
    image.width = width2;
    image.height = height2;
    image.version = ++this.#version;
  }
  dropImage(id) {
    const image = this.#images.get(id);
    if (image) this.#gl.deleteTexture(image.texture);
    this.#images.delete(id);
  }
  /** Draws every surface that changed. */
  draw(pixelRatio, spaces, layers, frames) {
    this.#clock++;
    this.#layers = layers;
    for (const frame of frames) this.#surfaces.get(frame.id).frame = frame;
    const drawn = [];
    let row = 0;
    const present = () => {
      if (drawn.length === 0) return;
      const bitmap = this.#canvas.transferToImageBitmap();
      for (const { surface, row: from, width: width2, height: height2 } of drawn) {
        const { canvas, context } = surface;
        if (canvas.width !== width2 || canvas.height !== height2) {
          canvas.width = width2;
          canvas.height = height2;
        }
        context.globalCompositeOperation = "copy";
        context.drawImage(bitmap, 0, from, width2, height2, 0, 0, width2, height2);
      }
      bitmap.close();
      drawn.length = 0;
      row = 0;
    };
    for (const [index, layer] of layers.entries()) {
      if (layer.kind !== "glass") continue;
      const surface = this.#surfaces.get(layer.surface);
      const frame = surface?.frame;
      if (!surface || !frame || frame.width <= 0 || frame.height <= 0) continue;
      const area = backdropArea(frame, pixelRatio);
      const signature = [pixelRatio];
      const pieces = this.#pieces(index, spaces, area, signature, pixelRatio);
      sign(frame, signature);
      const measured = surface.measured || !frame.meter;
      if (measured && same(signature, surface.signature)) continue;
      surface.signature = signature;
      surface.measured = frame.meter;
      const width2 = Math.round(frame.width * pixelRatio);
      const height2 = Math.round(frame.height * pixelRatio);
      if (row > 0 && row + height2 > Math.max(this.#canvas.height, 2048)) present();
      const tall = row + height2;
      if (this.#canvas.width < width2 || this.#canvas.height < tall) {
        present();
        this.#canvas.width = Math.max(this.#canvas.width, width2);
        this.#canvas.height = Math.max(Math.min(2 * this.#canvas.height, 2048), tall);
      }
      this.#surface(surface, frame, pieces, area, pixelRatio, row);
      drawn.push({ surface, row, width: width2, height: height2 });
      row += height2;
    }
    present();
    this.#pool.sweep();
    for (const surface of this.#surfaces.values())
      if (surface.output && this.#clock - surface.outputUsed > keptFor2) {
        deleteTarget(this.#gl, surface.output);
        surface.output = null;
      }
  }
  /** What the page shows in `area` (viewport pixels) under a layer, back to front. */
  #pieces(index, spaces, area, signature, pixelRatio) {
    const place = (space, { x, y, width: width2, height: height2 }) => {
      const at2 = space * spaceSize;
      const scaleX = spaces[at2 + 2];
      const scaleY = spaces[at2 + 3];
      return {
        x: spaces[at2] + x * scaleX,
        y: spaces[at2 + 1] + y * scaleY,
        width: width2 * scaleX,
        height: height2 * scaleY
      };
    };
    const pieces = [];
    const sign4 = (rect) => {
      signature.push(near(rect.x - area.x), near(rect.y - area.y));
      signature.push(near(rect.width), near(rect.height));
    };
    const add = (piece, version) => {
      if (isEmpty(intersect(piece.rect, piece.clip))) return;
      pieces.push(piece);
      signature.push(version, near(piece.opacity), near(piece.clipRadius));
      sign4(piece.rect);
      if (piece.clip !== area) sign4(piece.clip);
    };
    const self = this.#layers[index];
    const viewer = self.surface;
    for (const [below, layer] of this.#layers.slice(0, index).entries()) {
      if (layer.kind === "glass") {
        const under = this.#surfaces.get(layer.surface);
        if (!under?.frame) continue;
        const { x, y, width: width2, height: height2, scaleX, scaleY } = under.frame;
        const rect = { x, y, width: width2 * scaleX, height: height2 * scaleY };
        if (isEmpty(intersect(rect, area))) continue;
        if (!under.output) this.#keep(under, below, spaces, pixelRatio);
        under.outputUsed = this.#clock;
        const { texture } = under.output;
        const source = [0, 0, 1, 1];
        add(
          {
            texture,
            source,
            rect,
            clip: area,
            clipRadius: 0,
            opacity: 1,
            front: false,
            content: false
          },
          under.version
        );
        continue;
      }
      if (layer.only && layer.only !== viewer || layer.except === viewer) continue;
      const opacity = layer.opacity * spaces[layer.space * spaceSize + 4];
      let clip = area;
      let clipRadius = 0;
      for (const it of layer.clips) {
        const placed = place(it.space, it);
        const radius = it.radius * spaces[it.space * spaceSize + 2];
        if (radius > 0 && !contains2(placed, clip, radius)) clipRadius = radius;
        clip = intersect(clip, placed);
      }
      if (isEmpty(clip) || opacity <= 0) continue;
      for (const placed of layer.images) {
        if (placed.density && placed.density !== self.density) continue;
        const frost = layer.frost && {
          ...layer.frost,
          radius: layer.frost.radius * spaces[layer.space * spaceSize + 2]
        };
        const image = frost ? nothing : this.#images.get(placed.id);
        if (!image) continue;
        if (frost) signature.push(near(frost.radius), ...frost.color);
        const [u, v] = [placed.inset / image.width, placed.inset / image.height];
        add(
          {
            texture: image.texture,
            source: [u, v, 1 - 2 * u, 1 - 2 * v],
            rect: place(layer.space, placed),
            clip,
            clipRadius,
            opacity,
            front: layer.front,
            content: layer.content === viewer,
            frost
          },
          image.version
        );
      }
    }
    return pieces;
  }
  /** Glass that other glass lies over is drawn into a texture too, from now on. */
  #keep(surface, index, spaces, pixelRatio) {
    const frame = surface.frame;
    const width2 = Math.max(1, Math.round(frame.width * pixelRatio));
    const height2 = Math.max(1, Math.round(frame.height * pixelRatio));
    surface.output = createTarget(this.#gl, width2, height2);
    const area = backdropArea(frame, pixelRatio);
    const pieces = this.#pieces(index, spaces, area, [], pixelRatio);
    this.#surface(surface, frame, pieces, area, pixelRatio, -1);
  }
  #surface(surface, frame, pieces, area, pixelRatio, row) {
    const gl = this.#gl;
    const recipe = frame.recipe;
    const density = backdropDensity(recipe, pixelRatio);
    const radius = Math.max(
      recipe[at.blur] * Math.max(recipe[at.blurAt0], recipe[at.blurAt2], recipe[at.blurAt3]),
      recipe[at.fillNormal] > 0 ? recipe[at.fillBlur] : 0,
      recipe[at.bleedOpacity] > 0 ? recipe[at.bleedBlur] / 2 : 0
    );
    const frosted = Math.max(0, ...pieces.map(({ frost }) => frost ? 1.2 * frost.radius : 0));
    const softest = Math.max(radius, frosted);
    const levels = softest > 0 ? Math.max(2, Math.ceil(Math.log2(softest * density * 1.6)) + 1) : 1;
    const step = Math.max(64, 2 ** (levels - 1));
    const width2 = Math.ceil(area.width * density / step) * step;
    const height2 = Math.ceil(area.height * density / step) * step;
    let backdrop = this.#pool.get(width2, height2, levels);
    gl.enable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, backdrop.framebuffers[0]);
    gl.viewport(0, 0, width2, height2);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const target = [width2, height2];
    for (const piece of pieces) {
      if (piece.front || piece.content) continue;
      if (piece.frost) backdrop = this.#freeze(backdrop, piece, piece.frost, area, density);
      else this.#piece(piece, area, density, density, target);
    }
    const contents = pieces.filter((piece) => piece.content);
    const content = contents.length > 0 ? this.#pool.get(width2, height2, 1, backdrop) : void 0;
    if (content) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, content.framebuffers[0]);
      gl.viewport(0, 0, width2, height2);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const piece of contents) this.#piece(piece, area, density, density, target);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, content.texture);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.disable(gl.BLEND);
    this.#soften(backdrop);
    const shapes = Math.min(maxShapes, frame.shapes.length / shapeSize);
    const boxes = new Float32Array(maxShapes * 4);
    const radii = new Float32Array(maxShapes * 4);
    for (let index = 0; index < shapes; index++) {
      const from2 = index * shapeSize;
      boxes.set(frame.shapes.subarray(from2, from2 + 4), index * 4);
      radii.set(frame.shapes.subarray(from2 + 4, from2 + 8), index * 4);
    }
    const pixel = 1 / pixelRatio;
    const uniforms = {
      uBackdrop: 0,
      uContent: 1,
      uHasContent: content ? 1 : 0,
      uCount: shapes,
      uShape: boxes,
      uRadii: radii,
      uMelt: frame.melt,
      uSoft: frame.soft,
      uRecipe: recipe,
      uPixel: pixel,
      uDensity: density * frame.scaleX,
      // From the element's own pixels to the viewport, to the backdrop's texture.
      uMap: [
        frame.scaleX * density / width2,
        frame.scaleY * density / height2,
        (frame.x + frame.originX * frame.scaleX - area.x) * density / width2,
        (frame.y + frame.originY * frame.scaleY - area.y) * density / height2
      ],
      uFace: toneMatrix(
        recipe[at.faceWhite],
        recipe[at.faceBlack],
        recipe[at.faceSaturation],
        recipe[at.faceVeil]
      ),
      uBleed: toneMatrix(
        recipe[at.bleedWhite],
        recipe[at.bleedBlack],
        recipe[at.bleedSaturation],
        0
      ),
      uTint: tintMatrix(
        recipe[at.tintRed],
        recipe[at.tintGreen],
        recipe[at.tintBlue],
        frame.dark
      ),
      uTintOut: frame.dark ? 0 : 1
    };
    if (frame.meter) this.#measure(frame.id, backdrop, boxes, shapes, uniforms.uMap);
    const outWidth = Math.round(frame.width * pixelRatio);
    const outHeight = Math.round(frame.height * pixelRatio);
    gl.bindTexture(gl.TEXTURE_2D, backdrop.texture);
    if (surface.output) {
      if (surface.output.width !== outWidth || surface.output.height !== outHeight) {
        deleteTarget(gl, surface.output);
        surface.output = createTarget(gl, outWidth, outHeight);
        gl.bindTexture(gl.TEXTURE_2D, backdrop.texture);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, surface.output.framebuffers[0]);
      gl.viewport(0, 0, outWidth, outHeight);
      this.#glass.draw({
        ...uniforms,
        uTarget: [outWidth, outHeight],
        uRect: [0, 0, outWidth, outHeight],
        uFragment: [pixel, pixel, -frame.originX, -frame.originY]
      });
      surface.version = ++this.#version;
    }
    if (row < 0) return;
    const bottom = this.#canvas.height - row - outHeight;
    const canvas = [this.#canvas.width, this.#canvas.height];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, ...canvas);
    if (surface.output) {
      gl.bindTexture(gl.TEXTURE_2D, surface.output.texture);
      this.#tile.draw({
        uTarget: canvas,
        uRect: [0, bottom, outWidth, outHeight],
        uSource: [0, 1, 1, -1],
        uClip: [outWidth / 2, bottom + outHeight / 2, outWidth, outHeight],
        uClipRadius: 0,
        uOpacity: 1
      });
    } else
      this.#glass.draw({
        ...uniforms,
        uTarget: canvas,
        uRect: [0, bottom, outWidth, outHeight],
        uFragment: [pixel, -pixel, -frame.originX, (bottom + outHeight) * pixel - frame.originY]
      });
    gl.enable(gl.BLEND);
    const scale = pixelRatio / frame.scaleX;
    const from = { x: frame.x, y: frame.y + (bottom + outHeight) / scale };
    for (const piece of pieces) if (piece.front) this.#piece(piece, from, scale, -scale, canvas);
  }
  /** Copies a backdrop with the part under a frosted element blurred, and goes on in the copy. */
  #freeze(from, piece, { radius, color, side: side2 }, area, density) {
    const gl = this.#gl;
    const { width: width2, height: height2, levels } = from;
    gl.disable(gl.BLEND);
    this.#soften(from);
    const to = this.#pool.get(width2, height2, levels, from);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffers[0]);
    gl.viewport(0, 0, width2, height2);
    this.#frost.draw({
      uTarget: [width2, height2],
      uRect: [0, 0, width2, height2],
      uBox: boxIn(piece, area, density, density),
      ...clipIn(piece, area, density, density),
      uOpacity: piece.opacity,
      uBlur: radius * density,
      uSide: side2,
      uColor: color
    });
    gl.enable(gl.BLEND);
    return to;
  }
  /** Draws a piece into the bound target, which shows the page from `origin` on. */
  #piece(piece, origin, scaleX, scaleY, target) {
    const gl = this.#gl;
    gl.bindTexture(gl.TEXTURE_2D, piece.texture);
    this.#tile.draw({
      uTarget: target,
      uRect: boxIn(piece, origin, scaleX, scaleY),
      uSource: piece.source,
      ...clipIn(piece, origin, scaleX, scaleY),
      uOpacity: piece.opacity
    });
  }
  /**
   * Fills the levels of a backdrop, each the one above blurred. Drawn aside and copied in, because
   * some Android drivers refuse to draw into a texture they read from, whichever the level.
   */
  #soften({ texture, width: full, height: tall, levels }) {
    const gl = this.#gl;
    if (levels === 1) return;
    const aside = this.#pool.get(full >> 1 || 1, tall >> 1 || 1, 1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, aside.framebuffers[0]);
    for (let level = 1; level < levels; level++) {
      const width2 = full >> level || 1;
      const height2 = tall >> level || 1;
      gl.viewport(0, 0, width2, height2);
      this.#blur.draw({
        uTarget: [width2, height2],
        uRect: [0, 0, width2, height2],
        uTexel: [1 / width2, 1 / height2],
        uLevel: level - 1
      });
      gl.copyTexSubImage2D(gl.TEXTURE_2D, level, 0, 0, 0, 0, width2, height2);
    }
  }
  /** Asks for the brightness under the glass itself, from its backdrop's softest level. */
  #measure(id, target, boxes, count2, [scaleX, scaleY, x, y]) {
    const gl = this.#gl;
    const level = target.levels - 1;
    const [wide, tall] = [target.width >> level || 1, target.height >> level || 1];
    let [left, top, right, bottom] = [1, 1, 0, 0];
    for (let from = 0; from < count2 * 4; from += 4) {
      const [centreX, centreY, halfX, halfY] = boxes.subarray(from, from + 4);
      left = Math.min(left, x + (centreX - halfX) * scaleX);
      right = Math.max(right, x + (centreX + halfX) * scaleX);
      top = Math.min(top, y + (centreY - halfY) * scaleY);
      bottom = Math.max(bottom, y + (centreY + halfY) * scaleY);
    }
    const column = Math.min(wide - 1, Math.max(0, Math.round(left * wide)));
    const row = Math.min(tall - 1, Math.max(0, Math.round(top * tall)));
    const width2 = Math.max(1, Math.min(wide, Math.round(right * wide)) - column);
    const height2 = Math.max(1, Math.min(tall, Math.round(bottom * tall)) - row);
    const bytes = width2 * height2 * 4;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffers[level]);
    gl.readPixels(column, row, width2, height2, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.#readings.push({ id, buffer, bytes, done });
  }
  /** Whether brightness that was asked for is still to come. */
  get measuring() {
    return this.#readings.length > 0;
  }
  /** The brightness that has come in since last time, 0 to 1, by surface. */
  *measured() {
    const gl = this.#gl;
    while (this.#readings[0]) {
      const { id, buffer, bytes, done } = this.#readings[0];
      if (gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED) return;
      this.#readings.shift();
      const pixels = new Uint8Array(bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteBuffer(buffer);
      gl.deleteSync(done);
      let sum = 0;
      let covered = 0;
      for (let index = 0; index < bytes; index += 4) {
        sum += 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2];
        covered += pixels[index + 3];
      }
      yield [id, covered > 0 ? sum / covered : 1];
    }
  }
};
function contains2(clip, area, radius) {
  return clip.x + radius <= area.x && clip.y + radius <= area.y && clip.x + clip.width - radius >= area.x + area.width && clip.y + clip.height - radius >= area.y + area.height;
}
var boxIn = ({ rect }, origin, scaleX, scaleY) => [
  (rect.x - origin.x) * scaleX,
  (rect.y - origin.y) * scaleY,
  rect.width * scaleX,
  rect.height * scaleY
];
var clipIn = ({ clip, clipRadius }, origin, scaleX, scaleY) => ({
  uClip: [
    (clip.x + clip.width / 2 - origin.x) * scaleX,
    (clip.y + clip.height / 2 - origin.y) * scaleY,
    clip.width / 2 * scaleX,
    clip.height / 2 * Math.abs(scaleY)
  ],
  uClipRadius: clipRadius * scaleX
});
var nothing = { texture: null, version: 0, width: 1, height: 1 };
var near = (value) => Math.round(value * 64);
function sign(frame, signature) {
  signature.push(frame.scaleX, frame.scaleY, frame.width, frame.height);
  signature.push(frame.originX, frame.originY, frame.melt, frame.soft, frame.dark ? 1 : 0);
  signature.push(...frame.shapes, ...frame.recipe);
}
function same(a, b) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

// src/scene/loop.ts
var longest = 1 / 30;
var Loop = class {
  #move;
  #draw;
  #sized = document.createElement("span");
  #frame = 0;
  #now;
  #dt = 0;
  #moved = false;
  /** `draw` says whether there is more to come. */
  constructor(move, draw) {
    this.#move = move;
    this.#draw = draw;
    this.#sized.setAttribute("data-lg-ignore", "");
    this.#sized.style.cssText = "position:fixed;contain:strict;visibility:hidden;width:1px";
    document.documentElement.append(this.#sized);
    new ResizeObserver(this.#laidOut).observe(this.#sized);
  }
  wake() {
    this.#frame ||= requestAnimationFrame(this.#tick);
  }
  #tick = (now) => {
    this.#dt = Math.min(longest, (now - (this.#now ?? now - 1e3 / 120)) / 1e3);
    this.#now = now;
    this.#frame = requestAnimationFrame(this.#tick);
    this.#sized.style.height = this.#sized.style.height === "1px" ? "2px" : "1px";
    this.#moved = true;
    this.#move(now, this.#dt);
  };
  #laidOut = () => {
    if (!this.#moved) return;
    this.#moved = false;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    if (this.#draw(this.#now, this.#dt)) this.wake();
    else this.#now = void 0;
  };
};

// src/scene/styles.css
var styles_default = `/* Where the glass is drawn. Out of any layer, so a reset can't move it. */
[data-lg-layer] {
  position: absolute;
  inset: 0;
  z-index: -1;
  contain: layout;
  pointer-events: none;
  & > canvas {
    position: absolute;
    max-width: none;
    margin: 0;
    transform-origin: 0 0;
  }
}
[data-lg-layer="above"] {
  z-index: 1;
}

/* The pill shows which row has the focus. Stronger than an app's own \`:focus-visible\`. */
:is([data-lg-menu-popup], [data-lg-row]):focus {
  outline: none;
}

/* A finger is on a control: nothing around it is selected. */
[data-lg-held],
[data-lg-held] * {
  -webkit-user-select: none;
  user-select: none;
}

/* The looks. Any style of the app's own outside a layer wins over them. */
@layer liquid-glass {
  :where([data-lg-surface]) {
    position: relative;
    isolation: isolate;
  }
  /* Glass that turned dark or light over what is behind it takes its label along. */
  [data-lg-flipped][data-lg-tone="dark"] {
    color-scheme: dark;
    color: #fff;
  }
  [data-lg-flipped][data-lg-tone="light"] {
    color-scheme: light;
    color: #000;
  }

  /* What controls have in common. */
  :where([data-lg-button], [data-lg-switch], [data-lg-item], [data-lg-toolbar-button]) {
    appearance: none;
    border: 0;
    margin: 0;
    padding: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-decoration: none;
    cursor: default;
  }
  /* iOS's sizes, for a finger. They stand here, so that anything beside a control can use its size. */
  :where(:root) {
    --lg-button-height: 44px;
    --lg-button-padding: 16px;
    --lg-toolbar-item-size: 36px;
    --lg-toolbar-item-padding: 0px;
    --lg-toolbar-gap: 0px;
    --lg-toolbar-padding: 4px;
    --lg-toolbar-space: 8px;
    --lg-tab-bar-height: 62px;
    --lg-switch-height: 28px;
    --lg-slider-height: 34px;
    --lg-menu-font: 17px;
    --lg-menu-row: 2.471em;
    --lg-menu-padding: 0.588em;
    --lg-menu-width: 14.706em;
  }
  /* For a mouse. */
  @media (pointer: fine) {
    :where(:root:not([data-lg-sizes="touch"])) {
      --lg-button-height: 32px;
      --lg-button-padding: 12px;
      --lg-toolbar-item-size: 28px;
      --lg-toolbar-padding: 2px;
      --lg-tab-bar-height: 48px;
      --lg-segmented-height: 28px;
      --lg-switch-height: 20px;
      --lg-slider-height: 24px;
      --lg-menu-font: 13px;
      --lg-menu-row: 28px;
      --lg-menu-padding: 6px;
      --lg-menu-width: 176px;
    }
  }
  :where(
    [data-lg-button],
    [data-lg-switch],
    [data-lg-slider],
    [data-lg-pad],
    [data-lg-segmented],
    [data-lg-tabbar],
    [data-lg-toolbar],
    [data-lg-menu-trigger],
    [data-lg-menu-layer]
  ) {
    -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
    touch-action: manipulation;
  }
  :where(
    [data-lg-button],
    [data-lg-switch],
    [data-lg-slider],
    [data-lg-pad],
    [data-lg-item],
    [data-lg-toolbar-button]
  ) {
    &:disabled,
    &[data-disabled] {
      opacity: 0.5;
    }
    &:focus-visible {
      outline: var(--lg-focus-ring, 2px solid light-dark(#0088ff, #0091ff));
      outline-offset: 2px;
    }
  }
  /* The part that turns into a lens is placed by its motion. */
  :where([data-lg-thumb], [data-lg-pill]) {
    position: absolute;
    left: 0;
    top: 0;
    border-radius: 999px;
    transform-origin: 0 0;
    pointer-events: none;
  }
  :where([data-lg-lens]) {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
  }

  /* The label fades while pressed; the glass it is on doesn't. */
  :where([data-lg-button], [data-lg-toolbar-button]) {
    transition: -webkit-text-fill-color 0.4s;
    & > :not([data-lg-ignore]) {
      transition: opacity 0.4s;
    }
    &:is([data-lg-pressed], [data-lg-menu-trigger][data-popup-open]) {
      -webkit-text-fill-color: color-mix(in srgb, currentcolor 60%, transparent);
      transition-duration: 0.1s;
      & > :not([data-lg-ignore]) {
        -webkit-text-fill-color: currentcolor;
        opacity: 0.6;
        transition-duration: 0.1s;
      }
    }
  }
  :where([data-lg-button]) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: var(--lg-button-height);
    padding: 0 var(--lg-button-padding);
    box-sizing: border-box;
    border-radius: 999px;
    white-space: nowrap;
  }

  /* Switch: iOS's 63 by 28. */
  :where([data-lg-switch]) {
    --height: var(--lg-switch-height);
    position: relative;
    flex: none;
    display: inline-block;
    width: calc(var(--height) * 2.25);
    height: var(--height);
    border-radius: 999px;
    vertical-align: middle;
    touch-action: none;
    & > [data-lg-track] {
      position: absolute;
      inset: 0;
      overflow: hidden;
      border-radius: inherit;
      background: light-dark(rgb(60 60 67 / 0.298), rgb(235 235 245 / 0.298));
    }
    & [data-lg-fill] {
      --on: var(--lg-switch-on, light-dark(#34c759, #30d158));
      position: absolute;
      left: 0;
      top: 0;
      width: calc(var(--height) * 22.5);
      height: 100%;
      background: linear-gradient(to right, var(--on) 10%, rgb(from var(--on) r g b / 0) 90%);
      &:dir(rtl) {
        left: auto;
        right: 0;
        background-image: linear-gradient(
          to left,
          var(--on) 10%,
          rgb(from var(--on) r g b / 0) 90%
        );
      }
    }
    & > [data-lg-thumb] {
      background: #fff;
    }
  }

  :where([data-lg-pad]) {
    position: relative;
    touch-action: none;
    & > [data-lg-thumb] {
      box-sizing: border-box;
      border: 3px solid #fff;
      background: var(--lg-pad-fill, transparent);
      box-shadow: 0 1px 10px rgb(0 0 0 / 0.3);
    }
  }

  :where([data-lg-slider]) {
    position: relative;
    --height: var(--lg-slider-height);
    height: var(--height);
    min-width: 80px;
    border-radius: 999px;
    touch-action: pan-y;
    & > [data-lg-track] {
      position: absolute;
      left: 0;
      top: 50%;
      translate: 0 -50%;
      width: 100%;
      height: 6px;
      overflow: hidden;
      border-radius: 999px;
      background: var(--lg-slider-track, light-dark(rgb(0 0 0 / 0.1), rgb(255 255 255 / 0.1)));
    }
    & [data-lg-fill] {
      display: block;
      height: 100%;
      border-radius: 999px;
      background: var(--lg-slider-fill, light-dark(#0088ff, #0091ff));
    }
    & > [data-lg-ticks] {
      position: absolute;
      inset: calc(50% + var(--height) * 0.235) calc(var(--height) / 2) auto;
      display: flex;
      justify-content: space-between;
      & > span {
        width: 3px;
        height: 3px;
        border-radius: 50%;
        background: currentColor;
        opacity: 0.3;
      }
    }
    & > [data-lg-thumb] {
      background: #fff;
      box-shadow: 0 1px 10px rgb(0 0 0 / 0.14);
      /* A finger near the thumb has it, whichever way it goes. */
      &::after {
        content: "";
        position: absolute;
        inset: -8px -6px;
        pointer-events: auto;
        touch-action: none;
      }
    }
  }

  :where([data-lg-segmented]) {
    position: relative;
    display: inline-grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    height: var(--lg-segmented-height, 32px);
    border-radius: 999px;
    background: light-dark(rgb(118 118 128 / 0.12), rgb(118 118 128 / 0.24));
    font-size: 13px;
    touch-action: pan-y;
    & > [data-lg-pill] {
      background: light-dark(#fff, rgb(235 235 245 / 0.3));
    }
    /* Floating, it is larger and looks like a tab bar. */
    &[data-lg-segmented="glass"] {
      --height: var(--lg-segmented-height, 48px);
      height: var(--height);
      background: none;
      font-size: clamp(13px, var(--height) * 0.3125, 15px);
      & > [data-lg-pill] {
        background: none;
      }
      & > [data-lg-segment] {
        font-weight: 400;
      }
    }
  }
  :where([data-lg-segment]) {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 32px;
    padding: 0 9px;
    border-radius: 999px;
    white-space: nowrap;
    transition: opacity 0.2s ease;
    &[data-selected] {
      font-weight: 500;
    }
    &[data-pressed] {
      opacity: 0.3;
    }
  }

  /* On glass, the selection. iOS's matrix: chroma by 1.2, luma by 1.13 less 0.2. */
  :where([data-lg-segmented="glass"], [data-lg-tabbar]) > [data-lg-pill] {
    backdrop-filter: blur(2px) saturate(1.062) brightness(0.807) contrast(1.4);
  }
  /* In the dark, luma by 0.87 less 0.07. In a group, it is the group that knows. */
  :where([data-lg-segmented="glass"], [data-lg-tabbar]):is(
      [data-lg-tone="dark"],
      [data-lg-tone="dark"] *
    )
    > [data-lg-pill] {
    backdrop-filter: blur(2px) saturate(1.379) brightness(0.763) contrast(1.14);
  }

  :where([data-lg-tabbar]) {
    --tint: var(--lg-tab-tint, light-dark(#0088ff, #0091ff));
    /* On iOS, tabs are 94 wide and icons 28 in a bar of 62. */
    --height: var(--lg-tab-bar-height);
    --icon: var(--lg-tab-icon-size, calc(var(--height) * 28 / 62));
    position: relative;
    width: max-content;
    max-width: 100%;
    height: var(--height);
    border-radius: 999px;
    font-size: 10px;
    font-weight: 500;
    line-height: 12px;
    touch-action: none;
    & > [data-lg-tabs] {
      position: relative;
      display: flex;
      height: 100%;
      padding: 0 8px;
      box-sizing: border-box;
    }
    /* What the lens shows instead: every tab in the tint. */
    & > [data-lg-tabs="tinted"] {
      position: absolute;
      inset: 0;
      color: var(--tint);
      font-weight: 600;
      opacity: 0;
      pointer-events: none;
    }
    &:not([data-lg-lifted]) [data-lg-tab][data-selected] {
      color: var(--tint);
      font-weight: 600;
    }
  }
  :where([data-lg-tab]) {
    position: relative;
    flex: 1 1 auto;
    width: calc(var(--height) * 1.5 + 1px);
    min-width: 0;
    height: calc(100% - 8px);
    box-sizing: border-box;
    margin: 4px -4px;
    /* The icon and the label, half a pixel above the middle. */
    padding: calc((var(--height) - var(--icon) - 22px) / 2) 4px 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    border-radius: 999px;
    font: inherit;
    & > [data-lg-tab-icon] {
      flex: none;
      display: grid;
      width: var(--icon);
      height: var(--icon);
      & > * {
        width: 100%;
        height: 100%;
      }
    }
    & > [data-lg-tab-label] {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  :where([data-lg-toolbar]) {
    display: inline-flex;
    align-items: center;
    gap: var(--lg-toolbar-gap);
    padding: var(--lg-toolbar-padding);
    box-sizing: border-box;
    border-radius: 999px;
  }
  :where([data-lg-toolbar-button]) {
    position: relative;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: var(--lg-toolbar-item-size);
    height: var(--lg-toolbar-item-size);
    padding: 0 var(--lg-toolbar-item-padding);
    border-radius: 999px;
    white-space: nowrap;
    &[aria-pressed="true"] {
      background: var(--lg-highlight, light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.15)));
    }
  }
  :where([data-lg-toolbar-separator]) {
    flex: none;
    align-self: center;
    width: 1px;
    height: 50%;
    margin: 0 4px;
    background: currentColor;
    opacity: 0.15;
  }
  :where([data-lg-spacer]) {
    flex: none;
    width: calc(var(--lg-toolbar-space) + 2 * var(--lg-toolbar-padding));
  }

  :where([data-lg-highlight]) {
    position: absolute;
    left: 0;
    top: 0;
    border-radius: var(--lg-menu-corner, var(--lg-row-radius, 22px));
    background: var(--lg-highlight, light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.15)));
    opacity: 0;
    pointer-events: none;
    transition:
      transform 0.16s cubic-bezier(0.2, 0.8, 0.3, 1),
      opacity 0.3s cubic-bezier(0.2, 0.8, 0.3, 1);
  }

  /* Menus. Everything follows from the size of their text, 17 by default as on iOS. Its corners go
     around those of the first and last row: 22 and the 10 between them. */
  :where([data-lg-menu-layer]) {
    position: fixed;
    inset: 0;
    width: auto;
    height: auto;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: visible;
    background: none;
    &[data-lg-closing] {
      pointer-events: none;
    }
  }
  :where([data-lg-menu-popup]) {
    position: absolute;
    display: flex;
    --row: var(--lg-menu-row);
    --around: var(--lg-menu-padding);
    --lg-menu-corner: min(var(--lg-row-radius, 999px), var(--row) * 0.524);
    border-radius: calc(var(--lg-menu-corner) + var(--around));
    width: var(--lg-menu-width);
    max-width: calc(100vw - 16px);
    max-height: min(30.6em, 100dvh - 16px);
    box-sizing: border-box;
    outline: none;
    color: light-dark(rgb(0 0 0 / 0.96), rgb(255 255 255 / 0.96));
    font-size: var(--lg-menu-font);
    line-height: 1.1765;
    &[data-lg-closing] {
      pointer-events: none;
    }
  }
  :where([data-lg-menu-list]) {
    --lead: 1.059em;
    --indent: 0em;
    position: relative;
    flex: 1;
    min-width: 0;
    padding: var(--around);
    overflow: hidden auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
    touch-action: pan-y;
  }
  :where([data-lg-row]) {
    position: relative;
    display: flex;
    align-items: center;
    min-height: var(--row);
    padding-block: 0.45em;
    padding-inline: var(--lead) 1.059em;
    box-sizing: border-box;
    border-radius: var(--lg-menu-corner);
    outline: none;
    color: inherit;
    text-decoration: none;
    cursor: default;
    &[data-current] {
      background: var(--lg-highlight, light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.15)));
    }
    &[data-destructive] {
      color: light-dark(#ff383c, #ff4245);
    }
    &[aria-disabled="true"] {
      opacity: 0.3;
    }
    &[data-lg-title] {
      font-weight: calc(400 + 200 * var(--lg-unfolded, 1));
    }
    /* The submenu that opened from it covers it with its title. */
    &[data-lg-open] {
      opacity: 0;
    }
  }
  :where([data-lg-title] ~ *) {
    opacity: var(--lg-unfolded, 1);
  }
  /* With a check in one row, all rows make room for it. */
  :where([data-lg-menu-list]:has([data-lg-row]:not([data-lg-title]) > [data-lg-check])) {
    --lead: 1.941em;
  }
  :where([data-lg-check]) {
    position: absolute;
    inset-inline-start: 0.647em;
    width: 0.765em;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  :where([data-lg-row-icon]) {
    flex: none;
    display: grid;
    place-items: center;
    width: 1.412em;
    height: 1.412em;
    /* It never makes a row higher than its text does. */
    margin-block: -0.2em;
    margin-inline-end: 0.706em;
    & > :is(svg, img) {
      width: 1.176em;
      height: 1.176em;
    }
  }
  /* Rows without an icon keep in line with those that have one. */
  :where([data-lg-menu-list]:has([data-lg-row]:not([data-lg-title]) > [data-lg-row-icon])) {
    --indent: 2.118em;
  }
  :where([data-lg-row]:not(:has(> [data-lg-row-icon])) > [data-lg-row-text]) {
    padding-inline-start: var(--indent);
  }
  :where([data-lg-row-text]) {
    flex: 1;
    min-width: 0;
    overflow-wrap: break-word;
  }
  :where([data-lg-row-detail]) {
    display: block;
    margin-top: 0.077em;
    font-size: 0.765em;
    line-height: 1.385;
    opacity: 0.6;
  }
  :where([data-lg-chevron]) {
    flex: none;
    width: 0.529em;
    margin-inline: 0.235em -0.05em;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
    &:dir(rtl) {
      --down: -90deg;
      scale: -1 1;
    }
    [data-lg-title] > & {
      rotate: calc(var(--down, 90deg) * var(--lg-unfolded, 1));
    }
  }
  :where([data-lg-menu-heading]) {
    padding-block: 0.92em 0.46em;
    padding-inline: 1.385em 2.153em;
    font-size: 0.765em;
    font-weight: 500;
    line-height: 1.385;
    opacity: 0.6;
  }
  :where([data-lg-menu-separator]) {
    height: 1px;
    margin: var(--around) 0.824em;
    background: light-dark(rgb(0 0 0 / 0.08), rgb(255 255 255 / 0.08));
  }
}
`;

// src/scene/styles.ts
function addStyles() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles_default);
  document.adoptedStyleSheets = [sheet, ...document.adoptedStyleSheets];
}

// src/scene/surface.ts
function placeOf(element) {
  const { x, y, width: width2, height: height2 } = element.getBoundingClientRect();
  const scale = (shown, laid) => laid > 0 && Math.abs(shown - laid) > 0.5 ? shown / laid : 1;
  const scaleX = scale(width2, element.offsetWidth);
  const scaleY = scale(height2, element.offsetHeight);
  return { x, y, width: width2 / scaleX, height: height2 / scaleY, scaleX, scaleY };
}
function shiftOf(element, place) {
  const shift = { x: 0, y: 0 };
  const whole = (value) => Number.isInteger(round(value * devicePixelRatio));
  if (whole(place.x) && whole(place.y)) return shift;
  for (let at2 = element; at2; at2 = at2.parentElement) {
    const { transform, translate } = getComputedStyle(at2);
    if (transform !== "none") {
      const { e, f } = new DOMMatrixReadOnly(transform);
      shift.x += e;
      shift.y += f;
    }
    if (translate !== "none") {
      const [x = "0px", y = "0px"] = translate.split(" ");
      const { offsetWidth = 0, offsetHeight = 0 } = at2;
      shift.x += length(x, offsetWidth);
      shift.y += length(y, offsetHeight);
    }
  }
  return shift;
}
function radiusOf(element, style = getComputedStyle(element)) {
  const [a, b, c, d] = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius
  ].map((it) => {
    const value = Number.parseFloat(it);
    return it.endsWith("%") ? value / 100 * Math.min(element.offsetWidth, element.offsetHeight) : value;
  });
  return [a, b, c, d];
}
function shapeOf(box, radius) {
  const { x, y, width: width2, height: height2 } = box;
  const most = Math.min(width2, height2) / 2;
  const radii = typeof radius === "object" ? radius : [0, 0, 0, 0].map(() => radius === "capsule" ? most : radius);
  return [
    x + width2 / 2,
    y + height2 / 2,
    width2 / 2,
    height2 / 2,
    ...radii.map((it) => Math.min(it, most))
  ];
}
var ids2 = 0;
var Surface = class {
  id = ++ids2;
  host;
  canvas = document.createElement("canvas");
  /** Holds the canvas, so that a shadow past the page's edge doesn't make the page wider. */
  #layer = document.createElement("span");
  options;
  /** Draws something else than its element's box: a lens, a menu that is opening. */
  look;
  glow;
  /** The elements whose glass has turned into something else for now, such as a menu. */
  away = /* @__PURE__ */ new Set();
  /** How dark it is, 0 to 1; between the two while it changes over. */
  darkness = 0;
  /** Follows what is behind it, if it is small and nothing says otherwise. */
  luma;
  /** The part of the page that was drawn for it last. */
  covered;
  place = { x: 0, y: 0, width: 0, height: 0, scaleX: 1, scaleY: 1 };
  #tone;
  /** The page's own scheme, and the one asked for. */
  #page = "light";
  #scheme = "light";
  #listeners = /* @__PURE__ */ new Set();
  #radii = 0;
  /** How far transforms move its element. Only known when that isn't on a whole pixel. */
  #shift = { x: 0, y: 0 };
  #tint;
  /** The canvas's box on the page, and the pixels it has; none while there is nothing to see. */
  #canvasBox;
  #style = "";
  /** It lies over its element's content, as a lens does. */
  #above;
  #warned = false;
  constructor(host, options, above = false) {
    this.host = host;
    this.options = options;
    this.#above = above;
    this.#layer.setAttribute("aria-hidden", "true");
    this.#layer.setAttribute("data-lg-layer", above ? "above" : "");
    for (const part of [this.#layer, this.canvas]) part.setAttribute("data-lg-ignore", "");
    this.#layer.append(this.canvas);
    host.setAttribute("data-lg-surface", "");
    this.attach();
  }
  attach() {
    this.host.prepend(this.#layer);
  }
  get tone() {
    return this.#tone ?? "light";
  }
  onTone(listener) {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
  /** Reads what only changes with the page's styles. */
  restyle() {
    const style = getComputedStyle(this.host);
    if (style.overflow !== "visible" && !this.#warned) {
      this.#warned = true;
      console.warn(
        "[liquid-glass] `overflow` on glass cuts off its shadow and rim. Put it on a child:",
        this.host
      );
    }
    const { radius, tint, appearance = "auto" } = this.options;
    this.#radii = radius ?? radiusOf(this.host, style);
    this.#shift = shiftOf(this.host, this.place);
    this.canvas.style.color = tint ?? "";
    this.#tint = tint ? parseColor(getComputedStyle(this.canvas).color) : void 0;
    const page = getComputedStyle(this.host.parentElement ?? this.host);
    const scheme = page.colorScheme;
    this.#page = /^(only )?dark$/.test(scheme) ? "dark" : /^(only )?light$/.test(scheme) ? "light" : scheme === "normal" ? (
      // The page doesn't say. Light text means it is dark.
      luma(parseColor(page.color)) > 0.5 ? "dark" : "light"
    ) : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    this.#scheme = appearance === "auto" ? this.#page : appearance;
  }
  /** Whether small glass may turn dark over dark content and light over light content. */
  get adapts() {
    const { appearance = "auto", tint } = this.options;
    return appearance === "auto" && !tint && !this.#above && Math.min(this.place.width, this.place.height) <= 88;
  }
  /** Settles on light or dark, moves towards it, and says whether it is there. */
  settle(dt) {
    let next = this.#scheme;
    if (this.adapts && this.luma !== void 0) {
      const from = this.#tone ?? next;
      const [low, high] = this.#scheme === "light" ? [0.1, 0.3] : [0.7, 0.9];
      next = this.luma < low ? "dark" : this.luma > high ? "light" : from;
    }
    const goal = next === "dark" ? 1 : 0;
    if (next !== this.#tone) {
      if (this.#tone === void 0) this.darkness = goal;
      this.#tone = next;
      this.host.setAttribute("data-lg-tone", next);
      this.host.toggleAttribute("data-lg-flipped", next !== this.#page);
      for (const listener of this.#listeners) listener();
    }
    const step = dt / 0.3;
    this.darkness += Math.max(-step, Math.min(step, goal - this.darkness));
    return this.darkness === goal;
  }
  recipe(side2, pixelRatio, material = this.options.material ?? "regular") {
    const of = (dark) => recipeFor(material, { side: side2, dark, pixelRatio });
    const recipe = mixRecipes(of(false), of(true), this.darkness).slice();
    if (this.#tint) {
      const [r, g, b, amount] = this.#tint;
      recipe.set([r, g, b, amount], at.tintRed);
    }
    if (this.glow) {
      const { amount, fill, x, y, radius } = this.glow;
      recipe.set([amount, fill, x, y, radius], at.glow);
    }
    return recipe;
  }
  /** How it looks now, or null when there is nothing to see. */
  looks(pixelRatio) {
    const { place } = this;
    if (this.look) return this.look(place, this);
    if (this.away.has(this.host)) return null;
    const { width: width2, height: height2 } = place;
    if (width2 < 1 || height2 < 1) return null;
    const recipe = this.recipe(Math.min(width2, height2), pixelRatio);
    const margin = outset(recipe);
    return {
      recipe,
      box: { x: -margin, y: -margin, width: width2 + 2 * margin, height: height2 + 2 * margin },
      shapes: Float32Array.from(shapeOf({ x: 0, y: 0, width: width2, height: height2 }, this.#radii))
    };
  }
  /** Where the canvas goes for a look, on whole pixels of the display. `put` moves it there. */
  position(look, pixelRatio) {
    this.#canvasBox = void 0;
    if (!look || look.shapes.length === 0) return void 0;
    const { box } = look;
    const { place, host } = this;
    const snap = (value) => Math.round(value * pixelRatio) / pixelRatio;
    const still = place.scaleX === 1 && place.scaleY === 1;
    const x = still ? snap(place.x + box.x) - place.x : box.x;
    const y = still ? snap(place.y + box.y) - place.y : box.y;
    const width2 = Math.ceil(box.width * pixelRatio) / pixelRatio;
    const height2 = Math.ceil(box.height * pixelRatio) / pixelRatio;
    const laid = { x: place.x - this.#shift.x, y: place.y - this.#shift.y };
    const left = snap(laid.x + box.x) - laid.x;
    const top = snap(laid.y + box.y) - laid.y;
    this.#canvasBox = {
      x,
      y,
      width: width2,
      height: height2,
      pixelRatio,
      left: left - host.clientLeft,
      top: top - host.clientTop,
      shiftX: x - left,
      shiftY: y - top
    };
    return { x, y, width: width2, height: height2 };
  }
  put() {
    const box = this.#canvasBox;
    const style = box && Object.values(box).map(round).join();
    if (style === this.#style) return;
    this.#style = style;
    this.canvas.hidden = !box;
    if (!box) return;
    Object.assign(this.canvas.style, {
      left: `${round(box.left)}px`,
      top: `${round(box.top)}px`,
      translate: `${round(box.shiftX)}px ${round(box.shiftY)}px`,
      width: `${Math.round(box.width * box.pixelRatio)}px`,
      height: `${Math.round(box.height * box.pixelRatio)}px`,
      scale: String(1 / box.pixelRatio)
    });
  }
  detach() {
    this.#layer.remove();
    for (const name of ["data-lg-surface", "data-lg-tone", "data-lg-flipped"])
      this.host.removeAttribute(name);
  }
};
var luma = ([r = 0, g = 0, b = 0]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
var round = (value) => Math.round(value * 1e3) / 1e3;

// src/scene/engine.ts
var meterEvery = 250;
var roam = 96;
var linger = meterEvery + 50;
var followable = /^(transform|translate|scale|opacity|offset|computedOffset|easing|composite)$/;
var Engine = class {
  #renderer = new Renderer(
    () => {
      this.#tiles.reset();
      this.#live.reset();
      this.invalidate();
    },
    () => this.invalidate()
  );
  /** Holds the colour behind the page, for the browser to work out what a `var()` in it means. */
  #behind = document.createElement("style");
  /** What plays under glass. */
  #live = new Live(this.#renderer, () => this.wake());
  #tiles = new Tiles(this.#renderer, this.#live);
  #surfaces = /* @__PURE__ */ new Map();
  #tickers = /* @__PURE__ */ new Set();
  /** What a lens treats differently from the rest of the page. */
  roles = /* @__PURE__ */ new Map();
  #spaces = new SpaceMap();
  /** Elements this library moves: their own style changes are no news. */
  #driven = /* @__PURE__ */ new Map();
  #animated = /* @__PURE__ */ new Set();
  #dirty = true;
  #restyle = true;
  #layers = [];
  #order = [];
  #shown = "";
  #awakeUntil = 0;
  #meteredAt = 0;
  #animating = false;
  #waiting = [];
  #sizes = new ResizeObserver(() => this.invalidate());
  /** After `#sizes`, so it draws knowing of them. */
  #loop = new Loop(
    (now, dt) => {
      for (const ticker of this.#tickers) if (!ticker(dt, now)) this.#tickers.delete(ticker);
    },
    (now, dt) => this.#draw(now, dt)
  );
  constructor() {
    addStyles();
    this.#behind.setAttribute("data-lg-ignore", "");
    document.head.append(this.#behind);
    this.backdrop = "Canvas";
    whenPicturesLoad(() => this.invalidate());
    this.#watch();
  }
  /** The colour behind a page that paints none, as in a see-through window. */
  set backdrop(color) {
    this.#behind.style.color = color;
    this.invalidate();
  }
  add(host, options = {}, above = false) {
    const surface = new Surface(host, options, above);
    this.#surfaces.set(host, surface);
    this.#sizes.observe(host);
    this.#renderer.addSurface(surface.id, surface.canvas);
    this.invalidate();
    return surface;
  }
  remove(surface) {
    this.#surfaces.delete(surface.host);
    this.#sizes.unobserve(surface.host);
    this.#renderer.removeSurface(surface.id);
    surface.detach();
    if (this.#surfaces.size === 0) this.#live.reset();
    this.invalidate();
  }
  surfaceOf(element) {
    return this.#surfaces.get(element);
  }
  /** Runs with every frame until it is at rest. */
  animate(ticker) {
    this.#tickers.add(ticker);
    this.wake();
  }
  /** Follows an element that this library moves, without drawing it again. */
  drive(element) {
    const holders = this.#driven.get(element) ?? 0;
    this.#driven.set(element, holders + 1);
    this.#spaces.moving.add(element);
    if (holders === 0) this.invalidate();
    return () => {
      const left = this.#driven.get(element) - 1;
      this.#driven.set(element, left);
      if (left > 0) return;
      this.#driven.delete(element);
      this.#spaces.moving.delete(element);
      this.#spaces.forget(element);
      this.invalidate();
    };
  }
  /** Resolves once everything asked for so far is on screen. */
  drawn() {
    this.invalidate();
    return new Promise((resolve) => this.#waiting.push(resolve));
  }
  /** Something on the page looks different. */
  invalidate() {
    this.#dirty = this.#restyle = true;
    this.wake();
  }
  wake() {
    this.#awakeUntil = performance.now() + linger;
    if (this.#surfaces.size > 0 && document.visibilityState === "visible") this.#loop.wake();
  }
  // ---- What can change ----
  #watch() {
    const changed = () => this.invalidate();
    const moved = () => this.wake();
    const everywhere = { capture: true, passive: true };
    addEventListener("scroll", moved, everywhere);
    const resized = () => {
      this.#spaces.forgetAll();
      this.invalidate();
    };
    addEventListener("resize", resized);
    const denser = () => {
      const here = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
      here.addEventListener("change", () => (denser(), resized()), { once: true });
    };
    denser();
    document.addEventListener(
      "pointerover",
      ({ buttons }) => buttons === 0 && changed(),
      everywhere
    );
    for (const event of [
      "pointerdown",
      "pointerup",
      "focusin",
      "focusout",
      "input",
      "change",
      "toggle"
    ])
      addEventListener(event, changed, everywhere);
    for (const event of [
      "transitionrun",
      "animationstart",
      "transitionend",
      "transitioncancel",
      "animationend"
    ])
      addEventListener(
        event,
        () => {
          this.#animating = true;
          changed();
        },
        everywhere
      );
    for (const event of ["load", "loadeddata", "emptied"])
      document.addEventListener(event, changed, everywhere);
    document.addEventListener("visibilitychange", changed);
    document.fonts.addEventListener("loadingdone", () => {
      forgetFonts();
      this.#spaces.forgetAll();
      this.invalidate();
    });
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", changed);
    new MutationObserver((records) => this.#mutated(records)).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true
    });
  }
  #mutated(records) {
    let changed = false;
    for (const { target, type, attributeName, addedNodes, removedNodes } of records) {
      if (type === "attributes") {
        const element = target;
        if (element.hasAttribute("data-lg-ignore") || attributeName?.startsWith("data-lg-"))
          continue;
        if (attributeName === "style" && this.#driven.has(element)) continue;
      } else if (type === "childList") {
        const surface = this.#surfaces.get(target);
        if (surface && !surface.canvas.isConnected) surface.attach();
        const ours = (node) => node instanceof Element && node.hasAttribute("data-lg-ignore");
        if ([...addedNodes, ...removedNodes].every(ours)) continue;
      }
      this.#spaces.forget(target);
      forgetDrawing(target);
      changed = true;
    }
    if (!changed) return;
    this.#animating = true;
    this.invalidate();
  }
  /** Finds what the browser animates. Slides and fades are followed, the rest is drawn again. */
  #findAnimated() {
    this.#animating = false;
    const before = this.#animated.size;
    const found = /* @__PURE__ */ new Set();
    for (const animation of document.getAnimations()) {
      const { effect } = animation;
      if (animation.playState !== "running" || !(effect instanceof KeyframeEffect)) continue;
      const { target } = effect;
      if (!target || effect.pseudoElement || target.closest("[data-lg-ignore]")) continue;
      this.#animating = true;
      const followed = effect.getKeyframes().every(
        (frame) => Object.keys(frame).every((name) => followable.test(name)) && !/rotate|skew|matrix|3d/.test(String(frame.transform))
      );
      if (!target.matches("svg *")) found.add(target);
      if (!followed && this.#underGlass(target)) this.#dirty = true;
    }
    for (const element of this.#animated)
      if (!found.has(element)) {
        this.#animated.delete(element);
        if (!this.#driven.has(element)) this.#spaces.moving.delete(element);
        this.#spaces.forget(element);
        this.#dirty = true;
      }
    for (const element of found)
      if (!this.#animated.has(element)) {
        this.#animated.add(element);
        this.#spaces.moving.add(element);
        this.#spaces.forget(element);
        this.#dirty = true;
      }
    if (before !== this.#animated.size) this.#dirty = true;
  }
  /** Whether what was drawn for glass still is all it shows, as it stays in view or scrolls along. */
  #covers(drawn, now) {
    const holds = (x, y) => now.x >= x && now.y >= y && now.x + now.width <= x + drawn.width && now.y + now.height <= y + drawn.height;
    return holds(drawn.x, drawn.y) || holds(drawn.x + drawn.scrollX - scrollX, drawn.y + drawn.scrollY - scrollY);
  }
  #underGlass(element) {
    const rect = element.getBoundingClientRect();
    return [...this.#surfaces.values()].some((surface) => {
      const { x, y, width: width2, height: height2, scaleX, scaleY } = surface.place;
      const margin = 100;
      return overlaps(rect, {
        x: x - margin,
        y: y - margin,
        width: width2 * scaleX + 2 * margin,
        height: height2 * scaleY + 2 * margin
      });
    });
  }
  // ---- A frame ----
  #draw(now, dt) {
    if (this.#surfaces.size === 0 || document.visibilityState !== "visible") return false;
    if (!this.#renderer.ready) return this.#tickers.size > 0 || !this.#renderer.lost;
    if (this.#animating) this.#findAnimated();
    const pixelRatio = devicePixelRatio;
    const meter = now - this.#meteredAt > meterEvery;
    if (meter) this.#meteredAt = now;
    let settled = true;
    const frames = [];
    const glass2 = /* @__PURE__ */ new Map();
    const byId = /* @__PURE__ */ new Map();
    const view = { x: -64, y: -64, width: innerWidth + 128, height: innerHeight + 128 };
    const surfaces = [...this.#surfaces.values()];
    for (const [id, luma2] of this.#renderer.measured())
      for (const surface of surfaces) if (surface.id === id) surface.luma = luma2;
    for (const surface of surfaces) {
      surface.place = placeOf(surface.host);
      if (this.#restyle) surface.restyle();
    }
    this.#restyle = false;
    for (const space of this.#spaces.used) space.measure();
    for (const surface of surfaces) {
      if (!surface.settle(dt)) settled = false;
      const look = surface.looks(pixelRatio);
      const box = surface.position(look, pixelRatio);
      if (!look || !box) continue;
      const { place } = surface;
      const frame = {
        id: surface.id,
        x: place.x + box.x * place.scaleX,
        y: place.y + box.y * place.scaleY,
        scaleX: place.scaleX,
        scaleY: place.scaleY,
        width: box.width,
        height: box.height,
        originX: -box.x,
        originY: -box.y,
        recipe: look.recipe,
        dark: surface.darkness > 0.5,
        shapes: look.shapes,
        melt: look.melt ?? 0,
        soft: look.soft ?? 0,
        meter: meter && surface.adapts
      };
      const region = backdropArea(frame, pixelRatio);
      if (!overlaps(region, view)) continue;
      frames.push(frame);
      const escaped = surface.covered !== void 0 && !this.#covers(surface.covered, region);
      if (escaped) this.#dirty = true;
      const room = escaped ? roam : 0;
      const entry = {
        id: surface.id,
        region: {
          x: region.x - room,
          y: region.y - room,
          width: region.width + 2 * room,
          height: region.height + 2 * room
        },
        density: pageDensity(look.recipe, pixelRatio)
      };
      glass2.set(surface.host, entry);
      byId.set(surface.id, entry);
    }
    const shown = frames.map((frame) => frame.id).join();
    const strayed = [...this.#spaces.used].some((space) => space.strayed);
    if (this.#dirty || strayed || shown !== this.#shown) {
      this.#dirty = false;
      this.#shown = shown;
      for (const surface of surfaces) {
        const region = byId.get(surface.id)?.region;
        surface.covered = region && { ...region, scrollX, scrollY };
      }
      this.#drawPage(glass2, byId, pixelRatio);
    }
    const spaces = new Float32Array(this.#order.length * spaceSize);
    for (const [index, { x, y, scaleX, scaleY, opacity }] of this.#order.entries())
      spaces.set([x, y, scaleX, scaleY, opacity], index * spaceSize);
    for (const surface of surfaces) surface.put();
    this.#live.send();
    this.#renderer.draw(pixelRatio, spaces, this.#layers, frames);
    for (const done of this.#waiting.splice(0)) done();
    return this.#tickers.size > 0 || this.#animating || this.#live.restless || this.#renderer.measuring || !settled || now < this.#awakeUntil;
  }
  #drawPage(glass2, byId, pixelRatio) {
    this.#spaces.begin();
    const walk = new Walk({
      root: document.documentElement,
      spaces: this.#spaces,
      glass: glass2,
      roles: this.roles,
      backdrop: getComputedStyle(this.#behind).color
    });
    const entries = walk.run();
    this.#live.watch(walk.live);
    this.#order = [];
    const places = /* @__PURE__ */ new Map();
    this.#layers = this.#tiles.layers(
      entries,
      byId,
      (space) => {
        let place = places.get(space);
        if (place === void 0) {
          place = this.#order.push(space) - 1;
          places.set(space, place);
        }
        return place;
      },
      pixelRatio
    );
  }
};
var engine;
function theEngine() {
  return engine ??= new Engine();
}

// src/motion/spring.ts
var { PI: PI3, abs: abs2, cos: cos2, exp, max: max4, min: min4, sign: sign2, sin: sin2, sqrt, tanh } = Math;
var Spring = class {
  value;
  target;
  velocity = 0;
  timing;
  constructor(value, timing) {
    this.value = this.target = value;
    this.timing = timing;
  }
  /** Heads for another value, keeping its speed. `impulse` throws it off a little harder. */
  to(target, timing = this.timing, impulse = 0) {
    this.timing = timing;
    this.velocity += (target - this.target) * (2 * PI3 / timing[0]) ** 2 * impulse;
    this.target = target;
  }
  /** Is there at once. */
  jump(value) {
    this.value = this.target = value;
    this.velocity = 0;
  }
  /** Moves on, and says whether it still moves. */
  step(dt, rest2 = 1e-3) {
    const [response, damping] = this.timing;
    const w = 2 * PI3 / response;
    const k = damping * w;
    const x = this.value - this.target;
    const b = this.velocity + k * x;
    const fall = exp(-k * dt);
    if (damping < 1) {
      const d = w * sqrt(1 - damping * damping);
      const [c, s] = [cos2(d * dt), sin2(d * dt)];
      const at2 = x * c + b / d * s;
      this.value = this.target + fall * at2;
      this.velocity = fall * (b * c - d * x * s - k * at2);
    } else {
      const at2 = x + b * dt;
      this.value = this.target + fall * at2;
      this.velocity = fall * (b - k * at2);
    }
    if (abs2(this.value - this.target) > rest2 || abs2(this.velocity) > rest2 * 10) return true;
    this.jump(this.target);
    return false;
  }
};
var clamp = (value, low = 0, high = 1) => min4(high, max4(low, value));
var mix = (from, to, amount) => from + (to - from) * amount;
var band = (distance, pull = 1) => sign2(distance) * 12 * pull * (1 - 1 / (0.55 * abs2(distance) / 12 + 1));
function soft(value, low, high) {
  const give = (high - low) / 3;
  if (value < low) return low + give * tanh(0.55 * (value - low) / give);
  if (value > high) return high + give * tanh(0.55 * (value - high) / give);
  return value;
}
var reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// src/motion/flex.ts
var { abs: abs3, hypot: hypot2, max: max5, min: min5, sign: sign3 } = Math;
var mouseShare = 0.5;
function giveOf(width2, height2) {
  const t = clamp((min5(width2, height2) - 44) / 116);
  const u = clamp((max5(width2, height2) - 44) / 116);
  const small = max5(width2, height2) < 120;
  return {
    lift: small ? 16 : mix(16, 4, t),
    stiffness: small ? 2e3 : mix(6e3, 24e3, t),
    inside: 0.25,
    held: [mix(0.262, 0.314, u), 0.625],
    free: [mix(0.4, 0.36, u), mix(0.375, 0.6, u)],
    glow: small ? 1 : mix(1, 0, t),
    glowAround: small ? 1 : mix(0.3, 0.2, t)
  };
}
var Bend = class {
  scaleX = new Spring(1, [0.3, 1]);
  scaleY = new Spring(1, [0.3, 1]);
  x = new Spring(0, [0.3, 1]);
  y = new Spring(0, [0.3, 1]);
  to([scaleX, scaleY, x, y], timing) {
    this.scaleX.to(scaleX, timing);
    this.scaleY.to(scaleY, timing);
    this.x.to(x, timing);
    this.y.to(y, timing);
  }
  step(dt) {
    const moving = [this.scaleX.step(dt, 1e-5), this.scaleY.step(dt, 1e-5)];
    return [...moving, this.x.step(dt, 0.01), this.y.step(dt, 0.01)].includes(true);
  }
};
var Flex = class extends Bend {
  #glow = new Spring(0, [0.1, 1]);
  #around = new Spring(0, [0.1, 1]);
  #spread = new Spring(1, [0.5, 1]);
  #glowX = new Spring(0, [0.15, 1]);
  #glowY = new Spring(0, [0.15, 1]);
  #give = giveOf(44, 44);
  #size = [44, 44];
  #from;
  #pull = 1;
  #lift = 0;
  get held() {
    return this.#from !== void 0;
  }
  press(at2, width2, height2, mouse, give = giveOf(width2, height2)) {
    this.#give = give;
    this.#pull = mouse ? mouseShare : 1;
    this.#lift = give.lift * (mouse ? mouseShare * min5(1, min5(width2, height2) / 44) : 1);
    this.#size = [width2, height2];
    this.#from = at2;
    if (this.#around.value < 0.01) {
      this.#glowX.jump(at2.x);
      this.#glowY.jump(at2.y);
    }
    this.#spread.jump(1);
    this.#glow.to(1, [0.1, 1]);
    this.#around.to(1, [0.1, 1]);
    this.move(at2);
  }
  move(at2) {
    if (!this.#from) return;
    const [width2, height2] = this.#size;
    const { stiffness, held, inside: share } = this.#give;
    const inside = { x: clamp(at2.x, 0, width2), y: clamp(at2.y, 0, height2) };
    const x = at2.x - this.#from.x;
    const y = at2.y - this.#from.y;
    this.#glowX.to(inside.x);
    this.#glowY.to(inside.y);
    if (hypot2(x, y) > 50) {
      this.#around.to(0.5, [0.5, 1]);
      this.#spread.to(2);
    }
    if (reducedMotion()) return;
    const pull = (total, within) => this.#pull * (abs3(total) - (1 - share) * abs3(within)) / stiffness;
    const pullX = pull(x, inside.x - this.#from.x);
    const pullY = pull(y, inside.y - this.#from.y);
    const grown = 1 + this.#lift / max5(width2, height2);
    this.to(
      [
        grown + pullX - pullY,
        grown + pullY - pullX,
        width2 * sign3(x) * pullX,
        height2 * sign3(y) * pullY
      ],
      held
    );
  }
  release() {
    this.#from = void 0;
    this.to([1, 1, 0, 0], this.#give.free);
    this.#glow.to(0, [0.5, 1]);
    this.#around.to(0, [0.5, 1]);
    this.#spread.to(4);
  }
  /** The light under the finger, for a surface to draw. */
  get light() {
    if (this.#glow.value < 2e-3 && this.#around.value < 2e-3) return void 0;
    const [width2, height2] = this.#size;
    return {
      amount: this.#give.glowAround * this.#around.value,
      fill: this.#give.glow * this.#glow.value,
      x: this.#glowX.value,
      y: this.#glowY.value,
      radius: min5(160, 1.5 * min5(width2, height2)) / 2 * this.#spread.value
    };
  }
  step(dt) {
    const lit = [this.#glow, this.#around, this.#spread, this.#glowX, this.#glowY].map(
      (it) => it.step(dt, 2e-3)
    );
    return [super.step(dt), ...lit].includes(true);
  }
};
var Drift = class extends Bend {
  #at;
  #velocity;
  #speeding = { x: 0, y: 0 };
  #still = 0;
  /** Follows the lens's centre. `width` and `height` are the size it is, or is becoming. */
  follow(at2, width2, height2, held, dt) {
    if (reducedMotion()) return;
    this.#still += dt;
    if (this.#still < 33e-4) return;
    this.#sample(at2, this.#still);
    this.#still = 0;
    const t = clamp((min5(width2, height2) - 37) / 33);
    const strength = mix(2e3, 2500, t);
    const movement = mix(10, 100, t);
    const [least, most] = [mix(0.9, 0.75, t), mix(1.1, 1.15, t)];
    const limits = (size) => [max5(least, 1 - movement / size), min5(most, 1 + movement / size)];
    const [lowX, highX] = limits(width2);
    const [lowY, highY] = limits(height2);
    const a = this.#speeding.x / strength;
    const b = this.#speeding.y / strength;
    const xx = soft(1 + a * (highX - 1), lowX, highX);
    const xy = soft(1 + a * (lowY - 1), lowY, highY);
    const yy = soft(1 + b * (highY - 1), lowY, highY);
    const yx = soft(1 + b * (lowX - 1), lowX, highX);
    const velocity = this.#velocity ?? { x: 0, y: 0 };
    const way = (value) => value < 0 ? -1 : 1;
    this.to(
      [
        xx + yx - 1,
        xy + yy - 1,
        (1 - xx) * width2 * way(velocity.x) / 2,
        (1 - yy) * height2 * way(velocity.y) / 2
      ],
      [mix(0.444, 0.5, t), held ? mix(0.56, 0.9, t) : mix(0.56, 1, t)]
    );
  }
  /** Smooths position, speed and the change of speed, each by three tenths a sample. */
  #sample(at2, dt) {
    if (dt > 0.05 || !this.#at) {
      this.#at = at2;
      this.#velocity = void 0;
      this.#speeding = { x: 0, y: 0 };
      return;
    }
    const last = this.#at;
    this.#at = { x: mix(last.x, at2.x, 0.3), y: mix(last.y, at2.y, 0.3) };
    const raw = { x: (this.#at.x - last.x) / dt, y: (this.#at.y - last.y) / dt };
    const before = this.#velocity;
    this.#velocity = before ? { x: mix(before.x, raw.x, 0.3), y: mix(before.y, raw.y, 0.3) } : raw;
    const change = (now, then) => (abs3(now) - abs3(then)) / dt;
    const speeding = {
      x: change(this.#velocity.x, before?.x ?? 0),
      y: change(this.#velocity.y, before?.y ?? 0)
    };
    this.#speeding = before ? { x: mix(this.#speeding.x, speeding.x, 0.3), y: mix(this.#speeding.y, speeding.y, 0.3) } : speeding;
  }
};

// src/motion/drag.ts
var byMouse = (event) => event.pointerType === "mouse";
var pullOf = (event) => byMouse(event) ? mouseShare : 1;
var readsLeft = (element) => getComputedStyle(element).direction === "rtl";
var rest = 150;
function onDrag(element, handlers) {
  let pointer;
  let toLocal;
  let since = 0;
  const { signal, abort } = controller();
  element.addEventListener(
    "pointerdown",
    (event) => {
      if (pointer !== void 0 || event.button !== 0) return;
      const rect = element.getBoundingClientRect();
      const scale = rect.width / element.offsetWidth || 1;
      toLocal = ({ clientX, clientY }) => ({
        x: (clientX - rect.x) / scale,
        y: (clientY - rect.y) / scale
      });
      if (handlers.down(toLocal(event), event) === false) return;
      pointer = event.pointerId;
      since = event.timeStamp;
      if (event.pointerType === "touch") holdText(true);
    },
    { signal }
  );
  element.addEventListener(
    "touchmove",
    (event) => {
      if (pointer === void 0 || !event.cancelable) return;
      if (event.timeStamp - since > rest) event.preventDefault();
    },
    { signal, passive: false }
  );
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerId === pointer) handlers.move?.(toLocal(event), event);
    },
    { signal, passive: true }
  );
  for (const type of ["pointerup", "pointercancel"])
    window.addEventListener(
      type,
      (event) => {
        if (event.pointerId !== pointer) return;
        pointer = void 0;
        holdText(false);
        handlers.up(toLocal(event), type === "pointercancel");
      },
      { signal }
    );
  return () => {
    abort();
    if (pointer !== void 0) holdText(false);
  };
}
var freeing;
function holdText(held) {
  const root = document.documentElement;
  clearTimeout(freeing);
  if (held) root.setAttribute("data-lg-held", "");
  else if (root.hasAttribute("data-lg-held"))
    freeing = setTimeout(() => root.removeAttribute("data-lg-held"), 300);
}
function controller() {
  const it = new AbortController();
  return { signal: it.signal, abort: () => it.abort() };
}

// src/motion/lens.ts
var thumbs = {
  up: { size: [0.27, 0.625], impulse: 0.032 },
  down: { size: [0.5, 0.7], impulse: 0.016 }
};
var glides = { size: [0.25, 1], impulse: 0 };
var timings = { knob: thumbs, thumb: thumbs, lens: { up: glides, down: glides } };
var fade = [0.4, 1];
var hang = 0.22;
var Lens = class {
  surface;
  /** How far it is lifted, by size (may overshoot) and by look. */
  size = new Spring(0, [0.25, 1]);
  glass = new Spring(0, [0.25, 1]);
  #drift = new Drift();
  #options;
  #engine;
  #undrive;
  #host = document.createElement("span");
  #at = { x: 0, y: 0 };
  #rest = [0, 0];
  #lifted = [0, 0];
  #held = false;
  #up = 0;
  #pillSize = "";
  constructor(engine2, options) {
    this.#engine = engine2;
    this.#options = options;
    this.#host.setAttribute("data-lg-lens", "");
    options.control.append(this.#host);
    this.surface = engine2.add(this.#host, {}, true);
    this.surface.look = (place) => this.#look(place.width, place.height);
    this.#undrive = engine2.drive(options.pill);
    if (options.material !== "lens") engine2.roles.set(options.pill, { content: this.surface.id });
  }
  /** Whether it is off its track, or on its way. */
  get lifted() {
    return this.#held || this.glass.value > 0;
  }
  lift() {
    this.#held = true;
    this.#up = 0;
    const { size, impulse } = timings[this.#options.material].up;
    this.size.to(1, size, impulse);
    this.glass.to(1, size, impulse);
  }
  lower() {
    this.#held = false;
  }
  /** Puts it somewhere: its centre in the control, its size at rest and lifted. */
  place(at2, rest2, lifted2) {
    this.#at = at2;
    this.#rest = rest2;
    this.#lifted = lifted2;
  }
  step(dt) {
    this.#up += dt;
    if (!this.#held && this.size.target === 1 && this.#up >= hang) {
      const { size, impulse } = timings[this.#options.material].down;
      this.size.to(0, size, impulse);
      this.glass.to(0, fade);
    }
    const wasUp = this.glass.value > 0 || this.glass.target > 0;
    let moving = [this.size.step(dt), this.glass.step(dt, 2e-3)].includes(true);
    if (wasUp) {
      if (this.#drift.step(dt)) moving = true;
      const [width2, height2] = this.size.target === 1 ? this.#lifted : this.#rest;
      const drawn = { x: this.#at.x + this.#drift.x.value, y: this.#at.y + this.#drift.y.value };
      this.#drift.follow(drawn, width2, height2, this.#held, dt);
    }
    this.#options.control.toggleAttribute("data-lg-lifted", this.glass.value > 0.5);
    this.#movePill();
    return moving || this.size.target === 1;
  }
  /** Its box now, bent by its own speed. */
  #box() {
    const amount = this.size.value;
    const { scaleX, scaleY, x, y } = this.#drift;
    const width2 = mix(this.#rest[0], this.#lifted[0], amount) * scaleX.value;
    const height2 = mix(this.#rest[1], this.#lifted[1], amount) * scaleY.value;
    return {
      x: this.#at.x + x.value * scaleX.value - width2 / 2,
      y: this.#at.y + y.value * scaleY.value - height2 / 2,
      width: width2,
      height: height2
    };
  }
  #movePill() {
    const { pill } = this.#options;
    const [width2, height2] = this.#rest;
    const size = `${width2}px ${height2}px`;
    if (size !== this.#pillSize) {
      this.#pillSize = size;
      pill.style.width = `${width2}px`;
      pill.style.height = `${height2}px`;
      this.#engine.invalidate();
    }
    const box = this.#box();
    const [scaleX, scaleY] = [box.width / (width2 || 1), box.height / (height2 || 1)];
    pill.style.transform = scaleX === 1 && scaleY === 1 ? `translate(${box.x}px, ${box.y}px)` : `translate(${box.x}px, ${box.y}px) scale(${scaleX}, ${scaleY})`;
    pill.style.opacity = String(1 - clamp(this.glass.value));
  }
  #look(controlWidth, controlHeight) {
    const amount = clamp(this.glass.value);
    if (amount === 0) return null;
    const { margin = 32, material } = this.#options;
    const box = this.#box();
    const side2 = Math.min(box.width, box.height);
    const lifted2 = recipeFor(material, {
      side: side2,
      dark: this.surface.darkness > 0.5,
      pixelRatio: devicePixelRatio
    });
    return {
      recipe: mixRecipes(lowered[material], lifted2, amount),
      box: {
        x: -margin,
        y: -margin,
        width: controlWidth + 2 * margin,
        height: controlHeight + 2 * margin
      },
      shapes: Float32Array.from(shapeOf(box, "capsule"))
    };
  }
  remove() {
    this.#undrive();
    this.#engine.roles.delete(this.#options.pill);
    this.#engine.remove(this.surface);
    this.#host.remove();
  }
};

// src/controls/press.ts
var Bender = class {
  #element;
  /** The element's own `translate`, while it is bent. */
  #own;
  constructor(element) {
    this.#element = element;
  }
  apply({ scaleX, scaleY, x, y }) {
    const { style } = this.#element;
    if (scaleX.value === 1 && scaleY.value === 1 && x.value === 0 && y.value === 0) {
      if (this.#own) style.scale = style.translate = "";
      this.#own = void 0;
      return;
    }
    if (!this.#own) {
      const [left2 = "0px", top2 = "0px"] = getComputedStyle(this.#element).translate.replace("none", "0px").split(" ");
      this.#own = [left2, top2];
    }
    const [left, top] = this.#own;
    style.scale = `${scaleX.value} ${scaleY.value}`;
    style.translate = `calc(${left} + ${x.value * scaleX.value}px) calc(${top} + ${y.value * scaleY.value}px)`;
  }
};
function pressable(engine2, host, light) {
  const flex = new Flex();
  const bender = new Bender(host);
  let undrive;
  const step = (dt) => {
    const moving = flex.step(dt);
    bender.apply(flex);
    light(flex.light);
    if (!moving && !flex.held) {
      undrive?.();
      undrive = void 0;
    }
    return moving;
  };
  const stop = onDrag(host, {
    down(at2, event) {
      if (host.matches(":disabled, [aria-disabled=true]")) return false;
      undrive ??= engine2.drive(host);
      host.setAttribute("data-lg-pressed", "");
      flex.press(at2, host.offsetWidth, host.offsetHeight, byMouse(event));
      engine2.animate(step);
    },
    move(at2) {
      flex.move(at2);
      engine2.animate(step);
    },
    up() {
      host.removeAttribute("data-lg-pressed");
      flex.release();
      engine2.animate(step);
    }
  });
  return () => {
    stop();
    undrive?.();
  };
}

// src/controls/tabs.ts
var inset2 = 4;
var grows = 16 / 62;
var magnified = 0.16;
var TabsMotion = class {
  #engine;
  #parts;
  #lens;
  #flex = new Flex();
  #bender;
  #x = new Spring(0, [0.4, 0.85]);
  #light;
  #stop;
  #undo = [];
  #copies = [];
  #tabs = [];
  #size = { width: 0, height: 0 };
  #selected = -1;
  #held = false;
  #dragged = false;
  #landing = false;
  #scale = "";
  constructor(engine2, light, parts, onSelect) {
    this.#engine = engine2;
    this.#light = light;
    this.#bender = new Bender(parts.control);
    this.#parts = parts;
    this.#lens = new Lens(engine2, { material: "lens", control: parts.control, pill: parts.pill });
    engine2.roles.set(parts.row, { except: this.#lens.surface.id });
    engine2.roles.set(parts.tinted, {
      only: this.#lens.surface.id,
      content: this.#lens.surface.id
    });
    this.#undo.push(engine2.drive(parts.control));
    let anchor = 0;
    let start = 0;
    let over = 0;
    this.#stop = onDrag(parts.control, {
      down: (at2, event) => {
        over = this.#at(at2.x);
        anchor = at2.x - this.#centre(over);
        start = at2.x;
        this.#held = true;
        this.#dragged = this.#landing = false;
        this.#lens.lift();
        this.#x.to(this.#centre(over), [0.4, 0.85]);
        this.#flex.press(at2, this.#size.width, this.#size.height, byMouse(event));
        this.#run();
      },
      move: (at2) => {
        this.#flex.move(at2);
        if (Math.abs(at2.x - start) >= inset2) this.#dragged = true;
        if (this.#dragged) {
          const half = (this.#tabs[over]?.width ?? 0) / 2;
          this.#x.to(clamp(at2.x - anchor, half, this.#size.width - half), [0.2, 0.85]);
          over = this.#at(at2.x);
        }
        this.#run();
      },
      up: (_, cancelled) => {
        this.#held = false;
        this.#flex.release();
        const next = cancelled ? this.#selected : over;
        const again = next === this.#selected;
        if (Math.abs(this.#x.value - this.#x.target) < 8) this.#lens.lower();
        else this.#landing = true;
        this.#selected = next;
        this.#x.to(this.#centre(next), [0.4, 0.85]);
        if (!cancelled && (!again || !this.#dragged)) onSelect(next);
        this.#run();
      }
    });
  }
  /** The tab under a point. Neighbours overlap, and the selected one goes first. */
  #at(x) {
    const has = ({ left, width: width2 }) => x >= left && x < left + width2;
    const selected = this.#tabs[this.#selected];
    if (selected && has(selected)) return this.#selected;
    let best = 0;
    for (const index of this.#tabs.keys())
      if (Math.abs(this.#centre(index) - x) < Math.abs(this.#centre(best) - x)) best = index;
    return best;
  }
  #centre(index) {
    const tab = this.#tabs[index];
    return tab ? tab.left + tab.width / 2 : 0;
  }
  select(index) {
    if (this.#held || index === this.#selected) return;
    const first = this.#selected < 0;
    this.#selected = index;
    this.#x.to(this.#centre(index), [0.4, 0.85]);
    if (first) this.#x.jump(this.#x.target);
    this.#run();
  }
  layout(items, copies) {
    const { control } = this.#parts;
    this.#size = { width: control.offsetWidth, height: control.offsetHeight };
    this.#tabs = items.map((element) => ({ left: element.offsetLeft, width: element.offsetWidth }));
    if (copies.some((copy, index) => copy !== this.#copies[index])) {
      for (const undo of this.#undo.splice(1)) undo();
      for (const copy of copies) this.#undo.push(this.#engine.drive(copy));
      this.#copies = [...copies];
    }
    if (this.#held || this.#selected < 0) return;
    this.#x.jump(this.#centre(this.#selected));
    this.#run();
  }
  #step = (dt) => {
    const moving = [this.#x.step(dt, 0.01), this.#flex.step(dt)].includes(true);
    if (this.#landing && Math.abs(this.#x.value - this.#x.target) < 8) {
      this.#landing = false;
      this.#lens.lower();
    }
    const { width: width2, height: height2 } = this.#size;
    const tab = this.#tabs[Math.max(0, this.#selected)]?.width ?? width2;
    const rest2 = [tab, height2 - 2 * inset2];
    const lifted2 = [rest2[0] + grows * height2, rest2[1] + grows * height2];
    this.#lens.place({ x: this.#x.value, y: height2 / 2 }, rest2, lifted2);
    const lens = this.#lens.step(dt);
    const scale = `scale(${1 + magnified * clamp(this.#lens.size.value)})`;
    if (scale !== this.#scale) {
      this.#scale = scale;
      for (const copy of this.#copies) copy.style.transform = scale;
    }
    this.#bender.apply(this.#flex);
    this.#light(this.#flex.light);
    return lens || moving || this.#held;
  };
  #run() {
    this.#engine.animate(this.#step);
  }
  remove() {
    this.#stop();
    for (const undo of this.#undo) undo();
    this.#engine.roles.delete(this.#parts.row);
    this.#engine.roles.delete(this.#parts.tinted);
    this.#lens.remove();
  }
};

// src/controls/switch.ts
var [width, height] = [63, 28];
var thumb = { off: 20.5, on: 42.5, rest: [37, 24], lifted: [58, 38.33] };
var turnAt = 25;
var strip = 567;
var SwitchMotion = class {
  #engine;
  #parts;
  #lens;
  #x;
  #strip;
  #stop;
  #undrive;
  /** Where the finger wants the thumb, while it is down. */
  #pull = 0;
  /** How far past its ends it can be pulled. */
  #give = 1;
  #from = 0;
  #turnedAt = 0;
  #held = false;
  #tap = false;
  #on;
  #before;
  constructor(engine2, parts, on, onChange) {
    this.#engine = engine2;
    this.#parts = parts;
    this.#on = this.#before = on;
    this.#x = new Spring(on ? thumb.on : thumb.off, [0.3, 1]);
    this.#strip = new Spring(on ? 0 : -strip, [0.68, 1]);
    this.#lens = new Lens(engine2, { material: "knob", control: parts.control, pill: parts.pill });
    this.#undrive = engine2.drive(parts.fill);
    this.#stop = onDrag(parts.control, {
      down: ({ x }, event) => {
        if (parts.control.matches(":disabled")) return false;
        this.#held = this.#tap = true;
        this.#from = x;
        this.#give = pullOf(event);
        this.#before = this.#on;
        this.#turnedAt = this.#pull = 0;
        this.#lens.lift();
        this.#run();
      },
      move: ({ x }) => {
        this.#pull = (x - this.#from) / this.#scale * (this.#mirrored ? -1 : 1);
        const needed = this.#on ? -turnAt : turnAt;
        const since = this.#pull - this.#turnedAt;
        if (Math.sign(since) !== Math.sign(needed) || Math.abs(since) <= turnAt) return;
        this.#tap = false;
        this.#turnedAt = this.#pull;
        this.#turn(!this.#on);
      },
      up: (_, cancelled) => {
        this.#held = false;
        if (cancelled) this.#turn(this.#before);
        else if (this.#tap) this.#turn(!this.#on);
        this.#lens.lower();
        if (this.#on !== this.#before) onChange(this.#on);
        this.#run();
      }
    });
    this.#step(0);
  }
  get #mirrored() {
    return readsLeft(this.#parts.control);
  }
  get #scale() {
    return this.#parts.control.offsetHeight / height || 1;
  }
  /** Follows a change from outside, like a key press. */
  set(on) {
    if (on === this.#on || this.#held) return;
    this.#turn(on);
    this.#run();
  }
  #turn(on) {
    if (on === this.#on) return;
    this.#on = on;
    this.#strip.velocity = 0;
    this.#strip.to(on ? 0 : -strip, on ? [0.68, 1] : [0.4, 1]);
  }
  #step = (dt) => {
    const at2 = (on) => on ? thumb.on : thumb.off;
    const wanted = at2(this.#held ? this.#before : this.#on) + (this.#held ? this.#pull : 0);
    const inside = clamp(wanted, thumb.off, thumb.on);
    this.#x.to(inside + band(wanted - inside, this.#give));
    const moving = [this.#x.step(dt, 0.01), this.#strip.step(dt, 0.5)].includes(true);
    const k = this.#scale;
    const side2 = this.#mirrored ? -1 : 1;
    const middle = width * k / 2;
    const sized = ([w, h]) => [w * k, h * k];
    this.#lens.place(
      { x: middle + (this.#x.value * k - middle) * side2, y: height / 2 * k },
      sized(thumb.rest),
      sized(thumb.lifted)
    );
    this.#parts.fill.style.transform = `translateX(${this.#strip.value * k * side2}px)`;
    return this.#lens.step(dt) || moving;
  };
  #run() {
    this.#engine.animate(this.#step);
  }
  /** Measures again, after its size changed. */
  layout() {
    this.#run();
  }
  remove() {
    this.#stop();
    this.#undrive();
    this.#lens.remove();
  }
};

// src/index.ts
function glass(element, { interactive, ...options } = {}) {
  const engine2 = theEngine();
  const surface = engine2.add(element, options);
  const stop = interactive ? pressable(engine2, element, (glow) => {
    surface.glow = glow;
  }) : void 0;
  return {
    get tone() {
      return surface.tone;
    },
    onTone: (listener) => surface.onTone(listener),
    update(next) {
      surface.options = next;
      engine2.invalidate();
    },
    remove() {
      stop?.();
      engine2.remove(surface);
    }
  };
}
var glassDrawn = () => theEngine().drawn();
var refreshGlass = () => theEngine().invalidate();
var setGlassBackdrop = (color) => {
  theEngine().backdrop = color;
};

// src/vanilla-entry.ts
var drive = (el) => theEngine().drive(el);
function tabs(control, onSelect, look = { appearance: "dark" }) {
  const e = theEngine(), surface = e.add(control, { radius: "capsule", ...look });
  const q = (s) => control.querySelector(s);
  const row = q("[data-lg-tabs='']"), tinted = q("[data-lg-tabs=tinted]");
  const m = new TabsMotion(e, (g) => {
    surface.glow = g;
  }, { control, pill: q("[data-lg-pill]"), row, tinted }, onSelect);
  const kids = (x) => [...x.children];
  const ro = new ResizeObserver(() => m.layout(kids(row), kids(tinted)));
  ro.observe(control);
  return { select: (i) => m.select(i), layout: (a, b) => m.layout(a, b), remove() {
    ro.disconnect();
    m.remove();
    e.remove(surface);
  } };
}
function toggle(control, on, onChange) {
  const q = (s) => control.querySelector(s);
  return new SwitchMotion(theEngine(), { control, pill: q("[data-lg-thumb]"), fill: q("[data-lg-fill]") }, on, onChange);
}
export {
  drive,
  glass,
  glassDrawn,
  refreshGlass,
  setGlassBackdrop,
  tabs,
  toggle
};
