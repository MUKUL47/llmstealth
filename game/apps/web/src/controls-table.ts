// The in-game controls list (F1) and the first-minute strip, from the real bindings (loop 2 FIXLIST C7, C8; ux 3-4).
// The 3D view moves by click, WASD, Shift and C; everything else is one key each and sits under "More". The old
// steer (Space or held right button, walk to the cursor) is left to the 2D view, and the mouse never aims.
import { CLIENT_BINDINGS, DEFAULT_BINDINGS, glyphId, type Bindings, type ClientControl } from "@llmstealth/input";

type ClientTable = Record<ClientControl, { keys: string[]; pad: number[]; mouse?: number[] }>;

export interface ControlEntry {
  id: string;
  label: string;
  // KeyboardEvent codes or mouse.* glyph ids, as controlRows uses them.
  keys: string[];
  // Pad glyph ids.
  pad: string[];
  section: "basic" | "more" | "2d";
}

// Words for the first-minute strip, in order (FIXLIST C8: "Click move · Shift run · C crouch · E use").
export const FIRST_MINUTE = ["walkTo", "run", "crouch", "interact"] as const;
export const FIRST_MINUTE_MS = 60_000;

export function controlsTable(b: Bindings = DEFAULT_BINDINGS, c: ClientTable = CLIENT_BINDINGS, view: "3d" | "2d" = "3d"): ControlEntry[] {
  const k = (a: keyof Bindings["keys"], extra: string[] = []) => [...(b.keys[a] ?? []), ...extra];
  const p = (a: keyof Bindings["pad"]) => (b.pad[a] ?? []).map((i) => glyphId("pad", i));
  const ck = (id: ClientControl) => [...c[id].keys, ...(c[id].mouse ?? []).map((m) => glyphId("mouse", m))];
  const cp = (id: ClientControl) => c[id].pad.map((i) => glyphId("pad", i));
  const stick = b.stick.xAxis >= 2 ? "pad.stick.right" : "pad.stick.left";
  const rows: ControlEntry[] = [
    { id: "walkTo", label: "Move (double-click runs)", keys: ck("walkTo"), pad: [], section: "basic" },
    { id: "move", label: "Move", keys: ["KeyW", "KeyA", "KeyS", "KeyD"], pad: [stick], section: "basic" },
    { id: "run", label: "Run", keys: k("run"), pad: p("run"), section: "basic" },
    { id: "crouch", label: "Crouch", keys: k("crouch"), pad: p("crouch"), section: "basic" },
    { id: "interact", label: "Use (hold: peek, subdue)", keys: k("interact"), pad: p("interact"), section: "basic" },
    { id: "overview", label: "Where to go (hold)", keys: ck("overview"), pad: cp("overview"), section: "basic" },
    { id: "cancel", label: "Stop", keys: [...ck("cancel"), ...(view === "3d" ? ["mouse.right"] : [])], pad: cp("cancel"), section: "more" },
    { id: "sneak", label: "Sneak (quick, quiet)", keys: k("sneak"), pad: [`${stick}.half`], section: "more" },
    { id: "kill", label: "Kill from behind (hold)", keys: k("takedown"), pad: p("takedown"), section: "more" },
    { id: "throw", label: "Throw coin or can", keys: k("gadget", ["KeyG"]), pad: p("gadget"), section: "more" },
    { id: "routeGhost", label: "Guard routes (hold)", keys: ck("routeGhost"), pad: [], section: "more" },
    { id: "zoom", label: "Zoom", keys: ["mouse.wheel"], pad: [], section: "more" },
    { id: "wait", label: "Wait it out, hidden (hold)", keys: ck("wait"), pad: cp("wait"), section: "more" },
    { id: "pause", label: "Pause", keys: k("pause"), pad: p("pause"), section: "more" },
    { id: "rewind", label: "Rewind when caught", keys: ck("rewind"), pad: cp("rewind"), section: "more" },
    { id: "mute", label: "Mute", keys: ck("mute"), pad: [], section: "more" },
    { id: "photo", label: "Photo mode", keys: ck("photo"), pad: [], section: "more" },
    { id: "help", label: "This list", keys: ck("help"), pad: [], section: "more" },
    { id: "steer", label: "Walk to cursor", keys: ck("steer"), pad: [], section: "2d" },
  ];
  // Click-to-move, zoom and the route ghost exist only in the 3D view; steer only in 2D.
  const only3d = new Set(["walkTo", "zoom", "routeGhost"]);
  return rows.filter((r) => (view === "3d" ? r.section !== "2d" : !only3d.has(r.id)));
}
