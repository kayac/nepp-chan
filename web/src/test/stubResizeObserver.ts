import { vi } from "vitest";

type Size = Pick<DOMRectReadOnly, "width" | "height">;

/** jsdom に ResizeObserver が無いので置き換える。返す関数を呼ぶと、見張っている要素の大きさが変わる */
export const stubResizeObserver = () => {
  const observers = new Set<(size: Size) => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private notify: (size: Size) => void;
      constructor(callback: (entries: { contentRect: Size }[]) => void) {
        this.notify = (contentRect) => callback([{ contentRect }]);
      }
      observe() {
        observers.add(this.notify);
      }
      disconnect() {
        observers.delete(this.notify);
      }
    },
  );
  return (size: Size) => {
    for (const notify of observers) notify(size);
  };
};
