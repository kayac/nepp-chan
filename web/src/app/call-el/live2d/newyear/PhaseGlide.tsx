import { Component, createRef, type ReactNode, type RefObject } from "react";

interface Props {
  phase: string;
  page: RefObject<HTMLElement | null>;
  reducedMotion: boolean;
  children: ReactNode;
}

const GLIDE = { duration: 570, easing: "cubic-bezier(.22,.72,.19,1)" };

export class PhaseGlide extends Component<Props> {
  readonly #box = createRef<HTMLDivElement>();
  #glide?: Animation;

  getSnapshotBeforeUpdate({ phase }: Props) {
    if (phase === this.props.phase) return null;
    return this.#box.current?.getBoundingClientRect() ?? null;
  }

  componentDidUpdate(_props: Props, _state: unknown, from: DOMRect | null) {
    const box = this.#box.current;
    if (!from || !box) return;
    this.#glide?.cancel();
    if (this.props.page.current) this.props.page.current.scrollTop = 0;
    const to = box.getBoundingClientRect();
    if (this.props.reducedMotion || !from.width || !to.width) return;
    const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`;
    this.#glide = box.animate(
      [{ transform: start }, { transform: "none" }],
      GLIDE,
    );
  }

  render() {
    return (
      <div ref={this.#box} className="origin-top-left">
        {this.props.children}
      </div>
    );
  }
}
