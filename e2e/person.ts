import { type Browser, type BrowserContextOptions, expect, type Page } from "@playwright/test";

// Drawing the city in software, as on CI, is too slow to walk around in.
const HAS_GRAPHICS_CARD = process.platform === "darwin" && !process.env.SOFTWARE_GRAPHICS;

interface Pose {
  x: number;
  y: number;
  z: number;
}
interface Debug {
  self(): Pose;
  cameraYaw(): number;
  send(type: string): void;
  peers(): { nickname: string; pose: Pose | null }[];
}
declare global {
  interface Window {
    __pazar: Debug;
    __sockets: WebSocket[];
    __loudness: () => { left: number; right: number };
  }
}

/** Records open connections, and listens in on everything the page plays. */
function instrument() {
  window.__sockets = [];
  window.WebSocket = class extends WebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      window.__sockets.push(this);
    }
  };
  let meters: AnalyserNode[] = [];
  const connect = AudioNode.prototype.connect as (...args: unknown[]) => AudioNode;
  AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
    if (args[0] instanceof AudioDestinationNode && this.context instanceof AudioContext) {
      const splitter = this.context.createChannelSplitter(2);
      const pair = [this.context.createAnalyser(), this.context.createAnalyser()];
      // Mono is copied to both sides first, as loudspeakers would do.
      const stereo = new GainNode(this.context, {
        channelCount: 2,
        channelCountMode: "explicit",
      });
      connect.call(this, stereo);
      connect.call(stereo, splitter);
      pair.forEach((meter, side) => {
        meter.fftSize = 2048;
        connect.call(splitter, meter, side);
      });
      meters = pair;
    }
    return connect.apply(this, args);
  } as AudioNode["connect"];
  window.__loudness = () => {
    const [left = 0, right = 0] = meters.map((meter) => {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);
    });
    return { left, right };
  };
}

export class Person {
  readonly page: Page;
  readonly errors: string[] = [];
  #held: (() => void)[] | null = null;

  private constructor(page: Page) {
    this.page = page;
    page.on("pageerror", (error) => this.errors.push(error.message));
  }

  static async enter(
    browser: Browser,
    nickname: string,
    { holdable = false, ...options }: BrowserContextOptions & { holdable?: boolean } = {},
  ): Promise<Person> {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.addInitScript(instrument);
    const person = new Person(page);
    if (holdable) await person.#makeHoldable();
    await page.goto(HAS_GRAPHICS_CARD ? "/?light" : "/?light&nocity");
    await page.getByLabel("Nickname").fill(nickname);
    await page.getByRole("button", { name: "Enter" }).click();
    await page.waitForFunction(() => window.__pazar !== undefined, null, { timeout: 40_000 });
    return person;
  }

  position(): Promise<Pose> {
    return this.page.evaluate(() => window.__pazar.self());
  }

  /** Where this person sees someone else, or null. */
  sees(nickname: string): Promise<Pose | null> {
    return this.page.evaluate(
      (name) => window.__pazar.peers().find((p) => p.nickname === name)?.pose ?? null,
      nickname,
    );
  }

  async face(x: number, z: number): Promise<void> {
    const me = await this.position();
    const yaw = await this.page.evaluate(() => window.__pazar.cameraYaw());
    const target = Math.atan2(x - me.x, z - me.z) - yaw;
    let pixels = -Math.atan2(Math.sin(target), Math.cos(target)) / 0.005;
    while (Math.abs(pixels) >= 1) {
      const drag = Math.max(-250, Math.min(250, pixels));
      await this.page.mouse.move(320, 60);
      await this.page.mouse.down();
      await this.page.mouse.move(320 + drag, 60);
      await this.page.mouse.up();
      pixels -= drag;
    }
  }

  async walkTo(x: number, z: number): Promise<void> {
    await expect(async () => {
      const me = await this.position();
      const distance = Math.hypot(x - me.x, z - me.z);
      if (distance < 0.7) return;
      await this.face(x, z);
      const key = distance > 4 ? "Shift+w" : "w";
      const speed = distance > 4 ? 6 : 3;
      await this.page.keyboard.press(key, { delay: Math.min(1500, (distance / speed) * 900) });
      const now = await this.position();
      expect(Math.hypot(x - now.x, z - now.z)).toBeLessThan(0.7);
    }).toPass({ timeout: 45_000, intervals: [0] });
  }

  /** The loudest moment within the time given. The fake microphone beeps once a second. */
  loudest(ms = 2500): Promise<{ left: number; right: number }> {
    return this.page.evaluate(
      (duration) =>
        new Promise((resolve) => {
          const peak = { left: 0, right: 0 };
          const until = performance.now() + duration;
          const timer = setInterval(() => {
            const now = window.__loudness();
            peak.left = Math.max(peak.left, now.left);
            peak.right = Math.max(peak.right, now.right);
            if (performance.now() < until) return;
            clearInterval(timer);
            resolve(peak);
          }, 15);
        }),
      ms,
    );
  }

  /** Lets a test hold back all traffic, as a phone without signal does, and deliver it later. */
  async #makeHoldable(): Promise<void> {
    await this.page.routeWebSocket(/:2577/, (socket) => {
      const server = socket.connectToServer();
      socket.onMessage((message) => this.#deliver(() => server.send(message)));
      server.onMessage((message) => this.#deliver(() => socket.send(message)));
    });
  }

  #deliver(message: () => void): void {
    if (this.#held) this.#held.push(message);
    else message();
  }

  loseSignal(): void {
    this.#held = [];
  }

  regainSignal(): void {
    const waiting = this.#held ?? [];
    this.#held = null;
    for (const message of waiting) message();
  }

  dropConnection(): Promise<void> {
    return this.page.evaluate(() => {
      for (const socket of window.__sockets) if (socket.url.includes(":2577")) socket.close();
    });
  }
}
