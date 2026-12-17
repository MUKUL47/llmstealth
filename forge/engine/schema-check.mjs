// Checks a value against the JSON Schema subset used in schema/: type, enum, const, required,
// properties, additionalProperties, items, minItems, maxItems, minimum, exclusiveMinimum,
// maximum, pattern, $ref (local #/$defs, or file.json#/$defs after registerSchema), allOf, if/then, not.
// `format` is an annotation only, as in JSON Schema 2020-12 by default. Returns a list of error strings.

const typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : Number.isInteger(v) ? 'integer' : typeof v);

function typeMatches(v, t) {
  const actual = typeOf(v);
  return actual === t || (t === 'number' && actual === 'integer');
}

const schemaFiles = {};
export function registerSchema(file, schema) {
  schemaFiles[file] = schema;
}

// A keyword outside this subset would be skipped without a word, so the checker refuses it instead.
const KNOWN = new Set(['type', 'enum', 'const', 'required', 'properties', 'additionalProperties', 'items', 'minItems',
  'maxItems', 'minimum', 'exclusiveMinimum', 'maximum', 'pattern', '$ref', 'allOf', 'if', 'then', 'not',
  '$schema', '$id', '$defs', '$comment', 'title', 'description', 'default', 'examples', 'format', 'deprecated']);

export function check(schema, value, root = schema, path = '$', errors = []) {
  for (const k of Object.keys(schema)) {
    if (!KNOWN.has(k)) throw new Error(`schema-check: keyword "${k}" (at ${path}) is not supported; add it to engine/schema-check.mjs or avoid it`);
  }
  if (schema.$ref) {
    const [file, pointer] = schema.$ref.split('#');
    // "other.schema.json#/$defs/x" switches root, so refs inside the borrowed definition resolve in its own file.
    const base = file ? schemaFiles[file] : root;
    if (!base) throw new Error(`schema ${file} is not registered (call registerSchema first)`);
    const def = pointer.replace(/^\//, '').split('/').filter(Boolean).reduce((o, k) => o[k], base);
    return check(def, value, base, path, errors);
  }
  if (schema.type) {
    const types = [].concat(schema.type);
    if (!types.some((t) => typeMatches(value, t))) {
      errors.push(`${path}: expected ${types.join('|')}, got ${typeOf(value)}`);
      return errors;
    }
  }
  if (schema.const !== undefined && value !== schema.const) errors.push(`${path}: must be ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: must be one of ${schema.enum.join(', ')}`);
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: must be >= ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: must be <= ${schema.maximum}`);
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) errors.push(`${path}: must be > ${schema.exclusiveMinimum}`);
  }
  if (typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) {
    errors.push(`${path}: must match ${schema.pattern}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: needs at least ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: allows at most ${schema.maxItems} items`);
    // An items array is the older tuple form: one schema per position (vfx keys use it).
    if (Array.isArray(schema.items)) schema.items.forEach((sub, i) => { if (i < value.length) check(sub, value[i], root, `${path}[${i}]`, errors); });
    else if (schema.items) value.forEach((v, i) => check(schema.items, v, root, `${path}[${i}]`, errors));
  }
  if (typeOf(value) === 'object') {
    for (const k of schema.required ?? []) if (!(k in value)) errors.push(`${path}: missing "${k}"`);
    const props = schema.properties ?? {};
    for (const [k, v] of Object.entries(value)) {
      if (props[k]) check(props[k], v, root, `${path}.${k}`, errors);
      else if (schema.additionalProperties === false) errors.push(`${path}: unknown property "${k}"`);
      else if (typeof schema.additionalProperties === 'object') check(schema.additionalProperties, v, root, `${path}.${k}`, errors);
    }
  }
  for (const sub of schema.allOf ?? []) check(sub, value, root, path, errors);
  if (schema.not && check(schema.not, value, root, path, []).length === 0) errors.push(`${path}: not allowed here`);
  if (schema.if && check(schema.if, value, root, path, []).length === 0 && schema.then) {
    check(schema.then, value, root, path, errors);
  }
  return errors;
}
