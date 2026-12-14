import Link from 'next/link';

export default function SiteNav() {
  return (
    <header className="nav theme-paper">
      <div className="wrap nav__in">
        <Link href="/" className="logo" aria-label="Steel, início">
          steel<i aria-hidden />
        </Link>
        <nav className="nav__links" aria-label="Seções">
          <Link href="/#como-funciona">Como funciona</Link>
          <Link href="/#exemplo">Exemplo</Link>
          <Link href="/#personas">Montar teste</Link>
          <Link href="/#regras">Regras das lojas</Link>
        </nav>
        <div className="nav__cta actions">
          <Link href="/historico" className="textlink">Histórico</Link>
          <Link href="/#personas" className="pill pill--sm">
            Novo teste
          </Link>
        </div>
      </div>
      <span className="nav__progress" aria-hidden />
    </header>
  );
}
