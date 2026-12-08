import { test } from "node:test";
import assert from "node:assert/strict";
import { inSchedule } from "../src/schedule.js";

// Business hours window 9..18 on a fixed date, tested hour by hour.
for (let hour = 0; hour < 24; hour++) {
  const date = new Date(2026, 0, 5, hour, 30, 0); // a Monday
  const expected = hour >= 9 && hour < 18;
  test(`hour ${hour} is ${expected ? "inside" : "outside"} the 9-18 window`, () => {
    assert.equal(inSchedule({ startHour: 9, endHour: 18 }, date), expected);
  });
}

// Weekday-only window, tested day by day at noon.
for (let day = 0; day < 7; day++) {
  const date = new Date(2026, 0, 4 + day, 12, 0, 0); // Jan 4 2026 is a Sunday
  const expected = day >= 1 && day <= 5;
  test(`weekday ${day} is ${expected ? "active" : "quiet"} for a Mon-Fri schedule`, () => {
    assert.equal(inSchedule({ days: [1, 2, 3, 4, 5] }, date), expected);
  });
}

test("no schedule means always active", () => {
  assert.equal(inSchedule(undefined, new Date()), true);
});

test("start only", () => {
  assert.equal(inSchedule({ startHour: 12 }, new Date(2026, 0, 5, 11, 0)), false);
  assert.equal(inSchedule({ startHour: 12 }, new Date(2026, 0, 5, 13, 0)), true);
});

test("end only", () => {
  assert.equal(inSchedule({ endHour: 12 }, new Date(2026, 0, 5, 11, 0)), true);
  assert.equal(inSchedule({ endHour: 12 }, new Date(2026, 0, 5, 12, 0)), false);
});
