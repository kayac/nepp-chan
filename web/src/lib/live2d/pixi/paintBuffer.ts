import { Rectangle, RenderTexture, Texture } from "pixi.js";
import { Painter } from "./painter";

export class PaintBuffer {
  readonly painter = new Painter();
  readonly target: RenderTexture;
  readonly image: Texture;
  readonly #width: number;
  readonly #height: number;

  constructor(width: number, height: number) {
    this.#width = width;
    this.#height = height;
    this.target = RenderTexture.create({ width, height, antialias: true });
    this.image = new Texture({
      source: this.target.source,
      frame: new Rectangle(0, 0, width, height),
    });
  }

  resize(resolution: number) {
    this.target.resize(this.#width, this.#height, resolution);
  }

  destroy() {
    this.image.destroy();
    this.target.destroy(true);
  }
}
