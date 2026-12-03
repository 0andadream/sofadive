import Link from "next/link";

export function Header() {
  return (
    <header className="wrap top">
      <Link href="/" className="logo" aria-label="Sofadive home">
        <i aria-hidden /> Sofadive
      </Link>
      <nav className="nav">
        <Link href="/scan">Scan</Link>
        <Link href="/scan#gifts" className="hide-sm">GiftBox</Link>
        <Link href="/scan" className="btn sm">Dive in</Link>
      </nav>
    </header>
  );
}
