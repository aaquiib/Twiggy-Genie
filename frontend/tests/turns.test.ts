import assert from "node:assert/strict";
import { test } from "node:test";
import { TurnFinder, type GenieSound, type TurnEvent } from "../lib/turns";

const piece = (loudness: number) => new Int16Array(480).fill(loudness);

function hear(finder: TurnFinder, count: number, loudness: number, genie: GenieSound = "silent") {
  const events: TurnEvent[] = [];
  for (let i = 0; i < count; i++) {
    const event = finder.hear(piece(loudness), genie);
    if (event) events.push(event);
  }
  return events;
}

test("a sentence with a short pause is one turn, with nothing cut off its start", () => {
  const finder = new TurnFinder();
  hear(finder, 30, 40);
  assert.deepEqual(hear(finder, 10, 3000), [{ type: "talking" }]);
  assert.deepEqual(hear(finder, 15, 40), []);
  assert.deepEqual(hear(finder, 10, 3000), []);
  const [done] = hear(finder, 40, 40);
  assert.equal(done.type, "done");
  assert.equal(done.type === "done" && done.sound.length / 480, 10 + 10 + 15 + 10 + 6);
});

test("a click or a steady fan is not a turn", () => {
  const finder = new TurnFinder();
  hear(finder, 30, 40);
  assert.deepEqual([...hear(finder, 2, 9000), ...hear(finder, 40, 40)], []);
  const fan = new TurnFinder();
  hear(fan, 30, 150);
  assert.deepEqual(hear(fan, 100, 400), []);
});

test("a person who keeps talking after Genie goes silent interrupts", () => {
  const finder = new TurnFinder();
  hear(finder, 20, 40, "talking");
  assert.deepEqual(hear(finder, 8, 3000, "talking"), [{ type: "maybe" }]);
  assert.deepEqual(hear(finder, 6, 3000, "fading"), []);
  assert.deepEqual(hear(finder, 4, 3000), [{ type: "talking" }]);
  const [done] = hear(finder, 40, 40);
  assert.equal(done.type, "done");
});

test("Genie's own echo never counts as a person, and soon stops interrupting", () => {
  const finder = new TurnFinder();
  for (let alarm = 0; alarm < 2; alarm++) {
    assert.deepEqual(hear(finder, 8, 1500, "talking"), [{ type: "maybe" }]);
    assert.deepEqual([...hear(finder, 6, 800, "fading"), ...hear(finder, 14, 30)], []);
    assert.equal(finder.undecided, false);
    finder.itWasGenie();
  }
  assert.deepEqual(hear(finder, 200, 1500, "talking"), []);
  assert.deepEqual(hear(finder, 8, 6000, "talking"), [{ type: "maybe" }]);
});

test("an answer right after Genie's question does not start with Genie's own words", () => {
  for (const echo of [1500, 300]) {
    const finder = new TurnFinder();
    hear(finder, 20, 40, "talking");
    hear(finder, 6, echo, "talking"); // too short to be taken for a person
    hear(finder, 6, 40, "fading");
    hear(finder, 2, 40);
    assert.deepEqual(hear(finder, 10, 3000), [{ type: "talking" }]);
    const [done] = hear(finder, 40, 40);
    assert.ok(done.type === "done" && !done.sound.includes(echo), `echo of ${echo}`);
    assert.ok(done.type === "done" && done.sound.filter((s) => s === 3000).length === 4800);
  }
});
