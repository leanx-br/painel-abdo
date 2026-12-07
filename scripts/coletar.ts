// Roda no GitHub Actions (diário): puxa GA4 + Search Console, junta as medições
// de IA e grava docs/dados.json cifrado com PAINEL_CHAVE.
import { readFile, writeFile } from "node:fs/promises";
import { carregarPainel } from "../lib/dados.ts";
import { cifrar } from "../lib/cripto.ts";
import { DIAS_PERMITIDOS, resolverPeriodo } from "../lib/util.ts";

const comChave = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
const faltando = [...(process.env.GOOGLE_ACCESS_TOKEN || comChave ? [] : ["GOOGLE_ACCESS_TOKEN"]), "PAINEL_CHAVE"].filter((v) => !process.env[v]);
if (faltando.length) {
  console.error(`Faltam variáveis: ${faltando.join(", ")}`);
  process.exit(1);
}

const periodos: Record<string, unknown> = {};
for (const dias of DIAS_PERMITIDOS) {
  const p = resolverPeriodo(dias);
  periodos[dias] = { periodo: p, ...(await carregarPainel(p)) };
}
const ia = JSON.parse(await readFile(new URL("../data/ia-medicoes.json", import.meta.url), "utf8"));

const pacote = { atualizadoEm: new Date().toISOString(), periodos, ia: ia.medicoes };
const env = await cifrar(JSON.stringify(pacote), process.env.PAINEL_CHAVE!);
await writeFile(new URL("../docs/dados.json", import.meta.url), JSON.stringify(env));
console.log(`docs/dados.json atualizado (${Object.keys(periodos).join(", ")} dias)`);
