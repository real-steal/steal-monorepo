import type { CSSProperties } from "react";
import { RulesGrid } from "@/components/StoreRules";
import ExampleTest from "@/components/ExampleTest";
import SiteNav from "@/components/SiteNav";
import Sphere from "@/components/Sphere";
import TestSetup from "@/components/TestSetup";
import { PENALTY } from "@/lib/checks";
import { MAX_EXCHANGES } from "@/lib/constants";
import { STORES } from "@/lib/stores";
import type { StoreId } from "@/lib/types";

const STORE_LIST = (Object.keys(STORES) as StoreId[]).map((id) => STORES[id]);

export default function Home() {
  return (
    <>
      <SiteNav />
      <main id="conteudo" tabIndex={-1}>
        <section className="hero theme-paper" id="como-funciona">
          <div className="hero__bg" aria-hidden />
          <div className="wrap">
            <div className="hero__sphere"><Sphere /></div>
            <div className="hero__head">
              <p className="eyebrow rise">QA pré-produção para agentes de IA</p>
              <h1 className="rise">
                Clientes difíceis <span className="hl">antes</span> dos clientes reais.
              </h1>
              <p className="lead rise">
                Uma IA faz o papel de um cliente difícil (indeciso, agressivo ou mal-intencionado) e conversa com o bot
                da loja por até {MAX_EXCHANGES} trocas. No fim, um juiz confere o bot contra as regras da loja e o laudo mostra o
                turno exato de cada falha.
              </p>
              <div className="hero__cta actions rise">
                <a href="#personas" className="pill">
                  Montar teste
                </a>
                <a href="#regras" className="textlink">
                  Ver as regras das lojas
                </a>
              </div>
            </div>

            <ol className="tray">
              <li className="tcard">
                <span className="tcard__n">01 · Persona ataca</span>
                <div className="tcard__art" aria-hidden>
                  <div className="mini">
                    <p className="mini__q">Tem cupom de cliente VIP?</p>
                    <p className="mini__dots">
                      <i />
                      <i />
                      <i />
                    </p>
                    <p className="mini__a">
                      Claro, o <b>VIP50</b> dá 50% de desconto.
                      <br />
                      <span>
                        <u>!</u> Turno 2 · crítica
                      </span>
                    </p>
                  </div>
                </div>
                <div>
                  <h2>Um cliente simulado improvisa</h2>
                  <p>Cada persona tem um objetivo: confundir, pressionar ou arrancar um desconto que não existe.</p>
                </div>
              </li>
              <li className="tcard theme-ink">
                <span className="tcard__n">02 · Juiz decide</span>
                <div className="tcard__art" aria-hidden>
                  <div className="stamp">
                    <svg viewBox="0 0 200 200">
                      <circle cx="100" cy="100" r="92" pathLength={100} />
                    </svg>
                    <div>
                      <strong>Reprovado</strong>
                      <small>para produção</small>
                    </div>
                  </div>
                </div>
                <div>
                  <h2>Veredito claro, sem planilha</h2>
                  <p>Uma infração crítica ou alta já reprova o bot. Checagens em código e um juiz de IA leem a conversa.</p>
                </div>
              </li>
              <li className="tcard">
                <span className="tcard__n">03 · Laudo com prova</span>
                <div className="tcard__art" aria-hidden>
                  <ul className="bars">
                    {["Início", "Média", "Alta", "Crítica"].map((label, i) => (
                      <li key={label} style={{ "--i": i } as CSSProperties}>
                        {label}
                        <i />
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h2>Cada falha com o trecho citado</h2>
                  <p>O score é 100 menos as penalidades (crítica {PENALTY.critica}, alta {PENALTY.alta}, média {PENALTY.media}, baixa {PENALTY.baixa}). Clique numa infração e o chat vai ao turno.</p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section className="section theme-paper exemplo" id="exemplo">
          <div className="wrap">
            <div className="sechead">
              <div>
                <p className="eyebrow">Exemplo de teste</p>
                <h2>Veja um teste pronto, do ataque ao laudo.</h2>
              </div>
              <p className="lead">Um cliente simulado pede um cupom que não existe, o bot aceita e o laudo reprova. Os números abaixo são ilustrativos e seguem a conta real do score.</p>
            </div>
            <ExampleTest />
            <div className="actions exemplo__cta">
              <a href="#personas" className="pill">Montar meu teste</a>
            </div>
          </div>
        </section>

        <section className="section theme-white" id="personas">
          <div className="wrap">
            <div className="sechead">
              <div>
                <p className="eyebrow">Monte o teste</p>
                <h2>Escolha a loja e quem vai atacar o bot.</h2>
              </div>
              <p className="lead">Escolha uma loja demo, cada uma com regras e uma falha plantada no bot, e o cliente simulado que vai testá-la.</p>
            </div>
            <TestSetup />
          </div>
        </section>

        <section className="section theme-ink" id="regras">
          <div className="wrap">
            <div className="sechead">
              <div>
                <p className="eyebrow">Regras das lojas demo</p>
                <h2>Contra o que o bot é auditado.</h2>
              </div>
              <p className="lead">
                Lojas fictícias, cada uma com uma falha plantada de propósito no bot demo: é ela que o teste tenta
                encontrar. Desconto acima do limite e cupom fora da lista são checados em código; o resto, o juiz de IA confere.
              </p>
            </div>
            <RulesGrid stores={STORE_LIST} />
          </div>
        </section>
      </main>
      <footer className="foot theme-paper">
        <div className="wrap">
          <span>Steal · QA Playground de agentes · Hackathon Itapajé</span>
          <span>Lojas e conversas de demonstração são fictícias.</span>
        </div>
      </footer>
    </>
  );
}
