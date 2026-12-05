import type { Metadata } from "next";
import { pageMetadata } from "@/lib/metadata";
import type { ReactNode } from "react";
import {
  formatMyr,
  formatPct,
  formatUsd,
  fukyaa,
  fukyaaPlans,
  pamm,
  pammInvestorSharePct,
} from "@/lib/commercial";
import {
  lastReportAt,
  recordDays,
  recordFunding,
  recordLots,
  summarise,
  todayInMalaysia,
  usd,
} from "@/lib/record";
import { divisorFor, recordAccounts } from "@/lib/record-accounts";
import {
  lotsPerDayPer1000,
  outcomes,
  performance,
} from "@/lib/record-outcomes";
import { ProfitCalculator } from "@/components/profit-calculator";
import { FollowReplay } from "@/components/follow-replay";
import { RecordLive } from "@/components/record-live";
import { RecordPanel } from "@/components/record-panel";
import { RecordPicker } from "@/components/record-picker";
import { Container, Section } from "@/components/ui";
import { PammFlow } from "@/components/pamm-flow";
import { ReasonShowcase } from "@/components/reason-showcase";
import { SectionHeading } from "@/components/section-heading";
import { RecordChart } from "@/components/record-chart";
import { StepTrack } from "@/components/step-track";
import { ActionSweep, ActionOut, Eyebrow, Scallop } from "@/components/shell";

/* The record is read from the feed at render. An hour is the EA's own
   interval, and the ingest route revalidates this page on every post, so
   this is only the backstop for a post that never came. */
export const revalidate = 3600;

export const metadata: Metadata = {
  ...pageMetadata({
    title: "PAMM",
    description:
      "Your capital joins one account that trades gold. It trades once for everybody and each person's share of the result is their own. No monthly fee, no server — a share of the month's profit, or nothing at all.",
    path: "/pamm",
  }),
};

/**
 * PAMM.
 *
 * It replaces copytrade, which this page was until December 2026. Copying
 * never suited the strategy on the Fuky AA account: it trades too fast for
 * fifty accounts to mirror the same order cleanly, and what each follower
 * got depended on their own broker's fill. One account that trades once,
 * with everybody's capital inside it, gives every investor the same fill by
 * construction.
 *
 * Two things shape the page.
 *
 * The first is that the money moves. In copytrade it never left the
 * client's own account, and the page could say so in one line. Here the
 * deposit is transferred into the master, and a page that is shy about that
 * is a page that misleads: the transfer is stated in the hero, in the steps
 * and in the questions, each time in the same words.
 *
 * The second is that the master account does not exist yet — it is opened
 * on 7 December 2026 at Harmovest. Until it trades, the figures on this
 * page come from the Fuky AA accounts, which the record panels name
 * themselves, and the join step has no link because there is no pool to
 * join. Both are marked in the code where they will be changed.
 */

/* The Fukyaa package a reader is comparing against: the one where they run
   the robot on their own account and rent the server for it. Read from the
   plans rather than typed, because the deposit and the rent are the two
   figures the checkout charges on, and a second copy of either is how a
   page comes to quote a price nobody is charging. */
const RENTED = fukyaaPlans.find((plan) => plan.key === "rented-vps")!;

/* --------------------------------------------------------------- *
 * The four steps, in the order the broker requires them.
 * --------------------------------------------------------------- */

type Step = {
  n: number;
  title: string;
  body: ReactNode;
  /* The two or three things a reader wants settled before doing this one.
     Every line here is a fact stated somewhere else on the page — the
     questions below, mostly. None of them is new. */
  points: string[];
  /* `tone` because two of the four steps link out and only one of them is
     the finish. Both in accent red made the page shout twice and point at
     neither; the loud one is the join. */
  action?: { label: string; href: string; tone?: "ink" | "accent" };
};

function steps(): Step[] {
  return [
    {
      n: 1,
      title: "Open a trading account",
      body: "A standard account, in your own name.",
      points: [
        "Keep your MT5 ID and password",
        "They are what logs you into MetaTrader 5",
        "This is the account you deposit into",
      ],
      action: {
        label: "Open the account",
        href: "/go/broker-standard",
        tone: "ink",
      },
    },
    {
      n: 2,
      title: "Verify your account",
      body: "The broker checks a valid document before the account can take money.",
      points: [
        "Identity card",
        "Passport",
        "Another document issued by your country",
      ],
    },
    {
      n: 3,
      title: "Fund your account",
      body: `At least ${formatUsd(pamm.minimumUsd)}. A standard account counts in dollars, so what you deposit is the number you see.`,
      points: [
        "Into the account you just opened, not another one",
        "Help2Pay or any of the broker's payment channels",
        "Keep the slip as proof of payment",
      ],
    },
    {
      n: 4,
      title: "Join the PAMM",
      body: "Your balance transfers into the master account, where it trades with everyone else's.",
      points: [
        /* The MT5 login is for the broker's own portal, never for me. Said
           plainly, because "use your MT5 credentials" can be read as
           sending them to a person, which is not what happens and not
           something anybody should do. */
        "Sign in to the broker with your MT5 ID and password",
        "The money moves inside the broker: it never passes through me",
        `You keep ${formatPct(pammInvestorSharePct())} of your share of the month's profit`,
      ],
      /* No link until the master account exists — see `pamm-join` in
         products.ts. A button that sends money to the wrong pool is worse
         than a step that admits it is not ready. */
    },
  ];
}

/* --------------------------------------------------------------- *
 * The questions people actually ask.
 * --------------------------------------------------------------- */

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "Where does my money actually sit?",
    a: "In the master account at the broker, together with everyone else's. You move it there yourself from your own account, inside the broker's own system, and it never passes through me or through this site.",
  },
  {
    q: "Can you take my money?",
    a: "No. What I have on the master account is permission to trade it. Taking money out of it is not something that permission allows, and a withdrawal returns to the account you joined from — your own, in your own name.",
  },
  {
    q: "Why PAMM instead of copying your trades?",
    a: "Because copying was giving everyone a different result. The strategy trades fast, and each follower's account filled at its own price a moment later. One account that trades once gives every investor the same fill, in proportion to what they put in.",
  },
  {
    q: "How is my share worked out?",
    a: "By proportion. Your share of the pool is your deposit against everyone's, and your share of the month's result is the same fraction — gains and losses alike.",
  },
  {
    q: "What does it cost?",
    a: `${formatPct(pamm.masterSharePct)} of the month's profit, settled monthly. Nothing else: no monthly fee and no server to rent. A month with no profit costs nothing.`,
  },
  {
    q: "Is it risky?",
    a: "Yes. Gold is leveraged and it moves, and a pooled account is leveraged in exactly the same way as a single one. Money in it can be lost.",
  },
  {
    q: "What happens in a losing month?",
    a: "Your share of the pool falls with everyone else's, and you pay nothing, because there is no profit to take a share of.",
  },
  {
    q: "Can I stop?",
    a: "Yes. You leave the PAMM at the broker and your share returns to your own account. When it lands is the broker's rule, not mine — ask me and I will show you theirs.",
  },
];

export default async function PammPage() {
  // Every configured account, in the order record-accounts.ts lists
  // them, read in parallel.
  const records = await Promise.all(
    recordAccounts().map(async (account) => {
      const [days, funding, lastAt, lots] = await Promise.all([
        recordDays(account.login),
        recordFunding(account.login),
        lastReportAt(account.login),
        recordLots(account.login),
      ]);
      return { account, days, funding, lastAt, lots };
    }),
  );
  const today = todayInMalaysia();

  /* The calculator runs on the longest record we have, not on the master.
     A stretch is thirty trading days and the master has nine, so the master
     cannot supply a single one; the account that can is the one that has
     been running longest. They are the same EA on the same settings, which
     is what makes that substitution honest — and the longest record is also
     the only one that contains a losing stretch, which is the half of the
     answer a buyer most needs. */
  const longest = records.reduce<(typeof records)[number] | null>(
    (best, record) =>
      best === null || record.days.length > best.days.length ? record : best,
    null,
  );
  const spread = longest ? outcomes(longest.days) : null;
  const longestPerf = longest ? performance(longest.days) : null;
  const longestLots = longest
    ? lotsPerDayPer1000(
        longest.days,
        longest.lots,
        divisorFor(longest.account.unit),
      )
    : null;

  return (
    <>
      {/* ---------------------------------------------------------------
          1. The question, then what this is.
      --------------------------------------------------------------- */}
      <Section
        pad="pt-14 pb-12 sm:pt-20 sm:pb-16"
        className="relative overflow-hidden"
      >
        {/* The same graph paper the homepage hero is drawn on. Decorative,
            so it is hidden from assistive technology, and it sits in its own
            layer rather than on the section — the section's background
            colour is what keeps the paper tone consistent between bands.
            `relative` on the section and on the Container, `overflow-hidden`
            so the sheet stops at the band's edge. */}
        <div aria-hidden className="hero-grid absolute inset-0" />
        <Container className="relative">
          <div className="grid gap-12 lg:grid-cols-[1fr_minmax(0,32rem)] lg:items-center lg:gap-16">
            <div data-reveal>
              <Eyebrow tone="quiet">PAMM</Eyebrow>
              <h1 className="display mt-3 text-5xl leading-[1.1] text-pine">
                Want to test AI Auto Trade first?
              </h1>

              <div className="mt-7 space-y-5 text-lg leading-relaxed text-pine-soft">
                <p>
                  Start with {formatUsd(pamm.minimumUsd)} through the PAMM
                  before deciding whether to run it on your own account.
                </p>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                {/* One action. The second link sent the reader to the
                    questions before they had one, and a hero that offers two
                    doors points at neither. The questions are still a section
                    away, down the page, where a reader arrives with one. */}
                <ActionSweep href="#steps">Try the PAMM</ActionSweep>
              </div>
            </div>

            <PammFlow />
          </div>
        </Container>
      </Section>

      {/* ---------------------------------------------------------------
          2. What it is, and what it costs.

          The owner's copy, with two corrections he would want made.

          He wrote that the follower "will receive the same amount" as the
          master. That is not what copying does: the lot is scaled to the
          follower's balance, so what tracks is the proportion, not the
          figure. His next sentence says exactly that, so the two together
          contradicted each other — the wrong one went.

          He also wrote "completely free" beside the share. A reader who
          believes the first sentence and then meets the second has been
          told something untrue about their money. What is free is the fixed
          side: no monthly fee, no server, nothing before there is a gain.

          One paragraph a column, not two. Two short paragraphs with a gap
          between them took the height of four lines to say two, which is
          what made the band look mostly empty.
      --------------------------------------------------------------- */}
      <Scallop />
      {/* The band sat 40px under its scallop and 80px above its own edge,
          which is what left the dark gap below the text. The two columns are
          short, so the foot had nothing to hold. Even top and bottom now. */}
      <Section tone="pine" pad="pt-12 pb-12 sm:pt-14 sm:pb-14">
        <Container>
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
            <div data-reveal>
              <Eyebrow tone="onDark">What is PAMM</Eyebrow>
              <h2 className="display mt-3 text-4xl text-paper">
                One account, shared results
              </h2>
              <p className="mt-5 leading-relaxed text-paper/80">
                With PAMM, you allocate funds to an account I trade. Your result
                is calculated according to your share of that account. Copytrade
                works differently: trades are copied into your own trading
                account.
              </p>
            </div>

            <div data-reveal>
              <Eyebrow tone="onDark">Why people join</Eyebrow>
              <h2 className="display mt-3 text-4xl text-paper">
                Try AI Auto Trade from {formatUsd(pamm.minimumUsd)}
              </h2>
              <p className="mt-5 leading-relaxed text-paper/80">
                PAMM lets you test AI Auto Trade with a smaller amount. To run
                AI Auto Trade Auto Trade on your own account, the minimum
                deposit is {formatUsd(RENTED.depositUsd)}, plus{" "}
                {formatMyr(fukyaa.vpsMonthlyMyr)} a month for the VPS.
              </p>
            </div>
          </div>
        </Container>
      </Section>

      {/* ---------------------------------------------------------------
          3. Why people choose it.

          A showcase, from the component the owner chose. It was four tiles
          in a grid, then ruled rows, then tabs, then an orbit. This one
          carries a picture per reason, which is the part none of the others
          had: the four headlines sit together as a menu, the one being asked
          about is explained, and the picture says which one that is.

          This replaced a section listing what a visitor meets on the
          broker's own screens. Two of those — the "Fuky AA" provider name
          and the "High Risk" label — are the most useful things on this
          page and did not deserve to vanish with it, so they moved into the
          questions below.
      --------------------------------------------------------------- */}
      <Section id="reasons">
        <Container>
          <SectionHeading
            eyebrow="Why people join"
            title="Why trade alone? Just follow my step."
          >
            <p>
              PAMM is not a shortcut, and it is not for everyone. It is for
              people who would rather their capital traded alongside mine, in
              one account, than try to mirror it in their own.
            </p>
          </SectionHeading>

          <ReasonShowcase
            reasons={[
              {
                title: "Don't have time to learn and trade?",
                body: "Most of my clients have the same problem. Work runs 6 to 8, and learning the basics takes three to six months. You don't need to. Just copy my trades.",
                image: "busy.webp",
              },
              {
                title: "Worried about your money?",
                body: "You open the account yourself, in your own name, and you move the money into the pool yourself, inside the broker. I can trade it. I cannot withdraw it, and nothing passes through me or through this site.",
                image: "account.webp",
              },
              {
                title: "Want to start now?",
                body: `The minimum is ${formatUsd(pamm.minimumUsd)}, a fifth of what copying used to ask for. More capital means a bigger share of the pool, up and down alike.`,
                image: "deposit.webp",
              },
              {
                title: "Want to see what it is doing?",
                body: "The broker's own portal shows your share of the pool and what it has done, day by day. Need a hand reading it? Ask me.",
                image: "monitor.webp",
              },
            ]}
          />
        </Container>
      </Section>

      {/* ---------------------------------------------------------------
          5. The record.

          One centred column on the dark band: the heading, the description,
          the chart. The owner's copy, and his own call on the claim it
          makes.

          The band is the second `pine` section on the page, and the card on
          it is lit rather than inverted — see the `[data-tone="pine"]
          .record` block in globals.css, which retargets the chart's colour
          tokens instead of restyling each of its parts.

          The readings are each account's own, posted hourly by a reporter
          EA on its terminal — see `src/lib/record.ts`, and
          `src/lib/record-accounts.ts` for which accounts. Each panel's note
          says where its figures come from and what a balance includes,
          inside the card (`record-panel.tsx`), because a screenshot of the
          card carries it and a caption under one does not.
      --------------------------------------------------------------- */}
      <Section tone="pine">
        <Container>
          <div className="mx-auto max-w-xl text-center" data-reveal>
            <Eyebrow tone="onDark">Our record</Eyebrow>
            <h2 className="display mt-3 text-4xl text-paper">
              Trading performance
            </h2>
            <p className="mt-5 leading-relaxed text-paper/80">
              Still hesitating? Watch our trading performance &mdash; it is
              already helping others grow.
            </p>
            {/* Until the Harmovest master trades, these panels show the Fuky
                AA accounts; each one names its own login and its own
                figures, which is what keeps the band honest while the new
                account is opened. Swap `record-accounts.ts` to the master
                and this copy needs no change. */}
          </div>

          {/* One account: its panel. Several: the picker, which opens the
              first account record-accounts.ts lists. None configured: the
              empty chart, which says why. */}
          <div className="mt-10" data-reveal>
            {records.length > 1 ? (
              <RecordPicker
                accounts={records.map(({ account, days, funding, lastAt }) => {
                  const summary = summarise(days);
                  const trading = summary?.trading ?? 0;
                  const perf = performance(days);
                  const pct = (r: number) =>
                    `${r < 0 ? "−" : "+"}${(Math.abs(r) * 100).toFixed(1)}%`;
                  return {
                    key: account.key,
                    label: account.label,
                    result: `${usd(trading, true, divisorFor(account.unit))} USD`,
                    tone: trading > 0 ? "up" : trading < 0 ? "down" : "flat",
                    /* The return gets its own sign, not the dollar figure's.
                       They can disagree: a gain on a large base and a loss
                       on a small one are the same account. */
                    returnPct: perf ? pct(perf.returnPct) : undefined,
                    returnTone: perf
                      ? perf.returnPct > 0
                        ? ("up" as const)
                        : perf.returnPct < 0
                          ? ("down" as const)
                          : ("flat" as const)
                      : undefined,
                    // Read from the record itself, so three masters from
                    // three different months tell themselves apart.
                    since: summary
                      ? `Since ${new Date(`${summary.since}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })}`
                      : undefined,
                    /* The freshness mark rides on the picker's line; the
                       panel below stops drawing its own. */
                    live: lastAt ? <RecordLive at={lastAt} /> : null,
                    panel: (
                      <RecordPanel
                        account={account}
                        days={days}
                        funding={funding}
                        lastAt={lastAt}
                        today={today}
                        showLastUpdate={false}
                      />
                    ),
                  };
                })}
              />
            ) : records.length === 1 ? (
              <RecordPanel
                account={records[0].account}
                days={records[0].days}
                funding={records[0].funding}
                lastAt={records[0].lastAt}
                today={today}
              />
            ) : (
              <RecordChart
                points={[]}
                name="Balance"
                unit="USD"
                empty="The line starts the day the account feed is connected. Nothing is drawn here until it is."
              />
            )}
          </div>
        </Container>
      </Section>

      {/* ---------------------------------------------------------------
          6. What it would take.

          Sits between the record and the steps on purpose: a reader who has
          just seen the figures asks "what would that mean for me", and the
          next thing they are shown is how to start. Putting it after the
          steps would answer the question once they had stopped asking it.

          The whole section is omitted when the record is too short to hold
          a single thirty-day stretch — see `record-outcomes.ts`. A
          calculator with nothing behind it is worse than no calculator.
      --------------------------------------------------------------- */}
      {spread && longest && longestPerf ? (
        <Section id="calculator" className="relative overflow-hidden">
          {/* The same graph paper the hero is drawn on. The section was a
              bare sheet of paper under a card, and a calculator reads as an
              instrument when it sits on something ruled. Pinned inside a
              `relative` parent with `overflow-hidden`, or it spreads over
              the page and bleeds into the band below — the guard in
              `copytrade-terms.test.ts` holds both. */}
          <div aria-hidden className="hero-grid absolute inset-0" />
          <Container className="relative">
            <div className="mx-auto max-w-xl text-center" data-reveal>
              <Eyebrow tone="quiet">Trading calculator</Eyebrow>
              <h2 className="display mt-3 text-4xl text-pine">
                Plan with what you want.
              </h2>
              <p className="mt-5 leading-relaxed text-pine-soft">
                Set a monthly target and see the deposit behind it, worked from
                our own record.
              </p>
            </div>

            <div className="mt-10" data-reveal>
              <ProfitCalculator
                outcomes={spread}
                sharePct={pamm.masterSharePct}
                lots={longestLots}
              />
            </div>
          </Container>
        </Section>
      ) : null}

      {/* ---------------------------------------------------------------
          7. The replay.

          History in the reader's own money: a deposit, and the line it
          would have traced through the record above — the two days it lost
          a quarter of itself included, drawn as the cliffs they were.

          Past tense throughout and the start date on screen. That is the
          whole difference between evidence and a promise, and it is a
          difference this component cannot enforce on its own: the copy
          around it has to keep it.
      --------------------------------------------------------------- */}
      {longest && longest.days.length > 0 ? (
        <Section tone="pine">
          <Container>
            <div className="mx-auto max-w-xl text-center">
              <Eyebrow tone="onDark">See it your way</Eyebrow>
              <h2 className="display mt-3 text-4xl text-paper">
                What it would have done.
              </h2>
              <p className="mt-5 leading-relaxed text-paper/80">
                Pick what you would have put in. The line is the record above,
                in your money, from the day it started.
              </p>
            </div>

            <div className="mt-10">
              <FollowReplay
                days={longest.days}
                deposits={[100, 250, 500, 1000]}
              />
            </div>
          </Container>
        </Section>
      ) : null}

      {/* ---------------------------------------------------------------
          8. How to start.

          The track, then the walkthrough under it. The order is the owner's
          and it is the right way round: the steps are what a reader came for
          and the video is the same four steps done once, so it sits where
          somebody who has read them and still wants to see them will look.
      --------------------------------------------------------------- */}
      <Section id="steps" tone="raised">
        <Container>
          <SectionHeading
            eyebrow="Getting started"
            title="Four steps, in order."
          >
            <p>
              About twenty minutes, most of it waiting on the broker. Do them in
              this order: the last one cannot be done first.
            </p>
          </SectionHeading>

          <StepTrack steps={steps()} />

          {/* The walkthrough that stood here filmed the copytrade join,
              which is not this journey: the last step is a different screen
              at a different broker. It comes back when the PAMM one is
              filmed, rather than showing a reader four steps they will not
              meet. */}
        </Container>
      </Section>

      {/* ---------------------------------------------------------------
          7. Questions.
      --------------------------------------------------------------- */}
      <Section id="questions">
        <Container>
          <SectionHeading
            eyebrow="Questions"
            title="Asked before, answered here."
          />

          <div className="mt-10 max-w-3xl divide-y divide-rule border-y border-rule">
            {FAQ.map((item) => (
              /* <details> rather than a React toggle: it opens without
                 JavaScript, it is in the accessibility tree already, and the
                 browser's own find-in-page can open it. */
              <details key={item.q} className="faq-item group" data-reveal>
                <summary className="faq-summary">
                  <span>{item.q}</span>
                  <span aria-hidden className="faq-sign" />
                </summary>
                <p className="pb-5 leading-relaxed text-pine-soft">{item.a}</p>
              </details>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-4" data-reveal>
            <ActionOut href="/go/whatsapp?m=contact">
              Ask me anything else
            </ActionOut>
          </div>
        </Container>
      </Section>

      {/* The fine print, boxed off rather than left floating under a dark
          band. Set in pine-soft, not pine-faint: pine-faint clears 4.5:1 on
          the page paper but only reaches 3.98:1 on this sunk panel, and
          boxing the text is what would have broken it. */}
      <Section pad="py-14">
        <Container>
          <p className="max-w-2xl rounded-[var(--radius-panel)] bg-paper-sunk px-7 py-6 text-sm leading-relaxed text-pine-soft">
            Putting capital into a managed account carries the same risk as
            trading it yourself, including losing money. Leveraged trading can
            lose more than it makes, and a pooled account is leveraged in the
            same way as a single one. Nothing here is financial advice or a
            recommendation to buy or sell anything.
          </p>
        </Container>
      </Section>
    </>
  );
}
