import { Resend } from "resend";
import type { Order } from "@/lib/checkout/orders";
import { formatMyr, masteryPlans, sellableFor } from "@/lib/commercial";
import { outbound } from "@/lib/products";
import { site } from "@/lib/site";
import { button, escape as esc, facts, layout } from "@/lib/email";

/**
 * Who gets told what, when money arrives.
 *
 * Two messages to the buyer's one: they get the registration link, and the
 * owner gets the buyer's details. Billplz emails him its own receipt as
 * well, which is why the owner's message here leads with the contact details
 * rather than with the money — the money is already in the other two.
 *
 * Neither of these decides whether to send. The callback does that, through
 * `markLinkSent` and `markNotified`, so a Billplz retry cannot produce a
 * second email.
 */

/** The membership page. The same URL the site's outbound map already holds,
 *  read from there so there is one place it is written down. */
const REGISTER_URL = outbound["mastery-membership"];

function planName(order: Order): string {
  return (
    masteryPlans.find((p) => p.key === order.planKey)?.name ?? order.planKey
  );
}

/**
 * Which product was bought.
 *
 * Both land in the same callback, and what the buyer needs next is not the
 * same thing twice: a Mastery buyer is sent to a membership page on another
 * site, and a server rental has nowhere to be sent — the owner connects the
 * account by hand. A rental buyer given the membership link would be holding
 * a link to something they did not buy and cannot use.
 */
function isServerRental(order: Order): boolean {
  return sellableFor(order.planKey)?.product === "fukyaa";
}

function label(order: Order): string {
  return sellableFor(order.planKey)?.label ?? order.planKey;
}

function resend(): Resend {
  return new Resend(process.env.RESEND_API_KEY);
}

/**
 * Send, and raise if it did not.
 *
 * The Resend SDK does not throw on an API error — it resolves with
 * `{ data: null, error }`. Reading that result is the difference between
 * "the buyer was emailed" and "we called a function". What to do about a
 * failure is the caller's business; the one thing that must not happen is it
 * going unnoticed, because the money has already moved.
 */
async function send(
  message: Parameters<Resend["emails"]["send"]>[0],
): Promise<void> {
  if (!message.from) throw new Error("notify: RESEND_FROM is not set");
  if (!message.to || (Array.isArray(message.to) && message.to.length === 0)) {
    throw new Error("notify: no recipient");
  }
  const { error } = await resend().emails.send(message);
  if (error) throw new Error(`notify: resend refused it — ${error.message}`);
}

function sen(amount: number): string {
  return formatMyr(amount / 100);
}

/**
 * The registration link, and the one instruction that makes it work.
 *
 * Every package registers for the same membership and the owner raises the
 * tier by hand, so this link is not per-buyer. What ties the payment to the
 * account is the email address, which is why the sentence about using the
 * same one is not a pleasantry.
 */
export async function notifyBuyer(order: Order): Promise<void> {
  if (isServerRental(order)) {
    const paid = sen(order.paidAmountSen ?? order.amountSen);
    await send({
      from: process.env.RESEND_FROM ?? "",
      to: order.buyerEmail,
      replyTo: process.env.RESEND_REPLY_TO ?? "",
      subject: `Receipt — ${label(order)}`,
      html: layout({
        kind: "Receipt",
        preheader: `${paid} received for ${label(order)}.`,
        body: `
          <p>Hi ${esc(order.buyerName)},</p>
          <p>I&rsquo;ve received your payment of ${esc(paid)}. That covers one
             month of the server.</p>
          ${facts([
            { label: "Package", value: label(order) },
            { label: "MT5 account", value: order.mt5Login ?? "not given" },
            { label: "Reference", value: order.id },
            { label: "Paid", value: paid, strong: true },
          ])}
          <p>I&rsquo;ll set up AI Auto Trade on that account. If the number is wrong,
             reply to this email so I can correct it. I&rsquo;ll email you
             again once AI Auto Trade is running.</p>
          <p>Nothing renews by itself. I&rsquo;ll remind you before the month
             is out.</p>
          <p>${esc(site.founder.name)}</p>
        `,
      }),
    });
    return;
  }

  const paid = sen(order.paidAmountSen ?? order.amountSen);
  await send({
    from: process.env.RESEND_FROM ?? "",
    to: order.buyerEmail,
    replyTo: process.env.RESEND_REPLY_TO ?? "",
    subject: `Receipt — Mastery Signal ${planName(order)}`,
    html: layout({
      kind: "Receipt",
      preheader: `${paid} received. Your registration link is inside.`,
      body: `
        <p>Hi ${esc(order.buyerName)},</p>
        <p>I&rsquo;ve received your payment of ${esc(paid)} for Mastery
           Signal &mdash; ${esc(planName(order))}. Thank you.</p>
        ${facts([
          { label: "Package", value: `Mastery Signal — ${planName(order)}` },
          { label: "Reference", value: order.id },
          { label: "Paid", value: paid, strong: true },
        ])}
        <p>Register here to set up your account:</p>
        ${button(REGISTER_URL, "Open the registration page")}
        <p><strong>Register with this same email address</strong> &mdash;
           ${esc(order.buyerEmail)}. That is how your payment is found and
           your access approved. Approval is by hand, so it is not
           instant.</p>
        <p>If anything looks wrong, reply to this email.</p>
      `,
    }),
  });
}

/**
 * The owner, by email and by Telegram.
 *
 * Telegram failing must not fail anything. It is not in the checkout gate
 * for the same reason: a notification channel being down is a nuisance, not
 * a reason to refuse a sale or to tell Billplz the callback failed.
 */
export async function notifyOwner(
  order: Order,
  note?: { amountMismatch: true },
): Promise<void> {
  const mismatch = note?.amountMismatch === true;

  const rental = isServerRental(order);

  const lines = [
    `${order.buyerName}`,
    `${order.buyerEmail}`,
    `${order.buyerPhone}`,
    "",
    `Package: ${rental ? label(order) : `Mastery Signal — ${planName(order)}`}`,
    /* The instruction, on the product that has one: which account to attach
       to the server. Without it the message says somebody paid and not what
       to do about it. */
    ...(rental ? [`MT5 account: ${order.mt5Login ?? "not given"}`] : []),
    `Quoted:  ${sen(order.amountSen)}`,
    `Paid:    ${sen(order.paidAmountSen ?? 0)}`,
    `Order:   ${order.id}`,
  ];

  if (mismatch) {
    lines.push(
      "",
      "The amount paid is not the amount quoted. No registration link was",
      "sent to the buyer — check this before granting anything.",
    );
  } else if (rental) {
    lines.push(
      "",
      "Connect the account to the server and tell them when it is running.",
    );
  } else {
    lines.push("", "They have been sent the registration link.");
  }

  const text = lines.join("\n");
  const what = rental ? label(order) : `Mastery Signal ${planName(order)}`;
  const subject = mismatch
    ? `AMOUNT MISMATCH — ${order.buyerName}, ${what}`
    : `Paid: ${order.buyerName} — ${what}`;

  const admin = process.env.ADMIN_EMAIL;
  if (!admin) throw new Error("notify: ADMIN_EMAIL is not set");

  /* Telegram first, and independently.
     Two channels exist so that one failing is not silence. Awaiting the
     email first made the second conditional on the first: a Resend outage
     meant the owner heard nothing at all about money that had already been
     taken. Telegram swallows its own failures, so this ordering costs
     nothing and the email's failure is still raised to the caller. */
  await sendTelegram(`${subject}

${text}`);

  await send({
    from: process.env.RESEND_FROM ?? "",
    to: admin,
    subject,
    text,
  });
}

/**
 * Three attempts, because the connection drops.
 *
 * Measured, not guessed: sending four of these in a row from one machine
 * produced one `ECONNRESET` and three successes. One lost attempt used to
 * mean one lost message, and this is the channel the owner actually reads
 * — the feed alert's caller marks the outage as reported immediately after
 * and never tries again, so a dropped chat message plus an unread inbox is
 * the silence the alert exists to break.
 *
 * A reset can arrive after Telegram has already accepted the message, so a
 * retry can duplicate it. A notification seen twice costs a moment; one not
 * seen at all cost nine days.
 *
 * Still swallowed at the end. Email is the record, and no caller should
 * fail because a chat API did.
 */
async function sendTelegram(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text }),
        },
      );
      // A 4xx is a bad token or a bad chat id: retrying cannot fix either,
      // and the log is what says so.
      if (response.ok || (response.status >= 400 && response.status < 500)) {
        if (!response.ok) {
          console.error(`notify: telegram refused it — ${response.status}`);
        }
        return;
      }
    } catch (error) {
      console.error(`notify: telegram attempt ${attempt} failed`, error);
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, 400 * attempt));
  }
  console.error("notify: telegram gave up after 3 attempts");
}

/* ------------------------------------------------------------------ *
 * A registration with nothing to pay
 * ------------------------------------------------------------------ */

/**
 * The package that includes the server, the moment somebody asks for it.
 *
 * There is no payment here and so no callback to hang this on: the request
 * itself is the event. Two messages go out — the owner gets the instruction
 * (who, how to reach them, which account to connect) and the client gets the
 * same thing back so they can see what was sent and correct a wrong digit
 * before anybody wires anything up.
 *
 * Neither message mentions a payment, because none was taken. An email
 * thanking somebody for a purchase they did not make is the site's own words
 * contradicting their bank statement.
 *
 * The owner's copy goes out first. If Resend refuses the client's copy, the
 * instruction has still arrived at the only inbox that has to act on it.
 */
export async function notifyRegistration(order: Order): Promise<void> {
  const label = sellableFor(order.planKey)?.label ?? order.planKey;
  const account = order.mt5Login ?? "not given";

  const admin = process.env.ADMIN_EMAIL;
  if (!admin) throw new Error("notify: ADMIN_EMAIL is not set");

  const text = [
    `${order.buyerName}`,
    `${order.buyerEmail}`,
    `${order.buyerPhone}`,
    "",
    `${label}`,
    `MT5 ${account}`,
    "Nothing owed.",
    "",
    "Put the account on the server, then tell them it is running.",
    "",
    `Order ${order.id}`,
  ].join("\n");

  const subject = `Registered: ${order.buyerName} — ${label}`;

  /* Telegram first and independently, as the paid flow does: two channels
     exist so that one failing is not silence. */
  await sendTelegram(`${subject}

${text}`);

  await send({
    from: process.env.RESEND_FROM ?? "",
    to: admin,
    replyTo: order.buyerEmail,
    subject,
    text,
  });

  await send({
    from: process.env.RESEND_FROM ?? "",
    to: order.buyerEmail,
    replyTo: process.env.RESEND_REPLY_TO ?? "",
    subject: `Registration received — ${label}`,
    html: layout({
      kind: "Registration",
      preheader: `Your details are with me. Nothing to pay on ${label}.`,
      body: `
        <p>Hi ${esc(order.buyerName)},</p>
        <p>I&rsquo;ve received your details. Your server is included with this
           package, so there&rsquo;s no monthly server fee.</p>
        ${facts([
          { label: "Package", value: label },
          { label: "MT5 account", value: account, strong: true },
          { label: "Reference", value: order.id },
          { label: "Monthly server fee", value: "None" },
        ])}
        <p>I&rsquo;ll set up AI Auto Trade on that account. If the number is wrong,
           reply to this email so I can correct it. I&rsquo;ll email you again
           once AI Auto Trade is running.</p>
        <p>${esc(site.founder.name)}</p>
      `,
    }),
  });
}

/* ------------------------------------------------------------------ *
 * A bill that has not been paid yet
 * ------------------------------------------------------------------ */

/**
 * The invoice, sent the moment the bill exists.
 *
 * Billplz's own page is a tab, and a tab is closed by a phone call. Without
 * this, somebody who gets as far as the payment screen and steps away has
 * nothing: no figure, no reference, and no way back to the bill. It is also
 * the document a company needs before it will release RM100.
 *
 * It states what is owed and never that anything arrived. The receipt is a
 * different email with a different word in its corner, and the gap between
 * them is the whole point of sending two.
 */
export async function notifyInvoice(
  order: Order,
  billUrl: string,
): Promise<void> {
  const due = sen(order.amountSen);

  await send({
    from: process.env.RESEND_FROM ?? "",
    to: order.buyerEmail,
    replyTo: process.env.RESEND_REPLY_TO ?? "",
    subject: `Invoice — ${label(order)}, ${due}`,
    html: layout({
      kind: "Invoice",
      preheader: `${due} due for ${label(order)}.`,
      body: `
        <p>Hi ${esc(order.buyerName)},</p>
        <p>Here is your invoice for one month of the server. It is not
           settled yet &mdash; the link below is the bill itself.</p>
        ${facts([
          { label: "Package", value: label(order) },
          { label: "MT5 account", value: order.mt5Login ?? "not given" },
          { label: "Reference", value: order.id },
          { label: "Amount due", value: due, strong: true },
        ])}
        ${button(billUrl, `Pay ${due}`)}
        <p>Nothing starts until it is settled, and nothing is taken from you
           before then. If you have changed your mind, ignore this &mdash;
           there is nothing to cancel.</p>
        <p>${esc(site.founder.name)}</p>
      `,
    }),
  });
}

/* ------------------------------------------------------------------ *
 * Before the month runs out
 * ------------------------------------------------------------------ */

/** The date a reader recognises: "27 Dec 2026", in Malaysian time. */
function onDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kuala_Lumpur",
  }).format(new Date(iso));
}

/**
 * The email that makes "one month, not a subscription" workable.
 *
 * The arrangement the owner chose is that nothing recurs: no card is kept,
 * no bank mandate exists, and the next month is the same four steps again.
 * The cost of that is silence — a month ends, the server stops, and the
 * first a client knows of it is a flat chart. This is what pays that cost.
 *
 * It states the day and nothing more urgent than the day. There is no
 * discount, no countdown and no warning dressed up as one, because the
 * reader has already bought once and does not need selling to; and it
 * promises no automatic charge, which is the one thing this arrangement
 * exists not to do.
 */
export async function notifyExpiring(order: Order): Promise<void> {
  if (!order.paidUntil) throw new Error("notify: that rental has no month");

  const ends = onDay(order.paidUntil);
  const again = sen(order.amountSen);

  await send({
    from: process.env.RESEND_FROM ?? "",
    to: order.buyerEmail,
    replyTo: process.env.RESEND_REPLY_TO ?? "",
    subject: `Your server runs until ${ends}`,
    html: layout({
      kind: "Reminder",
      preheader: `The month you paid for ends on ${ends}.`,
      body: `
        <p>Hi ${esc(order.buyerName)},</p>
        <p>The month you paid for ends on <strong>${esc(ends)}</strong>. After
           that the server stops and AI Auto Trade stops trading with it.</p>
        ${facts([
          { label: "Package", value: label(order) },
          { label: "MT5 account", value: order.mt5Login ?? "not given" },
          { label: "Runs until", value: ends, strong: true },
          { label: "Another month", value: again },
        ])}
        <p>Nothing happens by itself &mdash; I hold no card and no mandate.
           If you want another month, start it the same way you did the
           first:</p>
        ${button(`${site.url}/fukyaa#start`, "Keep the server running")}
        <p>Your trading account and the money in it are not affected either
           way. They are yours, with your broker.</p>
        <p>${esc(site.founder.name)}</p>
      `,
    }),
  });
}

/**
 * How long the feed has been quiet, in words the owner can act on.
 *
 * Minutes are no use here — the threshold is three hours — and a decimal
 * is worse than useless at 3am. Hours up to a day, then days.
 */
function quietSpan(ms: number): string {
  const hours = Math.round(ms / (60 * 60 * 1000));
  if (hours < 48) return hours === 1 ? "1 hour" : `${hours} hours`;
  return `${Math.round(hours / 24)} days`;
}

export type StaleAccount = {
  label: string;
  login: number;
  /** How long it has been quiet, or null if it has never reported. */
  quietFor: number | null;
};

/**
 * The record feed has stopped, or started again.
 *
 * The outage this exists for ran nine days unnoticed, so the message is
 * built to survive being read on a phone in a car park: the account's name
 * and its login in the subject, how long in the first line, and where to
 * look in the last. No HTML — this is not a message anybody should have to
 * admire, and plain text is what Telegram can carry unchanged.
 *
 * Telegram goes first and swallows its own failure, exactly as the payment
 * notice does: two channels exist so that one being down is not silence,
 * and an email outage is the likeliest reason nobody hears about this.
 *
 * A call with nothing in it sends nothing. The caller runs hourly, and the
 * normal case is that there is nothing to say.
 */
export async function notifyFeedStale(input: {
  stale: StaleAccount[];
  recovered: { label: string; login: number }[];
}): Promise<void> {
  if (input.stale.length === 0 && input.recovered.length === 0) return;

  // The subject names only the accounts the subject is about. Joining both
  // lists under "stopped" put a recovered account in a failure headline,
  // and the subject is what gets read on a phone and acted on — it decides
  // which terminal gets opened on the VPS.
  const subject =
    input.stale.length > 0
      ? `Record feed stopped — ${input.stale.map((a) => a.label).join(", ")}`
      : `Record feed back — ${input.recovered.map((a) => a.label).join(", ")}`;

  const lines: string[] = [];

  if (input.stale.length > 0) {
    lines.push("These accounts have stopped reporting:");
    for (const a of input.stale) {
      const how = a.quietFor === null ? "never reported" : `quiet ${quietSpan(a.quietFor)}`;
      lines.push(`  ${a.label} (${a.login}) — ${how}`);
    }
    lines.push("");
    // The cause, every time it has happened so far, has been one of these
    // two. Writing them here saves rediscovering it under pressure.
    lines.push(
      "On the VPS, open that account's terminal and check the Experts tab.",
    );
    lines.push(
      "Usual causes: the reporter EA is not attached to a chart, or Tools",
    );
    lines.push(
      "→ Options → Experts has lost 'Allow WebRequest for listed URL'.",
    );
  }

  if (input.recovered.length > 0) {
    if (lines.length > 0) lines.push("");
    lines.push("Reporting again:");
    for (const a of input.recovered) lines.push(`  ${a.label} (${a.login})`);
  }

  const text = lines.join("\n");

  const admin = process.env.ADMIN_EMAIL;
  if (!admin) throw new Error("notify: ADMIN_EMAIL is not set");

  await sendTelegram(`${subject}

${text}`);

  await send({
    from: process.env.RESEND_FROM ?? "",
    to: admin,
    subject,
    text,
  });
}
