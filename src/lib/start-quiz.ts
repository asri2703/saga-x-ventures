import {
  formatMyr,
  formatUsd,
  fukyaa,
  fukyaaPlans,
  pamm,
} from "@/lib/commercial";
import type { ProductKey } from "@/lib/products";

/**
 * Three questions, and the product they point at.
 *
 * Four products answer four different questions, and somebody who has not
 * met them cannot be expected to know which is theirs — "Start here" used to
 * send everybody to the coaching page, which is one answer out of four.
 *
 * The rule the whole thing turns on: an answer is never silently overridden.
 * Where what somebody asked for and what their capital reaches are not the
 * same, the swap is named and the figures behind it are given, because a
 * visitor who picks one product and lands on another has been argued with
 * rather than helped.
 *
 * Every figure here comes from commercial.ts. A quiz that types its own
 * minimums is a quiz that offers what the next page refuses.
 */

export type Interest = "signals" | "robot" | "pamm" | "learn" | "unsure";
export type Capital = "under100" | "100to499" | "500to999" | "1000plus";
export type Experience = "none" | "some" | "charts";

export type Answers = {
  interest: Interest;
  capital: Capital;
  experience: Experience;
};

export type Pick = {
  key: ProductKey;
  /** Why this one, in a sentence a reader can disagree with. */
  reason: string;
};

const RENTED = fukyaaPlans.find((plan) => plan.key === "rented-vps")!;

/** The least money each band carries, from the products' own minimums. */
export const CAPITAL_FLOOR: Record<Capital, number> = {
  under100: 0,
  "100to499": pamm.minimumUsd,
  "500to999": RENTED.depositUsd,
  "1000plus": RENTED.depositUsd * 2,
};

const reaches = (capital: Capital, minimum: number) =>
  CAPITAL_FLOOR[capital] >= minimum;

export const QUESTIONS = [
  {
    id: "interest" as const,
    title: "So, what brings you here?",
    options: [
      {
        value: "signals" as const,
        label: "I can trade. I just need the setups",
        note: null,
      },
      {
        value: "robot" as const,
        label: "I want something to trade for me",
        note: "On your own account, while you are at work.",
      },
      {
        value: "pamm" as const,
        label: "I’d rather you trade my money",
        note: "Your money sits in the account I trade.",
      },
      {
        value: "learn" as const,
        label: "I want to learn this properly",
        note: "One to one, start from the beginning.",
      },
      {
        value: "unsure" as const,
        label: "Honestly, not sure yet",
        note: "Answer the next two and I will tell you.",
      },
    ],
  },
  {
    id: "capital" as const,
    title: "How much are you starting with?",
    options: [
      {
        value: "under100" as const,
        label: `Less than ${formatUsd(pamm.minimumUsd)}`,
        note: "Or nothing yet, just looking.",
      },
      {
        value: "100to499" as const,
        label: `${formatUsd(pamm.minimumUsd)} to ${formatUsd(RENTED.depositUsd - 1)}`,
        note: null,
      },
      {
        value: "500to999" as const,
        label: `${formatUsd(RENTED.depositUsd)} to ${formatUsd(RENTED.depositUsd * 2 - 1)}`,
        note: null,
      },
      {
        value: "1000plus" as const,
        label: `${formatUsd(RENTED.depositUsd * 2)} or more`,
        note: null,
      },
    ],
  },
  {
    id: "experience" as const,
    title: "Traded before?",
    options: [
      { value: "none" as const, label: "Never touched it", note: null },
      {
        value: "some" as const,
        label: "A bit, and I lost some of it",
        note: null,
      },
      {
        value: "charts" as const,
        label: "Yes, I can read a chart",
        note: null,
      },
    ],
  },
] satisfies readonly {
  id: keyof Answers;
  title: string;
  options: readonly { value: string; label: string; note: string | null }[];
}[];

/* The sentences the result screen says. Kept here beside the rules that
   choose them, so a rule cannot change without its explanation. */
const SHORT_OF_ROBOT = () =>
  `To run it on your own account you need ${formatUsd(RENTED.depositUsd)}, plus ${formatMyr(fukyaa.vpsMonthlyMyr)} a month for the server. With what you have, PAMM gets you the same strategy from ${formatUsd(pamm.minimumUsd)}.`;

const BELOW_EVERYTHING = () =>
  `Everything here starts at ${formatUsd(pamm.minimumUsd)}, so let’s start with the part that costs nothing. Learn it first, fund it when you’re ready.`;

/**
 * The product for a set of answers, and why.
 *
 * Order matters: wanting to learn settles it outright, then the floor of
 * what each product can accept, then what was actually asked for.
 */
export function recommend(answers: Answers): Pick {
  const { interest, capital, experience } = answers;

  if (interest === "learn") {
    return {
      key: "coaching",
      reason:
        "You want to learn it properly, so that’s where we start. What you have and what you’ve tried don’t change that.",
    };
  }

  // Signals are a subscription, not a deposit: they are reachable on any
  // budget, which is why this sits above the capital floor below.
  if (interest === "signals") {
    return {
      key: "mastery-signal",
      reason:
        "You can already read a chart, so you don’t need me trading for you. You need the setups — that’s what Mastery Signal sends.",
    };
  }

  if (!reaches(capital, pamm.minimumUsd)) {
    return { key: "coaching", reason: BELOW_EVERYTHING() };
  }

  if (interest === "robot") {
    return reaches(capital, RENTED.depositUsd)
      ? {
          key: "fukyaa",
          reason: `You have enough to run it yourself: your own account, the robot on it, ${formatMyr(fukyaa.vpsMonthlyMyr)} a month for the server it sits on.`,
        }
      : { key: "pamm", reason: SHORT_OF_ROBOT() };
  }

  if (interest === "pamm") {
    return {
      key: "pamm",
      reason: `Your money goes into the account I trade, from ${formatUsd(pamm.minimumUsd)}. Whatever the month does, you take the share you put in.`,
    };
  }

  // Undecided: experience is the only thing left to read them by.
  if (experience === "charts") {
    return {
      key: "mastery-signal",
      reason:
        "You can read a chart, so the setups are worth more to you than handing your account to someone else.",
    };
  }

  return {
    key: "pamm",
    reason: `You haven’t done much of this yet, so start small: ${formatUsd(pamm.minimumUsd)}, nothing to install, and no trade for you to place.`,
  };
}
