import { WebGLRenderer } from "pixi.js";
import "pixi.js/filters";
import type { Camera, Size } from "../camera";
import type { Parts } from "../character";
import { RigScene } from "./rigScene";
import type { Pose } from "./stance";

const MAX_DPR = 2;

const currentDpr = () => Math.min(window.devicePixelRatio || 1, MAX_DPR);

export class RigRenderer {
  readonly #renderer: WebGLRenderer;
  readonly #scene: RigScene;
  readonly #resizeObserver: ResizeObserver;
  #size: Size;
  #fitted: Size | null = null;
  #dpr = 0;

  static async create(canvas: HTMLCanvasElement, parts: Parts) {
    const scene = new RigScene(parts);
    const renderer = new WebGLRenderer();
    await renderer.init({
      canvas,
      // 自動の読み込みに任せると、使わない操作の部品が canvas に touch-action: none を付け、画面をスクロールできなくする
      skipExtensionImports: true,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: false,
      resolution: currentDpr(),
    });
    return new RigRenderer(canvas, renderer, scene);
  }

  private constructor(
    canvas: HTMLCanvasElement,
    renderer: WebGLRenderer,
    scene: RigScene,
  ) {
    this.#renderer = renderer;
    this.#scene = scene;
    const { width, height } = canvas.getBoundingClientRect();
    this.#size = { width, height };
    this.#resizeObserver = new ResizeObserver((entries) => {
      const { width, height } = entries[entries.length - 1].contentRect;
      this.#size = { width, height };
    });
    this.#resizeObserver.observe(canvas);
  }

  get size() {
    return this.#size;
  }

  render(pose: Pose, camera: Camera) {
    if (!this.#size.width || !this.#size.height) return;
    this.#fit();
    this.#scene.draw(pose, camera, this.#size, this.#dpr);
    for (const { painter, target } of this.#scene.buffers)
      this.#renderer.render({ container: painter.root, target, clear: true });
    this.#renderer.render({ container: this.#scene.root });
  }

  destroy() {
    this.#resizeObserver.disconnect();
    this.#renderer.destroy();
    this.#scene.destroy();
  }

  #fit() {
    const dpr = currentDpr();
    if (this.#fitted === this.#size && dpr === this.#dpr) return;
    this.#fitted = this.#size;
    this.#dpr = dpr;
    this.#renderer.resize(this.#size.width, this.#size.height, dpr);
  }
}
