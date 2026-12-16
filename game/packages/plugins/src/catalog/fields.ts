import type { EventField } from "@llmstealth/core";

export const ent = (doc?: string): EventField => ({ type: "entity", ...(doc ? { doc } : {}) });
export const int = (doc?: string): EventField => ({ type: "int", ...(doc ? { doc } : {}) });
export const str = (doc?: string): EventField => ({ type: "string", ...(doc ? { doc } : {}) });
export const bool = (doc?: string): EventField => ({ type: "bool", ...(doc ? { doc } : {}) });
export const oneOf = (values: readonly string[], doc?: string): EventField => ({ type: "enum", values, ...(doc ? { doc } : {}) });
export const ents = (doc?: string): EventField => ({ type: "entities", ...(doc ? { doc } : {}) });
export const strs = (doc?: string): EventField => ({ type: "strings", ...(doc ? { doc } : {}) });
export const opt = (f: EventField): EventField => ({ ...f, optional: true });

export const tick = int("sim tick");
export const xy = { x: int("units"), y: int("units") };
