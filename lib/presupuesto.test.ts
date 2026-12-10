import { test } from "node:test";
import assert from "node:assert/strict";
import { comparar, estado, presupuestoDelMes, rangoMeses, sugerir, vigente, type PresupuestoDef } from "./presupuesto.ts";

const defs: PresupuestoDef[] = [
  { categoria: "Alimentación", desdeMes: "2026-12", monto: 300000 },
  { categoria: "Alimentación", desdeMes: "2027-03", monto: 350000 },
  { categoria: "Extras", desdeMes: "2026-12", monto: 20000 },
  { categoria: "Extras", desdeMes: "2027-02", monto: 0 },
];

test("vigente: rige desde su mes hasta que lo reemplaza otro, y 0 lo apaga", () => {
  assert.equal(vigente(defs, "Alimentación", "2026-11"), 0);
  assert.equal(vigente(defs, "Alimentación", "2026-12"), 300000);
  assert.equal(vigente(defs, "Alimentación", "2027-02"), 300000);
  assert.equal(vigente(defs, "Alimentación", "2027-07"), 350000);
  assert.equal(vigente(defs, "Extras", "2027-01"), 20000);
  assert.equal(vigente(defs, "Extras", "2027-02"), 0);
  assert.deepEqual([...presupuestoDelMes(defs, "2027-02")], [["Alimentación", 300000]]);
});

test("estado: verde < 85%, ámbar hasta 100%, rojo pasado", () => {
  assert.equal(estado(84, 100), "ok");
  assert.equal(estado(85, 100), "cerca");
  assert.equal(estado(100, 100), "cerca");
  assert.equal(estado(101, 100), "pasado");
});

test("comparar suma meses y separa lo que no tiene presupuesto", () => {
  const real: Record<string, Map<string, number>> = {
    "2026-12": new Map([["Alimentación", 330000], ["Extras", 5000], ["Uma", 40000]]),
    "2027-01": new Map([["Alimentación", 200000]]),
  };
  const c = comparar(defs, rangoMeses("2026-12", "2027-01"), (m) => real[m] ?? new Map());
  assert.equal(c.presupuesto, 640000);
  assert.equal(c.real, 535000);
  assert.equal(c.desvio, -105000);
  assert.deepEqual(c.sinPresupuesto, [{ categoria: "Uma", real: 40000 }]);
  const ali = c.filas.find((f) => f.categoria === "Alimentación")!;
  assert.equal(ali.desvio, -70000);
  assert.equal(ali.estado, "cerca"); // 530k de 600k = 88%
});

test("sugerir: promedio de los 3 meses previos, redondeado a miles", () => {
  const g = new Map([
    ["2026-08", new Map([["Extras", 99999]])],
    ["2026-09", new Map([["Extras", 10000]])],
    ["2026-10", new Map([["Extras", 20400]])],
    ["2026-11", new Map<string, number>()],
    ["2026-12", new Map([["Extras", 50000]])],
  ]);
  assert.equal(sugerir(g, "Extras", "2026-12"), 10000);
  assert.equal(sugerir(g, "Extras", "2026-01"), 0);
});
