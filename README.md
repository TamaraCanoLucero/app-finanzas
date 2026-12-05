# Finanzas: gastos, deuda y plan avalancha

App web personal (una usuaria) que reemplaza el Excel de finanzas: gastos en ARS/USD, deuda y plan de
cancelación por método avalancha. Instalable en el celular como PWA.

Mismo stack y mismo flujo que **app-entrenamiento (Ritmo)**: Next.js 16 + Prisma 7 (Postgres/Neon) + recharts,
acceso con un passcode, deploy en Vercel desde GitHub.

## Pantallas

- **Inicio** (`/inicio`): filtros Año/Mes, ingresos/gastos/queda, barras y torta por categoría, evolución mensual
  y evolución de una categoría elegida. Tabla con los mismos números.
- **Gastos** (`/movimientos`): alta rápida, filtros por mes/categoría/moneda (en la URL), edición inline.
  Con tarjeta de crédito el mes de resumen se sugiere como el siguiente a la compra. Una compra en cuotas puede
  generar todas las cuotas de una vez (una fila por mes).
- **Deuda** (`/deuda`): ranking de prioridad por TNA, edición inline, avisos si la TNA sube o el saldo crece
  respecto del mes anterior.
- **Plan** (`/plan`): simulador avalancha vs. pagar sólo mínimos, dado un monto extra mensual.
- **Ingresos** (`/ingresos`): carga mensual.

## Reglas de negocio (dónde viven)

1. Agrupamiento siempre por `mesResumen`, nunca por `fecha` → `lib/queries.ts`.
2. `montoArs` se calcula en el backend con aritmética exacta (sin floats) → `lib/numeros.ts`, `lib/dominio.ts`.
3. Prioridad de deuda = ranking por TNA, recalculado en cada lectura → `lib/queries.ts#getDeudas`.
4. Categoría vacía o desconocida → `"Sin Categorizar"` (nunca null) → `lib/dominio.ts#normalizarCategoria`
   y default en la base.

`DeudaHistorial` (una foto por deuda y mes) es lo único agregado al modelo del Excel: hace falta para los avisos.

## Desarrollo local

```bash
npm install
npx prisma dev -n app-finanzas -d   # Postgres local en segundo plano; muestra la URL "postgres://..."
cp .env.example .env                # pegar esa URL en DATABASE_URL y elegir un APP_PASSCODE
npx prisma migrate deploy
npm run db:seed                     # datos de ejemplo (data/ejemplo)
npm run dev
```

- `npm test`: tests de la lógica de plata, cuotas y simulador.
- `npm run db:studio`: ver/editar la base a mano.
- Para cambiar el modelo: editar `prisma/schema.prisma` y generar una migración nueva en `prisma/migrations/`.

## Importar los datos del Excel

1. Exportar cada hoja a CSV con estos nombres y columnas (los encabezados tienen que ser exactamente estos):
   - `data/movimientos.csv`: `fecha;mesResumen;detalle;categoria;tipo;medioPago;moneda;monto;tipoCambio;cuotaN;cuotasTotales;fuente`
   - `data/deuda.csv`: `acreedor;tipoDeuda;saldoArs;saldoUsd;tna;cuotaMinima;cuotasRestantes;fechaFinEstimada;notas`
   - `data/ingresos.csv`: `mes;tipo;montoArs;detalle`

   Separador `;` o `,`. Montos `1.234,56` o `1234.56`. Fechas `DD/MM/AAAA` o `AAAA-MM-DD`. Mes `AAAA-MM` o `MM/AAAA`.
   TNA `77`, `77%` o `0,77`. `montoArs` no va: se calcula. Ver `data/ejemplo/` como modelo.
2. `npm run db:seed -- --reset` (local). Si alguna fila tiene error no se importa nada y se lista qué corregir.
3. Para producción: correr lo mismo con `DATABASE_URL` apuntando a Neon (copiarla de Vercel → Storage).

Los CSV reales en `data/` están en `.gitignore`: nunca se suben a GitHub.

## Deploy en Vercel

1. Subir el repo a GitHub (**privado**).
2. En vercel.com → **Add New → Project** → importar el repo.
3. En el proyecto → **Storage** → **Neon (Postgres)**: crear y conectar. Inyecta `DATABASE_URL`
   (y `DATABASE_URL_UNPOOLED`, que se usa para migraciones).
4. **Settings → Environment Variables**: agregar `APP_PASSCODE` (largo) y, si hace falta, `APP_TZ`
   (por defecto `America/Argentina/Buenos_Aires`).
5. Redeploy. El build corre `prisma migrate deploy` solo, así que las tablas se crean en el primer deploy.
6. **Settings → Domains**: agregar el dominio propio (o un subdominio, ej. `finanzas.midominio.com`) y crear en el
   proveedor del dominio el registro DNS que indica Vercel (CNAME para subdominio, A para dominio raíz).
7. Importar los datos (ver arriba) contra la base de producción.

Cada push a `main` despliega automáticamente.

## Instalar en el celular

Abrir el dominio en el navegador, entrar con el passcode y:
- iPhone (Safari): Compartir → **Agregar a pantalla de inicio**.
- Android (Chrome): menú ⋮ → **Instalar app**.

## Notas técnicas

- El gate es `proxy.ts` (en Next 16 "middleware" se llama "proxy"). La cookie guarda un hash del passcode;
  cambiar `APP_PASSCODE` cierra todas las sesiones.
- El service worker (`public/sw.js`) no cachea datos a propósito: los números siempre vienen del servidor.
- Next quedó en 16.4.6 (16.4.0, la de app-entrenamiento, tiene advisories críticas de seguridad).
