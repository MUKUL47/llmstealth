// Code-unit order, so it is the same in every locale and engine.
export const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
