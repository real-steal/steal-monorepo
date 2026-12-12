import HistoryList from "@/components/HistoryList";
import SiteNav from "@/components/SiteNav";

export const metadata = { title: "Histórico de testes · Steal" };

export default function HistoricoPage() {
  return (
    <>
      <SiteNav />
      <main id="conteudo" className="run theme-paper" tabIndex={-1}>
        <div className="wrap">
          <HistoryList />
        </div>
      </main>
    </>
  );
}
