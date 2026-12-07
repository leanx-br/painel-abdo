import { test } from "node:test";
import assert from "node:assert/strict";
import { cifrar, decifrar } from "./cripto.ts";

test("cifra e abre com a mesma chave", async () => {
  const env = await cifrar('{"a":1}', "chave-teste");
  assert.equal(await decifrar(env, "chave-teste"), '{"a":1}');
});

test("chave errada não abre", async () => {
  const env = await cifrar("segredo", "certa");
  await assert.rejects(decifrar(env, "errada"));
});
