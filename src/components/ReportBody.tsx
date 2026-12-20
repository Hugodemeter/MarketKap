import type { ReactNode } from "react";

/**
 * Affichage de la note de recherche (Markdown limité : titres ##/###, paragraphes, listes, **gras**, _italique_, liens).
 * Aucun HTML brut n'est interprété : tout passe par des éléments React, les liens doivent être en http(s).
 */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*|(?<![\w])_([^_]+)_(?![\w])/g;
  let last = 0, i = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1]) out.push(<a key={k} href={m[2]} target="_blank" rel="noopener noreferrer nofollow">{inline(m[1], k)}</a>);
    else if (m[3]) out.push(<b key={k}>{inline(m[3], k)}</b>);
    else out.push(<em key={k}>{m[4]}</em>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function ReportBody({ md }: { md: string }) {
  const blocks: ReactNode[] = [];
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let para: string[] = [], list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    const k = `b${blocks.length}`;
    if (para.length) { blocks.push(<p key={k}>{inline(para.join(" "), k)}</p>); para = []; }
    if (list) { const items = list.items.map((t, j) => <li key={j}>{inline(t, `${k}-${j}`)}</li>); blocks.push(list.ordered ? <ol key={`${k}l`}>{items}</ol> : <ul key={`${k}l`}>{items}</ul>); list = null; }
  };
  for (const raw of lines) {
    const l = raw.trimEnd();
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    const li = l.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
    if (!l.trim()) { flush(); continue; }
    if (h) { flush(); const k = `h${blocks.length}`; blocks.push(h[1].length <= 2 ? <h3 key={k}>{inline(h[2], k)}</h3> : <h4 key={k}>{inline(h[2], k)}</h4>); continue; }
    if (li) {
      if (para.length) flush();
      const ordered = !!li[1];
      if (list && list.ordered !== ordered) flush();
      (list ??= { ordered, items: [] }).items.push(li[2]);
      continue;
    }
    if (list) { if (/^\s{2,}/.test(raw)) { list.items[list.items.length - 1] += ` ${l.trim()}`; continue; } flush(); }
    para.push(l.trim());
  }
  flush();
  return <div className="rp">{blocks}</div>;
}
