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
    title: "What are you after?",
    options: [
      {
        value: "signals" as const,
        label: "Calls I place myself",
        note: "You can read a chart and want the setups.",
      },
      {
        value: "robot" as const,
        label: "A robot on my own account",
        note: "It trades while you are at work.",
      },
      {
        value: "pamm" as const,
        label: "My money traded with yours",
        note: "One account, managed together.",
      },
      {
        value: "learn" as const,
        label: "To learn properly",
        note: "One to one, from the beginning.",
      },
      {
        value: "unsure" as const,
        label: "Not sure yet",
        note: "Answer the next two and I will say.",
      },
    ],
  },
  {
    id: "capital" as const,
    title: "What can you start with?",
    options: [
      {
        value: "under100" as const,
        label: `Under ${formatUsd(pamm.minimumUsd)}`,
        note: "Or nothing yet.",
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
    title: "Have you traded before?",
    options: [
      { value: "none" as const, label: "Never", note: null },
      {
        value: "some" as const,
        label: "A little",
        note: "Enough to have lost some of it.",
      },
      {
        value: "charts" as const,
        label: "I can read a chart",
        note: "You just want the calls.",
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
  `AI Auto Trade asks for ${formatUsd(RENTED.depositUsd)} and ${formatMyr(fukyaa.vpsMonthlyMyr)} a month for the server. PAMM trades the same strategy and starts at ${formatUsd(pamm.minimumUsd)}.`;

const BELOW_EVERYTHING = () =>
  `Every account here starts at ${formatUsd(pamm.minimumUsd)}. Learning costs nothing to begin, and it is the part that keeps its value whatever you fund later.`;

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
        "You said you want to learn, and nothing about capital or experience changes that answer.",
    };
  }

  // Signals are a subscription, not a deposit: they are reachable on any
  // budget, which is why this sits above the capital floor below.
  if (interest === "signals") {
    return {
      key: "mastery-signal",
      reason:
        "You read the chart yourself and want the calls. Mastery Signal is the subscription for that; funding a broker account through it is the other way in.",
    };
  }

  if (!reaches(capital, pamm.minimumUsd)) {
    return { key: "coaching", reason: BELOW_EVERYTHING() };
  }

  if (interest === "robot") {
    return reaches(capital, RENTED.depositUsd)
      ? {
          key: "fukyaa",
          reason: `Your own account, the robot on it, and ${formatMyr(fukyaa.vpsMonthlyMyr)} a month for the server it runs on.`,
        }
      : { key: "pamm", reason: SHORT_OF_ROBOT() };
  }

  if (interest === "pamm") {
    return {
      key: "pamm",
      reason: `Your deposit joins the master account from ${formatUsd(pamm.minimumUsd)}, and your share of the month is the share you put in.`,
    };
  }

  // Undecided: experience is the only thing left to read them by.
  if (experience === "charts") {
    return {
      key: "mastery-signal",
      reason:
        "You can read a chart, so the calls are worth more to you than an account somebody else manages.",
    };
  }

  return {
    key: "pamm",
    reason: `You have not traded much, so the smallest door is the sensible one: ${formatUsd(pamm.minimumUsd)}, nothing to install, and nothing to place yourself.`,
  };
}
