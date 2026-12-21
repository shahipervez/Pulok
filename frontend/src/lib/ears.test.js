import { describe, expect, it } from "vitest";
import { understand } from "./ears";

const OPT = ["It lowers the bias of the model", "Overfitting to the training data", "A faster learning rate", "Random noise in labels"];
const pick = (k) => ({ do: "pick", k });
describe("understanding a spoken answer", () => {
  it.each([["B", 1], ["bee", 1], ["see", 2], ["Option A", 0], ["the answer is D", 3], ["um option two", 1], ["the first one", 0], ["A. no, option C", 2], ["d", 3], ["three", 2], ["I think B", 1]])("%s", (s, k) => {
    expect(understand(s, OPT)).toEqual(pick(k));
  });
  it("matches the option's own words", () => {
    expect(understand("overfitting to the training data", OPT)).toEqual(pick(1));
    expect(understand("I think it is random noise", OPT)).toEqual(pick(3));
  });
  it.each([["can you repeat that please", "repeat"], ["repeat the options", "options"], ["skip", "skip"], ["I don't know", "skip"], ["next question", "skip"], ["go back", "back"], ["submit", "submit"], ["wait, let me think", "wait"], ["give a hint please", "hint"]])("%s", (s, d) => {
    expect(understand(s, OPT)).toEqual({ do: d });
  });
  it("asks again instead of guessing", () => {
    expect(understand("", OPT)).toBeNull();
    expect(understand("my name is karim and I like cricket very much", OPT)).toBeNull();
  });
});
