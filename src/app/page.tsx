import Chat from '@/components/Chat';

export default function Home() {
  return (
    <main className="wrap">
      <header className="app-header">
        <h1>Simulador de Agentes</h1>
        <p>Teste seu agente de atendimento com clientes simulados antes de ir ao ar.</p>
      </header>
      <Chat />
    </main>
  );
}
