import { ENVIRONMENTS } from "@nepp-chan/shared/constants/environments";
import { describe, expect, it } from "vitest";
import { newyearContext } from "./openingContext";

const { dev, prd } = ENVIRONMENTS;

describe("newyearContext", () => {
  it.each([
    ["2027-01-01T00:00:00+09:00", prd],
    ["2027-01-07T23:59:59+09:00", prd],
    ["2027-01-07T23:59:59+09:00", dev],
    ["2026-12-26T12:00:00+09:00", dev],
  ])("%s の %o では、新年のあいさつを頼む文を返す", (now, environment) => {
    const context = newyearContext(new Date(now), environment);
    expect(context).toContain("お正月");
    expect(context).toContain("あけましておめでとうございます");
    expect(context).toContain("お話しできるようになった");
  });

  it.each([
    ["2026-12-31T23:59:59+09:00", prd],
    ["2027-01-08T00:00:00+09:00", prd],
    ["2027-01-08T00:00:00+09:00", dev],
  ])("%s の %o では、何も返さない", (now, environment) => {
    expect(newyearContext(new Date(now), environment)).toBeUndefined();
  });
});
