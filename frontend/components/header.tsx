"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/lib/session";
import { Icon, type IconName } from "./icon";
import { Logo } from "./logo";

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Chat", icon: "chat" },
  { href: "/orders", label: "Orders", icon: "receipt" },
  { href: "/profile", label: "Profile", icon: "user" },
];

const ITEM = "flex h-11 min-w-10 items-center justify-center gap-1.5 rounded-lg px-2 font-semibold";

export function Header() {
  const pathname = usePathname();

  return (
    <header className="flex shrink-0 items-center justify-between gap-2 bg-turmeric px-3 py-1.5 sm:px-5">
      <Link href="/" aria-label="Twiggy Genie, go to chat">
        <Logo />
      </Link>
      <nav aria-label="Main" className="flex items-center sm:gap-1">
        {LINKS.map(({ href, label, icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`${ITEM} ${pathname === href ? "bg-ink text-white" : "hover:bg-ink/10"}`}
          >
            <Icon name={icon} />
            <span className="max-sm:sr-only">{label}</span>
          </Link>
        ))}
        <button type="button" onClick={() => signOut()} className={`${ITEM} hover:bg-ink/10`}>
          <Icon name="logout" />
          <span className="max-sm:sr-only">Log out</span>
        </button>
      </nav>
    </header>
  );
}
