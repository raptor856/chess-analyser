import type { EngineLine, Side } from "./uci";
import { parseBestMove, parseInfoLine } from "./uci";

export interface AnalyzeOptions {
  depth?: number;
  movetime?: number;
  multiPV?: number;
  /** restrict search to these UCI moves (searchmoves) */
  allowed?: string[];
}

export interface AnalyzeResult {
  bestMove: string | null;
  lines: EngineLine[];
  /** final aggregated line per multipv rank, sorted by multipv */
  finalLines: EngineLine[];
}

interface Pending {
  turn: Side;
  lines: Map<number, EngineLine>;
  resolve: (r: AnalyzeResult) => void;
}

const stockfishUrl = () => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/stockfish/stockfish-19-lite-single.js`;

export class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private pending: Pending | null = null;
  private listeners = new Set<(line: EngineLine) => void>();
  private onScores = new Set<(line: EngineLine) => void>();

  private ensure(): Promise<Worker> {
    if (this.worker) return Promise.resolve(this.worker);
    this.worker = new Worker(stockfishUrl());
    this.worker.onmessage = (ev: MessageEvent) => this.handle(String(ev.data));
    return Promise.resolve(this.worker);
  }

  async init(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      const w = await this.ensure();
      await new Promise<void>((resolve) => {
        const handler = (ev: MessageEvent) => {
          const s = String(ev.data);
          if (s.startsWith("uciok")) {
            w.removeEventListener("message", handler);
            resolve();
          }
        };
        w.addEventListener("message", handler);
        w.postMessage("uci");
      });
    })();
    return this.ready;
  }

  async setOption(name: string, value: string | number): Promise<void> {
    await this.init();
    this.worker!.postMessage(`setoption name ${name} value ${value}`);
  }

  async newGame(): Promise<void> {
    await this.init();
    this.worker!.postMessage("ucinewgame");
    this.worker!.postMessage("isready");
  }

  onLine(cb: (line: EngineLine) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private handle(msg: string) {
    if (this.pending) {
      const line = parseInfoLine(msg, this.pending.turn);
      if (line) {
        const prev = this.pending.lines.get(line.multipv);
        if (!prev || line.depth >= prev.depth) this.pending.lines.set(line.multipv, line);
        this.listeners.forEach((cb) => cb(line));
        return;
      }
      const best = parseBestMove(msg);
      if (best) {
        const p = this.pending;
        this.pending = null;
        const finalLines = [...p.lines.values()].sort((a, b) => a.multipv - b.multipv);
        p.resolve({ bestMove: best, lines: finalLines, finalLines });
      }
    }
  }

  async analyze(fen: string, turn: Side, opts: AnalyzeOptions): Promise<AnalyzeResult> {
    await this.init();
    if (this.pending) {
      const prev = this.pending;
      this.pending = null;
      this.stop();
      prev.resolve({ bestMove: null, lines: [], finalLines: [] });
    }
    if (opts.multiPV) await this.setOption("MultiPV", opts.multiPV);
    return new Promise<AnalyzeResult>((resolve) => {
      this.pending = { turn, lines: new Map(), resolve };
      this.worker!.postMessage(`position fen ${fen}`);
      const go: string[] = ["go"];
      if (opts.depth) go.push(`depth ${opts.depth}`);
      if (opts.movetime) go.push(`movetime ${opts.movetime}`);
      if (go.length === 1) go.push("movetime 1000");
      this.worker!.postMessage(go.join(" "));
    });
  }

  stop() {
    this.worker?.postMessage("stop");
  }

  destroy() {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.pending = null;
  }
}

let shared: Engine | null = null;

export function getEngine(): Engine {
  if (!shared) shared = new Engine();
  return shared;
}

/**
 * Pool of independent Stockfish workers used to analyse many positions in parallel.
 * Each worker owns its WASM instance; analysis calls are queued per worker.
 */
export class EnginePool {
  readonly size: number;
  private engines: Engine[];
  private idle: Engine[];
  private waiters: ((e: Engine) => void)[] = [];

  constructor(size: number) {
    this.size = Math.max(1, size);
    this.engines = Array.from({ length: this.size }, () => new Engine());
    this.idle = [...this.engines];
  }

  private acquire(): Promise<Engine> {
    const e = this.idle.shift();
    if (e) return Promise.resolve(e);
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  private release(e: Engine) {
    const w = this.waiters.shift();
    if (w) w(e);
    else this.idle.push(e);
  }

  async analyze(fen: string, turn: Side, opts: AnalyzeOptions): Promise<AnalyzeResult> {
    const engine = await this.acquire();
    try {
      return await engine.analyze(fen, turn, opts);
    } finally {
      this.release(engine);
    }
  }

  stopAll() {
    for (const e of this.engines) e.stop();
  }

  destroy() {
    for (const e of this.engines) e.destroy();
  }
}

let sharedPool: EnginePool | null = null;

export function getEnginePool(): EnginePool {
  if (!sharedPool) {
    const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency ?? 4 : 4;
    sharedPool = new EnginePool(Math.min(4, Math.max(2, cores - 1)));
  }
  return sharedPool;
}
