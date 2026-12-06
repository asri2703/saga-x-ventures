import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container, Section } from "@/components/ui";
import { TextLink } from "@/components/shell";
import { listGuides, readPublishedBySlug } from "@/lib/education/store";
import { byTopic, topicBySlug, type Guide } from "@/lib/education/topics";
import { readable } from "@/lib/education/present";
import { pictureCaption } from "@/lib/pictures/rules";
import { site } from "@/lib/site";

/**
 * One guide.
 *
 * The page's chrome is English, like the rest of the site; the guide itself
 * reads in Malay once its Malay version is ready — see `readable`. `lang`
 * is still used for the schema.org language, which describes the writing
 * rather than the furniture around it.
 *
 * The guide carries no visible date: the dates here are
 * schema.org metadata for a crawler, not something printed beside writing
 * that is still correct.
 */

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/learn/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const guide = await readPublishedBySlug(slug).catch(() => null);
  if (!guide) return {};
  const { title, body } = readable(guide);
  return {
    title,
    description: body.dek,
    alternates: { canonical: `/learn/${guide.slug}` },
    openGraph: {
      type: "article",
      title: `${title} | ${site.name}`,
      description: body.dek,
      url: `/learn/${guide.slug}`,
    },
    twitter: { title: `${title} | ${site.name}`, description: body.dek },
  };
}

export default async function GuidePage({ params }: PageProps<"/learn/[slug]">) {
  const { slug } = await params;
  const guide = await readPublishedBySlug(slug).catch((error) => {
    console.error("learn: could not read the guide", error);
    return null;
  });
  if (!guide) notFound();

  const { lang, title, body, alt } = readable(guide);
  const topic = topicBySlug(guide.topic);

  // The next guide in the same topic, in teaching order. byTopic does the
  // ordering, so this page and /learn can never disagree about what comes
  // next.
  const published = await listGuides({ publishedOnly: true, limit: 200 }).catch(() => [] as Guide[]);
  const inTopic = byTopic(published).find((g) => g.topic.slug === guide.topic)?.guides ?? [];
  const at = inTopic.findIndex((g) => g.id === guide.id);
  const next = at >= 0 ? inTopic[at + 1] : undefined;

  const caption = pictureCaption(guide.image_source, guide.image_credit);

  /* Article schema. A guide has no byline on the page, but a crawler is told
     who stands behind it: authored by the person, published by the company —
     the two entities src/lib/schema.ts declares. */
  const schema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description: body.dek,
    inLanguage: lang === "ms" ? "ms-MY" : "en",
    datePublished: guide.published_at,
    dateModified: guide.updated_at,
    author: { "@id": `${site.url}/#asri-zulzali` },
    publisher: { "@id": `${site.url}/#organization` },
    mainEntityOfPage: `${site.url}/learn/${guide.slug}`,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <Section>
        <Container>
          <TextLink href="/learn">All guides</TextLink>

          <article className="mt-10 max-w-2xl">
            {topic ? (
              <p className="text-sm font-semibold text-pine-faint">{topic.name}</p>
            ) : null}
            <h1 className="display mt-2 text-5xl leading-tight text-pine">{title}</h1>
            <p className="mt-6 text-lg leading-relaxed text-pine-soft">{body.dek}</p>

            {guide.image_url ? (
              <figure className="mt-10">
                <Image
                  src={guide.image_url}
                  alt={alt}
                  width={1200}
                  height={675}
                  className="w-full rounded-[var(--radius-panel)]"
                  sizes="(max-width: 640px) 100vw, 42rem"
                />
                {caption ? (
                  <figcaption className="mt-2 text-sm text-pine-faint">{caption}</figcaption>
                ) : null}
              </figure>
            ) : null}

            <div className="mt-12 flex flex-col gap-10">
              {body.sections.map((s, i) => (
                <section key={i}>
                  <h2 className="display text-2xl text-pine">{s.heading}</h2>
                  <p className="mt-3 leading-relaxed whitespace-pre-line text-pine-soft">{s.text}</p>
                </section>
              ))}
            </div>
          </article>

          {next ? (
            <div className="mt-16 max-w-2xl">
              <p className="text-sm font-semibold text-pine-faint">Next in this topic</p>
              <Link href={`/learn/${next.slug}`} data-reveal className="panel panel-link mt-3 block p-7 sm:p-8">
                <p className="display text-2xl text-pine">{readable(next).title}</p>
              </Link>
            </div>
          ) : null}
        </Container>
      </Section>
    </>
  );
}
