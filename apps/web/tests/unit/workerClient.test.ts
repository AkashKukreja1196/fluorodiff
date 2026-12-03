import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FluoroWorkerClient,
  WORKER_TIMEOUT_MS,
  type WorkerLike,
} from '../../src/worker/workerClient';
import {
  buildMinimalRepoDiff,
  buildUnifiedDiffFromPatches,
  handleWorkerRequest,
} from '../../src/worker/scan.worker';
import type { WorkerRequest, WorkerResponse } from '../../src/worker/protocol';

class FakeWorker implements WorkerLike {
  public terminated = false;
  public postedMessages: WorkerRequest[] = [];
  private readonly messageListeners = new Set<(event: MessageEvent<WorkerResponse>) => void>();
  private readonly errorListeners = new Set<(event: ErrorEvent) => void>();
  private readonly messageErrorListeners = new Set<(event: MessageEvent) => void>();

  constructor(private readonly onPost?: (req: WorkerRequest, worker: FakeWorker) => void) {}

  public postMessage(message: unknown): void {
    const req = message as WorkerRequest;
    this.postedMessages.push(req);
    this.onPost?.(req, this);
  }

  public terminate(): void {
    this.terminated = true;
  }

  public emitMessage(data: WorkerResponse): void {
    const evt = { data } as MessageEvent<WorkerResponse>;
    for (const listener of this.messageListeners) {
      listener(evt);
    }
  }

  public emitError(message: string): void {
    const evt = { message } as ErrorEvent;
    for (const listener of this.errorListeners) {
      listener(evt);
    }
  }

  public emitMessageError(): void {
    const evt = {} as MessageEvent;
    for (const listener of this.messageErrorListeners) {
      listener(evt);
    }
  }

  public addEventListener(type: string, listener: unknown): void {
    if (type === 'message') this.messageListeners.add(listener as (e: MessageEvent<WorkerResponse>) => void);
    if (type === 'error') this.errorListeners.add(listener as (e: ErrorEvent) => void);
    if (type === 'messageerror') this.messageErrorListeners.add(listener as (e: MessageEvent) => void);
  }

  public removeEventListener(type: string, listener: unknown): void {
    if (type === 'message') this.messageListeners.delete(listener as (e: MessageEvent<WorkerResponse>) => void);
    if (type === 'error') this.errorListeners.delete(listener as (e: ErrorEvent) => void);
    if (type === 'messageerror') this.messageErrorListeners.delete(listener as (e: MessageEvent) => void);
  }
}

describe('FluoroWorkerClient watchdog, lifecycle & protocol', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('defaults to a 15-second watchdog timeout and terminates stalled workers cleanly', async () => {
    expect(WORKER_TIMEOUT_MS).toBe(15_000);
    vi.useFakeTimers();

    const createdWorkers: FakeWorker[] = [];
    const client = new FluoroWorkerClient({
      createWorker: () => {
        const w = new FakeWorker();
        createdWorkers.push(w);
        return w;
      },
    });

    const pending = client.scanModeB('acme/app#1', [], []);
    const assertion = expect(pending).rejects.toThrow(
      'Scan Timed Out (15s limit) — isolated worker terminated safely.',
    );

    await vi.advanceTimersByTimeAsync(15_000);
    await assertion;
    expect(createdWorkers[0]?.terminated).toBe(true);
  });

  it('recycles the worker after 5 completed scans and handles crash/messageerror/terminate cleanly', async () => {
    const workers: FakeWorker[] = [];
    const client = new FluoroWorkerClient({
      createWorker: () => {
        const w = new FakeWorker((req, selfWorker) => {
          void handleWorkerRequest(req).then((res) => {
            if (!selfWorker.terminated) {
              selfWorker.emitMessage(res);
            }
          });
        });
        workers.push(w);
        return w;
      },
    });

    for (let i = 0; i < 6; i++) {
      const res = await client.scanModeB(`acme/app#${i + 1}`, [], []);
      expect(res.type).toBe('SCAN_RESULT');
    }

    // 5 scans on worker #1 -> recycled -> 6th scan spawns worker #2
    expect(workers).toHaveLength(2);
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[1]!.terminated).toBe(false);

    // Terminate rejects in-flight requests cleanly
    const hangingClient = new FluoroWorkerClient({
      createWorker: () => new FakeWorker(),
    });
    const inFlight = hangingClient.scanModeB('acme/app#99', [], []);
    hangingClient.terminate('Cancelled by user');
    await expect(inFlight).rejects.toThrow('Cancelled by user');

    // Crash error terminates worker and rejects
    const crashWorkers: FakeWorker[] = [];
    const crashingClient = new FluoroWorkerClient({
      createWorker: () => {
        const w = new FakeWorker((_req, selfWorker) => {
          queueMicrotask(() => selfWorker.emitError('WASM OOM'));
        });
        crashWorkers.push(w);
        return w;
      },
    });
    await expect(crashingClient.scanModeB('acme/app#100', [], [])).rejects.toThrow('WASM OOM');
    expect(crashWorkers[0]?.terminated).toBe(true);

    // messageerror terminates worker and rejects
    const msgErrWorkers: FakeWorker[] = [];
    const msgErrClient = new FluoroWorkerClient({
      createWorker: () => {
        const w = new FakeWorker((_req, selfWorker) => {
          queueMicrotask(() => selfWorker.emitMessageError());
        });
        msgErrWorkers.push(w);
        return w;
      },
    });
    await expect(msgErrClient.scanModeB('acme/app#101', [], [])).rejects.toThrow(
      'message serialization failed',
    );
    expect(msgErrWorkers[0]?.terminated).toBe(true);
  });

  it('executes real SCAN_MODE_B and AST_REPAIR_AND_RESCAN via handleWorkerRequest', async () => {
    const filePath = 'src/webhooks/handler.ts';
    const beforeSource = 'export function handle(x: string): string {\n  return x;\n}\n';
    const headSource = [
      'export function handle(x: string): string {',
      '  // @ts-ignore',
      '  try {',
      '    return x.trim();',
      '  } catch (err) {',
      '  }',
      '  return x;',
      '}',
      '',
    ].join('\n');

    const patch = [
      '@@ -1,3 +1,8 @@',
      ' export function handle(x: string): string {',
      '-  return x;',
      '+  // @ts-ignore',
      '+  try {',
      '+    return x.trim();',
      '+  } catch (err) {',
      '+  }',
      '+  return x;',
      ' }',
    ].join('\n');

    const scanRes = await handleWorkerRequest({
      type: 'SCAN_MODE_B',
      requestId: 'scan-1',
      prIdentifier: 'acme/app#1',
      files: [
        {
          path: filePath,
          status: 'modified',
          patch,
          headContent: headSource,
          baseContent: beforeSource,
          byteLength: headSource.length,
        },
      ],
      kiroSpecs: [],
      limits: { maxAstNodes: 250_000 },
    });

    expect(scanRes.type).toBe('SCAN_RESULT');
    if (scanRes.type !== 'SCAN_RESULT') return;

    const l4Findings = scanRes.report.findings.filter(
      (f) => f.layer === 'L4' && f.autoRepairableInBrowser,
    );
    expect(l4Findings.length).toBeGreaterThanOrEqual(2);

    const repairRes = await handleWorkerRequest({
      type: 'AST_REPAIR_AND_RESCAN',
      requestId: 'repair-1',
      prIdentifier: 'acme/app#1',
      beforeFiles: { [filePath]: beforeSource },
      files: { [filePath]: headSource },
      specsDirFiles: {},
      targetFindings: l4Findings,
    });

    expect(repairRes.type).toBe('AST_REPAIR_RESULT');
    if (repairRes.type !== 'AST_REPAIR_RESULT') return;

    expect(repairRes.clearedFindingIds.length).toBeGreaterThanOrEqual(2);
    expect(repairRes.repairedFiles[filePath]).not.toContain('@ts-ignore');
    expect(repairRes.repairedFiles[filePath]).toContain('throw err;');
    expect(repairRes.freshFindings.filter((f) => f.layer === 'L4')).toHaveLength(0);
    expect(repairRes.updatedUnifiedDiff).toContain(`diff --git a/${filePath} b/${filePath}`);
  });

  it('builds diffs from baseContent when patch is empty on modified files', () => {
    const diff = buildUnifiedDiffFromPatches([
      {
        path: 'src/a.ts',
        status: 'modified',
        patch: '',
        baseContent: 'export const a = 1;\n',
        headContent: 'export const a = 2;\n',
        byteLength: 20,
      },
    ]);
    expect(diff).toContain('-export const a = 1;');
    expect(diff).toContain('+export const a = 2;');

    const minimal = buildMinimalRepoDiff({ 'src/a.ts': 'a\nb\nc' }, { 'src/a.ts': 'a\nB\nc' });
    expect(minimal).toContain('@@ -1,3 +1,3 @@');
    expect(minimal).toContain('-b');
    expect(minimal).toContain('+B');
  });
});
