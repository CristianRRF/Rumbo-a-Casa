# Registro de cambios

## 0.0.1 — 27/11/2026 · Fase 0: base instalable

Añadido
- Motor de cálculo en `js/domain/`: dinero en céntimos, fechas civiles en hora de Madrid, libro de movimientos con saldos derivados, traspasos, pagos de deuda con desglose, tarjeta de crédito, préstamos recibidos, devoluciones y ajustes de saldo.
- Metas como asignaciones de saldo (no mueven dinero ni crean ingresos).
- Presupuesto semanal por días reales y cifra «Disponible» (menor entre presupuesto y efectivo).
- Recurrentes con ocurrencias; confirmar dos veces no duplica. Días 29–31 y años bisiestos resueltos.
- Hipoteca (cuota francesa, tipo 0 %), préstamo sobre el menor entre precio y tasación, ITP con bonificación, IVA y AJD por tramos.
- Fecha de preparación financiera con cuatro condiciones y «Sin fecha calculable».
- Parámetros fiscales con fuente, fecha y estado (`js/data/params.js`).
- Almacenamiento IndexedDB sin librerías, escrituras atómicas, migraciones que no borran datos.
- Copia de seguridad con huella SHA-256; restauración validada y con «Deshacer».
- PWA: service worker con caché versionada completa, manifest, iconos, aviso de nueva versión.
- Interfaz: Hoy, Movimientos, Cuentas, Ajustes, alta rápida, cuadrar saldo, autocomprobación, modo oscuro.
- Datos ficticios para probar.

Pruebas
- 37 pruebas con `node --test` (motor, copias, PWA): todas correctas.
- 14 comprobaciones en Chrome sin ventana a 390 px (alta, importe vacío, exportar, borrar, restaurar, copia dañada, sin conexión, consola sin errores): todas correctas.
- Pendiente: prueba en iPhone real con Safari.

Cambios respecto al plan
- No se usa Dexie.js: IndexedDB directo, para no depender de librerías externas.

Corregido durante el desarrollo
- Abrir una hoja justo después de cerrar otra la cerraba también.
- El atributo `hidden` no ocultaba algunos elementos (barra de actualización, campo de destino en gastos).
