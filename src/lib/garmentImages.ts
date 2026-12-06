/**
 * Curated high-resolution royalty-free Indian wedding & pre-wedding couple photography.
 * Specifically tailored for Barnali Fashion — Indian Wedding & Pre-Wedding Couple Outfits Rental Studio.
 * When a custom photo is uploaded in the boutique, that uploaded photo takes precedence.
 */

// Verified HTTP 200 Unsplash CDN photography for Indian Wedding & Pre-Wedding Couple Outfits (शादी के जोड़े)
const SKU_IMAGE_MAP: Record<string, string> = {
  // Bridal Wedding Lehengas (दुल्हन का लहंगा)
  "LF-001": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80",
  "LF-002": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80",
  "BF-LH-002": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80",
  "BF-LH-003": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80",
  "BF-LH-004": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80",
  "BF-LH-005": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80",
  "BF-LH-006": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80",
  "BF-LH-007": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
  "BF-LH-008": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
  "BF-LH-009": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",

  // Groom Wedding Sherwanis (दूल्हे की शेरवानी)
  "SH-001": "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80",
  "BF-SH-001": "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80",
  "BF-SH-002": "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80",
  "BF-SH-003": "https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=800&q=80",
  "BF-SH-004": "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80",
  "BF-SH-005": "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80",
  "BF-SH-006": "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80",

  // Pre-Wedding Shoot Sets (प्री-वेडिंग फोटोशूट जोड़े)
  "GW-001": "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80",
  "BF-GW-001": "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80",
  "BF-GW-002": "https://images.unsplash.com/photo-1532712938310-34cb3982ef74?auto=format&fit=crop&w=800&q=80",
  "BF-KD-001": "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=800&q=80",
  "BF-KD-002": "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=800&q=80",
  "BF-KD-003": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80",
  "BF-KD-004": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80",

  // Sangeet & Reception Couple Joda (संगीत/रिसेप्शन जोड़ा)
  "IW-001": "https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=800&q=80",
  "BF-IW-001": "https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=800&q=80",
  "BF-IW-002": "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=800&q=80",
  "BF-IW-003": "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=800&q=80",

  // Haldi & Mehendi Couple Joda (हल्दी/मेहंदी जोड़ा)
  "BF-IW-004": "https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=800&q=80",
  "BF-IW-005": "https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=800&q=80",
  "BF-IW-006": "https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=800&q=80",

  // Wedding Mandap Saree Joda (मंडप सिल्क साड़ी जोड़ा)
  "SR-001": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
  "BF-SR-001": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
  "BF-SR-002": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
  "BF-SR-003": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
  "BF-SR-004": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",

  // Bridal Kundan Jewellery Set (दुल्हन ब्राइडल सेट)
  "BF-JW-001": "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80",
  "BF-JW-002": "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=800&q=80",
  "BF-JW-003": "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=800&q=80",
  "BF-JW-004": "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80",
};

/** Category keyword matching fallbacks for Wedding & Pre-Wedding Couple Outfits */
const CATEGORY_IMAGE_MAP: Record<string, string> = {
  // Couple Sets
  "couple": "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=800&q=80",
  "joda": "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=800&q=80",
  "pre-wedding": "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80",
  "shoot": "https://images.unsplash.com/photo-1532712938310-34cb3982ef74?auto=format&fit=crop&w=800&q=80",
  "haldi": "https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=800&q=80",
  "mehendi": "https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=800&q=80",
  "sangeet": "https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=800&q=80",
  "reception": "https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=800&q=80",
  
  // Bridal
  "lehenga": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80",
  "bridal": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80",
  "saree": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
  "mandap": "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80",
  "jewellery": "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80",
  "kundan": "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=800&q=80",
  "choker": "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=800&q=80",

  // Groom
  "sherwani": "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80",
  "groom": "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80",
  "achkan": "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=800&q=80",
};

/** Default luxury Indian wedding couple photography fallback */
const DEFAULT_COUPLE_IMAGE =
  "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=800&q=80";

/**
 * Returns a curated, high-resolution royalty-free image URL for wedding couple sets.
 * Matches exact SKU first, then name/category keywords, then default luxury wedding couple attire.
 */
export function getCuratedCostumeImage(code?: string, name?: string): string {
  if (code) {
    const upper = code.trim().toUpperCase();
    if (SKU_IMAGE_MAP[upper]) return SKU_IMAGE_MAP[upper];

    // Check SKU prefix
    if (upper.startsWith("LF-") || upper.includes("-LH-")) return SKU_IMAGE_MAP["LF-001"];
    if (upper.startsWith("SH-") || upper.includes("-SH-")) return SKU_IMAGE_MAP["SH-001"];
    if (upper.startsWith("GW-") || upper.includes("-GW-")) return SKU_IMAGE_MAP["GW-001"];
    if (upper.startsWith("SR-") || upper.includes("-SR-")) return SKU_IMAGE_MAP["SR-001"];
    if (upper.startsWith("IW-") || upper.includes("-IW-")) return SKU_IMAGE_MAP["IW-001"];
    if (upper.startsWith("JW-") || upper.includes("-JW-")) return SKU_IMAGE_MAP["BF-JW-001"];
    if (upper.startsWith("KD-") || upper.includes("-KD-")) return SKU_IMAGE_MAP["BF-KD-001"];
  }

  if (name) {
    const lower = name.toLowerCase();
    for (const [key, url] of Object.entries(CATEGORY_IMAGE_MAP)) {
      if (lower.includes(key)) return url;
    }
  }

  return DEFAULT_COUPLE_IMAGE;
}
