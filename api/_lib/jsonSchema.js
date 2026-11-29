// Minimal JSON Schema builders for OpenAI Structured Outputs (strict mode) plus a validator for
// the same subset. Strict mode needs every property listed in `required` and
// `additionalProperties: false`; optional values are expressed as nullable types.
// We validate model output again on our side, because a malformed or unexpected response must
// never reach the student (and tests use fake models that are not schema-constrained).

export const J = {
  str: (description) => ({ type: 'string', ...(description ? { description } : {}) }),
  int: (description) => ({ type: 'integer', ...(description ? { description } : {}) }),
  bool: (description) => ({ type: 'boolean', ...(description ? { description } : {}) }),
  enum: (values, description) => ({ type: 'string', enum: values, ...(description ? { description } : {}) }),
  arr: (items, description) => ({ type: 'array', items, ...(description ? { description } : {}) }),
  obj: (properties, description) => ({
    type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
    ...(description ? { description } : {}),
  }),
  /** Nullable version of a primitive or enum schema. */
  nul: (schema) => {
    if (schema.type === 'object' || schema.type === 'array') return { anyOf: [schema, { type: 'null' }] };
    const out = { ...schema, type: [schema.type, 'null'] };
    if (schema.enum) out.enum = [...schema.enum, null];
    return out;
  },
};

function typeOk(type, v) {
  switch (type) {
    case 'string': return typeof v === 'string';
    case 'integer': return Number.isInteger(v);
    case 'number': return typeof v === 'number' && Number.isFinite(v);
    case 'boolean': return typeof v === 'boolean';
    case 'null': return v === null;
    case 'array': return Array.isArray(v);
    case 'object': return v !== null && typeof v === 'object' && !Array.isArray(v);
    default: return false;
  }
}

/** Validates `value` against the schema subset produced by J. Returns a list of errors. */
export function checkSchema(schema, value, path = '$', errors = []) {
  if (errors.length > 20) return errors;
  if (schema.anyOf) {
    const ok = schema.anyOf.some((s) => checkSchema(s, value, path, []).length === 0);
    if (!ok) errors.push(`${path} does not match any allowed shape`);
    return errors;
  }
  const types = Array.isArray(schema.type) ? schema.type : [schema.type];
  if (!types.some((t) => typeOk(t, value))) { errors.push(`${path} must be ${types.join(' or ')}`); return errors; }
  if (value === null) return errors;
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path} must be one of ${schema.enum.filter((x) => x !== null).join(', ')}`);
  if (typeOk('array', value) && schema.items) value.forEach((v, i) => checkSchema(schema.items, v, `${path}[${i}]`, errors));
  if (typeOk('object', value) && schema.properties) {
    for (const k of schema.required || []) if (!(k in value)) errors.push(`${path}.${k} is required`);
    for (const k of Object.keys(value)) {
      if (!schema.properties[k]) { if (schema.additionalProperties === false) errors.push(`${path}.${k} is not allowed`); continue; }
      checkSchema(schema.properties[k], value[k], `${path}.${k}`, errors);
    }
  }
  return errors;
}
