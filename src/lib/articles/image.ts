/**
 * The article's illustration, drawn by an image model through Vercel AI
 * Gateway. Every prompt carries the house style: a photorealistic 3D scene
 * graded to Mastery's navy and gold, with no people, logos or text, and
 * never the real event itself. Pages label it "AI illustration" so it is
 * not mistaken for a news photograph.
 *
 * Auth: AI_GATEWAY_API_KEY, or the deployment's VERCEL_OIDC_TOKEN on Vercel.
 */

export const IMAGE_MODEL = "bfl/flux-2-pro";

export const HOUSE_STYLE =
  "Photorealistic 3D render for a financial news site: realistic materials and textures, physically based lighting, cinematic golden-hour or blue-hour light, shallow depth of field, high detail, a strong focal point with foreground, midground and background. Colour grade leans to deep navy (#0b2545) and warm gold (#d4a537). Wide 16:9 framing. A calm, representative scene, not a depiction of a specific real event: no damage, fire, explosions or disaster. No identifiable people, no faces, no real public figures, no logos, no flags with text, no letters, words or numbers anywhere in the image.";

export function illustrationPrompt(subject: string): string {
  return `${subject.trim()}\n\n${HOUSE_STYLE}`;
}

/**
 * Which credential to send. A gateway key wins; otherwise the OIDC token.
 * On Vercel functions the OIDC token arrives as the x-vercel-oidc-token
 * request header, not as an env var (that only exists at build time and
 * under `vercel env pull`), so the header is the fallback.
 */
export function pickGatewayToken(
  env: { AI_GATEWAY_API_KEY?: string; VERCEL_OIDC_TOKEN?: string },
  oidcHeader: string | null | undefined,
): string | null {
  return env.AI_GATEWAY_API_KEY?.trim() || env.VERCEL_OIDC_TOKEN?.trim() || oidcHeader?.trim() || null;
}

export async function gatewayToken(): Promise<string | null> {
  let header: string | null = null;
  try {
    const { headers } = await import("next/headers");
    header = (await headers()).get("x-vercel-oidc-token");
  } catch {
    // Outside a request (scripts, tests): env only.
  }
  const { AI_GATEWAY_API_KEY, VERCEL_OIDC_TOKEN } = process.env;
  return pickGatewayToken({ AI_GATEWAY_API_KEY, VERCEL_OIDC_TOKEN }, header);
}

export type Illustration = { bytes: Uint8Array; contentType: string; model: string };

export async function drawIllustration(subject: string, token: string, model = IMAGE_MODEL): Promise<Illustration> {
  const r = await fetch("https://ai-gateway.vercel.sh/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      prompt: illustrationPrompt(subject),
      n: 1,
      size: "1344x768",
      response_format: "b64_json",
      providerOptions: { blackForestLabs: { outputFormat: "jpeg" } },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok) {
    // Status only: the gateway's message can echo account details.
    throw new Error(`AI Gateway answered ${r.status}`);
  }
  const body = (await r.json()) as { data?: { b64_json?: string }[] };
  const b64 = body.data?.[0]?.b64_json;
  if (!b64) throw new Error("AI Gateway sent no image");
  const bytes = Uint8Array.from(Buffer.from(b64, "base64"));
  const png = bytes[0] === 0x89 && bytes[1] === 0x50;
  return { bytes, contentType: png ? "image/png" : "image/jpeg", model };
}
