import type { TransformResult } from 'oxc-transform-react';

export interface CompileOptions {
  sourcemap?: boolean;
  reportDiagnostics?: boolean;
}

export declare function compileReactSource(
  source: string,
  id: string,
  options?: CompileOptions,
): TransformResult | null;

/** The same pass on a worker thread, for a bundler that has other modules to
 *  read in the meantime. */
export declare function compileReactSourceOffThread(
  source: string,
  id: string,
  options?: CompileOptions,
): Promise<TransformResult | null>;
