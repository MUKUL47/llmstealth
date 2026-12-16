export interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoomData {
  id: string;
  label: string;
  rect: TileRect;
  lit: boolean;
}

export interface ZoneData {
  id: string;
  name: string;
  // Several rects so an L-shaped area or two rooms can share one rule set. Rects of one zone may touch or overlap.
  rects: TileRect[];
  access: "public" | "restricted";
  // 0 dark .. 1 fully lit.
  light: number;
  // Only meaningful for restricted zones; public zones must leave it empty.
  roles: string[];
}

export interface EntityData {
  asset: string;
  at: { x: number; y: number };
  rot: 0 | 90 | 180 | 270;
  id?: string;
  overrides?: Record<string, string | number | boolean>;
}

export interface WaypointData {
  floor: number;
  at: { x: number; y: number };
  // Ticks to wait on arrival.
  pause?: number;
  // Facing while paused.
  face?: 0 | 90 | 180 | 270;
}

export interface RouteData {
  id: string;
  mode: "loop" | "pingpong";
  waypoints: WaypointData[];
}

export interface FloorData {
  // Stable handle that routes, connectors and objectives point at; never an array position.
  id: number;
  label?: string;
  // Vertical order for display and "up/down" logic; ids stay free to be assigned in any order.
  elevation?: number;
  rooms: RoomData[];
  // Wall tiles as axis-aligned runs. A run expands straight into the occupancy grid
  // step 4 needs, and a door gap is simply the stretch between two runs.
  walls: TileRect[];
  // Optional rules layer over the rooms. `rooms[].lit` stays as the renderer's hint; `zones[].light` is what the sim reads.
  zones?: ZoneData[];
  // Per floor so the floor is implicit and entities cannot sit on a floor that does not exist.
  entities?: EntityData[];
}

export interface ConnectorEnd {
  floor: number;
  at: { x: number; y: number };
}

export interface ConnectorData {
  id: string;
  kind: string;
  ends: ConnectorEnd[];
  // Travel runs from ends[0] to the other ends only.
  oneWay?: boolean;
  tags?: string[];
}

export interface MapData {
  schemaVersion: 2;
  name: string;
  // Design pixels per tile. Only a scale reference for renderers; the sim works in tiles.
  tile: number;
  size: { w: number; h: number };
  seed: number;
  floors: FloorData[];
  // Map-level because a route may cross floors.
  routes?: RouteData[];
  // Map-level because a link spans floors.
  connectors?: ConnectorData[];
}
