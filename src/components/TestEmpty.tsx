import Link from 'next/link';

export default function TestEmpty({ reason }: { reason: 'store' | 'persona' }) {
  const what = reason === 'store' ? 'uma loja válida' : 'uma persona válida';
  return (
    <div className="empty">
      <p className="eyebrow">{reason === 'store' ? 'Loja não encontrada' : 'Persona não encontrada'}</p>
      <h1>Este teste não tem {what}.</h1>
      <p className="lead">O link pode estar incompleto. Escolha a loja e a persona para começar um teste novo.</p>
      <Link href="/#personas" className="pill">
        Montar teste
      </Link>
    </div>
  );
}
