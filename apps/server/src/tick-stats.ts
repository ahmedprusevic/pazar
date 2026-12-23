const REPORT_EVERY_MS = 5000;

/** Logs how long position updates take, for the load test. */
export class TickStats {
  #total = 0;
  #worst = 0;
  #count = 0;
  #since = Date.now();

  add(ms: number, people: number): void {
    this.#total += ms;
    this.#worst = Math.max(this.#worst, ms);
    this.#count++;
    if (Date.now() - this.#since < REPORT_EVERY_MS) return;
    const averageMs = Number((this.#total / this.#count).toFixed(2));
    console.log(
      `TICK ${JSON.stringify({ people, averageMs, worstMs: Number(this.#worst.toFixed(2)) })}`,
    );
    this.#total = this.#worst = this.#count = 0;
    this.#since = Date.now();
  }
}
