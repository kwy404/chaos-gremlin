import type { Schedule } from "./types.js";

/** True when `date` falls inside the schedule window (local time). */
export function inSchedule(schedule: Schedule | undefined, date = new Date()): boolean {
  if (!schedule) return true;
  const { days, startHour, endHour } = schedule;
  if (days && days.length > 0 && !days.includes(date.getDay())) return false;
  const hour = date.getHours();
  if (typeof startHour === "number" && hour < startHour) return false;
  if (typeof endHour === "number" && hour >= endHour) return false;
  return true;
}
