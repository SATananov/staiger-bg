"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { rememberStaffLocale } from "@/app/admin/staff-locale-actions";
import type { Locale } from "@/config/locales";

export function StaffAccessLink({ locale, label }: { locale: Locale; label: string }) {
  const router = useRouter();
  const href = `/admin?lang=${locale}`;

  return <Link
    className="staff-access-link"
    href={href}
    title={label}
    aria-label={label}
    onClick={(event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      void (async () => {
        try {
          await rememberStaffLocale(locale);
        } finally {
          router.push(href);
        }
      })();
    }}
  >
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      <path d="M12 14v3" />
    </svg>
    <span className="visually-hidden">{label}</span>
  </Link>;
}
