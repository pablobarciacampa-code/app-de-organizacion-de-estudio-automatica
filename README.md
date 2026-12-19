# Plan de estudio

App web para organizar el estudio de forma automática: genera el plan día a día hasta el último examen con tus reglas y recoloca sola lo que no hagas. Funciona sin servidor y sin cuentas: los datos se guardan en el navegador (IndexedDB) y se puede instalar como app en el PC y en el móvil.

## Arrancarla en el PC

Necesitas [Node.js](https://nodejs.org) 20 o posterior.

```bash
npm install
```

```bash
npm run dev
```

Abre la dirección que aparece (normalmente http://localhost:5173).

Otros comandos:

```bash
npm test
```

```bash
npm run build
```

`npm run build` deja la versión final en `dist/`; `npm run preview` la sirve para probarla.

## Instalarla en el móvil

La forma más sencilla es usar la versión publicada en GitHub Pages (el flujo `.github/workflows/deploy.yml` la publica en cada cambio de la rama `main`; la dirección es https://pablobarciacampa-code.github.io/app-de-organizacion-de-estudio-automatica/ (GitHub Pages gratis exige que el repositorio sea público)).

- **Android (Chrome)**: abre la dirección, menú ⋮ → «Instalar aplicación» (o «Añadir a pantalla de inicio»).
- **iPhone (Safari)**: abre la dirección, botón Compartir → «Añadir a pantalla de inicio».
- **PC con Windows (Chrome o Edge)**: icono de instalar en la barra de direcciones.

Una vez instalada funciona también sin conexión.

Para probarla en el móvil desde tu PC sin publicarla: `npm run dev -- --host` y abre en el móvil la dirección «Network» que aparece (los dos en la misma wifi). Así no se puede instalar como app, porque eso exige https.

**Ojo:** cada dispositivo guarda sus propios datos. Para pasar tus marcas y balances del PC al móvil (o al revés), usa Configuración → «Copia de seguridad (JSON)» y luego «Importar copia» en el otro.

## Pantallas

- **Hoy**: bloques del día (fijos en gris, estudio en color por asignatura) con botones «Hecha», «A medias» y «No hecha». Abajo, **Balance de la Noche** (horas estudiadas, «Día torcido» y cerrar el día) y «Replanificar».
- **Semana**: rejilla de lunes a domingo. Arrastra una tarea a otro hueco (o pulsa «Mover» en el móvil) y queda fijada con 🔒; el candado se quita pulsándolo.
- **Asignaturas**: unidades con casilla, fase y día previsto; progreso; horas pendientes frente a horas disponibles y aviso en rojo con propuesta de recorte.
- **Objetivos**: por semana, qué debe quedar hecho, horas previstas y la «prueba del domingo».
- **Progreso**: horas por día y por semana (previstas frente a reales), mínimo semanal y racha.
- **Configuración**: asignaturas, unidades, semana tipo (con clase y de vacaciones), días especiales, cambios de sitio, reglas, candados, exportar PDF/.ics/JSON e importar.

## Cómo planifica

El algoritmo está en `src/planner/` (funciones puras, con tests en `src/planner/planner.test.ts`):

1. Coloca primero lo fijado con candado y el Anki (al final del último hueco del día).
2. Rellena cada hueco con la unidad disponible (dependencias cumplidas, sitio compatible) de la asignatura más urgente: minutos pendientes ÷ minutos de hueco útil hasta su examen. En casa, con urgencia parecida, Psicometría antes que Psicopatología. La asignatura del examen más cercano tiene al menos un bloque al día.
3. Víspera de examen: solo repaso (2 h como mucho). Día de examen: esa asignatura ya no se planifica y la tarde queda libre.
4. Las opcionales, solo en el hueco que sobre.
5. Si no cabe todo, avisa de lo que falta por asignatura y propone qué recortar.

Los supuestos que he tenido que hacer están en [SUPUESTOS.md](SUPUESTOS.md).

## Datos en la nube de Claude

Si abres la app dentro de Claude (app anclada «Plan de estudio»), los datos se guardan en tu cuenta de Claude. Así Claude puede leerlos y cambiarlos desde tus proyectos.

- La copia del navegador queda solo como caché para trabajar sin conexión.
- La primera vez, la app hace una copia de seguridad y sube tus datos.

La ruta y el formato del documento están en [ESQUEMA-NUBE.md](ESQUEMA-NUBE.md).

Si abres la app desde GitHub Pages o desde el icono del iPhone, sigue guardando solo en ese navegador.
