import assert from "node:assert/strict";
import { test } from "node:test";
import { SentenceReader } from "../lib/sentences";

test("the first sentence is ready before the reply is complete", () => {
  const reader = new SentenceReader();
  assert.deepEqual(reader.add("Yeh do options hain. Pehla"), ["Yeh do options hain. "]);
  assert.deepEqual(reader.add(" Masala Dosa hai"), []);
  assert.deepEqual(reader.end(), ["Pehla Masala Dosa hai"]);
  assert.deepEqual(reader.end(), []);
});

test("later pieces are longer, and no words are lost or repeated", () => {
  const reply =
    "Haan! Yeh options hain:\n\n1. Fruit Custard — ₹100\n2. Rasmalai — ₹124.50\n3. Gulab Jamun\n\n" +
    "Total ₹368 hai, delivery 40 minutes mein. Kya main order kar doon? Bataiye.";
  const reader = new SentenceReader();
  const pieces = [...reply].flatMap((letter) => reader.add(letter));
  pieces.push(...reader.end());
  assert.equal(pieces.join(""), reply);
  assert.equal(pieces[0], "Haan! Yeh options hain:\n");
  assert.ok(pieces.length <= 4, String(pieces.length));
  assert.ok(pieces.every((piece) => !/\d\.\s*$/.test(piece)));
});

test("a very long reply is cut at the end of a sentence", () => {
  const reader = new SentenceReader();
  const said = [...reader.add("This is one more sentence. ".repeat(60)), ...reader.end()].join("");
  assert.ok(said.length >= 600 && said.length < 720, String(said.length));
  assert.ok(said.endsWith("sentence. "));
});
