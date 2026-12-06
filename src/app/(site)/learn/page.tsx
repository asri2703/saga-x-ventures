import type { Metadata } from "next";
import Link from "next/link";
import { Container, Section } from "@/components/ui";
import { ActionOut, Panel, TextLink } from "@/components/shell";
import { pageMetadata } from "@/lib/metadata";
import { site } from "@/lib/site";
import { listGuides } from "@/lib/education/store";
import { byTopic, type Guide } from "@/lib/education/topics";
import { readable } from "@/lib/education/present";

/**
 * Learn: free guides, grouped by topic.
 *
 * This replaced /blog, which was labelled "Writing" and held nothing. Two
 * things changed with the name. Guides are written at the HQ desk rather
 * than committed as markdown, so publishing one no longer needs a developer;
 * and they are grouped by topic with a place to start rather than listed
 * newest-first, because a reader who came to learn needs the shape of the
 * subject, not what changed last.
 *
 * No dates on the cards. A guide explaining what a lot size is was as true
 * last year as it is today, and a date beside it only invites the reader to
 * judge it as stale.
 *
 * The page's own words are English, like the rest of this site's chrome —
 * the nav says Learn, so the heading cannot say Belajar. The guides inside
 * it read in Malay once their Malay version is ready, because the reader is
 * Malaysian and this section's whole job is being understood. Chrome in one
 * language and content in the reader's is the only split that stays
 * consistent while the rest of the site is English.
 *
 * There is no language control, which is what keeps the page cacheable: a
 * `?lang=` parameter would make every visit render on the server. A properly
 * bilingual site is a separate decision; the Malay copy is already stored,
 * waiting for it.
 */

export const revalidate = 3600;

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Learn",
    description:
      "Free guides on trading from Saga X Ventures: the basics, position size and risk, reading gold, and what a managed account actually is.",
    path: "/learn",
  }),
};

export default async function LearnIndex() {
  // A read that fails shows the section as an invitation rather than an
  // error page: the page is not the product, the guides are.
  const guides = await listGuides({ publishedOnly: true, limit: 200 }).catch((error) => {
    console.error("learn: could not read the guides", error);
    return [] as Guide[];
  });
  const groups = byTopic(guides);
  const first = groups[0]?.guides[0];

  return (
    <Section>
      <Container>
        <div className="max-w-2xl">
          <h1 className="display text-5xl text-pine">Learn</h1>
          <p className="mt-6 text-lg leading-relaxed text-pine-soft">
            Free guides, grouped by topic. No tips and no forecasts — just the
            things worth understanding before you put your own money down.
          </p>
        </div>

        {groups.length === 0 ? (
          <Panel className="mt-14 max-w-2xl">
            <p className="display text-xl text-pine">The first guides are being written.</p>
            <p className="mt-3 leading-relaxed text-pine-soft">
              Tell me what you want explained and I will start there.
            </p>
            <div className="mt-8">
              <ActionOut href="/go/whatsapp?m=topic" tone="ink">
                Suggest a topic
              </ActionOut>
            </div>
            <p className="mt-6 text-sm text-pine-faint">
              Or email{" "}
              <TextLink href={`mailto:${site.email}`} external>
                {site.email}
              </TextLink>
              .
            </p>
          </Panel>
        ) : (
          <div className="mt-14 flex max-w-3xl flex-col gap-14">
            {groups.map(({ topic, guides: inTopic }) => (
              <section key={topic.slug}>
                <h2 className="display text-2xl text-pine">{topic.name}</h2>
                <p className="mt-2 leading-relaxed text-pine-soft">{topic.blurb}</p>
                <ul className="mt-6 space-y-5">
                  {inTopic.map((g) => {
                    const r = readable(g);
                    return (
                      <li key={g.id}>
                        <Link
                          href={`/learn/${g.slug}`}
                          data-reveal
                          className="panel panel-link block p-7 sm:p-8"
                        >
                          {g.id === first?.id ? (
                            <p className="text-sm font-semibold text-pine-faint">Start here</p>
                          ) : null}
                          <p className="display mt-1 text-2xl text-pine">{r.title}</p>
                          {r.body.dek ? (
                            <p className="mt-3 leading-relaxed text-pine-soft">{r.body.dek}</p>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Container>
    </Section>
  );
}
