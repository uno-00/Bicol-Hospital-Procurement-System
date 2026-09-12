"use client";

import Link from "next/link";
import { BrandMark } from "@/components/shell/brand";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { RegistrationWizard } from "@/features/suppliers/registration-wizard";

/** Public supplier registration (docs/06 AUTH-03). Creates a pending registration for the BAC Secretariat. */
export default function SupplierRegisterPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#f6f8fa]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href={routes.portalLogin} className="rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600">
            <BrandMark subtitle="Supplier Portal" />
          </Link>
          <nav className="flex items-center gap-5" aria-label="Supplier portal">
            <span className="hidden sm:block">
              <TextLink href={routes.publicOpportunities}>Browse opportunities</TextLink>
            </span>
            <TextLink href={routes.portalLogin}>Already registered? Sign in</TextLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <RegistrationWizard />
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-1 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Bicol Regional Hospital and Medical Center · Supplier Portal</p>
          <p>Supplier accounts are separate from hospital staff accounts.</p>
        </div>
      </footer>
    </div>
  );
}
