import type { Finding } from '@fluorodiff/core/schema';
import type { GitHubPrProxyResponse, WorkerRequest, WorkerResponse } from './protocol';

export const WORKER_TIMEOUT_MS = 15_000;
export const RECYCLE_AFTER_SCANS = 5;

export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerResponse>) => void): void;
  addEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
  addEventListener(type: 'messageerror', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent<WorkerResponse>) => void): void;
  removeEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
  removeEventListener(type: 'messageerror', listener: (event: MessageEvent) => void): void;
}

export interface FluoroWorkerClientOptions {
  createWorker?: () => WorkerLike;
  timeoutMs?: number;
  recycleAfterScans?: number;
}

export class FluoroWorkerClient {
  private worker: WorkerLike | null = null;
  private scanCount = 0;
  private requestCounter = 0;
  private readonly pendingAbortHandlers = new Map<string, (reason: Error) => void>();
  private readonly createWorkerFn?: () => WorkerLike;
  private readonly timeoutMs: number;
  private readonly recycleAfterScans: number;

  constructor(options: FluoroWorkerClientOptions = {}) {
    this.createWorkerFn = options.createWorker;
    this.timeoutMs = options.timeoutMs ?? WORKER_TIMEOUT_MS;
    this.recycleAfterScans = options.recycleAfterScans ?? RECYCLE_AFTER_SCANS;
  }

  private ensureWorker(): WorkerLike {
    if (!this.worker) {
      if (this.createWorkerFn) {
        this.worker = this.createWorkerFn();
      } else {
        // Keep static `new URL('./scan.worker.ts', import.meta.url)` literal so Vite resolves it under VITE_BASE_PATH
        this.worker = new Worker(new URL('./scan.worker.ts', import.meta.url), {
          type: 'module',
        });
      }
    }
    return this.worker;
  }

  private recycleWorkerInstance(targetWorker: WorkerLike): void {
    try {
      targetWorker.terminate();
    } catch {
      // Ignore already-terminated worker errors
    }
    if (this.worker === targetWorker) {
      this.worker = null;
      this.scanCount = 0;
    }
  }

  public terminate(reason = 'Isolated scan worker terminated.'): void {
    const activeWorker = this.worker;
    this.worker = null;
    this.scanCount = 0;

    if (activeWorker) {
      try {
        activeWorker.terminate();
      } catch {
        // Ignore termination errors
      }
    }

    const abortErr = new Error(reason);
    const handlers = Array.from(this.pendingAbortHandlers.values());
    this.pendingAbortHandlers.clear();
    for (const abort of handlers) {
      abort(abortErr);
    }
  }

  private dispatch<T extends WorkerResponse>(req: WorkerRequest): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let worker: WorkerLike;
      try {
        worker = this.ensureWorker();
      } catch (err) {
        reject(
          new Error(
            err instanceof Error
              ? `Unable to start isolated scan worker: ${err.message}`
              : 'Unable to start isolated scan worker.',
          ),
        );
        return;
      }

      let settled = false;

      const cleanup = (): void => {
        globalThis.clearTimeout(timer);
        this.pendingAbortHandlers.delete(req.requestId);
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        worker.removeEventListener('messageerror', handleMessageError);
      };

      const fail = (err: Error, shouldRecycle = false): void => {
        if (settled) return;
        settled = true;
        cleanup();
        if (shouldRecycle) {
          this.recycleWorkerInstance(worker);
        }
        reject(err);
      };

      const timeoutSeconds = Math.max(1, Math.round(this.timeoutMs / 1000));
      const timer = globalThis.setTimeout(() => {
        fail(
          new Error(
            `Scan Timed Out (${timeoutSeconds}s limit) — isolated worker terminated safely.`,
          ),
          true,
        );
      }, this.timeoutMs);

      const handleMessage = (event: MessageEvent<WorkerResponse>): void => {
        const data = event.data;
        if (!data || data.requestId !== req.requestId) return;
        if (settled) return;
        settled = true;
        cleanup();

        if (data.type === 'WORKER_ERROR') {
          reject(new Error(`${data.code}: ${data.message}`));
          return;
        }

        this.scanCount += 1;
        if (this.scanCount >= this.recycleAfterScans && this.pendingAbortHandlers.size === 0) {
          this.recycleWorkerInstance(worker);
        }
        resolve(data as T);
      };

      const handleError = (err: ErrorEvent): void => {
        fail(new Error(err?.message || 'Isolated scan worker crashed.'), true);
      };

      const handleMessageError = (): void => {
        fail(new Error('Isolated scan worker message serialization failed.'), true);
      };

      this.pendingAbortHandlers.set(req.requestId, (abortErr) => {
        fail(abortErr, false);
      });

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      worker.addEventListener('messageerror', handleMessageError);

      try {
        worker.postMessage(req);
      } catch (err) {
        fail(
          new Error(
            err instanceof Error
              ? `Failed to dispatch request to scan worker: ${err.message}`
              : 'Failed to dispatch request to scan worker.',
          ),
          true,
        );
      }
    });
  }

  public async scanModeB(
    prIdentifier: string,
    files: GitHubPrProxyResponse['files'],
    kiroSpecs: GitHubPrProxyResponse['kiroSpecs'],
  ): Promise<Extract<WorkerResponse, { type: 'SCAN_RESULT' }>> {
    this.requestCounter += 1;
    return this.dispatch({
      type: 'SCAN_MODE_B',
      requestId: `scan-${this.requestCounter}`,
      prIdentifier,
      files,
      kiroSpecs,
      limits: { maxAstNodes: 250_000 },
    });
  }

  public async runLiveAstRepair(params: {
    prIdentifier: string;
    beforeFiles: Record<string, string>;
    files: Record<string, string>;
    specsDirFiles: Record<string, string>;
    targetFindings: Finding[];
  }): Promise<Extract<WorkerResponse, { type: 'AST_REPAIR_RESULT' }>> {
    this.requestCounter += 1;
    return this.dispatch({
      type: 'AST_REPAIR_AND_RESCAN',
      requestId: `repair-${this.requestCounter}`,
      prIdentifier: params.prIdentifier,
      beforeFiles: params.beforeFiles,
      files: params.files,
      specsDirFiles: params.specsDirFiles,
      targetFindings: params.targetFindings,
    });
  }
}

export const fluoroWorkerClient = new FluoroWorkerClient();
