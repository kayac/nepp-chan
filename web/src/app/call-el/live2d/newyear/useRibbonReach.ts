import { type RefObject, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { reachOf } from "./artFrame";

export const useRibbonReach = (
  page: RefObject<HTMLElement | null>,
  frame: RefObject<HTMLElement | null>,
) => {
  const [reach, setReach] = useState({ left: 0, right: 0 });

  useLayoutEffect(() => {
    if (!page.current || !frame.current) return;
    const pageElement = page.current;
    const frameElement = frame.current;
    const observer = new ResizeObserver(() =>
      flushSync(() =>
        setReach(
          reachOf(
            frameElement.getBoundingClientRect(),
            pageElement.getBoundingClientRect(),
          ),
        ),
      ),
    );
    observer.observe(pageElement);
    observer.observe(frameElement);
    return () => observer.disconnect();
  }, [page, frame]);

  return reach;
};
