import assert from "node:assert/strict";
import { test } from "node:test";
import { pcmReader } from "../lib/pcm";

test("a sample split between two chunks is put back together", () => {
  const read = pcmReader();
  assert.deepEqual([...read(new Uint8Array([0x00, 0x40, 0x00]))], [0.5]);
  assert.deepEqual([...read(new Uint8Array([0xc0]))], [-0.5]);
  assert.deepEqual([...read(new Uint8Array([]))], []);
});
