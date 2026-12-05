"use client";

import { type ReactNode, useState } from "react";
import { SmoothDropdown } from "@/components/smooth-dropdown";

/**
 * One account's record at a time, chosen from a list.
 *
 * It was three tabs across the top. Tabs are the better control when the
 * choices are few and worth comparing at a glance, and that is what they
 * were doing here: each one carried the account's result, its return and
 * its starting month, so all three could be read before any was opened.
 *
 * Asri asked for a dropdown, and the trade is worth writing down. A reader
 * now sees one account rather than three, which is quieter and makes the
 * section shorter on a phone; what it costs is the comparison. So each
 * option carries the return with it. The percentage is the only figure that
 * means the same thing on every account — these were funded a hundredfold
 * apart, and +338 against +29,678 says more about the deposit than about
 * the trading — so the percentage is what travels into the list.
 *
 * Nothing is hidden by the change: the account doing worst is in the list
 * like the others, with its own sign. The dollar figures are not repeated
 * beside the control — the panel below states them under their own labels,
 * and one number printed twice on a page is one number that can disagree
 * with itself.
 *
 * The panels are rendered on the server and passed in, so switching swaps
 * built markup. This holds only which one is open.
 */

export type RecordAccount = {
  key: string;
  label: string;
  /** The account's trading result, signed and with its unit. */
  result: string;
  tone: "up" | "down" | "flat";
  /** The account's return over its whole record, signed. */
  returnPct?: string;
  returnTone?: "up" | "down" | "flat";
  /** "Since Jul 2026" — when the account's record starts. */
  since?: string;
  /** This account's "last update" mark, which rides on the picker's line. */
  live?: ReactNode;
  panel: ReactNode;
};

export function RecordPicker({
  accounts,
  tone = "dark",
}: {
  accounts: RecordAccount[];
  /** `dark` for the pine band these sections sit on. */
  tone?: "light" | "dark";
}) {
  const [open, setOpen] = useState(0);
  const current = accounts[open];

  return (
    <div>
      {/* The control and the freshness mark share the top line of the card:
          which account, and how current it is, are the two things a reader
          checks before looking at a single figure. The mark used to sit
          centred inside each panel, which said it belonged to the chart
          rather than to the account that was chosen. */}
      {/* 44rem, which is `.record`'s own cap in globals.css: the row has to
          start where the card starts or the control hangs off its corner.
          Stated rather than inherited, because the card centres itself and
          there is no wrapper to inherit from. */}
      <div className="record-picker mx-auto flex max-w-[44rem] flex-wrap items-center justify-between gap-3">
        <SmoothDropdown
          label="Account"
          tone={tone}
          value={open}
          onChange={setOpen}
          options={accounts.map((account) => ({
            // The return rides along, so the list is still a comparison.
            label: account.returnPct
              ? `${account.label} · ${account.returnPct}`
              : account.label,
          }))}
        />
        {current.live}
      </div>

      {/* Keyed on the account so the panel is replaced, not reconciled: the
          chart's own state (its cursor) belongs to one account. */}
      <div key={current.key} className="plan-panel mt-6">
        {current.panel}
      </div>
    </div>
  );
}
