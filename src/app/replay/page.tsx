import SiteNav from "@/components/SiteNav";
import ReplayRun from "@/components/ReplayRun";

export const metadata = { title: "Replay gravado · Steal" };

export default function ReplayPage() {
  return (
    <>
      <SiteNav />
      <main id="conteudo" className="run theme-paper" tabIndex={-1}>
        <div className="wrap">
          <ReplayRun />
        </div>
      </main>
    </>
  );
}
