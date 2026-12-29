type AutosaveOptions = {
  /** Saves the newest state. Throws when it fails. */
  save: () => Promise<void>;
  /** The wait after the last change. */
  delay?: number;
  /** Saves at least this often while changes keep coming. */
  maxWait?: number;
  /** Waits between new tries after a failure. */
  retryDelays?: number[];
};

/**
 * Decides when to save. It waits until changes stop, never runs two saves at
 * the same time, and tries again after a failure.
 */
export function createAutosave({
  save,
  delay = 1000,
  maxWait = 10_000,
  retryDelays = [5000, 15_000, 60_000],
}: AutosaveOptions) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstChange: number | null = null;
  let running: Promise<void> | null = null;
  let hasChanges = false;
  let failures = 0;

  function plan(wait: number) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      flush().catch(() => {
        // The save function already showed the problem.
      });
    }, wait);
  }

  function changed() {
    const now = Date.now();
    hasChanges = true;
    firstChange ??= now;
    plan(Math.max(0, Math.min(delay, firstChange + maxWait - now)));
  }

  async function runOnce() {
    clearTimeout(timer);
    hasChanges = false;
    firstChange = null;
    try {
      await save();
      failures = 0;
    } catch (error) {
      hasChanges = true;
      plan(retryDelays[Math.min(failures, retryDelays.length - 1)]);
      failures += 1;
      throw error;
    }
  }

  /** Saves now if something changed. Waits for a save that is running. */
  async function flush(): Promise<void> {
    while (running) await running.catch(() => {});
    if (!hasChanges) return;
    running = runOnce();
    try {
      await running;
    } finally {
      running = null;
    }
  }

  return {
    changed,
    flush,
    /** Waits for a running save and drops everything that is planned. */
    async cancel() {
      while (running) await running.catch(() => {});
      clearTimeout(timer);
      hasChanges = false;
      firstChange = null;
      failures = 0;
    },
  };
}
