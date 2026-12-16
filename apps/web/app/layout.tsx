import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "InternRadar LK", robots: { index: false, follow: false } };

const TABS = [
  ["/", "Interns"],
  ["/trainees", "Trainees"],
  ["/tracked", "Tracked"],
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-zinc-50 text-zinc-900">
        <header className="border-b border-zinc-200 bg-white">
          <nav className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
            <span className="font-semibold">InternRadar LK</span>
            {TABS.map(([href, label]) => (
              <Link key={href} href={href} className="text-sm text-zinc-600 hover:text-zinc-900">
                {label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
