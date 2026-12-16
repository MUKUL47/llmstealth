export interface Palette {
  bg: string;
  threshold: string;
  floors: string[];
  grid: string;
  wall: string;
  shade: string;
  label: string;
  labelDark: string;
}

// Floor tints are cycled by room order; no room id is known to the renderer.
export const light: Palette = {
  bg: "#e4e1db",
  threshold: "#c3cad2",
  floors: ["#c9d3dc", "#b9c2cc", "#d6dce2", "#d2d0c4", "#c6cfc5", "#cdc6d4"],
  grid: "rgba(0,0,0,0.06)",
  wall: "#38424f",
  shade: "rgba(8,12,22,0.72)",
  label: "rgba(40,48,58,0.62)",
  labelDark: "rgba(226,230,236,0.78)",
};

export const dark: Palette = {
  bg: "#12161c",
  threshold: "#2a313b",
  floors: ["#2f3943", "#2a323b", "#343d47", "#38372f", "#303a33", "#37323d"],
  grid: "rgba(255,255,255,0.05)",
  wall: "#6b788b",
  shade: "rgba(4,6,12,0.62)",
  label: "rgba(220,226,234,0.62)",
  labelDark: "rgba(226,230,236,0.78)",
};
