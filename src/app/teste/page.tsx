import { Suspense } from "react";
import SiteNav from "@/components/SiteNav";
import TestEmpty from "@/components/TestEmpty";
import TestRun from "@/components/TestRun";
import { parseTestQuery } from "@/lib/test-url";

export default function TestePage({ searchParams }: PageProps<"/teste">) {
  return (
    <>
      <SiteNav />
      <main id="conteudo" className="run theme-paper" tabIndex={-1}>
        <div className="wrap">
          <Suspense fallback={<p className="small">Carregando o teste…</p>}>
            <Run searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function Run({ searchParams }: { searchParams: PageProps<"/teste">["searchParams"] }) {
  const q = parseTestQuery(await searchParams);
  if (!q.ok) return <TestEmpty reason={q.reason} />;
  return <TestRun storeId={q.storeId} personaId={q.personaId} runId={q.runId} />;
}
