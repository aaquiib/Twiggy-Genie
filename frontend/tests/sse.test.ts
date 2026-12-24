import assert from "node:assert/strict";
import { test } from "node:test";
import { readEvents, type ServerEvent } from "../lib/sse";

const STREAM =
  'event: text\r\ndata: {"delta":"₹240 ठीक है"}\r\n\r\n: ping\r\n\r\n' +
  "data: one\ndata: two\n\nevent: done\ndata: {}\n\nevent: cut\ndata: unfinished";

const EXPECTED: ServerEvent[] = [
  { event: "text", data: '{"delta":"₹240 ठीक है"}' },
  { event: "message", data: "one\ntwo" },
  { event: "done", data: "{}" },
];

function chunked(text: string, size: number): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream({
    start(controller) {
      for (let at = 0; at < bytes.length; at += size) {
        controller.enqueue(bytes.slice(at, at + size));
      }
      controller.close();
    },
  });
}

test("gives the same events however the bytes are split", async () => {
  // Size 1 splits every event, every \r\n and every multi-byte character.
  for (const size of [1, 2, 3, 5, 7, 64, 10_000]) {
    const events: ServerEvent[] = [];
    for await (const event of readEvents(chunked(STREAM, size))) events.push(event);
    assert.deepEqual(events, EXPECTED, `chunks of ${size} bytes`);
  }
});

test("closes the connection when the caller stops early", async () => {
  let cancelled = false;
  const endless = new ReadableStream<Uint8Array>({
    pull: (controller) => controller.enqueue(new TextEncoder().encode("data: x\n\n")),
    cancel: () => void (cancelled = true),
  });
  for await (const event of readEvents(endless)) {
    assert.equal(event.data, "x");
    break;
  }
  assert.equal(cancelled, true);
});
