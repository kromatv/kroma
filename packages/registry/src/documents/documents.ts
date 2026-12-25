// By version: a publisher pins `/schemas/1/registry.json`, so v1 stays when v2 comes beside it.

import type { z } from 'zod';
import {
  RegistryDescriptor as DescV1,
  RegistryIndex as IndexV1,
  ModuleRecord as RecordV1,
} from './v1.ts';

/** The document contract this build serves and reads. */
export const REGISTRY_API_VERSION = 1;

/** Every published document version, keyed by the `apiVersion` it describes. */
export const DOCUMENT_SCHEMAS: Record<number, Record<string, z.ZodType>> = {
  1: { registry: DescV1, index: IndexV1, module: RecordV1 },
};

export * from './v1.ts';
