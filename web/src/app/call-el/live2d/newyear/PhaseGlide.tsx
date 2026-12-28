import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

type Props = {
  phase: string;
  page: RefObject<HTMLElement | null>;
  reducedMotion: boolean;
  children: ReactNode;
};

const GLIDE = { duration: 570, easing: "cubic-bezier(.22,.72,.19,1)" };

export const useHeldWhileLeaving = <Value,>(phase: string, value: Value) => {
  const [held, hold] = useState({ phase, value });
  const leaving = phase !== held.phase;
  if (!leaving && value !== held.value) hold({ phase, value });

  useLayoutEffect(() => {
    if (leaving) hold({ phase, value });
  }, [leaving, phase, value]);

  return { leaving, held: held.value };
};

export const PhaseGlide = ({ phase, page, reducedMotion, children }: Props) => {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<DOMRect>(null);
  const glide = useRef<Animation>(null);
  const { leaving, held } = useHeldWhileLeaving(phase, children);

  useLayoutEffect(() => {
    if (!box.current) return;
    if (leaving) {
      from.current = box.current.getBoundingClientRect();
      return;
    }
    if (!from.current) return;
    const { left, top, width } = from.current;
    from.current = null;
    glide.current?.cancel();
    if (page.current) page.current.scrollTop = 0;
    const to = box.current.getBoundingClientRect();
    if (reducedMotion || !width || !to.width) return;
    const start = `translate(${left - to.left}px, ${top - to.top}px) scale(${width / to.width})`;
    glide.current = box.current.animate(
      [{ transform: start }, { transform: "none" }],
      GLIDE,
    );
  }, [leaving, page, reducedMotion]);

  return (
    <div ref={box} className="origin-top-left">
      {held}
    </div>
  );
};
