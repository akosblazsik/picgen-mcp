// Tests for the pre-flight validation helpers.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertFileExists, assertImageFile, assertImageFiles } from "../util/validate.js";

test("assertFileExists passes for a real file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-validate-"));
  try {
    const file = join(dir, "a.png");
    await writeFile(file, "ignored");
    await assertFileExists(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertFileExists throws a friendly error when missing", async () => {
  await assert.rejects(
    assertFileExists("/nonexistent/path/deeply/nested.png"),
    /file not found/,
  );
});

test("assertFileExists rejects directories", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-validate-"));
  try {
    const sub = join(dir, "subdir");
    await mkdir(sub);
    await assert.rejects(assertFileExists(sub), /not a regular file/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertImageFile rejects unknown extensions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-validate-"));
  try {
    const file = join(dir, "something.bmp");
    await writeFile(file, "ignored");
    await assert.rejects(assertImageFile(file), /must be one of/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertImageFile accepts png/jpg/jpeg/webp", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-validate-"));
  try {
    for (const name of ["a.png", "b.JPG", "c.jpeg", "d.webp"]) {
      const file = join(dir, name);
      await writeFile(file, "ignored");
      await assertImageFile(file);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertImageFiles validates each entry", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-validate-"));
  try {
    const ok = join(dir, "a.png");
    await writeFile(ok, "ignored");
    await assertImageFiles([ok]);
    await assert.rejects(
      assertImageFiles([ok, join(dir, "b.png")]),
      /file not found/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
