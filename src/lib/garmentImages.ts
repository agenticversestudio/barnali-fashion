/**
 * Curated royalty-free fashion photography (Unsplash) used when an outfit has no uploaded photo.
 * Covers Barnali Fashion's 13 categories: Engagement / Pre-Wedding / Maternity Gowns, Bridal & Sider Lehenga,
 * Normal / Double Breasted Blazer, Bandhgala / Jodhpuri, Tuxedo, Indo-Western, Couple Pair, Haldi & Mehendi, Jewellery.
 * When a custom photo is uploaded in the boutique, that uploaded photo takes precedence.
 */

const img = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=800&q=80`;

const IMG = {
  bridalRed: img("1583391733956-3750e0ff4e8b"),
  bridalCrimson: img("1610030469983-98e550d6193c"),
  siderLavender: img("1617627143750-d86bc21e42bb"),
  siderRose: img("1595777457583-95e059d581b8"),
  bandhgalaIvory: img("1594938298603-c8148c4dae35"),
  bandhgalaNavy: img("1617137984095-74e4e5e3613f"),
  indoWestern: img("1598033129183-c4f50c736f10"),
  couple: img("1583939003579-730e3918a45a"),
  preWeddingGown: img("1519741497674-611481863552"),
  preWeddingBlue: img("1763625639434-b11b8d8aa65f"),
  engagementGown: img("1768767112566-dc12dbe40aae"),
  maternity: img("1752240879764-97bb683bf0d5"),
  haldi: img("1609357605129-26f69add5d6e"),
  jewelleryChoker: img("1599643478518-a784e5dc4c8f"),
  jewelleryKundan: img("1535632066927-ab7c9ab60908"),
  jewelleryNeck: img("1515562141207-7a88fb7ce338"),
  blazer: img("1617127365659-c47fa864d8bc"),
  doubleBreasted: img("1593030821647-0c9c4a845da3"),
  tuxedo: img("1695266391814-a276948f1775"),
} as const;

/** Exact SKU -> photo (verified HTTP 200). Anything else falls through to prefix, then keyword, then default. */
const SKU_IMAGE_MAP: Record<string, string> = {
  "LF-001": IMG.bridalRed,
  "LF-002": IMG.bridalCrimson,
  "BF-LH-002": IMG.bridalCrimson,
  "BF-LH-003": IMG.bridalRed,
  "BF-LH-004": IMG.siderRose,
  "BF-LH-005": IMG.siderRose,
  "BF-LH-006": IMG.siderRose,
  "BF-LH-007": IMG.siderLavender,
  "BF-LH-008": IMG.siderLavender,
  "BF-LH-009": IMG.siderLavender,
  "BF-SH-003": IMG.bandhgalaNavy,
  "BF-IW-002": IMG.couple,
  "BF-KD-003": IMG.siderRose,
  "BF-GW-002": IMG.preWeddingBlue,
};

/** SKU prefix (the part before the running number, e.g. "BF-EG") -> photo. */
const PREFIX_IMAGE_MAP: Record<string, string> = {
  "LF": IMG.bridalRed,
  "BF-LH": IMG.bridalRed,
  "BF-SL": IMG.siderLavender,
  "SH": IMG.bandhgalaIvory,
  "BF-SH": IMG.bandhgalaIvory,
  "BF-EG": IMG.engagementGown,
  "BF-PG": IMG.preWeddingBlue,
  "GW": IMG.preWeddingGown,
  "BF-GW": IMG.preWeddingGown,
  "BF-MG": IMG.maternity,
  "BF-NB": IMG.blazer,
  "BF-DB": IMG.doubleBreasted,
  "BF-TX": IMG.tuxedo,
  "IW": IMG.indoWestern,
  "BF-IW": IMG.indoWestern,
  "BF-KD": IMG.couple,
  "BF-CP": IMG.couple,
  "BF-HM": IMG.haldi,
  "BF-JW": IMG.jewelleryChoker,
};

/** Name/category keyword fallbacks, most specific first. */
const KEYWORD_IMAGE_MAP: Array<[string, string]> = [
  ["double breasted", IMG.doubleBreasted],
  ["double-breasted", IMG.doubleBreasted],
  ["blazer", IMG.blazer],
  ["tuxedo", IMG.tuxedo],
  ["bandhgala", IMG.bandhgalaIvory],
  ["jodhpuri", IMG.bandhgalaIvory],
  ["sherwani", IMG.bandhgalaIvory],
  ["achkan", IMG.indoWestern],
  ["maternity", IMG.maternity],
  ["engagement", IMG.engagementGown],
  ["pre-wedding gown", IMG.preWeddingBlue],
  ["gown", IMG.preWeddingGown],
  ["couple", IMG.couple],
  ["haldi", IMG.haldi],
  ["mehendi", IMG.haldi],
  ["mehndi", IMG.haldi],
  ["kundan", IMG.jewelleryKundan],
  ["choker", IMG.jewelleryNeck],
  ["jewellery", IMG.jewelleryChoker],
  ["sider", IMG.siderLavender],
  ["bridal", IMG.bridalCrimson],
  ["lehenga", IMG.bridalRed],
  ["indo-western", IMG.indoWestern],
];

const DEFAULT_IMAGE = IMG.couple;

/**
 * Returns a curated photo URL for an outfit.
 * Order: exact SKU -> SKU prefix -> name/category keyword -> default.
 * Pass the category together with the name (e.g. `${name} ${category}`) for best keyword matching.
 */
export function getCuratedCostumeImage(code?: string, name?: string): string {
  if (code) {
    const upper = code.trim().toUpperCase();
    if (SKU_IMAGE_MAP[upper]) return SKU_IMAGE_MAP[upper];
    const m = upper.match(/^((?:BF-)?[A-Z]+)-\d/);
    if (m && PREFIX_IMAGE_MAP[m[1]]) return PREFIX_IMAGE_MAP[m[1]];
  }

  if (name) {
    const lower = name.toLowerCase();
    for (const [key, url] of KEYWORD_IMAGE_MAP) {
      if (lower.includes(key)) return url;
    }
  }

  return DEFAULT_IMAGE;
}
