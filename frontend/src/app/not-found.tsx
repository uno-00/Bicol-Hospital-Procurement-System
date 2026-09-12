import Link from "next/link";
import { BrandMark } from "@/components/shell/brand";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-[#f6f8fa] px-4">
      <header className="mx-auto flex h-16 w-full max-w-5xl items-center">
        <BrandMark />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 animate-page-in flex-col justify-center pb-24">
        <p className="text-sm font-medium tabular-nums text-slate-500">Error 404</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">We couldn&apos;t find that page</h1>
        <p className="mt-2 text-sm text-slate-600">The link may be out of date, or the record may be outside your access. Records you are not allowed to see are not shown.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/dashboard" className={buttonClasses("primary")}>
            Go to dashboard
          </Link>
          <Link href="/" className={buttonClasses("secondary")}>
            Sign in
          </Link>
        </div>
      </main>
    </div>
  );
}
