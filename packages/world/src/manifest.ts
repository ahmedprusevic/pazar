/** Metres, Y up, origin at the main spawn point. */
export type Vec3 = [number, number, number];

export interface Box {
  centre: Vec3;
  size: Vec3;
  colour: string;
}

export interface UrlSection {
  kind: "url";
  id: string;
  origin: Vec3;
  splatUrl: string;
  collisionUrl: string;
}

export interface PlaceholderSection {
  kind: "placeholder";
  id: string;
  origin: Vec3;
  boxes: Box[];
}

export type Section = UrlSection | PlaceholderSection;

export interface Spawn {
  position: Vec3;
  yaw: number;
}

export interface Bounds {
  min: Vec3;
  max: Vec3;
}

export interface WorldManifest {
  version: 1;
  id: string;
  name: string;
  bounds: Bounds;
  spawns: Spawn[];
  sections: Section[];
}

function fail(field: string, expected: string): never {
  throw new Error(`World manifest: ${field} must be ${expected}`);
}

function object(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null) fail(field, "an object");
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || value === "") fail(field, "text");
  return value;
}

function number(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(field, "a number");
  return value;
}

function vec3(value: unknown, field: string): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) fail(field, "three numbers");
  return [number(value[0], field), number(value[1], field), number(value[2], field)];
}

function list<T>(value: unknown, field: string, item: (v: unknown, field: string) => T): T[] {
  if (!Array.isArray(value) || value.length === 0) fail(field, "a non-empty list");
  return value.map((v, i) => item(v, `${field}[${i}]`));
}

function bounds(value: unknown): Bounds {
  const raw = object(value, "bounds");
  const min = vec3(raw.min, "bounds.min");
  const max = vec3(raw.max, "bounds.max");
  if (min.some((v, axis) => v >= max[axis]!)) fail("bounds.min", "below bounds.max");
  return { min, max };
}

function spawn(value: unknown, field: string): Spawn {
  const raw = object(value, field);
  return {
    position: vec3(raw.position, `${field}.position`),
    yaw: number(raw.yaw, `${field}.yaw`),
  };
}

function box(value: unknown, field: string): Box {
  const raw = object(value, field);
  return {
    centre: vec3(raw.centre, `${field}.centre`),
    size: vec3(raw.size, `${field}.size`),
    colour: text(raw.colour, `${field}.colour`),
  };
}

function section(value: unknown, field: string): Section {
  const raw = object(value, field);
  const common = { id: text(raw.id, `${field}.id`), origin: vec3(raw.origin, `${field}.origin`) };
  switch (raw.kind) {
    case "url":
      return {
        kind: "url",
        ...common,
        splatUrl: text(raw.splatUrl, `${field}.splatUrl`),
        collisionUrl: text(raw.collisionUrl, `${field}.collisionUrl`),
      };
    case "placeholder":
      return { kind: "placeholder", ...common, boxes: list(raw.boxes, `${field}.boxes`, box) };
    default:
      return fail(`${field}.kind`, '"url" or "placeholder"');
  }
}

/** Checks a manifest and throws an error naming the first bad field. */
export function parseManifest(input: unknown): WorldManifest {
  const raw = object(input, "the file");
  if (raw.version !== 1) fail("version", "1");
  return {
    version: 1,
    id: text(raw.id, "id"),
    name: text(raw.name, "name"),
    bounds: bounds(raw.bounds),
    spawns: list(raw.spawns, "spawns", spawn),
    sections: list(raw.sections, "sections", section),
  };
}
