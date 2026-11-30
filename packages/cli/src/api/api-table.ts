import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { z } from 'zod';
import { exec } from '../exec';
import type { Project } from '../project';

/** The JSON Schema subset a module's route table describes its types with. */
export interface JsonSchema {
  $ref?: string | undefined;
  type?: 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'object' | 'null' | undefined;
  items?: JsonSchema | undefined;
  properties?: Record<string, JsonSchema> | undefined;
  required?: string[] | undefined;
  additionalProperties?: JsonSchema | undefined;
  enum?: string[] | undefined;
  anyOf?: JsonSchema[] | undefined;
}

export const JsonSchema: z.ZodType<JsonSchema> = z.lazy(() =>
  z.object({
    $ref: z.string().optional(),
    type: z.enum(['string', 'integer', 'number', 'boolean', 'array', 'object', 'null']).optional(),
    items: JsonSchema.optional(),
    properties: z.record(z.string(), JsonSchema).optional(),
    required: z.array(z.string()).optional(),
    additionalProperties: JsonSchema.optional(),
    enum: z.array(z.string()).optional(),
    anyOf: z.array(JsonSchema).optional(),
  }),
);

export const ApiRoute = z.object({
  name: z.string().nonempty(),
  method: z.enum(['GET', 'POST', 'PUT', 'DELETE']),
  path: z.string().startsWith('/'),
  requires: z.string().optional(),
  params: z.array(z.object({ name: z.string().nonempty(), schema: JsonSchema })).default([]),
  body: JsonSchema.optional(),
  answer: JsonSchema.optional(),
});
export type ApiRoute = z.infer<typeof ApiRoute>;

/** What a module's native binary prints when asked `--api`: the routes its
 *  route attributes declare, and the named types they reach. */
export const ApiTable = z.object({
  routes: z.array(ApiRoute).default([]),
  types: z.record(z.string(), JsonSchema).default({}),
});
export type ApiTable = z.infer<typeof ApiTable>;

const API_ARG = '--api';

const MAX_TABLE_BYTES = 4 * 1024 * 1024;

const KromaDependent = z.object({
  dependencies: z.object({ kroma: z.unknown() }),
});

/** Whether a module's server crate is built on the `kroma` crate, whose
 *  native binary answers `--api`. */
export function describesRoutes(project: Project): boolean {
  const server = project.server;
  if (!server?.bin) {
    return false;
  }
  const cargo = parseToml(readFileSync(join(server.dir, 'Cargo.toml'), 'utf8'));
  return KromaDependent.safeParse(cargo).success;
}

/** Builds a module's binary for this machine and reads its route table. It is
 *  the code the component answers `/_lifecycle` with, run without the host. */
export async function readApiTable(project: Project, targetDir: string): Promise<ApiTable> {
  const id = project.manifest.id;
  const server = project.server;
  if (!server?.bin) {
    throw new Error(`${id}: no binary to ask for its routes`);
  }
  const args = ['run', '--quiet', '--bin', server.bin, '--', API_ARG];
  const env = { ...process.env, CARGO_TARGET_DIR: targetDir };
  const ran = await exec('cargo', args, { cwd: server.dir, env, quiet: true });
  if (ran.exitCode !== 0) {
    throw new Error(`${id}: could not read its routes\n${ran.stderr.trim()}`);
  }
  if (ran.stdout.length > MAX_TABLE_BYTES) {
    throw new Error(`${id}: its route table is larger than ${MAX_TABLE_BYTES} bytes`);
  }
  return ApiTable.parse(JSON.parse(ran.stdout));
}
