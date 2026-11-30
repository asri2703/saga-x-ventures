import { AI_NOTE, RISK_DISCLAIMER } from "@/lib/brands/disclaimer";

/** The risk warning under every article and insight, as brands must show it too. */
export function RiskNote({ lang, extra }: { lang: "en" | "ms"; extra?: string }) {
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4 text-xs text-muted-foreground" lang={lang}>
      <p className="rounded-lg border border-border bg-muted/50 px-3 py-2 leading-relaxed">
        <span className="font-semibold text-foreground">{lang === "ms" ? "Amaran risiko. " : "Risk warning. "}</span>
        {RISK_DISCLAIMER[lang]}
      </p>
      <p>
        {AI_NOTE[lang]}
        {extra ? ` ${extra}` : ""}
      </p>
    </div>
  );
}
