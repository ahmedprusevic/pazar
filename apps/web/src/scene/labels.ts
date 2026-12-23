import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from "three";

const PIXELS_PER_METRE = 200;
const LINE = 44;
const PADDING = 18;
const MAX_LINE_WIDTH = 460;

function wrap(context: CanvasRenderingContext2D, text: string): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    // A single endless word is cut, so a message can never become a banner.
    for (const piece of word.match(/.{1,22}/gsu) ?? [word]) {
      const longer = line ? `${line} ${piece}` : piece;
      if (line && context.measureText(longer).width > MAX_LINE_WIDTH) {
        lines.push(line);
        line = piece;
      } else line = longer;
    }
  }
  return [...lines, line].slice(0, 5);
}

/** A sign with text that always faces the viewer. */
export function createLabel(text: string, kind: "name" | "speech"): Sprite {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `600 32px system-ui, sans-serif`;
  context.font = font;
  const lines = kind === "name" ? [text] : wrap(context, text);
  const width = Math.max(...lines.map((line) => context.measureText(line).width));
  canvas.width = Math.ceil(width + PADDING * 2);
  canvas.height = lines.length * LINE + PADDING;
  context.font = font; // Resizing a canvas resets it.
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = kind === "name" ? "#1d2126" : "#f3ece0";
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, 16);
  context.fill();
  context.fillStyle = kind === "name" ? "#f3ece0" : "#1d2126";
  lines.forEach((line, i) => {
    context.fillText(line, canvas.width / 2, PADDING / 2 + LINE * (i + 0.5) + 2);
  });

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  // Drawn as a solid object, so that buildings made of splats can hide it.
  const sprite = new Sprite(new SpriteMaterial({ map, alphaTest: 0.5, transparent: false }));
  sprite.scale.set(canvas.width / PIXELS_PER_METRE, canvas.height / PIXELS_PER_METRE, 1);
  sprite.center.set(0.5, 0);
  return sprite;
}

export function disposeLabel(label: Sprite): void {
  label.removeFromParent();
  label.material.map?.dispose();
  label.material.dispose();
}
