/**
 * Squelettes affichés instantanément au clic (loading.tsx), pendant que le serveur prépare la page.
 * Mêmes grilles que les vraies pages (.wrap, .dc-top, .dc-two, .panel) pour éviter tout saut à l'arrivée des données.
 */
const Bar = ({ w = "100%", h = 12, r = 6 }: { w?: number | string; h?: number; r?: number }) => <i className="sk" style={{ width: w, height: h, borderRadius: r }} />;

function Rows({ n = 6, logo = true }: { n?: number; logo?: boolean }) {
  return (
    <div className="sk-rows">
      {Array.from({ length: n }, (_, i) => (
        <div className="sk-row" key={i}>
          {logo && <Bar w={32} h={32} r={9} />}
          <span className="sk-col"><Bar w={`${45 + ((i * 17) % 30)}%`} /><Bar w="25%" h={9} /></span>
          <span className="sk-col r"><Bar w={56} /><Bar w={40} h={9} /></span>
        </div>
      ))}
    </div>
  );
}

function Panel({ title = true, rows = 5, logo = true }: { title?: boolean; rows?: number; logo?: boolean }) {
  return <section className="panel sk-panel">{title && <div className="phd"><Bar w={160} h={14} /></div>}<Rows n={rows} logo={logo} /></section>;
}

function Head({ title, sub }: { title?: string; sub?: boolean }) {
  return (
    <div className="sk-head">
      {title ? <h1>{title}</h1> : <Bar w={220} h={30} r={8} />}
      {sub && <Bar w={320} h={11} />}
    </div>
  );
}

export type SkeletonKind = "dashboard" | "list" | "stock" | "grid" | "chat" | "form";

export function PageSkeleton({ kind = "list", title }: { kind?: SkeletonKind; title?: string }) {
  return (
    <div className="wrap sk-page" aria-busy="true" aria-label="Chargement">
      {kind === "dashboard" && (
        <>
          <div className="mh only-m"><div className="mh-top"><Bar w={150} h={18} /><Bar w={40} h={40} r={99} /></div><Bar h={46} r={99} /><div className="sk-mh"><Bar w={190} h={42} r={8} /><Bar w={140} h={12} /><div className="sk-chart" /></div><Rows n={5} /></div>
          <div className="only-d">
          <div className="dc-top">
            <section className="panel sk-panel"><Bar w={120} h={11} /><Bar w={220} h={40} r={8} /><Bar w={140} h={12} /><div className="sk-chart" /></section>
            <Panel rows={5} />
          </div>
          <Bar h={44} r={12} />
          <div className="dc-two"><Panel rows={6} /><Panel rows={6} logo={false} /></div>
          </div>
        </>
      )}
      {kind === "list" && (<><Head title={title} sub /><div className="sk-cards">{[0, 1, 2].map((i) => <section key={i} className="panel sk-panel"><Bar w={90} h={10} /><Bar w={140} h={22} r={7} /><Bar w="60%" h={10} /></section>)}</div><Panel rows={8} /></>)}
      {kind === "grid" && (<><Head title={title} sub /><div className="sk-cards">{[0, 1, 2].map((i) => <section key={i} className="panel sk-panel"><Bar w={90} h={10} /><Bar w={140} h={22} r={7} /><Bar w="60%" h={10} /></section>)}</div><div className="dc-two"><Panel rows={6} /><Panel rows={6} /></div></>)}
      {kind === "stock" && (
        <>
          <div className="sk-stock-h"><Bar w={48} h={48} r={12} /><span className="sk-col"><Bar w={200} h={22} r={7} /><Bar w={90} h={10} /></span></div>
          <div className="sk-tabs">{[70, 64, 72, 56, 44, 80].map((w, i) => <Bar key={i} w={w} h={28} r={999} />)}</div>
          <div className="dc-top"><section className="panel sk-panel"><Bar w={160} h={34} r={8} /><div className="sk-chart tall" /></section><Panel rows={8} title={false} logo={false} /></div>
        </>
      )}
      {kind === "chat" && (<><Head title={title} /><div className="dc-top sk-chat"><Panel rows={6} title={false} /><section className="panel sk-panel">{[60, 40, 70, 35, 55].map((w, i) => <div key={i} className={i % 2 ? "sk-bub me" : "sk-bub"}><Bar w={`${w}%`} h={34} r={14} /></div>)}</section></div></>)}
      {kind === "form" && (<><Head title={title} /><Panel rows={4} logo={false} /><Panel rows={3} logo={false} /></>)}
    </div>
  );
}
