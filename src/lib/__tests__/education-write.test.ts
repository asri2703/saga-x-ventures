import { expect, test } from "vitest";
import { GUIDE_PROMPT, guideMessage, parseGuideReply } from "@/lib/education/write";
import { TOPICS } from "@/lib/education/topics";

/**
 * The guide writer.
 *
 * Asri supplies the title and his rough points; the model turns them into
 * prose. What is tested here is the boundary: that the model is told to use
 * his notes and nothing else, and that a reply which drifts — invents
 * sections, makes a performance claim, comes back half-written — is rejected
 * rather than saved under his name.
 */

const reply = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    title: "What is a lot size?",
    dek: "The unit every order is measured in, and why it decides your risk.",
    sections: [
      { heading: "The unit", text: "A standard lot is 100,000 units of the base currency." },
      { heading: "Why it matters", text: "Lot size decides what one pip is worth to you." },
    ],
    image_prompt: "A calm desk scene with brass weights on a balance",
    image_alt: "Brass weights on a balance",
    ...over,
  });

test("a whole guide comes back with its parts", () => {
  const parsed = parseGuideReply(reply());
  expect(parsed).not.toBeNull();
  expect(parsed!.title).toBe("What is a lot size?");
  expect(parsed!.body.sections).toHaveLength(2);
  expect(parsed!.imagePrompt).toBeTruthy();
});

test("prose around the JSON does not break it", () => {
  expect(parseGuideReply(`Here you go:\n${reply()}\nHope that helps.`)).not.toBeNull();
});

test("a half-written reply is rejected rather than saved", () => {
  expect(parseGuideReply("not json at all")).toBeNull();
  expect(parseGuideReply(reply({ title: "" }))).toBeNull();
  expect(parseGuideReply(reply({ dek: "" }))).toBeNull();
  expect(parseGuideReply(reply({ sections: [] }))).toBeNull();
  // A section with a heading and no text under it is an empty promise.
  expect(parseGuideReply(reply({ sections: [{ heading: "Only a heading", text: "" }] }))).toBeNull();
});

test("a draft that makes a performance claim is refused, not quietly published", () => {
  // The file guard cannot see this text: it never becomes a file. This is
  // the only thing standing between a model and a win-rate claim under
  // Asri's name.
  const claim = parseGuideReply(
    reply({
      sections: [
        { heading: "The unit", text: "A standard lot is 100,000 units." },
        { heading: "What to expect", text: "Traders using this approach see a 90% win rate." },
      ],
    }),
  );
  expect(claim).toBeNull();
});

test("a claim in the summary is caught too, not only in the sections", () => {
  expect(parseGuideReply(reply({ dek: "How to get guaranteed returns from gold." }))).toBeNull();
});

test("the message carries his notes and names the topic", () => {
  const message = guideMessage({
    title: "What is a lot size?",
    topic: TOPICS[0],
    notes: "1 lot = 100k units. Mini = 10k. Pip value changes with lot size.",
  });
  expect(message).toContain("100k units");
  expect(message).toContain(TOPICS[0].name);
  expect(message).toContain("What is a lot size?");
});

test("the prompt forbids inventing what the notes do not say", () => {
  // The whole reason option 2 was chosen over "title only": the knowledge
  // stays Asri's. A prompt that let the model fill gaps would quietly turn
  // it back into option 1.
  expect(GUIDE_PROMPT).toMatch(/do not invent|only.*notes|not in the notes/i);
});

test("the prompt rules out the claims the guard would catch anyway", () => {
  // Belt and braces: the parser refuses such a draft, but a refused draft
  // is a wasted call and a confused message for Asri. Better not written.
  expect(GUIDE_PROMPT).toMatch(/no (performance )?(claims|promises)|never promise/i);
});
