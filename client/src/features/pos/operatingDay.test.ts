import { describe, expect, it } from "vitest";
import {
  getCurrentOperationalDayKey,
  getOperatingDayKey,
  isValidOperatingHours,
} from "./operatingDay";

describe("operating day", () => {
  it("groups the overnight portion with the date the shift began", () => {
    expect(getOperatingDayKey("2026-11-30T17:00:00")).toBe("2026-11-30");
    expect(getOperatingDayKey("2026-11-30T23:59:00")).toBe("2026-11-30");
    expect(getOperatingDayKey("2026-12-01T01:59:00")).toBe("2026-11-30");
    expect(getOperatingDayKey("2026-12-01T02:00:00")).toBeNull();
  });

  it("excludes sales outside the configured operating interval", () => {
    expect(getOperatingDayKey("2026-11-30T16:59:00")).toBeNull();
    expect(getOperatingDayKey("2026-11-30T12:00:00", "09:00", "17:00")).toBe(
      "2026-11-30"
    );
    expect(
      getOperatingDayKey("2026-11-30T17:00:00", "09:00", "17:00")
    ).toBeNull();
  });

  it("defaults the date picker to the current shift date during closed hours", () => {
    expect(getCurrentOperationalDayKey(new Date("2026-12-01T01:00:00"))).toBe(
      "2026-11-30"
    );
    expect(getCurrentOperationalDayKey(new Date("2026-12-01T12:00:00"))).toBe(
      "2026-12-01"
    );
  });

  it("supports other overnight schedules and rejects invalid or equal times", () => {
    expect(getOperatingDayKey("2026-11-30T05:59:00", "22:00", "06:00")).toBe(
      "2026-11-29"
    );
    expect(
      getOperatingDayKey("2026-11-30T06:00:00", "22:00", "06:00")
    ).toBeNull();
    expect(isValidOperatingHours("17:00", "02:00")).toBe(true);
    expect(isValidOperatingHours("17:00", "17:00")).toBe(false);
    expect(isValidOperatingHours("25:00", "02:00")).toBe(false);
  });
});
