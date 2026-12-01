export const DEFAULT_OPERATING_DAY_START = "17:00";
export const DEFAULT_OPERATING_DAY_END = "02:00";

function minutesSinceMidnight(value: string): number | null {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function isValidOperatingHours(start: string, end: string): boolean {
  const startMinutes = minutesSinceMidnight(start);
  const endMinutes = minutesSinceMidnight(end);
  return (
    startMinutes !== null && endMinutes !== null && startMinutes !== endMinutes
  );
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Returns the date on which an operating shift began, or null outside its interval. */
export function getOperatingDayKey(
  value: Date | string,
  start = DEFAULT_OPERATING_DAY_START,
  end = DEFAULT_OPERATING_DAY_END
): string | null {
  const date = typeof value === "string" ? new Date(value) : value;
  if (!Number.isFinite(date.getTime())) return null;
  const startMinutes = minutesSinceMidnight(start);
  const endMinutes = minutesSinceMidnight(end);
  if (
    startMinutes === null ||
    endMinutes === null ||
    startMinutes === endMinutes
  )
    return null;

  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  if (startMinutes < endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes
      ? localDateKey(date)
      : null;
  }

  if (currentMinutes >= startMinutes) return localDateKey(date);
  if (currentMinutes < endMinutes) {
    const previousDate = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );
    previousDate.setDate(previousDate.getDate() - 1);
    return localDateKey(previousDate);
  }
  return null;
}

/** During the closed-hours gap, default the date picker to the next shift's start date. */
export function getCurrentOperationalDayKey(
  value: Date,
  start = DEFAULT_OPERATING_DAY_START,
  end = DEFAULT_OPERATING_DAY_END
): string {
  return getOperatingDayKey(value, start, end) ?? localDateKey(value);
}

export type HistorySale = {
  createdAt: Date | string;
  total: number;
  paymentStatus: "paid" | "pay_on_delivery";
  voidedAt?: string | null;
};

export function selectHistorySales<T extends HistorySale>(
  sales: T[],
  historyDate: string,
  allDates: boolean,
  start = DEFAULT_OPERATING_DAY_START,
  end = DEFAULT_OPERATING_DAY_END
): T[] {
  return sales.filter(
    sale =>
      !sale.voidedAt &&
      (allDates || getOperatingDayKey(sale.createdAt, start, end) === historyDate)
  );
}

export function summarizeHistorySales(sales: HistorySale[]) {
  const activeSales = sales.filter(sale => !sale.voidedAt);
  const pendingSales = activeSales.filter(
    sale => sale.paymentStatus === "pay_on_delivery"
  );
  return {
    salesTotal: activeSales.reduce((sum, sale) => sum + sale.total, 0),
    collectedTotal: activeSales
      .filter(sale => sale.paymentStatus !== "pay_on_delivery")
      .reduce((sum, sale) => sum + sale.total, 0),
    pendingTotal: pendingSales.reduce((sum, sale) => sum + sale.total, 0),
    orderCount: activeSales.length,
    payOnDeliveryCount: pendingSales.length,
  };
}
