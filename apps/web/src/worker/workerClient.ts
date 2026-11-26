import type { Finding } from '@fluorodiff/core/schema';
import type { GitHubPrProxyResponse, WorkerRequest, WorkerResponse } from './protocol';

const WORKER_TIMEOUT_MS = 15_000;
const RECYCLE_AFTER_SCANS = 5;

export class FluoroWorkerClient {
  private worker: Worker | null = null;
  private scanCount = 0;
  private requestCounter = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./scan.worker.ts', import.meta.url), {
        type: 'module',
      });
    }
    return this.worker;
  }

  public terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.scanCount = 0;
    }
  }

  private dispatch<T extends WorkerResponse>(req: WorkerRequest): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const worker = this.ensureWorker();

      const timer = window.setTimeout(() => {
        this.terminate();
        reject(new Error('Scan Timed Out (15s limit) — isolated worker terminated safely.'));
      }, WORKER_TIMEOUT_MS);

      const handleMessage = (event: MessageEvent<WorkerResponse>): void => {
        const data = event.data;
        if (!data || data.requestId !== req.requestId) return;

        window.clearTimeout(timer);
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);

        if (data.type === 'WORKER_ERROR') {
          reject(new Error(`${data.code}: ${data.message}`));
          return;
        }

        this.scanCount += 1;
        if (this.scanCount >= RECYCLE_AFTER_SCANS) {
          this.terminate();
        }
        resolve(data as T);
      };

      const handleError = (err: ErrorEvent): void => {
        window.clearTimeout(timer);
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        this.terminate();
        reject(new Error(err.message || 'Isolated scan worker crashed.'));
      };

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      worker.postMessage(req);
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
