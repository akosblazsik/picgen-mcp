// Tests for save helper. Pure local I/O — no network.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saveBase64Image, __test } from "../util/save.js";

test("extFor maps known mime types", () => {
  assert.equal(__test.extFor("image/png"), "png");
  assert.equal(__test.extFor("image/jpeg"), "jpg");
  assert.equal(__test.extFor("image/webp"), "webp");
  assert.equal(__test.extFor(undefined), "png");
  assert.equal(__test.extFor("application/octet-stream"), "png");
});

test("timestampSlug produces sortable, unique slugs", () => {
  const a = __test.timestampSlug();
  const b = __test.timestampSlug();
  assert.match(a, /^\d{8}-\d{6}-[0-9a-z]+$/);
  assert.match(b, /^\d{8}-\d{6}-[0-9a-z]+$/);
  // The random suffix makes collisions vanishingly unlikely even within
  // the same second.
  assert.notEqual(a, b);
});

test("saveBase64Image writes a file with the right contents and extension", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-save-"));
  try {
    // 1x1 transparent PNG.
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkAAIAAAoAAv/lxKUAAAAASUVORK5CYII=";
    const saved = await saveBase64Image(dir, png, "image/png", "unit");
    assert.ok(saved.path.startsWith(dir));
    assert.ok(saved.path.endsWith(".png"));
    assert.equal(saved.mimeType, "image/png");
    assert.ok(saved.bytes > 0);

    const buffer = await readFile(saved.path);
    assert.equal(buffer.length, saved.bytes);
    // PNG signature first 8 bytes.
    assert.deepEqual(
      Array.from(buffer.subarray(0, 8)),
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
