import { test } from "node:test";
import assert from "node:assert/strict";
import { ehMarca, lerDias, nomeIA, resolverPeriodo, variacao } from "./util.ts";

test("período de 90 dias termina ontem e o anterior encosta nele", () => {
  const p = resolverPeriodo(90, "2026-12-07");
  assert.equal(p.fim, "2026-12-06");
  assert.equal(p.inicio, "2026-09-08");
  assert.equal(p.fimAnterior, "2026-09-07");
  assert.equal(p.inicioAnterior, "2026-06-10");
});

test("dias inválidos caem em 90", () => {
  assert.equal(lerDias("7"), 90);
  assert.equal(lerDias("365"), 365);
  assert.equal(lerDias(undefined), 90);
});

test("variação sem base é null", () => {
  assert.equal(variacao(10, 0), null);
  assert.equal(variacao(15, 10), 50);
});

test("classifica busca de marca", () => {
  assert.ok(ehMarca("abdo advogados novo hamburgo"));
  assert.ok(ehMarca("nadia maria koch abdo"));
  assert.ok(!ehMarca("advogado novo hamburgo"));
  assert.ok(!ehMarca("abdômen"));
});

test("reconhece origens de IA", () => {
  assert.equal(nomeIA("chatgpt.com"), "ChatGPT");
  assert.equal(nomeIA("perplexity.ai"), "Perplexity");
  assert.equal(nomeIA("gemini.google.com"), "Gemini");
  assert.equal(nomeIA("google"), null);
});
