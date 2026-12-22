import { stubMediaQuery } from "./stubMediaQuery";

export const stubReducedMotion = (matches: boolean) =>
  stubMediaQuery((query) => matches && query.includes("reduced-motion"));
