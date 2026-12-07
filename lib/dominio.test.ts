import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMonto, calcularMontoArs, multiplicar, sumar } from "./numeros.ts";
import { addMeses } from "./meses.ts";
import { expandirCuotas, normalizarCategoria, resolverCategoria, validarMovimiento } from "./dominio.ts";
import { generarCronograma, parsearCronograma, recalcularPorPrepago, sumarMesesFecha } from "./prestamos.ts";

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

test("categoría vacía o desconocida → Sin Categorizar (gastos)", () => {
  assert.equal(normalizarCategoria(""), "Sin Categorizar");
  assert.equal(normalizarCategoria(null), "Sin Categorizar");
  assert.equal(normalizarCategoria("cualquiera"), "Sin Categorizar");
  assert.equal(normalizarCategoria("alimentacion"), "Alimentación");
});

test("la clase se deduce de la categoría (CSV del Excel)", () => {
  assert.deepEqual(resolverCategoria("", "Ingreso Fijo"), { clase: "Ingreso", categoria: "Ingreso Fijo" });
  assert.deepEqual(resolverCategoria(null, "s&p500"), { clase: "Ahorro", categoria: "S&P500" });
  assert.deepEqual(resolverCategoria("Ingreso", ""), { clase: "Ingreso", categoria: "Ingreso Variable" });
  assert.ok("error" in resolverCategoria("Ahorro", ""));
  // Una categoría de otra clase no se cuela: gasto con categoría de ingreso → Sin Categorizar.
  assert.deepEqual(resolverCategoria("Gasto", "Ingreso Fijo"), { clase: "Gasto", categoria: "Sin Categorizar" });
});

test("validarMovimiento calcula montoArs, exige TC en USD y completa el tipo", () => {
  const base = { fecha: "2026-11-03", mesResumen: "2026-12", detalle: "Netflix", medioPago: "credito", moneda: "usd", monto: "10", categoria: "servicios e impuestos" };
  assert.deepEqual(validarMovimiento(base), { error: "En dólares hace falta el tipo de cambio" });
  const r = validarMovimiento({ ...base, tipoCambio: "1.200" });
  assert.ok("data" in r);
  assert.equal(r.data.montoArs, "12000.00");
  assert.equal(r.data.clase, "Gasto");
  assert.equal(r.data.tipo, "Fijo"); // default de la categoría
  assert.equal(r.data.medioPago, "Crédito");
  assert.ok("error" in validarMovimiento({ ...base, moneda: "ARS", monto: "0" }));
});

test("expandirCuotas crea una fila por cuota con su mesResumen", () => {
  const r = validarMovimiento({ fecha: "2026-10-20", mesResumen: "2026-11", detalle: "Heladera", tipo: "Variable", medioPago: "Crédito", moneda: "ARS", monto: "50000", cuotaN: "2", cuotasTotales: "4" });
  assert.ok("data" in r);
  const filas = expandirCuotas(r.data);
  assert.deepEqual(filas.map((f) => [f.cuotaN, f.mesResumen]), [[2, "2026-11"], [3, "2026-12"], [4, "2027-01"]]);
});

// ─── Préstamos ──────────────────────────────────────────────

const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

test("sumarMesesFecha usa el último día si el mes es más corto", () => {
  assert.equal(sumarMesesFecha("2027-01-31", 1), "2027-02-28");
  assert.equal(sumarMesesFecha("2026-12-10", 2), "2027-02-10");
});

test("sistema francés: cuota constante y el capital suma el monto exacto", () => {
  const cs = generarCronograma({ monto: 1_000_000, tna: 0.6, sistema: "Francés", plazo: 12, primerVencimiento: "2027-01-10" });
  assert.equal(cs.length, 12);
  assert.equal(sum(cs.map((x) => x.capital)), 1_000_000);
  const cuotas = cs.slice(0, -1).map((x) => x.capital + x.interes);
  assert.ok(Math.max(...cuotas) - Math.min(...cuotas) <= 0.02);
  assert.equal(cs[0].interes, 50_000); // 1.000.000 × 0,6 / 12
  assert.equal(cs[11].vencimiento, "2027-12-10");
});

test("sistema alemán: capital constante, interés decreciente; IVA sobre interés", () => {
  const cs = generarCronograma({ monto: 120_000, tna: 0.12, sistema: "Alemán", plazo: 12, primerVencimiento: "2027-01-05", ivaInteres: true });
  assert.ok(cs.every((x) => x.capital === 10_000));
  assert.equal(cs[0].interes, 1_200);
  assert.equal(cs[0].otros, 252);
  assert.ok(cs[1].interes < cs[0].interes);
});

test("sin interés: el préstamo se divide en partes iguales", () => {
  const cs = generarCronograma({ monto: 100_000, tna: 0, sistema: "Francés", plazo: 3, primerVencimiento: "2027-01-01" });
  assert.deepEqual(cs.map((x) => x.total), [33_333.33, 33_333.33, 33_333.34]);
});

test("pago anticipado: reducir plazo ahorra más interés que reducir cuota", () => {
  const cs = generarCronograma({ monto: 5_000_000, tna: 0.45, sistema: "Francés", plazo: 60, primerVencimiento: "2027-01-10" });
  const pendientes = cs.slice(10); // ya pagó 10
  const plazo = recalcularPorPrepago({ pendientes, monto: 500_000, tna: 0.45, sistema: "Francés", modalidad: "Reducir plazo" });
  const cuota = recalcularPorPrepago({ pendientes, monto: 500_000, tna: 0.45, sistema: "Francés", modalidad: "Reducir cuota" });
  assert.ok(plazo.cuotasMenos > 0);
  assert.equal(cuota.cuotasMenos, 0);
  assert.ok(cuota.cuotaDespues! < cuota.cuotaAntes!);
  assert.ok(plazo.ahorro > cuota.ahorro && cuota.ahorro > 0);
  // El capital de las nuevas cuotas es exactamente el saldo después del adelanto.
  assert.equal(sum(plazo.nuevas.map((x) => x.capital)), plazo.saldoDespues);
  // Conserva numeración y vencimientos de las cuotas pendientes.
  assert.equal(plazo.nuevas[0].numero, 11);
  assert.equal(plazo.nuevas[0].vencimiento, pendientes[0].vencimiento);
  // La cuota con "reducir plazo" queda igual o un poco más baja.
  assert.ok(plazo.cuotaDespues! <= plazo.cuotaAntes! + 0.01);
});

test("pago anticipado por el total cancela el préstamo", () => {
  const cs = generarCronograma({ monto: 300_000, tna: 0.5, sistema: "Francés", plazo: 6, primerVencimiento: "2027-01-10" });
  const r = recalcularPorPrepago({ pendientes: cs, monto: 400_000, tna: 0.5, sistema: "Francés", modalidad: "Reducir plazo" });
  assert.equal(r.nuevas.length, 0);
  assert.equal(r.cuotasMenos, 6);
});

test("parsearCronograma lee lo pegado desde Excel (con encabezado)", () => {
  const texto = "Cuota\tVencimiento\tCapital\tInterés\tOtros\n1\t10/01/2027\t10.000,00\t2.500,50\t525,11\n2\t10/02/2027\t10.100,00\t2.400,00\t504\n";
  const r = parsearCronograma(texto, parseMonto, (s) => {
    const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
  });
  assert.ok("cuotas" in r);
  assert.equal(r.cuotas.length, 2);
  assert.equal(r.cuotas[0].total, 13_025.61);
  assert.equal(r.cuotas[1].vencimiento, "2027-02-10");
});
