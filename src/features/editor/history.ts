/**
 * Pila de deshacer / rehacer del editor. Cada orden sabe aplicarse y revertirse
 * sobre los repositorios (y por tanto queda en la cola de sincronización).
 */
export interface Command {
  readonly label: string;
  redo(): Promise<void>;
  undo(): Promise<void>;
}

export interface HistoryState {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undoLabel: string | null;
  readonly redoLabel: string | null;
}

export const MAX_HISTORY = 100;

export class EditHistory {
  private past: Command[] = [];
  private future: Command[] = [];
  private busy = false;
  private readonly listeners = new Set<() => void>();
  private snapshot: HistoryState = { canUndo: false, canRedo: false, undoLabel: null, redoLabel: null };

  /** Registra una orden ya aplicada. Borra lo que se pudiera rehacer. */
  record(cmd: Command): void {
    this.past.push(cmd);
    if (this.past.length > MAX_HISTORY) this.past.shift();
    this.future = [];
    this.emit();
  }

  /** Aplica una orden y la registra. */
  async run(cmd: Command): Promise<void> {
    await cmd.redo();
    this.record(cmd);
  }

  async undo(): Promise<boolean> {
    const cmd = this.past.at(-1);
    if (!cmd || this.busy) return false;
    this.busy = true;
    try {
      await cmd.undo();
      this.past.pop();
      this.future.push(cmd);
    } finally {
      this.busy = false;
      this.emit();
    }
    return true;
  }

  async redo(): Promise<boolean> {
    const cmd = this.future.at(-1);
    if (!cmd || this.busy) return false;
    this.busy = true;
    try {
      await cmd.redo();
      this.future.pop();
      this.past.push(cmd);
    } finally {
      this.busy = false;
      this.emit();
    }
    return true;
  }

  clear(): void {
    this.past = [];
    this.future = [];
    this.emit();
  }

  getState = (): HistoryState => this.snapshot;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private emit(): void {
    this.snapshot = {
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      undoLabel: this.past.at(-1)?.label ?? null,
      redoLabel: this.future.at(-1)?.label ?? null,
    };
    for (const fn of this.listeners) fn();
  }
}
