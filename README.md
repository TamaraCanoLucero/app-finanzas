# Finanzas: gastos, ahorro y préstamos

App web personal (una usuaria) que reemplaza el Excel de finanzas: registrar todo lo que entra y sale (ARS/USD),
separar lo que va a ahorro e inversión, y seguir los préstamos cuota por cuota para adelantar capital.
Instalable en el celular como PWA.

Mismo stack y mismo flujo que **app-entrenamiento (Ritmo)**: Next.js 16 + Prisma 7 (Postgres/Neon) + recharts,
acceso con un passcode, deploy en Vercel desde GitHub.

## Pantallas

- **Cargar** (`/cargar`, pantalla de inicio): alta en pocos toques. Gasto / Ingreso / Ahorro e inversión, monto
  grande con ARS/US$, detalle con sugerencias (si ya lo cargaste antes, completa categoría y medio), categorías como
  botones ordenadas por uso y con su descripción (con mouse aparece al pasar por encima), fecha Hoy/Ayer.
  Si la categoría tiene presupuesto, muestra cuánto llevás y cuánto te queda en ese mes de resumen. Con crédito el mes de resumen pasa al siguiente y
  una compra en cuotas genera todas las cuotas. Después de guardar aparece "Deshacer".
- **Movimientos** (`/movimientos`): lista filtrable por mes/clase/categoría/moneda (en la URL), edición inline.
- **Resumen** (`/resumen`): filtros Año/Mes, ingresos, gastos, ahorro e inversión y lo que queda sin asignar;
  presupuesto vs. real (desvío por categoría y acumulado del año), barras y torta por categoría, evolución mensual y
  de una categoría. Tabla con los mismos números.
- **Presupuesto** (`/resumen/presupuesto`): monto mensual por categoría de gasto. Rige desde el mes elegido hasta que
  se cambie, así editarlo no reescribe los desvíos pasados. Puede completarse con el promedio de los últimos 3 meses.
- **Préstamos** (`/prestamos`): cada préstamo con monto original, TNA, sistema (francés, alemán, americano) y
  cronograma completo (calculado o pegado del banco). Marcar una cuota como pagada la registra sola como gasto en
  "Gastos Financieros". El pago anticipado simula cuánto interés te ahorrás (reducir plazo vs. reducir cuota) y
  recalcula el cronograma; se registra como egreso en "Extraordinarios" (el interés evitado se muestra como costo de oportunidad, no suma como ahorro). También lista las cuotas
  de tarjeta ya comprometidas para los próximos meses.
- **Más** (`/mas`): descargar todo en Excel (`/api/export`), importar movimientos desde un CSV (mismas columnas que
  `movimientos.csv`; valida todo antes y no duplica lo ya cargado) y el glosario de categorías.

## Reglas de negocio (dónde viven)

1. Agrupamiento siempre por `mesResumen`, nunca por `fecha` → `lib/queries.ts`.
2. `montoArs` se calcula en el backend con aritmética exacta (sin floats) → `lib/numeros.ts`, `lib/dominio.ts`.
3. Categoría vacía o desconocida → `"Sin Categorizar"` (nunca null) → `lib/dominio.ts#resolverCategoria`.
4. Cada movimiento tiene una clase: `Gasto`, `Ingreso` o `Ahorro`. El ahorro no cuenta como gasto.
   Catálogo y descripciones de categorías → `lib/categorias.ts` (para agregar una categoría alcanza con tocar ahí).
5. Cronogramas y pagos anticipados se calculan en centavos enteros → `lib/prestamos.ts`.
   Las cuotas marcadas como pagadas al crear un préstamo no generan gastos (ya están en el histórico del Excel).
6. Presupuesto vs. real → `lib/presupuesto.ts`. El "real" son los gastos del `mesResumen` (con cuotas de tarjeta
   y de préstamos) sin los pagos anticipados, que son voluntarios y se muestran aparte. Verde hasta 85%, ámbar
   hasta 100%, rojo pasado.

## Desarrollo local

```bash
npm install
npx prisma dev -n app-finanzas -d   # Postgres local en segundo plano; muestra la URL "postgres://..."
cp .env.example .env                # pegar esa URL en DATABASE_URL y elegir un APP_PASSCODE
npx prisma migrate deploy
npm run db:seed                     # datos de ejemplo (data/ejemplo)
npm run dev
```

- `npm test`: tests de la lógica de plata, cuotas, cronogramas y pagos anticipados.
- `npm run db:studio`: ver/editar la base a mano.
- Para cambiar el modelo: editar `prisma/schema.prisma` y generar una migración nueva en `prisma/migrations/`.

## Importar los datos del Excel

1. Exportar cada hoja a CSV con estos nombres y columnas (los encabezados tienen que ser exactamente estos):
   - `data/movimientos.csv`: `fecha;mesResumen;clase;detalle;categoria;tipo;medioPago;moneda;monto;tipoCambio;cuotaN;cuotasTotales;fuente`
     (`clase` es opcional: si falta se deduce de la categoría, p. ej. `Ingreso Fijo` → Ingreso, `S&P500` → Ahorro).
   - `data/ingresos.csv` (opcional, formato viejo): `mes;tipo;montoArs;detalle` → se cargan como movimientos Ingreso.
   - `data/prestamos.csv`: `nombre;montoOriginal;tna;sistema;plazoCuotas;fechaPrimeraCuota;ivaInteres;cuotasPagadas;notas`
     (el cronograma se calcula; si el del banco difiere, pegarlo después desde la pantalla del préstamo).

   Separador `;` o `,`. Montos `1.234,56` o `1234.56`. Fechas `DD/MM/AAAA` o `AAAA-MM-DD`. Mes `AAAA-MM` o `MM/AAAA`.
   TNA `38`, `38%` o `0,38`. `ivaInteres`: `sí`/`no`. `montoArs` no va: se calcula. Ver `data/ejemplo/` como modelo.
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
- Las rutas de la v1 (`/inicio`, `/deuda`, `/plan`, `/ingresos`) redirigen a las nuevas (`next.config.ts`).
