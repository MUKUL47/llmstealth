import type { DetectPalette } from "./save.js";

export interface DetectColors {
  curious: string;
  suspicious: string;
  alert: string;
}

// Default is the art pack's state.* tokens. The safe set (Okabe-Ito hues) splits stages by lightness as well as hue,
// so suspicious and alert stay apart under red-green colour blindness; icon and word still carry the stage either way.
export const DETECT_PALETTES: Record<DetectPalette, DetectColors> = {
  default: { curious: "#c8ccd4", suspicious: "#e0a24a", alert: "#ec5b6f" },
  cbSafe: { curious: "#56b4e9", suspicious: "#f0e442", alert: "#d55e00" },
};

export function detectColors(p: DetectPalette): DetectColors {
  return DETECT_PALETTES[p];
}
