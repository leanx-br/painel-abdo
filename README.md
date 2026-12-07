# Painel ao vivo ABDO

Página estática no GitHub Pages (`docs/`). Todo dia às 06h (Brasília) o GitHub Actions
(`.github/workflows/atualizar.yml`) roda `npm run coletar`. Ele puxa GA4 e Search Console
pela conta de serviço, junta `data/ia-medicoes.json` e grava `docs/dados.json`
**cifrado** (AES-GCM).

O link para o cliente é `https://<usuario>.github.io/<repo>/#k=<PAINEL_CHAVE>`. A chave fica
depois do `#`, então não sai do navegador. Sem ela, os dados não abrem.

## Segredos do repositório (Settings → Secrets → Actions)
- `GOOGLE_SERVICE_ACCOUNT_EMAIL` / `GOOGLE_SERVICE_ACCOUNT_KEY`: conta de serviço com
  Leitor no GA4 (propriedade 560041675) e usuário no Search Console (https://www.abdo.com.br/)
- `PAINEL_CHAVE`: chave do link (trocar invalida o link antigo)

## Medição mensal nas IAs
Acrescente em `data/ia-medicoes.json`:
`{ "mes": "2026-12", "perguntas": 20, "citado": { "ChatGPT": 3, "Gemini": 1 } }`

Testes: `npm test`
