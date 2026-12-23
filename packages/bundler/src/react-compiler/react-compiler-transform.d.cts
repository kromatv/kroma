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
