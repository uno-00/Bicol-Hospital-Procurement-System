/** Local hospital photography for the staff sign-in hero (bundled under /public). */
export interface LoginHeroImage {
  src: string;
  alt: string;
  caption: string;
}

export const LOGIN_HERO_IMAGES: LoginHeroImage[] = [
  {
    src: "/images/login/hero-1.jpg",
    alt: "Modern regional hospital building with glass facade and landscaped entrance",
    caption: "Every purchase traced from plan to payment.",
  },
  {
    src: "/images/login/hero-4.jpg",
    alt: "Hospital exterior with emergency and outpatient services at dusk",
    caption: "Planning, budget, bidding and awards in one record.",
  },
  {
    src: "/images/login/hero-6.jpg",
    alt: "Hospital pharmacy and clinical supply preparation area",
    caption: "Sealed bids, documented openings, permanent audit evidence.",
  },
];

/** Stable per calendar day — same index on server and client (no hydration mismatch). */
export function loginHeroIndexForDate(isoDate: string, count = LOGIN_HERO_IMAGES.length): number {
  if (count <= 0) {
    return 0;
  }

  let hash = 0;

  for (const char of isoDate.slice(0, 10)) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }

  return hash % count;
}

export function loginHeroForIndex(index: number): LoginHeroImage {
  return LOGIN_HERO_IMAGES[index] ?? LOGIN_HERO_IMAGES[0];
}
