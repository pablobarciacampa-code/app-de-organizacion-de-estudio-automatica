# Datos de «Plan de estudio» en la nube de Claude

Esta guía es para cualquier Claude que tenga que leer o cambiar el plan.

- **Artifact:** `eeed6aa3-93ac-46f1-938f-6df241539cae`. Declara las capacidades `db`, `user` y `downloads`.
- **Documento:** `data/users/<id>/plan`, uno por usuario. `<id>` es el que da `db_whoami`.
- **Copia hecha en la migración:** `data/users/<id>/copia-antes-de-la-nube`. Es solo lectura y la app no vuelve a tocarla.

## Cómo escribir sin romper nada

1. Lee primero el documento con `db_get`. Apunta su `version`.
2. Escribe con `db_write`, usando `op: "merge"` e `ifVersion` igual a esa versión.
   - Un `merge` sustituye cada lista entera (`units`, `schedule`, `pins`…). Manda siempre la lista completa, con tu cambio dentro.
3. Sube `rev` en 1 y pon `updatedBy: "claude"`.
4. Si la escritura se rechaza por versión, vuelve a leer y repite.

Si la app está abierta, carga el cambio sola en unos segundos. Si no, lo carga al abrirse.

La app tampoco pisa los cambios de Claude. Antes de guardar, vuelve a leer el documento. Si ha cambiado, carga la versión de la nube.

## Convenciones

- Fechas: `"AAAA-MM-DD"`.
- Horas en los bloques: `"HH:MM"`.
- Días de la semana: `0` = lunes … `6` = domingo.
- Minutos: siempre números enteros.

## Campos del documento

| Campo | Qué es |
|---|---|
| `version` | Siempre `2`. Si falta, o si `units`, `subjects` o `schedule` no son listas, la app no carga el documento. |
| `rev`, `updatedAt`, `updatedBy` | Control de cambios. `rev` es un entero que sube en 1. `updatedAt` es la fecha ISO. `updatedBy` vale `"app"` o `"claude"`. |
| `subjects[]` | Asignaturas: `{id, name, short, color, professor, examDate, examTime "HH:MM", place: "casa"\|"fuera"\|"cualquiera", material}`. |
| `units[]` | Unidades de estudio (ver abajo). |
| `schedule[]` | Semana tipo: bloques fijos y huecos de estudio (ver abajo). |
| `periods[]` | `{from, to, set: "clase"\|"vacaciones", label}`: qué semana tipo vale entre dos fechas. |
| `exceptions[]` | `{date, type: "libre"\|"manana", until?: "14:00", note?}`. `libre` = ese día no se estudia. `manana` = solo cuentan los huecos que empiezan antes de `until`. |
| `placeOverrides[]` | `{id, from, to, place, placeName, scope: "todos"\|"manana"\|"tarde"}`: cambia el sitio de los huecos entre dos fechas (casa del hermano, de la hermana…). |
| `recurring[]` | Tareas diarias, como Anki: `{id, title, minutes, from, until, except: [fechas]}`. |
| `pins[]` | Bloques de estudio fijados con candado (ver abajo). |
| `settings` | `{minChunk, weeklyMinHours, crookedMinutes, eveMaxMinutes, eveExclusive, homeOrder: [subjectId…], morningUntil: "14:00"}` |
| `logs{fecha}` | Balance de la noche de cada día: `{date, crooked, closed, plannedMinutes, studiedMinutes, note, items: [{key, unitId?, subjectId?, title, plannedMinutes, doneMinutes}]}`. |
| `checks{fecha}{clave}` | Marcas de la pantalla Hoy: `{status: "hecha"\|"medias"\|"no", missing?, minutes?, unitId?, start?}`. `clave` es la clave del bloque, por ejemplo `2026-12-21-540-ppt-t1` (fecha-minuto-unidad). `minutes` es la duración del bloque cuando se marcó. Si el documento crece mucho, la app borra las marcas de más de 45 días. |
| `replanAt{fecha}` | Minuto del día desde el que se ha replanificado ese día. Lo pone la app al marcar «No hecha» o «A medias», o al pulsar «Replanificar». Nada nuevo se coloca antes de esa hora. |
| `weekTests{lunes}` | Objetivos: la «prueba del domingo» de cada semana, con clave = fecha del lunes. |

### `units[]`: unidad de estudio

`{id, subjectId, title, minutes, phase, order, dependsOn: [unitId…], place?, optional, cutRank, cut, doneMinutes}`

- `subjectId: ""` significa una tarea suelta. Solo se planifica si está fijada.
- `minutes` es lo que se estima que lleva. `doneMinutes` es lo que ya está hecho. Se marca como terminada cuando `doneMinutes >= minutes`.
- `phase` puede ser `primera`, `segunda`, `repaso`, `simulacro`, `resumen`, `lectura` o `tarea`. La víspera del examen solo entran las de `repaso`.
- `order` es la prioridad dentro de su asignatura. `dependsOn` lista unidades que tienen que ir antes.
- `optional: true` = solo se planifica si sobra tiempo. `cut: true` = recortada, no se planifica.
- `cutRank` es el orden en que se propone recortar. `0` = nunca.

### `schedule[]`: bloques y huecos de la semana tipo

`{id, weekday, start, end, kind: "fijo"|"estudio", label, sets: ["clase"|"vacaciones"…], from?, until?, place?, placeName?, note?}`

- `kind: "estudio"` es un **hueco** donde el planificador coloca unidades. Lleva `place` (`casa` o `fuera`) y, si se quiere, `placeName`.
- `kind: "fijo"` es una actividad que nunca se pisa: misa, fútbol, clase…

### Lo marcado hoy cuenta en el momento

Mientras el día no está cerrado, la app replanifica con las marcas de hoy sin esperar al Balance:

- **Hecha / A medias:** lo hecho queda fijo donde estaba y lo que falta se vuelve a colocar.
- **No hecha:** la unidad se vuelve a colocar en otro momento, nunca en ese hueco.

Para decir que algo de hoy no se hizo, añade en `checks[hoy]` la clave del bloque con `{status:"no", minutes, unitId, start}` y pon `replanAt[hoy]` = minuto actual.

### El plan día a día no se guarda

El plan concreto de cada día no está en el documento. La app lo **calcula** cada vez a partir de estos datos.

## Recetas

### Añadir un hueco de estudio a la semana tipo

Añade a `schedule` un elemento así:

```json
{"id":"est-claude-1","weekday":2,"start":"17:00","end":"18:30","kind":"estudio","label":"Estudio","sets":["vacaciones"],"place":"casa"}
```

Para que valga solo unas fechas, añade `from` y `until`.

### Poner un bloque de estudio concreto en un día y hora (con candado)

Añade a `pins` un elemento así:

```json
{"id":"pin-claude-1","unitId":"ppt-t1","date":"2026-12-22","start":600,"minutes":60}
```

- `start` son los minutos desde medianoche: 600 = 10:00.
- Conviene que caiga dentro de un hueco de estudio de ese día y que no choque con otro pin.
  - Si no cae en un hueco, la app lo coloca igualmente (así está la Mentoría del 20 de diciembre).
  - En ese caso, comprueba tú que no pisa un bloque fijo.

### Mover un bloque fijado

Cambia `date` y `start` de ese elemento de `pins`. Para soltarlo y que el planificador lo recoloque, quítalo de `pins`.

### Dar por hecha una unidad

Pon `doneMinutes` igual a `minutes` en esa unidad.

### Día libre o solo mañana

Añade a `exceptions` un elemento así:

```json
{"date":"2026-12-28","type":"libre","note":"Excursión"}
```
