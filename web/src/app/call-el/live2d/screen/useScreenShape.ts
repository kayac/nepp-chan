import { type RefObject, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { type ScreenShape, shapeOf } from "./stageLayout";

export const useScreenShape = (area: RefObject<HTMLElement | null>) => {
  const [shape, setShape] = useState<ScreenShape>("large");

  useLayoutEffect(() => {
    if (!area.current) return;
    const observer = new ResizeObserver(([{ contentRect }]) =>
      flushSync(() => setShape(shapeOf(contentRect))),
    );
    observer.observe(area.current);
    return () => observer.disconnect();
  }, [area]);

  return shape;
};
