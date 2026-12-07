// AES-GCM com chave derivada por PBKDF2 (WebCrypto). A mesma conta roda no
// navegador (docs/index.html) para abrir os dados; mudou aqui, mude lá.

export const ITERACOES = 200_000;

export interface Envelope { v: 1; sal: string; iv: string; dados: string }

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");
const deB64 = (s: string) => new Uint8Array(Buffer.from(s, "base64"));

async function chave(senha: string, sal: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: sal, iterations: ITERACOES, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

export async function cifrar(texto: string, senha: string): Promise<Envelope> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chave(senha, sal), new TextEncoder().encode(texto));
  return { v: 1, sal: b64(sal), iv: b64(iv), dados: b64(new Uint8Array(cifrado)) };
}

export async function decifrar(env: Envelope, senha: string): Promise<string> {
  const claro = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: deB64(env.iv) }, await chave(senha, deB64(env.sal)), deB64(env.dados),
  );
  return new TextDecoder().decode(claro);
}
