import { h, icon } from "./dom.js";
import { keyGlyph, padGlyph } from "./glyphs.js";

export function button(o: { label: string; sub?: string; ico?: string; primary?: boolean; disabled?: boolean; danger?: boolean; autofocus?: boolean; key?: string; onClick: () => void }): HTMLButtonElement {
  const b = h(
    "button",
    {
      type: "button",
      class: `btn${o.primary ? " btn-primary" : ""}${o.danger ? " danger" : ""}`,
      "data-focusable": true,
      "data-autofocus": o.autofocus,
      "data-key": o.key,
      "aria-disabled": o.disabled ? "true" : undefined,
    },
    o.ico ? icon(o.ico) : null,
    h("span", { class: "btn-label" }, h("span", {}, o.label), o.sub ? h("span", { class: "btn-sub" }, o.sub) : null),
  );
  // Disabled items stay focusable so the player can read why; they just do nothing.
  b.addEventListener("click", () => {
    if (!o.disabled) o.onClick();
  });
  return b;
}

// One footer hint: keyboard glyph and pad glyph side by side, CSS shows the one matching the last device.
// A button, not a span, so mouse users can click Back (critic round 2 U31); the shell maps the click by data-hint.
export function hint(kbd: string, pad: number | string, label: string): HTMLElement {
  return h(
    "button",
    { type: "button", class: "hint", tabindex: "-1", "data-hint": kbd },
    h("span", { class: "hint-kbd" }, keyGlyph(kbd)),
    h("span", { class: "hint-pad" }, typeof pad === "number" ? padGlyph(pad) : h("span", { class: "glyph glyph-pad" }, pad)),
    label,
  );
}

export function hints(...items: HTMLElement[]): HTMLElement {
  return h("div", { class: "hints" }, items);
}

function optShell(o: { label: string; sub?: string; key: string; role: string; adjust?: boolean }, ctl: HTMLElement): HTMLButtonElement {
  return h(
    "button",
    { type: "button", class: "opt", role: o.role, "data-focusable": true, "data-adjust": o.adjust, "data-key": o.key, "aria-label": o.label },
    h("span", { class: "opt-label" }, h("b", {}, o.label), o.sub ? h("small", {}, o.sub) : null),
    h("span", { class: "opt-ctl" }, ctl),
  );
}

export function slider(o: { label: string; sub?: string; key: string; value: number; disabled?: boolean; step?: number; onChange: (v: number) => void }): HTMLButtonElement {
  const step = o.step ?? 0.05;
  const pct = Math.round(o.value * 100);
  const bar = h("span", { class: "slider" }, h("i", { style: `width:${pct}%` }), h("b", { style: `left:${pct}%` }));
  const el = optShell({ ...o, role: "slider", adjust: true }, h("span", { class: "slide-ctl" }, bar, h("span", { class: "val" }, `${pct}%`)));
  el.setAttribute("aria-valuemin", "0");
  el.setAttribute("aria-valuemax", "100");
  el.setAttribute("aria-valuenow", String(pct));
  el.setAttribute("aria-valuetext", `${pct} percent`);
  if (o.disabled) el.setAttribute("aria-disabled", "true");
  const set = (v: number) => o.onChange(Math.round(Math.min(1, Math.max(0, v)) * 100) / 100);
  el.addEventListener("shell:adjust", (e) => set(o.value + step * (e as CustomEvent<number>).detail));
  bar.addEventListener("pointerdown", (e) => {
    const r = bar.getBoundingClientRect();
    set((e.clientX - r.left) / r.width);
  });
  return el;
}

export function toggle(o: { label: string; sub?: string; key: string; value: boolean; onChange: (v: boolean) => void }): HTMLButtonElement {
  const el = optShell({ ...o, role: "switch" }, h("span", { class: "switch" }, h("span", {}, o.value ? "On" : "Off"), h("i")));
  el.setAttribute("aria-checked", String(o.value));
  el.addEventListener("click", () => o.onChange(!o.value));
  return el;
}

export function choice<T>(o: { label: string; sub?: string; key: string; value: T; options: { value: T; label: string }[]; extra?: HTMLElement; onChange: (v: T) => void }): HTMLButtonElement {
  const i = Math.max(0, o.options.findIndex((x) => x.value === o.value));
  const cur = o.options[i]!;
  const el = optShell(
    { ...o, role: "spinbutton", adjust: true },
    h("span", { class: "choice" }, o.extra ?? null, h("span", { class: "chev" }, icon("chevL")), h("span", {}, cur.label), h("span", { class: "chev" }, icon("chevR"))),
  );
  el.setAttribute("aria-valuetext", cur.label);
  const step = (d: number) => o.onChange(o.options[(i + d + o.options.length) % o.options.length]!.value);
  el.addEventListener("shell:adjust", (e) => step((e as CustomEvent<number>).detail));
  // Enter or A arrive as a click with detail 0: they only focus the row, so a confirm never changes a value by
  // surprise (U3-15). Pointer clicks step by the chevron they hit.
  el.addEventListener("click", (e) => {
    if (e.detail === 0) return;
    const chev = (e.target as HTMLElement).closest(".chev");
    step(chev && chev === el.querySelector(".chev") ? -1 : 1);
  });
  return el;
}
