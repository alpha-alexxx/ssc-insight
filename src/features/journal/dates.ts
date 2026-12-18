import { istDateKey } from "@/platform/format";

export function shiftDay(date: string, offset: number) {
  const value = new Date(date);
  value.setUTCDate(value.getUTCDate() + offset);
  return istDateKey(value);
}

export function shiftMonth(date: string, offset: number) {
  const value = new Date(date);
  value.setUTCMonth(value.getUTCMonth() + offset, 1);
  return istDateKey(value);
}

export function week(date: string) {
  const offset = (new Date(date).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => shiftDay(date, index - offset));
}
