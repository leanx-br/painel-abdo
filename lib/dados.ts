import { ESCOPO_ANALYTICS, ESCOPO_SEARCH_CONSOLE, obterTokenGoogle } from "./google-auth.ts";
import { ehMarca, nomeIA, type Periodo } from "./util.ts";

// Identificadores públicos (não são segredo); credenciais ficam no ambiente.
const GA4_PROPRIEDADE = process.env.GA4_PROPERTY_ID ?? "560041675";
const GSC_SITE = process.env.GSC_SITE_URL ?? "https://www.abdo.com.br/";

export interface Par { atual: number; anterior: number }
export interface Linha { nome: string; valor: number; extra?: number }
export interface Consulta { consulta: string; cliques: number; impressoes: number; posicao: number }
export interface DiaSerie { data: string; a: number; b: number }

export interface DadosPainel {
  ga: {
    usuarios: Par; sessoes: Par; visualizacoes: Par; conversoes: Par;
    porDia: DiaSerie[]; // a = sessões, b = conversões
    canais: Linha[]; // valor = sessões, extra = conversões
    ia: Linha[]; // por assistente: valor = sessões, extra = conversões
    iaTotal: Par;
    paginas: Linha[];
  };
  gsc: {
    cliques: Par; impressoes: Par; posicao: Par;
    porDia: DiaSerie[]; // a = cliques, b = impressões
    marca: { cliques: number; impressoes: number };
    semMarca: { cliques: number; impressoes: number };
    oportunidades: Consulta[];
    paginas: Linha[];
  };
}

interface GaLinha { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }

async function ga(body: object): Promise<GaLinha[]> {
  const token = await obterTokenGoogle(ESCOPO_ANALYTICS);
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${GA4_PROPRIEDADE}:runReport`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`GA4 falhou (${r.status}): ${(await r.text()).slice(0, 300)}`);
  return ((await r.json()) as { rows?: GaLinha[] }).rows ?? [];
}

interface GscLinha { keys?: string[]; clicks?: number; impressions?: number; position?: number }

async function gsc(inicio: string, fim: string, dimensions: string[] = [], rowLimit = 1000): Promise<GscLinha[]> {
  const token = await obterTokenGoogle(ESCOPO_SEARCH_CONSOLE);
  const r = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: inicio, endDate: fim, dimensions, rowLimit, dataState: "all" }),
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!r.ok) throw new Error(`Search Console falhou (${r.status}): ${(await r.text()).slice(0, 300)}`);
  return ((await r.json()) as { rows?: GscLinha[] }).rows ?? [];
}

const n = (v?: string) => Number(v ?? 0) || 0;
const dim = (l: GaLinha, i: number) => l.dimensionValues?.[i]?.value ?? "";
const met = (l: GaLinha, i: number) => n(l.metricValues?.[i]?.value);
const dataIso = (s: string) => (s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s);

async function dadosGa(p: Periodo): Promise<DadosPainel["ga"]> {
  const ranges = [
    { startDate: p.inicio, endDate: p.fim },
    { startDate: p.inicioAnterior, endDate: p.fimAnterior },
  ];
  const [totais, dias, canais, origens, paginas] = await Promise.all([
    ga({ dateRanges: ranges, metrics: ["activeUsers", "sessions", "screenPageViews", "keyEvents"].map((name) => ({ name })) }),
    ga({
      dateRanges: [ranges[0]], dimensions: [{ name: "date" }],
      metrics: [{ name: "sessions" }, { name: "keyEvents" }], orderBys: [{ dimension: { dimensionName: "date" } }], limit: 400,
    }),
    ga({
      dateRanges: [ranges[0]], dimensions: [{ name: "sessionDefaultChannelGroup" }],
      metrics: [{ name: "sessions" }, { name: "keyEvents" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    }),
    // Origem nos dois períodos: a API devolve a coluna dateRange como 2ª dimensão.
    ga({ dateRanges: ranges, dimensions: [{ name: "sessionSource" }], metrics: [{ name: "sessions" }, { name: "keyEvents" }], limit: 500 }),
    ga({
      dateRanges: [ranges[0]], dimensions: [{ name: "pagePath" }],
      metrics: [{ name: "screenPageViews" }], orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }], limit: 12,
    }),
  ]);

  const atual = totais.find((l) => dim(l, 0) !== "date_range_1") ?? {};
  const ant = totais.find((l) => dim(l, 0) === "date_range_1") ?? {};
  const par = (i: number): Par => ({ atual: met(atual, i), anterior: met(ant, i) });

  const ia = new Map<string, Linha>();
  const iaTotal = { atual: 0, anterior: 0 };
  for (const l of origens) {
    const nome = nomeIA(dim(l, 0));
    if (!nome) continue;
    if (dim(l, 1) === "date_range_1") { iaTotal.anterior += met(l, 0); continue; }
    iaTotal.atual += met(l, 0);
    const v = ia.get(nome) ?? { nome, valor: 0, extra: 0 };
    ia.set(nome, { nome, valor: v.valor + met(l, 0), extra: (v.extra ?? 0) + met(l, 1) });
  }

  return {
    usuarios: par(0), sessoes: par(1), visualizacoes: par(2), conversoes: par(3),
    porDia: dias.map((l) => ({ data: dataIso(dim(l, 0)), a: met(l, 0), b: met(l, 1) })),
    canais: canais.map((l) => ({ nome: dim(l, 0), valor: met(l, 0), extra: met(l, 1) })),
    ia: [...ia.values()].sort((a, b) => b.valor - a.valor),
    iaTotal,
    paginas: paginas.map((l) => ({ nome: dim(l, 0), valor: met(l, 0) })),
  };
}

async function dadosGsc(p: Periodo): Promise<DadosPainel["gsc"]> {
  const [tot, totAnt, dias, consultas, paginas] = await Promise.all([
    gsc(p.inicio, p.fim),
    gsc(p.inicioAnterior, p.fimAnterior),
    gsc(p.inicio, p.fim, ["date"], 500),
    gsc(p.inicio, p.fim, ["query"], 1000),
    gsc(p.inicio, p.fim, ["page"], 12),
  ]);
  const par = (campo: "clicks" | "impressions" | "position"): Par => ({
    atual: tot[0]?.[campo] ?? 0, anterior: totAnt[0]?.[campo] ?? 0,
  });
  const soma = (ls: GscLinha[]) => ({
    cliques: ls.reduce((s, l) => s + (l.clicks ?? 0), 0),
    impressoes: ls.reduce((s, l) => s + (l.impressions ?? 0), 0),
  });
  const q = (l: GscLinha) => l.keys?.[0] ?? "";
  const semMarca = consultas.filter((l) => !ehMarca(q(l)));

  return {
    cliques: par("clicks"), impressoes: par("impressions"), posicao: par("position"),
    porDia: dias.map((l) => ({ data: q(l), a: l.clicks ?? 0, b: l.impressions ?? 0 })).sort((a, b) => a.data.localeCompare(b.data)),
    marca: soma(consultas.filter((l) => ehMarca(q(l)))),
    semMarca: soma(semMarca),
    oportunidades: [...semMarca]
      .sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0))
      .slice(0, 15)
      .map((l) => ({ consulta: q(l), cliques: l.clicks ?? 0, impressoes: l.impressions ?? 0, posicao: l.position ?? 0 })),
    paginas: paginas.map((l) => ({ nome: q(l).replace(/^https?:\/\/[^/]+/, "") || "/", valor: l.clicks ?? 0, extra: l.impressions ?? 0 })),
  };
}

export async function carregarPainel(p: Periodo): Promise<DadosPainel> {
  const [g, s] = await Promise.all([dadosGa(p), dadosGsc(p)]);
  return { ga: g, gsc: s };
}
