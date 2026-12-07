import { createSign } from "node:crypto";

/**
 * Autenticação server-side nas APIs do Google (GA4 Data API e Search Console)
 * via service account, sem dependências externas: monta o JWT RS256 com
 * node:crypto e troca por um access token no endpoint OAuth2.
 *
 * Credenciais SEMPRE via variáveis de ambiente — nunca chegam ao navegador:
 *  - GOOGLE_SERVICE_ACCOUNT_EMAIL: e-mail da service account
 *  - GOOGLE_SERVICE_ACCOUNT_KEY: chave privada PEM (aceita "\n" escapado)
 */

const TOKEN_URL = "https://oauth2.googleapis.com/token";

export const ESCOPO_ANALYTICS = "https://www.googleapis.com/auth/analytics.readonly";
export const ESCOPO_SEARCH_CONSOLE = "https://www.googleapis.com/auth/webmasters.readonly";

interface TokenCacheado {
  token: string;
  expiraEm: number; // epoch ms
}

const cacheTokens = new Map<string, TokenCacheado>();

export function credenciaisGooglePresentes(): boolean {
  return Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_SERVICE_ACCOUNT_KEY,
  );
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

function chavePrivada(): string {
  const bruta = process.env.GOOGLE_SERVICE_ACCOUNT_KEY ?? "";
  // Em painéis de deploy a chave costuma ser colada com \n literais.
  return bruta.includes("\\n") ? bruta.replace(/\\n/g, "\n") : bruta;
}

/**
 * Access token para o escopo pedido, com cache em memória até 1 min antes de
 * expirar. Lança erro descritivo se as credenciais estiverem ausentes/ inválidas.
 */
export async function obterTokenGoogle(escopo: string): Promise<string> {
  // No GitHub Actions o token vem pronto da federação de identidade (sem chave guardada).
  if (process.env.GOOGLE_ACCESS_TOKEN) return process.env.GOOGLE_ACCESS_TOKEN;
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  if (!email || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
    throw new Error(
      "Credenciais Google ausentes: defina GOOGLE_SERVICE_ACCOUNT_EMAIL e GOOGLE_SERVICE_ACCOUNT_KEY.",
    );
  }

  const cacheado = cacheTokens.get(escopo);
  if (cacheado && cacheado.expiraEm > Date.now() + 60_000) return cacheado.token;

  const agora = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      iss: email,
      scope: escopo,
      aud: TOKEN_URL,
      iat: agora,
      exp: agora + 3600,
    }),
  );

  const assinatura = createSign("RSA-SHA256")
    .update(`${header}.${payload}`)
    .sign(chavePrivada(), "base64url");

  const jwt = `${header}.${payload}.${assinatura}`;

  const resposta = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!resposta.ok) {
    const corpo = await resposta.text().catch(() => "");
    throw new Error(`Falha ao autenticar no Google (${resposta.status}): ${corpo.slice(0, 300)}`);
  }

  const dados = (await resposta.json()) as { access_token?: string; expires_in?: number };
  if (!dados.access_token) throw new Error("Google não retornou access_token.");

  cacheTokens.set(escopo, {
    token: dados.access_token,
    expiraEm: Date.now() + (dados.expires_in ?? 3600) * 1000,
  });

  return dados.access_token;
}
