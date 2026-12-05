import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMonto, calcularMontoArs, multiplicar, sumar } from "./numeros.ts";
import { addMeses } from "./meses.ts";
import { expandirCuotas, normalizarCategoria, validarMovimiento } from "./dominio.ts";
import { simular } from "./avalancha.ts";

test("parseMonto entiende formato AR y US", () => {
  assert.equal(parseMonto("1.234,56"), "1234.56");
  assert.equal(parseMonto("1234,5"), "1234.5");
  assert.equal(parseMonto("1,234.56"), "1234.56");
  assert.equal(parseMonto("$ 12.000"), "12000");
  assert.equal(parseMonto("1.234.567"), "1234567");
  assert.equal(parseMonto("12.50"), "12.5");
  assert.equal(parseMonto("-500"), "-500");
  assert.equal(parseMonto("(500)"), "-500");
  assert.equal(parseMonto("abc"), null);
  assert.equal(parseMonto(""), null);
});

test("montoArs exacto (sin errores de float)", () => {
  assert.equal(calcularMontoArs("10.10", "USD", "1215.5"), "12276.55");
  assert.equal(calcularMontoArs("0.1", "USD", "3"), "0.30");
  assert.equal(calcularMontoArs("-25", "USD", "1200.25"), "-30006.25");
  assert.equal(calcularMontoArs("1500", "ARS", null), "1500.00");
  assert.throws(() => calcularMontoArs("10", "USD", null));
  assert.equal(multiplicar("0.005", "1"), "0.01");
  assert.equal(sumar(["0.1", "0.2"]), "0.30");
});

test("addMeses cruza años", () => {
  assert.equal(addMeses("2026-11", 3), "2027-02");
  assert.equal(addMeses("2026-01", -1), "2025-12");
});

test("categoría vacía o desconocida → Sin Categorizar", () => {
  assert.equal(normalizarCategoria(""), "Sin Categorizar");
  assert.equal(normalizarCategoria(null), "Sin Categorizar");
  assert.equal(normalizarCategoria("cualquiera"), "Sin Categorizar");
  assert.equal(normalizarCategoria("alimentacion"), "Alimentación");
});

test("validarMovimiento calcula montoArs y exige TC en USD", () => {
  const base = { fecha: "2026-11-03", mesResumen: "2026-12", detalle: "Netflix", tipo: "fijo", medioPago: "credito", moneda: "usd", monto: "10", categoria: "" };
  assert.deepEqual(validarMovimiento(base), { error: "Un gasto en USD necesita tipo de cambio" });
  const r = validarMovimiento({ ...base, tipoCambio: "1.200" });
  assert.ok("data" in r);
  assert.equal(r.data.montoArs, "12000.00");
  assert.equal(r.data.categoria, "Sin Categorizar");
  assert.equal(r.data.medioPago, "Crédito");
});

test("expandirCuotas crea una fila por cuota con su mesResumen", () => {
  const r = validarMovimiento({ fecha: "2026-10-20", mesResumen: "2026-11", detalle: "Heladera", tipo: "Variable", medioPago: "Crédito", moneda: "ARS", monto: "50000", cuotaN: "2", cuotasTotales: "4" });
  assert.ok("data" in r);
  const filas = expandirCuotas(r.data);
  assert.deepEqual(filas.map((f) => [f.cuotaN, f.mesResumen]), [[2, "2026-11"], [3, "2026-12"], [4, "2027-01"]]);
});

test("avalancha nunca es peor que pagar mínimos", () => {
  const deudas = [
    { id: "a", nombre: "Tarjeta", saldo: 1_000_000, tna: 0.9, minimo: 100_000 },
    { id: "b", nombre: "Préstamo", saldo: 2_000_000, tna: 0.5, minimo: 150_000 },
  ];
  const min = simular(deudas, "minimos");
  const ava = simular(deudas, "avalancha", 100_000);
  assert.ok(min.meses != null && ava.meses != null);
  assert.ok(ava.meses! < min.meses!);
  assert.ok(ava.interesTotal < min.interesTotal);
  // Pagado = saldo inicial + intereses.
  assert.ok(Math.abs(ava.pagadoTotal - (3_000_000 + ava.interesTotal)) < 1);
  // La tarjeta (mayor TNA) se cancela antes.
  assert.ok(ava.cancelacion.a! < ava.cancelacion.b!);
});

test("si el mínimo no cubre el interés, la deuda no termina", () => {
  const r = simular([{ id: "x", nombre: "X", saldo: 1_000_000, tna: 1.2, minimo: 50_000 }], "minimos");
  assert.equal(r.meses, null);
});

test("un préstamo sin interés con cuota fija termina en saldo/cuota meses", () => {
  const r = simular([{ id: "p", nombre: "P", saldo: 120_000, tna: 0, minimo: 10_000 }], "minimos");
  assert.equal(r.meses, 12);
  assert.equal(r.interesTotal, 0);
});
