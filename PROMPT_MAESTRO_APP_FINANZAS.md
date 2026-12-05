# Prompt maestro — App de finanzas personales y eliminación de deuda (Tamy)

Pegar este documento completo como primer mensaje a Claude Code en el repo vacío donde se va a construir la app.

---

## Contexto

Construí una app web + mobile de finanzas personales para uso individual (una sola usuaria, sin multi-tenant). Reemplaza un Excel que ya tiene el modelo de datos resuelto — tu trabajo es portarlo a una app interactiva, no rediseñar el modelo.

Objetivo de negocio: ordenar gastos en ARS/USD, trackear deuda (tarjeta de crédito + préstamos) y ejecutar el método avalancha (pagar primero la deuda con mayor TNA) hasta cancelar todo. Esto no es un proyecto de portfolio ni un SaaS — es una herramienta personal. Priorizá simplicidad y corrección de los números sobre features.

## Stack

- **Frontend:** Next.js 14+ (App Router) + TypeScript + Tailwind CSS.
- **Backend:** API routes de Next.js (no separar en otro servicio).
- **DB:** PostgreSQL (Supabase o Neon — elegí Supabase si también querés auth con magic link gratis).
- **ORM:** Prisma.
- **Auth:** una sola usuaria autenticada (magic link o usuario/contraseña simple). No construir sistema de roles/equipos.
- **Deploy:** Vercel (frontend + API routes) + la DB en Supabase/Neon. La usuaria ya tiene dominio propio: configurar como dominio custom en Vercel.
- **Mobile:** PWA (manifest.json + service worker) en vez de app nativa. Instalable desde el navegador del celular, mismo código que la web. No usar React Native salvo que se pida explícitamente — agrega complejidad que esto no necesita.

## Modelo de datos (Prisma schema — implementar tal cual, no reinventar)

```prisma
model Movimiento {
  id              String   @id @default(cuid())
  fecha           DateTime                 // fecha real de la compra (informativo)
  mesResumen      String                   // "AAAA-MM" — mes del resumen donde se COBRA. Define a qué mes pertenece el gasto.
  detalle         String
  categoria       String                   // ver enum CATEGORIAS más abajo
  tipo            String                   // "Fijo" | "Variable"
  medioPago       String                   // "Crédito" | "Débito" | "Transferencia" | "Efectivo" | "Débito Automático"
  moneda          String                   // "ARS" | "USD"
  monto           Decimal                  // en la moneda original, puede ser negativo (devoluciones)
  tipoCambio      Decimal?                 // sólo si moneda = USD
  montoArs        Decimal                  // calculado: monto si ARS, monto*tipoCambio si USD
  cuotaN          Int?
  cuotasTotales   Int?
  fuente          String?                  // de qué resumen/carga viene
  createdAt       DateTime @default(now())
}

model Deuda {
  id                String   @id @default(cuid())
  acreedor          String
  tipoDeuda         String                 // "Tarjeta de crédito" | "Préstamo personal" | "Informal" | "A confirmar"
  saldoArs          Decimal?
  saldoUsd          Decimal?
  tna               Decimal?               // tasa nominal anual, como fracción (0.77 = 77%)
  cuotaMinima       Decimal?
  cuotasRestantes   Int?
  fechaFinEstimada  DateTime?
  notas             String?
  updatedAt         DateTime @updatedAt
}

model IngresoMensual {
  id         String   @id @default(cuid())
  mes        String                        // "AAAA-MM"
  tipo       String                        // "Fijo" | "Variable"
  montoArs   Decimal
}
```

`CATEGORIAS` (gastos): Servicios e Impuestos, Vivienda, Transporte, Salud, Limpieza, Alimentación, Indumentaria, Cuidado Personal, Entretenimiento y salidas, Extras, Miscelaneo, Extraordinarios, Gastos Financieros, Uma, Sin Categorizar.

**Reglas de negocio no negociables:**
1. El agrupamiento mensual SIEMPRE se hace por `mesResumen`, nunca por `fecha`. Una compra en cuotas tiene una sola `fecha` pero aparece en Movimientos una vez por cada cuota, cada una con su propio `mesResumen`.
2. `montoArs` se calcula en el backend al crear/editar el movimiento, nunca se pide a mano.
3. La "Prioridad de pago" en Deuda es un ranking descendente por `tna` (mayor tasa = prioridad 1). Recalcular cada vez que cambia una tasa.
4. Ningún gasto puede quedar con `categoria` vacía — si no se especifica, usar "Sin Categorizar" (nunca null/blank: eso hizo desaparecer gastos silenciosamente en la versión Excel y es el bug más caro de repetir).

## Pantallas (en orden de prioridad — construir en este orden)

1. **Movimientos** (CRUD): tabla con filtros por mes/categoría/moneda, alta rápida con formulario, edición inline. Import CSV opcional (no bloqueante para v1).
2. **Deuda**: tabla editable, ranking de prioridad calculado y visible, alertas simples si una tasa sube o un saldo crece respecto al mes anterior.
3. **Dashboard** (home): filtros por Año/Mes, gráfico de barras por categoría, gráfico de torta, evolución mensual de Ingresos/Gastos/Queda (línea), selector de categoría para ver su evolución. Usar Recharts.
4. **Plan de cancelación de deuda**: vista dedicada que muestra, dado un monto extra mensual que la usuaria puede destinar a deuda, cuánto tiempo y cuánto interés total se ahorra siguiendo avalancha vs. pagos mínimos. Simulador simple, sin IA — es aritmética de interés compuesto.
5. **Ingresos**: carga mensual simple (hoy en $0 hasta reconstruir histórico).

## Lo que NO construir en v1

- Multi-usuario, roles, permisos.
- Conexión automática a bancos/tarjetas (Argentina no tiene open banking maduro — la carga sigue siendo manual o por import de PDF/CSV).
- Notificaciones push, app nativa, server separado.

## Checklist de entrega

- [ ] Prisma schema + migración inicial.
- [ ] Seed script que carga los datos ya existentes (se exportan del Excel actual a CSV y se importan).
- [ ] Las 5 pantallas arriba, responsive mobile-first (se va a usar más desde el celular que desde desktop).
- [ ] PWA instalable (manifest + ícono + service worker mínimo para que "Agregar a pantalla de inicio" funcione en iOS/Android).
- [ ] Deploy en Vercel con el dominio propio apuntando.
- [ ] README con cómo correr local y cómo hacer un nuevo deploy.

Preguntame antes de decidir por tu cuenta si: el proveedor de DB, el método de auth, o si conviene Supabase vs. Neon — son las tres decisiones de infraestructura que todavía no están tomadas.
