import Image from "next/image";

/**
 * Three people's capital arriving in one managed account.
 *
 * It replaces the copytrade drawing, which ran the other way: one account
 * emitted an order and three accounts received it. PAMM is the opposite
 * claim — the money converges, trades once, and the result is split — so
 * the drawing converges, and it is mirrored as well as reversed. A page is
 * read left to right: with the pool on the left the eye still travels out
 * of it, whatever the dashes do.
 *
 * All three routes carry at once. Lighting them in turn read as one
 * deposit being passed along, which is the copying it replaced; a pool
 * fills from everybody at the same time.
 *
 * The geometry is in the SVG's own units against a square panel with a
 * 0-100 viewBox, so one unit is one per cent of the panel and the HTML
 * tiles are placed from the same numbers the paths are drawn between.
 */

type Investor = {
  /** Centre, in viewBox units, which are per cent of the panel. */
  x: number;
  y: number;
  /** The route into the master, drawn from the master's edge outward; the
      march runs in reverse along it, so the motion travels inward. The
      x values are the copytrade geometry mirrored: 100 minus each. */
  path: string;
  /** Kept for the node pulse; every route now marches from the same moment. */
  delay: string;
  label: string;
};

/* The pulse at each tile. All three share it: the routes carry together,
   so three tiles lighting in turn would contradict the lines above them. */
const CYCLE = 3;

const INVESTORS: Investor[] = [
  {
    x: 22,
    y: 20,
    path: "M 61 46 C 46 43 42 22 30 21",
    delay: "0s",
    label: "An investor's account",
  },
  {
    x: 18,
    y: 50,
    path: "M 61 50 C 46 50 40 50 26 50",
    delay: "0s",
    label: "Your account",
  },
  {
    x: 22,
    y: 80,
    path: "M 61 54 C 46 57 42 78 30 79",
    delay: "0s",
    label: "An investor's account",
  },
];

export function PammFlow() {
  return (
    <div data-reveal>
      <div className="relative mx-auto aspect-square w-full max-w-[26rem]">
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 h-full w-full"
          aria-hidden
          focusable="false"
        >
          {INVESTORS.map((f) => (
            <path key={`base-${f.y}`} d={f.path} className="flow-line" fill="none" />
          ))}
          {/* A second pass rather than a second class on the same path: one
              element carries one stroke, and the lit route is a different
              stroke, not a brighter version of this one.

              `reverse` on the march alone — the wake keeps its own
              direction — is what turns the outbound drawing into an
              inbound one without a second set of paths. */}
          {INVESTORS.map((f) => (
            <path
              key={`live-${f.y}`}
              d={f.path}
              className="flow-live"
              style={{
                animationDuration: "1.1s",
                animationDelay: "0s",
                animationDirection: "reverse",
              }}
              fill="none"
            />
          ))}
        </svg>

        {/* `.flow-hub` is pinned at 26% for the drawing this replaced, which
            put the single account on the left. Here the single account is
            the destination, so it sits on the right and the three senders
            take the left — mirrored in one declaration rather than a second
            class in globals.css. */}
        <div className="flow-hub" style={{ left: "74%" }}>
          {/* Fuky Vex, the face of the robot this pool trades. He fills the
              tile rather than sitting inside it at 52% like the mark did: a
              portrait reduced to half a small circle reads as a smudge, and
              the tile's own radius is what crops him. */}
          <Image
            src="/fuky-vex.png"
            alt="Fuky Vex, the face of the robot the master account trades"
            width={213}
            height={338}
            /* Absolutely filled, not laid out: the portrait is taller than
               the square tile, and as a grid child its own ratio stretched
               the tile into a rectangle and took the ring with it. Pinned
               to the tile's edges it cannot change their shape. Cropped
               slightly above centre, which is where the face is. */
            className="absolute inset-0 h-full w-full rounded-[inherit] object-cover object-[50%_32%]"
            priority
          />
        </div>

        {INVESTORS.map((f) => (
          <div
            key={`${f.x}-${f.y}`}
            className="flow-node"
            style={{
              left: `${f.x}%`,
              top: `${f.y}%`,
              animationDuration: `${CYCLE}s`,
              animationDelay: f.delay,
            }}
          >
            <span className="sr-only">{f.label}</span>
            {/* Drawn, not an icon font: a glyph would bring its own
                baseline and sit off centre in a circle. */}
            <svg viewBox="0 0 24 24" aria-hidden className="h-[42%] w-[42%]">
              <circle cx="12" cy="8.5" r="3.75" fill="currentColor" />
              <path
                d="M3.75 20.25a8.25 8.25 0 0 1 16.5 0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
}
