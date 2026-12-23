import Link from "next/link";
import type { User } from "@/lib/auth";
import { getReviewCounts } from "@/lib/queries";
import { NavLink, SignOut } from "./nav";

export async function Shell({ user, children }: { user: User; children: React.ReactNode }) {
  const { due } = await getReviewCounts(user.id);
  return (
    <>
      <header className="top">
        <Link className="brand" href="/">
          Catchup
        </Link>
        <nav aria-label="Main">
          <NavLink href="/">Today</NavLink>
          <NavLink href="/map">Map</NavLink>
          <NavLink href="/review">{due ? `Review (${due})` : "Review"}</NavLink>
          <NavLink href="/stats">Stats</NavLink>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="foot">
        <span>{user.email}</span>
        {user.isOwner && (
          <>
            <Link href="/people">People</Link>
            <Link href="/runs">Runs</Link>
          </>
        )}
        <SignOut />
      </footer>
    </>
  );
}
