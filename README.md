# Rumbo a Casa · v0.0.1 (fase 0)

App personal de finanzas para iPhone, sin conexión, con la compra de la casa como meta.
Esta es la **fase 0: base instalable**. Trae datos ficticios para probarla; todavía no es la versión para el día a día (eso es la fase 1).

## Qué incluye

- Pantallas **Hoy**, **Movimientos**, **Cuentas** y **Ajustes**, más el botón **+** para apuntar gastos, ingresos y traspasos.
- **Disponible esta semana**: el menor entre el presupuesto que queda y el efectivo que puedes gastar hasta el próximo ingreso.
- **Casa**: fecha de preparación financiera con las cuatro comprobaciones (ahorro, colchón, cuota y vigencia de ayudas). Toca la tarjeta para ver el cálculo.
- Motor de cálculo con pruebas: céntimos enteros, traspasos, deudas con principal e intereses, tarjeta, metas como reservas, recurrentes sin duplicados, ITP, AJD por tramos y cuota de hipoteca.
- **Copia de seguridad**: exporta un `.json` con huella de integridad. Antes de restaurar, la copia se valida; si está dañada se rechaza sin tocar nada. Después de restaurar o borrar todo puedes pulsar «Deshacer».
- **Autocomprobación** (Ajustes): ejecuta en el iPhone las pruebas del motor y del almacenamiento.
- Funciona **sin conexión** después de la primera carga. No hace ninguna petición a internet.

## Cómo ponerla en tu iPhone (sin ordenador)

La app tiene que estar en una dirección **https**. La forma gratuita es GitHub Pages.

1. **Crea una cuenta** en github.com (gratis) si no la tienes.
2. **Crea un repositorio**: botón «New», nombre `rumbo-a-casa`, marca **Public** (GitHub Pages gratis lo necesita; tus datos NO se suben nunca, solo el código) y pulsa «Create repository».
3. **Sube los archivos**: en el repositorio pulsa «uploading an existing file», descomprime este ZIP y arrastra **el contenido** de la carpeta `rumbo-a-casa` (no la carpeta en sí). Pulsa «Commit changes».
   - Desde el iPhone también se puede, pero es más cómodo desde un ordenador. Las carpetas `css`, `js` e `icons` deben quedar con esa misma estructura.
4. **Activa GitHub Pages**: Settings → Pages → en «Branch» elige `main` y carpeta `/ (root)` → Save. En uno o dos minutos aparece la dirección, del tipo `https://TU-USUARIO.github.io/rumbo-a-casa/`.
5. **Instálala**: abre esa dirección en **Safari** del iPhone → botón Compartir → **Añadir a pantalla de inicio** → Añadir.
6. **Ábrela desde el icono** (no desde Safari) y entra en **Ajustes**:
   - «Funciona sin conexión» debe decir **Sí** (si dice «Preparando…», espera unos segundos con conexión).
   - Pulsa «Pedir almacenamiento persistente».
   - Pulsa «Ejecutar autocomprobación»: deben salir todas correctas.
7. **Prueba sin conexión**: activa el modo avión, cierra la app del todo y vuelve a abrirla.

## Cómo actualizarla

1. Sube los archivos nuevos al repositorio (sustituyendo los anteriores).
2. Abre la app con conexión: aparecerá «Nueva versión lista» → **Actualizar**. Tus datos no se tocan.

Antes de actualizar, exporta una copia: Ajustes → Exportar copia → Guardar en Archivos.

## Importante sobre tus datos

- Se guardan **solo en tu iPhone**, en el almacenamiento de la app. No se suben a GitHub ni a ningún servidor.
- iOS puede borrar datos de apps web en casos extremos (poco espacio, borrar datos de Safari). **La copia exportada es tu seguro**: la app te avisa si tiene más de 7 días.
- La dirección de la app debe ser siempre la misma: si cambias de repositorio o de nombre, exporta una copia y restáurala en la nueva.
- Los datos que vienen al instalar son **ficticios**. Para empezar con los tuyos: Ajustes → Borrar todos los datos (llegará un asistente en la fase 1).

## Para desarrollo

Estructura:

```
domain/   motor de cálculo (funciones puras)
storage/  IndexedDB, copias y validación
ui/       pantallas
data/     parámetros fiscales (con fuente y fecha) y datos ficticios
tests/    pruebas
```

Pruebas del motor (Node 20 o superior):

```
node --test
```

Prueba de navegador (necesita Playwright y Chrome):

```
python3 -m http.server 8765
PLAYWRIGHT=<ruta a playwright> node tests/browser-smoke.mjs capturas
```

Para publicar una versión nueva, cambia el número en `js/version.js` **y** en `sw.js` (un test comprueba que coinciden) y añade cualquier archivo nuevo a la lista `ASSETS` de `sw.js` (otro test lo comprueba).

## Límites conocidos de esta fase

- Las pruebas de navegador se han hecho en Chrome; **falta la prueba en tu iPhone real** (Safari).
- Aún no hay asistente inicial, edición de movimientos (se borra y se vuelve a crear), áreas de vida, previsión del mes ni fotos de tickets: llegan en las fases 1 y 2.
- El plan de la casa y el ahorro mensual de la demo son valores fijos de ejemplo.
- Cálculos orientativos; no es asesoramiento financiero. Revisa los parámetros fiscales en `js/data/params.js` antes de cualquier decisión.
