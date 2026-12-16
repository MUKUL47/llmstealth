// Logical actions as data. Devices bind to these ids; the sim only ever sees the commands they turn into.
export type ActionId = "moveUp" | "moveDown" | "moveLeft" | "moveRight" | "sneak" | "crouch" | "run" | "interact" | "gadget" | "takedown" | "pause";

export type ActionKind = "move" | "hold" | "press";

export interface ActionDef {
  id: ActionId;
  kind: ActionKind;
  // Command type emitted on press. Hold and move actions fold into the single "move" command.
  command?: string;
  // Pause is a client concern: it must never reach the command queue or a recording.
  sim: boolean;
  label: string;
}

export const ACTIONS: readonly ActionDef[] = [
  { id: "moveUp", kind: "move", sim: true, label: "Move up" },
  { id: "moveDown", kind: "move", sim: true, label: "Move down" },
  { id: "moveLeft", kind: "move", sim: true, label: "Move left" },
  { id: "moveRight", kind: "move", sim: true, label: "Move right" },
  { id: "sneak", kind: "hold", sim: true, label: "Sneak" },
  { id: "crouch", kind: "hold", sim: true, label: "Crouch" },
  { id: "run", kind: "hold", sim: true, label: "Run" },
  { id: "interact", kind: "press", command: "interact", sim: true, label: "Interact" },
  { id: "gadget", kind: "press", command: "gadget", sim: true, label: "Use gadget" },
  { id: "takedown", kind: "press", command: "takedown", sim: true, label: "Take down" },
  { id: "pause", kind: "press", command: "pause", sim: false, label: "Pause" },
];

export const MOVE_COMMAND = "move";

export type Gait = "sneak" | "walk" | "run" | "crouch";

export interface MovePayload {
  ix: number;
  iy: number;
  gait: Gait;
}

const NON_SIM = new Set(ACTIONS.filter((a) => !a.sim).map((a) => a.command));

export function isSimCommand(cmd: { type: string }): boolean {
  return !NON_SIM.has(cmd.type);
}
