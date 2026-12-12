import Link from 'next/link';

export default function SiteNav() {
  return (
    <header className="nav theme-paper">
      <div className="wrap nav__in">
        <Link href="/" className="logo" aria-label="Steal, início">
          steal<i aria-hidden />
        </Link>
        <nav className="nav__links" aria-label="Seções">
          <Link href="/#como-funciona">Como funciona</Link>
          <Link href="/#personas">Montar teste</Link>
          <Link href="/#regras">Regras das lojas</Link>
        </nav>
        <div className="nav__cta">
          <Link href="/historico" className="textlink">Histórico</Link>
          <Link href="/replay" className="textlink">Replay</Link>
          <Link href="/#personas" className="pill pill--sm">
            Novo teste
          </Link>
        </div>
      </div>
      <span className="nav__progress" aria-hidden />
    </header>
  );
}
