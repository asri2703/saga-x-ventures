import { describe, expect, it } from "vitest";
import { CAPITAL_FLOOR, recommend, type Answers } from "@/lib/start-quiz";
import { fukyaaPlans, pamm } from "@/lib/commercial";

/**
 * Who the three questions send where.
 *
 * The quiz exists because the four products answer four different questions
 * and a visitor who has not met them cannot be expected to know which one is
 * theirs. What it must never do is take somebody's answer, ignore it, and
 * drop them on a page they did not pick — so every recommendation carries
 * the reason, and the tests below are mostly about the cases where the
 * answer given and the answer possible are not the same.
 */

const ask = (over: Partial<Answers> = {}): Answers => ({
  interest: "unsure",
  capital: "500to999",
  experience: "some",
  ...over,
});

describe("what it picks", () => {
  it("sends somebody who wants to learn to coaching, whatever else they said", () => {
    for (const capital of ["under100", "1000plus"] as const) {
      for (const experience of ["none", "charts"] as const) {
        expect(recommend(ask({ interest: "learn", capital, experience })).key).toBe("coaching");
      }
    }
  });

  it("gives people the product they asked for when their capital reaches it", () => {
    expect(recommend(ask({ interest: "robot", capital: "500to999" })).key).toBe("fukyaa");
    expect(recommend(ask({ interest: "pamm", capital: "100to499" })).key).toBe("pamm");
    expect(recommend(ask({ interest: "signals", capital: "under100" })).key).toBe("mastery-signal");
  });

  it("offers PAMM to somebody who wants the robot but cannot fund it", () => {
    const pick = recommend(ask({ interest: "robot", capital: "100to499" }));
    expect(pick.key).toBe("pamm");
    // The reason has to name both figures, or the swap looks arbitrary.
    expect(pick.reason).toContain(String(fukyaaPlans.find((p) => p.key === "rented-vps")!.depositUsd));
    expect(pick.reason).toContain(String(pamm.minimumUsd));
  });

  it("does not offer a pooled or automated product below its own minimum", () => {
    for (const interest of ["robot", "pamm"] as const) {
      expect(recommend(ask({ interest, capital: "under100" })).key).toBe("coaching");
    }
  });

  it("reads an undecided visitor from their experience", () => {
    expect(recommend(ask({ interest: "unsure", experience: "charts" })).key).toBe("mastery-signal");
    expect(recommend(ask({ interest: "unsure", experience: "none" })).key).toBe("pamm");
  });

  it("sends an undecided beginner with nothing to spare to coaching", () => {
    expect(recommend(ask({ interest: "unsure", experience: "none", capital: "under100" })).key).toBe(
      "coaching",
    );
  });
});

describe("the reason it gives", () => {
  it("always says something, even when the answer is the one they chose", () => {
    const pick = recommend(ask({ interest: "pamm", capital: "100to499" }));
    expect(pick.reason.length).toBeGreaterThan(20);
  });

  it("never promises a result", () => {
    // Whole words: "learning" carries "earn" inside it, and a guard that
    // fails on the word learn is a guard nobody keeps.
    const claims = /\b(profits?|returns?|guaranteed?|wins?|earns?|earnings)\b|grow your/i;
    for (const interest of ["signals", "robot", "pamm", "learn", "unsure"] as const) {
      for (const capital of ["under100", "100to499", "500to999", "1000plus"] as const) {
        for (const experience of ["none", "some", "charts"] as const) {
          const pick = recommend({ interest, capital, experience });
          expect(pick.reason, `${interest}/${capital}/${experience}`).not.toMatch(claims);
          expect(pick.key, `${interest}/${capital}/${experience}`).toBeTruthy();
        }
      }
    }
  });
});

describe("the capital bands", () => {
  it("are read from the products, not typed into the quiz", () => {
    // A band whose floor drifts from the product's own minimum is how a quiz
    // comes to offer something the next page refuses.
    expect(CAPITAL_FLOOR["100to499"]).toBe(pamm.minimumUsd);
    expect(CAPITAL_FLOOR["500to999"]).toBe(fukyaaPlans.find((p) => p.key === "rented-vps")!.depositUsd);
  });
});
