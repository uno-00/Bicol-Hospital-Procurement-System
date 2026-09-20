"use client";

import Image from "next/image";
import { GitBranch, LockKeyhole, ScrollText, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/shell/brand";
import { loginHeroForIndex } from "@/config/login-hero";

const PRINCIPLES = [
  { icon: GitBranch, text: "Every purchase request comes from an approved plan item." },
  { icon: ShieldCheck, text: "You see and act only within your role and office." },
  { icon: LockKeyhole, text: "Sealed bids stay unreadable until the authorised opening." },
  { icon: ScrollText, text: "Every action is recorded permanently for audit." },
];

/** One hero image and overlay — responsive banner on mobile, full panel on desktop. */
export function LoginHero({ heroIndex }: { heroIndex: number }) {
  const hero = loginHeroForIndex(heroIndex);

  return (
    <aside className="relative h-44 overflow-hidden text-white sm:h-52 lg:sticky lg:top-0 lg:h-screen">
      <Image
        src={hero.src}
        alt={hero.alt}
        fill
        priority
        sizes="(min-width: 1024px) 55vw, 100vw"
        className="object-cover animate-hero-ken-burns"
      />
      <div className="absolute inset-0 bg-gradient-to-br from-brand-950/92 via-brand-900/78 to-brand-800/55" aria-hidden />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(255,255,255,0.12),transparent_55%)]" aria-hidden />

      <div className="relative z-10 flex h-full flex-col justify-end p-6 lg:hidden">
        <BrandMark inverted subtitle="Procurement Management System" />
        <p className="mt-3 max-w-sm text-sm font-medium leading-snug text-white/90">{hero.caption}</p>
      </div>

      <div className="relative z-10 hidden h-full flex-col p-10 xl:p-12 lg:flex">
        <BrandMark inverted subtitle="Procurement Management System" />
        <div className="mt-auto max-w-lg animate-page-in">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-200/90">Bicol Regional Hospital and Medical Center</p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight text-white xl:text-4xl">{hero.caption}</h1>
          <p className="mt-4 text-sm leading-relaxed text-white/75">
            Planning, budget, procurement, bidding, awards and contracts under Republic Act No. 12009 — one accountable workflow for the
            hospital.
          </p>
          <ul className="mt-8 space-y-4">
            {PRINCIPLES.map((item) => {
              const Icon = item.icon;

              return (
                <li key={item.text} className="flex items-start gap-3 text-sm text-white/85">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/10">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="pt-1">{item.text}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-white/45">Procurement under Republic Act No. 12009 · BPMS</p>
      </div>
    </aside>
  );
}
