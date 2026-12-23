import {
  type BLEND_MODES,
  Container,
  type FillGradient,
  Graphics,
  type LineCap,
  type LineJoin,
  Matrix,
  MeshSimple,
  Sprite,
  Text,
  type TextStyle,
  type Texture,
} from "pixi.js";
import type { Mesh } from "./meshes";

type CompositeOperation = "source-over" | "destination-out";
type Paint = string | number | FillGradient;

interface Layer {
  container: Container;
  drawn: Container[];
}

interface State {
  matrix: Matrix;
  globalAlpha: number;
  globalCompositeOperation: CompositeOperation;
  fillStyle: Paint;
  strokeStyle: Paint;
  lineWidth: number;
  lineCap: LineCap;
  lineJoin: LineJoin;
  layer: Layer;
}

const BLEND: Record<CompositeOperation, BLEND_MODES> = {
  "source-over": "normal",
  "destination-out": "erase",
};
const ARC_STEP = Math.PI / 32;
const TAU = Math.PI * 2;
const SHAPES = Symbol("shapes");
const SHAPE_CLIPS = Symbol("shape clips");
const IMAGE_CLIPS = Symbol("image clips");

const sweepOf = (start: number, end: number, counterclockwise: boolean) => {
  const turn = (a: number) => ((a % TAU) + TAU) % TAU;
  if (counterclockwise) return start - end >= TAU ? -TAU : -turn(start - end);
  return end - start >= TAU ? TAU : turn(end - start);
};

const copyState = (from: State, to: State) => {
  to.matrix.copyFrom(from.matrix);
  to.globalAlpha = from.globalAlpha;
  to.globalCompositeOperation = from.globalCompositeOperation;
  to.fillStyle = from.fillStyle;
  to.strokeStyle = from.strokeStyle;
  to.lineWidth = from.lineWidth;
  to.lineCap = from.lineCap;
  to.lineJoin = from.lineJoin;
  to.layer = from.layer;
};

const sameItems = (a: unknown[], b: unknown[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

export class Painter {
  readonly root = new Container();
  #rootLayer: Layer = { container: this.root, drawn: [] };
  #state = this.#newState();
  #stack: State[] = [];
  #depth = 0;
  #placing = new Matrix();
  #step = new Matrix();
  #layers: Layer[] = [];
  #clipLayers = new WeakMap<Container, Layer>();
  #pools = new Map<unknown, Container[]>();
  #taken = new Map<unknown, number>();
  #path: (string | number)[] = [];
  #hasPoint = false;
  #recipe: unknown[] = [];
  #recipes = new WeakMap<Graphics, unknown[]>();

  get globalAlpha() {
    return this.#state.globalAlpha;
  }
  set globalAlpha(value) {
    this.#state.globalAlpha = value;
  }
  get globalCompositeOperation() {
    return this.#state.globalCompositeOperation;
  }
  set globalCompositeOperation(value) {
    this.#state.globalCompositeOperation = value;
  }
  get fillStyle() {
    return this.#state.fillStyle;
  }
  set fillStyle(value) {
    this.#state.fillStyle = value;
  }
  get strokeStyle() {
    return this.#state.strokeStyle;
  }
  set strokeStyle(value) {
    this.#state.strokeStyle = value;
  }
  get lineWidth() {
    return this.#state.lineWidth;
  }
  set lineWidth(value) {
    this.#state.lineWidth = value;
  }
  get lineCap() {
    return this.#state.lineCap;
  }
  set lineCap(value) {
    this.#state.lineCap = value;
  }
  get lineJoin() {
    return this.#state.lineJoin;
  }
  set lineJoin(value) {
    this.#state.lineJoin = value;
  }

  begin() {
    copyState(this.#newState(), this.#state);
    this.#depth = 0;
    this.#rootLayer.drawn.length = 0;
    this.#layers.length = 0;
    this.#layers.push(this.#rootLayer);
    this.#taken.clear();
  }

  end() {
    for (const { container, drawn } of this.#layers) {
      drawn.forEach((display, i) => {
        container.addChildAt(display, i);
        display.visible = true;
      });
      const { children } = container;
      for (let i = drawn.length; i < children.length; i++)
        children[i].visible = false;
    }
  }

  save() {
    this.#stack[this.#depth] ??= this.#newState();
    copyState(this.#state, this.#stack[this.#depth]);
    this.#depth++;
  }

  restore() {
    if (this.#depth === 0) return;
    this.#depth--;
    copyState(this.#stack[this.#depth], this.#state);
  }

  transform(a: number, b: number, c: number, d: number, e: number, f: number) {
    this.#state.matrix.append(this.#step.set(a, b, c, d, e, f));
  }

  translate(x: number, y: number) {
    this.transform(1, 0, 0, 1, x, y);
  }

  rotate(angle: number) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.transform(cos, sin, -sin, cos, 0, 0);
  }

  scale(x: number, y: number) {
    this.transform(x, 0, 0, y, 0, 0);
  }

  drawImage(texture: Texture, dx = 0, dy = 0) {
    const sprite = this.#take(texture, () => new Sprite(texture));
    this.#place(sprite, this.#offset(dx, dy));
  }

  drawMesh(texture: Texture, mesh: Mesh) {
    this.#place(this.#take(mesh, () => new MeshSimple({ texture, ...mesh })));
  }

  drawCenteredText(text: string, style: TextStyle, resolution: number) {
    const label = this.#take(style, () => {
      const created = new Text({ text, style });
      created.anchor.set(0.5);
      return created;
    });
    label.text = text;
    label.resolution = resolution;
    this.#place(label);
  }

  beginPath() {
    this.#path.length = 0;
    this.#hasPoint = false;
  }

  moveTo(x: number, y: number) {
    this.#path.push("M", x, y);
    this.#hasPoint = true;
  }

  lineTo(x: number, y: number) {
    if (!this.#hasPoint) return this.moveTo(x, y);
    this.#path.push("L", x, y);
  }

  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number) {
    this.#path.push("Q", cpx, cpy, x, y);
  }

  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number,
  ) {
    this.#path.push("C", cp1x, cp1y, cp2x, cp2y, x, y);
  }

  arc(
    x: number,
    y: number,
    radius: number,
    start: number,
    end: number,
    counterclockwise = false,
  ) {
    this.ellipse(x, y, radius, radius, 0, start, end, counterclockwise);
  }

  ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    rotation: number,
    start: number,
    end: number,
    counterclockwise = false,
  ) {
    const sweep = sweepOf(start, end, counterclockwise);
    const steps = Math.max(4, Math.ceil(Math.abs(sweep) / ARC_STEP));
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    for (let i = 0; i <= steps; i++) {
      const angle = start + (sweep * i) / steps;
      const px = rx * Math.cos(angle);
      const py = ry * Math.sin(angle);
      this.lineTo(x + px * cos - py * sin, y + px * sin + py * cos);
    }
  }

  closePath() {
    this.#path.push("Z");
  }

  fill() {
    const shape = this.#take(SHAPES, () => new Graphics());
    this.#build(shape, "fill", this.fillStyle);
    this.#place(shape);
  }

  stroke() {
    const shape = this.#take(SHAPES, () => new Graphics());
    this.#build(shape, "stroke", this.strokeStyle);
    this.#place(shape);
  }

  clip() {
    const group = this.#take(SHAPE_CLIPS, () => {
      const masked = new Container();
      masked.mask = new Graphics();
      return masked;
    });
    const mask = group.mask as Graphics;
    this.#build(mask, "fill", 0xffffff);
    this.#enterClip(group, mask);
  }

  clipToImage(texture: Texture, dx = 0, dy = 0) {
    const group = this.#take(IMAGE_CLIPS, () => {
      const masked = new Container();
      masked.setMask({ mask: new Sprite(), channel: "alpha" });
      return masked;
    });
    const mask = group.mask as Sprite;
    mask.texture = texture;
    this.#enterClip(group, mask, this.#offset(dx, dy));
  }

  #newState(): State {
    return {
      matrix: new Matrix(),
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      fillStyle: "#000000",
      strokeStyle: "#000000",
      lineWidth: 1,
      lineCap: "butt",
      lineJoin: "miter",
      layer: this.#rootLayer,
    };
  }

  #offset(dx: number, dy: number) {
    const { a, b, c, d, tx, ty } = this.#state.matrix;
    return this.#placing.set(
      a,
      b,
      c,
      d,
      tx + a * dx + c * dy,
      ty + b * dx + d * dy,
    );
  }

  #take<T extends Container>(key: unknown, create: () => T) {
    const n = this.#taken.get(key) ?? 0;
    this.#taken.set(key, n + 1);
    let pool = this.#pools.get(key);
    if (!pool) {
      pool = [];
      this.#pools.set(key, pool);
    }
    pool[n] ??= create();
    return pool[n] as T;
  }

  #place(display: Container, matrix = this.#state.matrix) {
    display.setFromMatrix(matrix);
    display.alpha = this.#state.globalAlpha;
    display.blendMode = BLEND[this.#state.globalCompositeOperation];
    this.#state.layer.drawn.push(display);
  }

  #enterClip(group: Container, mask: Container, matrix = this.#state.matrix) {
    mask.setFromMatrix(matrix);
    const { layer } = this.#state;
    layer.drawn.push(mask, group);
    let inner = this.#clipLayers.get(group);
    if (!inner) {
      inner = { container: group, drawn: [] };
      this.#clipLayers.set(group, inner);
    }
    inner.drawn.length = 0;
    this.#layers.push(inner);
    this.#state.layer = inner;
  }

  #build(shape: Graphics, kind: "fill" | "stroke", paint: Paint) {
    const { lineWidth, lineCap, lineJoin } = this.#state;
    const recipe = this.#recipe;
    recipe.length = 0;
    recipe.push(...this.#path, kind, paint);
    if (kind === "stroke") recipe.push(lineWidth, lineCap, lineJoin);
    const built = this.#recipes.get(shape);
    if (built && sameItems(built, recipe)) return;
    this.#recipes.set(shape, [...recipe]);
    shape.clear();
    this.#trace(shape);
    if (kind === "fill") shape.fill(paint);
    else
      shape.stroke({
        width: lineWidth,
        color: paint as string,
        cap: lineCap,
        join: lineJoin,
      });
  }

  #trace(shape: Graphics) {
    const path = this.#path;
    const at = (i: number) => path[i] as number;
    for (let i = 0; i < path.length; ) {
      switch (path[i]) {
        case "M":
          shape.moveTo(at(i + 1), at(i + 2));
          i += 3;
          break;
        case "L":
          shape.lineTo(at(i + 1), at(i + 2));
          i += 3;
          break;
        case "Q":
          shape.quadraticCurveTo(at(i + 1), at(i + 2), at(i + 3), at(i + 4));
          i += 5;
          break;
        case "C":
          shape.bezierCurveTo(
            at(i + 1),
            at(i + 2),
            at(i + 3),
            at(i + 4),
            at(i + 5),
            at(i + 6),
          );
          i += 7;
          break;
        default:
          shape.closePath();
          i += 1;
      }
    }
  }
}
