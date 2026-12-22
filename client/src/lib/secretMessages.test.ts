import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SECRET_AFFECTIONATE_TEXT,
  SECRET_INSIDE_JOKE_TEXT,
  SECRET_MESSAGES,
  getSecretMessageById,
} from "./secretMessages";

describe("secretMessages", () => {
  it("defines the mocking inside-joke message and the affectionate message without Christmas text", () => {
    assert.equal(SECRET_INSIDE_JOKE_TEXT, "Érre, ó, éle, á... falta!");
    assert.equal(SECRET_AFFECTIONATE_TEXT, "Amo todos vocês!");
    assert.equal(SECRET_MESSAGES.length, 2);

    const joke = getSecretMessageById("falta");
    assert.equal(joke.text, "Érre, ó, éle, á... falta!");
    assert.equal(joke.mode, "mocking");
    assert.equal(joke.tone, "mocking");

    const love = getSecretMessageById("love");
    assert.equal(love.text, "Amo todos vocês!");
    assert.equal(love.mode, "affectionate");
  });
});
