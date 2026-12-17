/**
 * The risk warning that goes with every article and insight: on HQ's own
 * pages and in every API answer, so each brand shows it under the piece.
 */
export const RISK_DISCLAIMER = {
  en: "Trading gold and forex carries a high level of risk and may not be suitable for everyone. Prices can move against you quickly and you may lose more than you expect. This content is for education and information only, not financial advice. Past performance and market predictions do not guarantee future results. Trade only with money you can afford to lose.", // claims-guard: allow (a warning that nothing is guaranteed)
  ms: "Dagangan emas dan forex mempunyai risiko yang tinggi dan mungkin tidak sesuai untuk semua orang. Harga boleh bergerak dengan pantas melawan kedudukan anda dan anda mungkin rugi lebih daripada yang dijangka. Kandungan ini untuk pendidikan dan maklumat sahaja, bukan nasihat kewangan. Prestasi lalu dan ramalan pasaran tidak menjamin keputusan akan datang. Berdagang hanya dengan wang yang anda mampu untuk rugi.",
} as const;

/** How a piece was made, said once under it. */
export const AI_NOTE = {
  en: "Written with AI from news reports and market data, and reviewed before publishing.",
  ms: "Ditulis dengan bantuan AI berdasarkan laporan berita dan data pasaran, dan disemak sebelum diterbitkan.",
} as const;

/**
 * The same note for an article that went out through auto-publish: it was
 * checked by rules, not read by a person, and the note must not say
 * otherwise.
 */
export const AI_NOTE_AUTO = {
  en: "Written with AI from news reports and market data, and checked automatically before publishing.",
  ms: "Ditulis dengan bantuan AI berdasarkan laporan berita dan data pasaran, dan disemak secara automatik sebelum diterbitkan.",
} as const;
