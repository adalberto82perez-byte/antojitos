import { describe, expect, it } from "vitest";
import {
  getCurrentOperationalDayKey,
  getOperatingDayKey,
  isValidOperatingHours,
  selectHistorySales,
  summarizeHistorySales,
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

  it("keeps every summary metric within the selected history period", () => {
    const sales = [
      { createdAt: "2026-11-30T18:00:00", total: 30, paymentStatus: "paid" as const },
      {
        createdAt: "2026-12-01T01:00:00",
        total: 10,
        paymentStatus: "pay_on_delivery" as const,
      },
      {
        createdAt: "2026-11-29T18:00:00",
        total: 20,
        paymentStatus: "pay_on_delivery" as const,
      },
      {
        createdAt: "2026-11-30T19:00:00",
        total: 50,
        paymentStatus: "pay_on_delivery" as const,
        voidedAt: "2026-11-30T20:00:00",
      },
    ];

    const selected = selectHistorySales(sales, "2026-11-30", false);
    expect(summarizeHistorySales(selected)).toEqual({
      salesTotal: 40,
      collectedTotal: 30,
      pendingTotal: 10,
      orderCount: 2,
      payOnDeliveryCount: 1,
    });

    const all = selectHistorySales(sales, "2026-11-30", true);
    expect(summarizeHistorySales(all).payOnDeliveryCount).toBe(2);
  });

  it("reports zeroes when the selected period has no sales", () => {
    expect(summarizeHistorySales([])).toEqual({
      salesTotal: 0,
      collectedTotal: 0,
      pendingTotal: 0,
      orderCount: 0,
      payOnDeliveryCount: 0,
    });
  });
});
