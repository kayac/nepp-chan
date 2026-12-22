import { type RefObject, useLayoutEffect, useRef } from "react";
import { usePrefersReducedMotion } from "~/hooks/usePrefersReducedMotion";

const SLIDE = { duration: 400, easing: "ease-out", composite: "add" } as const;

/** 下に行が増えて押し上げられた行を、飛ばさずにすべらせる */
export const useSlideUp = (list: RefObject<HTMLElement | null>) => {
  const reducedMotion = usePrefersReducedMotion();
  const heights = useRef(new Map<Element, number>());

  useLayoutEffect(() => {
    if (!list.current) return;
    const { clientHeight, children } = list.current;
    const next = new Map<Element, number>();
    for (const row of children as HTMLCollectionOf<HTMLElement>) {
      const height = clientHeight - row.offsetTop - row.offsetHeight;
      const rise = height - (heights.current.get(row) ?? height);
      next.set(row, height);
      // 全体の CSS で止まるのは CSS の動きだけなので、ここで止める
      if (rise !== 0 && !reducedMotion)
        row.animate(
          [{ transform: `translateY(${rise}px)` }, { transform: "none" }],
          SLIDE,
        );
    }
    heights.current = next;
  });
};
