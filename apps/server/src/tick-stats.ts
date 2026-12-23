const REPORT_EVERY_MS = 5000;

/** Logs the work per full position update and the longest single burst, for the load test. */
export class TickStats {
  #total = 0;
  #worst = 0;
  #count = 0;
  #burstsPerUpdate: number;
  #since = Date.now();

  constructor(burstsPerUpdate: number) {
    this.#burstsPerUpdate = burstsPerUpdate;
  }

  add(ms: number, people: number): void {
    this.#total += ms;
    this.#worst = Math.max(this.#worst, ms);
    this.#count++;
    if (Date.now() - this.#since < REPORT_EVERY_MS) return;
    const averageMs = Number(((this.#total / this.#count) * this.#burstsPerUpdate).toFixed(2));
    console.log(
      `TICK ${JSON.stringify({ people, averageMs, worstBurstMs: Number(this.#worst.toFixed(2)) })}`,
    );
    this.#total = this.#worst = this.#count = 0;
    this.#since = Date.now();
  }
}
