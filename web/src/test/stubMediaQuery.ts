import { vi } from "vitest";

/** jsdom に matchMedia が無いので置き換える */
export const stubMediaQuery = (matches: (query: string) => boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matches(query),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
