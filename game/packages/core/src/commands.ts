export interface Command {
  tick: number;
  source: string;
  actor: number;
  type: string;
  payload?: unknown;
}

interface Stamped extends Command {
  seq: number;
}

export class CommandQueue {
  private items: Stamped[] = [];
  private seq = 0;

  push(cmd: Command): void {
    this.items.push({ ...cmd, seq: this.seq++ });
  }

  // Commands stamped for a past tick that were never drained still run, in order.
  drain(tick: number): Command[] {
    const due = this.items.filter((c) => c.tick <= tick);
    this.items = this.items.filter((c) => c.tick > tick);
    due.sort((a, b) => a.tick - b.tick || a.seq - b.seq);
    return due.map(({ seq: _seq, ...c }) => c);
  }
}
