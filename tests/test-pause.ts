import test from "node:test";
import assert from "node:assert/strict";
import {
  formatPauseRemaining,
  getPauseStatus,
  parsePauseDuration,
} from "../src/pause/index.js";

test("parsePauseDuration accepts minutes, hours, days, and default hours", () => {
  assert.equal(parsePauseDuration("30m"), 30 * 60_000);
  assert.equal(parsePauseDuration("2h"), 2 * 60 * 60_000);
  assert.equal(parsePauseDuration("1d"), 24 * 60 * 60_000);
  assert.equal(parsePauseDuration("6"), 6 * 60 * 60_000);
});

test("parsePauseDuration rejects invalid durations", () => {
  assert.equal(parsePauseDuration("0h"), null);
  assert.equal(parsePauseDuration("-1h"), null);
  assert.equal(parsePauseDuration("soon"), null);
  assert.equal(parsePauseDuration("1w"), null);
});

test("getPauseStatus reports active pause windows", () => {
  const now = new Date("2026-09-13T12:00:00.000Z");
  const status = getPauseStatus(
    { pause: { until: "2026-09-13T14:30:00.000Z" } },
    now,
  );

  assert.equal(status.active, true);
  assert.equal(status.remainingMs, 150 * 60_000);
});

test("getPauseStatus ignores expired or invalid pause windows", () => {
  const now = new Date("2026-09-13T12:00:00.000Z");

  assert.equal(
    getPauseStatus({ pause: { until: "2026-09-13T11:59:00.000Z" } }, now).active,
    false,
  );
  assert.equal(getPauseStatus({ pause: { until: "nope" } }, now).active, false);
});

test("formatPauseRemaining prints compact rounded durations", () => {
  assert.equal(formatPauseRemaining(59_000), "1m");
  assert.equal(formatPauseRemaining(61 * 60_000), "1h 1m");
  assert.equal(formatPauseRemaining((24 * 60 + 5) * 60_000), "1d 5m");
});
