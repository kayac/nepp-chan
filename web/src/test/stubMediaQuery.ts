import { vi } from "vitest";

export const stubMediaQuery = (matches: (query: string) => boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matches(query),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
