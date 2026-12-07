// Funções puras do painel (sem rede), testadas em util.test.ts.

export const DIAS_PERMITIDOS = [28, 90, 365] as const;
export type Dias = (typeof DIAS_PERMITIDOS)[number];

export interface Periodo {
  dias: Dias;
  inicio: string;
  fim: string;
  inicioAnterior: string;
  fimAnterior: string;
}

const DIA_MS = 86_400_000;

export function hojeSP(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

export function somarDias(data: string, dias: number): string {
  return new Date(new Date(`${data}T12:00:00Z`).getTime() + dias * DIA_MS).toISOString().slice(0, 10);
}

export function lerDias(valor: unknown): Dias {
  const n = Number(valor);
  return (DIAS_PERMITIDOS as readonly number[]).includes(n) ? (n as Dias) : 90;
}

/** Período que termina ontem (dados de hoje ainda são parciais) + período anterior de mesma duração. */
export function resolverPeriodo(dias: Dias, hoje = hojeSP()): Periodo {
  const fim = somarDias(hoje, -1);
  const inicio = somarDias(fim, -(dias - 1));
  const fimAnterior = somarDias(inicio, -1);
  return { dias, inicio, fim, inicioAnterior: somarDias(fimAnterior, -(dias - 1)), fimAnterior };
}

export function variacao(atual: number, anterior: number | null): number | null {
  if (anterior === null || anterior === 0) return null;
  return ((atual - anterior) / anterior) * 100;
}

/** Busca com o nome do escritório ou dos sócios (não é oportunidade nova). */
const MARCA = /\babdo\b|\bbdo advogad|diniz|jamil|nadia maria/i;
export const ehMarca = (consulta: string) => MARCA.test(consulta);

/** Origens de sessão que são assistentes de IA. */
const IA = /chatgpt|openai|perplexity|gemini|bard|copilot|claude|anthropic|deepseek|meta\.ai|grok/i;
export function nomeIA(origem: string): string | null {
  const m = origem.match(IA);
  if (!m) return null;
  const k = m[0].toLowerCase();
  if (k === "openai" || k === "chatgpt") return "ChatGPT";
  if (k === "bard" || k === "gemini") return "Gemini";
  if (k === "anthropic" || k === "claude") return "Claude";
  return { perplexity: "Perplexity", copilot: "Copilot", deepseek: "DeepSeek", "meta.ai": "Meta AI", grok: "Grok" }[k] ?? m[0];
}
