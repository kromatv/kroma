declare module 'cloudflare:workers' {
  export class DurableObject<Env> {
    protected readonly ctx: import('./platform').ObjectState;
    protected readonly env: Env;
    constructor(ctx: import('./platform').ObjectState, env: Env);
    fetch?(request: Request): Promise<Response>;
    alarm?(): Promise<void>;
  }

  export class WorkerEntrypoint {
    fetch?(request: Request): Promise<Response>;
  }
}
