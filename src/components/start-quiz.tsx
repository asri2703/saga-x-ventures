"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QUESTIONS, recommend, type Answers } from "@/lib/start-quiz";
import { getProduct } from "@/lib/products";

/**
 * "Start here", as three questions instead of a guess.
 *
 * The button used to send everybody to the coaching page, which is one
 * answer out of four. A visitor who has not met the products cannot pick
 * between them, and the three things that actually decide it — what they
 * want, what they can start with, and whether they have traded — take about
 * fifteen seconds to answer.
 *
 * It asks nothing personal. No name, no number, no email: the last screen
 * is a door to a product page, so there is nothing to collect and nothing
 * to store. The privacy notice is untouched by this component, and that is
 * deliberate rather than incidental.
 *
 * Answers live in this component and nowhere else. Closing the dialog
 * forgets them, which is the behaviour somebody expects of a thing they
 * dismissed.
 */

type Step = 0 | 1 | 2 | 3;

/**
 * Mounted only while it is open, which is also what forgets the answers:
 * they live in this component, so unmounting clears them. A half-answered
 * quiz restored from an earlier visit is a puzzle, not a convenience.
 */
export function StartQuiz({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>(0);
  const [answers, setAnswers] = useState<Partial<Answers>>({});

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const done = step === 3;
  const pick = done ? recommend(answers as Answers) : null;
  const product = pick ? getProduct(pick.key) : undefined;
  const question = done ? null : QUESTIONS[step];

  function answer(id: keyof Answers, value: string) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    setStep((prev) => (prev + 1) as Step);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      {/* A button, not a div with a handler: tapping outside to close is an
          action, and written this way a keyboard reaches it too. */}
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="menu-veil absolute inset-0 bg-pine/40"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="start-quiz-title"
        className="menu-card relative m-3 flex w-full max-w-lg flex-col rounded-[var(--radius-panel)] border border-rule bg-paper p-6 shadow-[0_2px_6px_rgba(22,58,48,0.10),0_24px_48px_rgba(22,58,48,0.22)] sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.12em] text-pine-faint uppercase">
              {done
                ? "Here is what I would do"
                : `${step + 1} of ${QUESTIONS.length}`}
            </p>
            <h2
              id="start-quiz-title"
              className="display mt-2 text-3xl text-pine"
            >
              {done ? `Start with ${product?.name}` : question?.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mt-1 -mr-2 shrink-0 p-2 text-pine-faint hover:text-pine"
          >
            <svg viewBox="0 0 24 24" aria-hidden className="size-5">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {question ? (
          <ul className="mt-6 flex flex-col gap-2">
            {question.options.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  onClick={() => answer(question.id, option.value)}
                  className="w-full rounded-xl border border-rule bg-paper-raised px-4 py-3 text-left transition-colors hover:border-pine"
                >
                  <span className="block font-semibold text-pine">
                    {option.label}
                  </span>
                  {option.note ? (
                    <span className="mt-0.5 block text-sm text-pine-faint">
                      {option.note}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <>
            {/* The reason comes before the button on purpose. Somebody who
                asked for one product and is being shown another is owed the
                arithmetic before the door, not after it. */}
            <p className="mt-5 leading-relaxed text-pine-soft">
              {pick?.reason}
            </p>
            {product ? (
              <Link
                href={product.href}
                prefetch={false}
                onClick={onClose}
                className="btn btn--ink mt-7 block rounded-full px-5 py-3.5 text-center text-base font-semibold"
              >
                {product.cta}
              </Link>
            ) : null}
          </>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-rule pt-4 text-sm">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev - 1) as Step)}
              className="text-pine-faint hover:text-pine"
            >
              Back
            </button>
          ) : (
            <span />
          )}
          {/* Every screen keeps a way out that is not an answer: a quiz with
              no exit is a quiz people answer dishonestly to escape. */}
          <Link
            href="/#fork"
            onClick={onClose}
            className="text-link hover:underline"
          >
            Just show me everything
          </Link>
        </div>
      </div>
    </div>
  );
}
