import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEXT_SCALE,
  nextTextScale,
  parseTextScale,
} from "./textScale";

describe("POS text scale", () => {
  it("defaults to a modestly larger, more readable size", () => {
    expect(parseTextScale(null)).toBe(DEFAULT_TEXT_SCALE);
    expect(DEFAULT_TEXT_SCALE).toBe(120);
  });

  it("restores only supported saved sizes", () => {
    expect(parseTextScale("100")).toBe(100);
    expect(parseTextScale("120")).toBe(120);
    expect(parseTextScale("999")).toBe(DEFAULT_TEXT_SCALE);
    expect(parseTextScale("not-a-number")).toBe(DEFAULT_TEXT_SCALE);
  });

  it("cycles through available sizes and wraps back to the smallest", () => {
    expect(nextTextScale(100)).toBe(110);
    expect(nextTextScale(110)).toBe(120);
    expect(nextTextScale(120)).toBe(130);
    expect(nextTextScale(130)).toBe(100);
  });
});
