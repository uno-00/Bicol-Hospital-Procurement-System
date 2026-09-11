import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f6f8fa] px-4 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <Compass className="size-7" aria-hidden />
      </span>
      <p className="mt-4 text-sm font-semibold text-brand-700">404</p>
      <h1 className="mt-1 text-2xl font-semibold text-slate-900">We couldn&apos;t find that page</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">The link may be out of date, or the record may be outside your access. Records you are not allowed to see are not shown.</p>
      <div className="mt-6 flex gap-2">
        <Link href="/dashboard" className={buttonClasses("primary")}>
          Go to dashboard
        </Link>
        <Link href="/" className={buttonClasses("secondary")}>
          Sign in
        </Link>
      </div>
    </div>
  );
}
