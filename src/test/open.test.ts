// Tests for the open_image command-builder. The actual spawn is not
// invoked — we only verify the command we'd run on each platform.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { commandForPlatform } from "../tools/open.js";

test("commandForPlatform builds correct macOS command", () => {
  const cmd = commandForPlatform("darwin", "/tmp/cat.png");
  assert.equal(cmd.command, "open");
  assert.deepEqual(cmd.args, ["/tmp/cat.png"]);
});

test("commandForPlatform builds correct Linux command", () => {
  const cmd = commandForPlatform("linux", "/tmp/cat.png");
  assert.equal(cmd.command, "xdg-open");
  assert.deepEqual(cmd.args, ["/tmp/cat.png"]);
});

test("commandForPlatform builds correct Windows command", () => {
  const cmd = commandForPlatform("win32", "C:\\tmp\\cat.png");
  assert.equal(cmd.command, "cmd");
  // Note the empty string for the start "title" placeholder.
  assert.deepEqual(cmd.args, ["/c", "start", "", "C:\\tmp\\cat.png"]);
});

test("commandForPlatform falls back to xdg-open on unknown platforms", () => {
  const cmd = commandForPlatform("freebsd" as NodeJS.Platform, "/tmp/cat.png");
  assert.equal(cmd.command, "xdg-open");
});
