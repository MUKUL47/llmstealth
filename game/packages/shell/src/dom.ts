type Attrs = Record<string, string | number | boolean | null | undefined | EventListener>;
type Kid = Node | string | null | undefined | false | Kid[];

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = String(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  append(el, kids);
  return el;
}

function append(el: Element, kids: Kid[]) {
  for (const k of kids) {
    if (Array.isArray(k)) append(el, k);
    else if (k !== null && k !== undefined && k !== false) el.append(k);
  }
}

// 24 px grid, stroke only, colour from currentColor; the same set as packs/ui/ui.js plus menu-only shapes.
const P: Record<string, string> = {
  check: "M4 12.5l5 5L20 6.5",
  cross: "M6 6l12 12M18 6L6 18",
  dash: "M6 12h12",
  circle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  play: "M7 4l13 8-13 8z",
  restart: "M4 12a8 8 0 1 0 3-6.2M4 4v5h5",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 2L6 8.5 4 8l-1 3 2 1v2l-2 1 1 3 2-.5L7.5 19 7 21l3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z",
  pad: "M7 8h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.5 1.6L15 14H9l-.5.6A3 3 0 0 1 3 13v-1a4 4 0 0 1 4-4zM8 10.5v2M7 11.5h2",
  exit: "M10 4H4v16h6M14 8l4 4-4 4M18 12H9",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  star: "M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z",
  map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14",
  forward: "M5 5l7 7-7 7M12 5l7 7-7 7",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.01",
  sound: "M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12",
  mute: "M4 9h4l5-4v14l-5-4H4zM16 9l6 6M22 9l-6 6",
  eye: "M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  screen: "M3 5h18v12H3zM8 21h8M12 17v4",
  save: "M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  download: "M12 4v12M7 11l5 5 5-5M4 20h16",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.01",
  alert: "M12 3l10 18H2L12 3zM12 10v5M12 18v.01",
  back: "M15 5l-7 7 7 7",
  chevL: "M15 6l-6 6 6 6",
  chevR: "M9 6l6 6-6 6",
  chevD: "M6 9l6 6 6-6",
  office: "M8 3v18M8.5 5l9.5 12H8.5M4 21h15",
  lantern: "M9 4.5h6M12 2v2.5M10 6.5h4a3 3 0 0 1 3 3v6.5a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3V9.5a3 3 0 0 1 3-3zM12 10c1.6 1.6 1.6 3.4 0 5-1.6-1.6-1.6-3.4 0-5zM8.5 21.5h7",
  doc: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7",
  card: "M3 5h18v14H3zM7 9h6M7 13h10M7 16h5",
};

export function icon(name: string, cls = ""): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", `icon ${cls}`.trim());
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", P[name] ?? P.circle!);
  svg.append(p);
  return svg;
}

export function stars(n: number, size = ""): HTMLElement {
  return h(
    "span",
    { class: `stars ${size}`.trim(), role: "img", "aria-label": `${n} of 3 stars` },
    [0, 1, 2].map((i) => h("span", { class: i < n ? "star on" : "star" }, icon("star"))),
  );
}
