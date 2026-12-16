export interface GameEvent<P = unknown> {
  type: string;
  tick: number;
  cause: string;
  hop: number;
  payload: P;
}

interface Listener {
  type: string;
  fn: (e: GameEvent) => void;
  active: boolean;
}

export class EventBus {
  private queue: GameEvent[] = [];
  private listeners: Listener[] = [];
  private causeSeq = 0;
  // Dev-mode only (see createEmitCheck). Unset in production, so emit does no checking at all.
  check: ((e: GameEvent, source: string | undefined) => void) | undefined;
  // The system currently running, set by the scheduler; undefined during flush, so listener-time emits are unattributed.
  source: string | undefined;

  constructor(private readonly currentTick: () => number) {}

  emit<P>(type: string, payload: P, parent?: GameEvent): GameEvent<P> {
    const e: GameEvent<P> = {
      type,
      tick: this.currentTick(),
      cause: parent ? parent.cause : `c${this.causeSeq++}`,
      hop: parent ? parent.hop + 1 : 0,
      payload,
    };
    if (this.check) this.check(e, this.source);
    this.queue.push(e);
    return e;
  }

  on(type: string, fn: (e: GameEvent) => void): () => void {
    const l: Listener = { type, fn, active: true };
    this.listeners.push(l);
    return () => {
      l.active = false;
      this.listeners = this.listeners.filter((x) => x !== l);
    };
  }

  // Events emitted by listeners during delivery wait for the next flush, so no
  // listener runs inside another's step and delivery cannot loop forever.
  flush(): number {
    const batch = this.queue;
    this.queue = [];
    for (const e of batch) {
      for (const l of [...this.listeners]) {
        if (l.active && (l.type === "*" || l.type === e.type)) l.fn(e);
      }
    }
    return batch.length;
  }
}
