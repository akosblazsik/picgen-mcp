// Tests for the level-gated stderr logger.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Logger } from "../util/log.js";

test("logger honors its level", () => {
  const lines: string[] = [];
  const logger = new Logger("warn");
  logger.sink = (line) => lines.push(line);

  logger.debug("ignored");
  logger.info("ignored");
  logger.warn("visible");
  logger.error("visible");
  assert.deepEqual(
    lines.map((l) => l.replace(/^\[picgen \w+\] /, "")),
    ["visible", "visible"],
  );
});

test("logger at debug level prints everything", () => {
  const lines: string[] = [];
  const logger = new Logger("debug");
  logger.sink = (line) => lines.push(line);

  logger.debug("d");
  logger.info("i");
  logger.warn("w");
  logger.error("e");
  assert.equal(lines.length, 4);
});

test("logger silent drops all messages", () => {
  const lines: string[] = [];
  const logger = new Logger("silent");
  logger.sink = (line) => lines.push(line);

  logger.error("nope");
  assert.equal(lines.length, 0);
});

test("logger appends extra data as JSON", () => {
  const lines: string[] = [];
  const logger = new Logger("info");
  logger.sink = (line) => lines.push(line);

  logger.info("hello", { foo: 1, bar: "baz" });
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /^\[picgen info\] hello \{"foo":1,"bar":"baz"\}$/);
});
