# Prompt para cambiar «Plan de estudio» desde un chat de Claude

Copia todo lo que hay dentro del recuadro y pégalo en un chat nuevo de Claude.
Cambia solo la última parte («LO QUE QUIERO HOY») cada vez.

```text
Quiero que cambies los datos de mi app «Plan de estudio» (artifact eeed6aa3-93ac-46f1-938f-6df241539cae). Háblame en español, fácil y paso a paso.

DÓNDE ESTÁN LOS DATOS
- Plan de estudio: base de datos del artifact eeed6aa3-93ac-46f1-938f-6df241539cae, documento data/users/<mi id>/plan. Mi id es el que te dé la base de datos (db_whoami o user.id). Hasta ahora ha sido u_677Kpj7VzV4tn3AgcJ2Zpw.
- Mi Agenda (solo para LEER, no la cambies): artifact 302b1c58-a09f-4673-8c79-68a41f1d92a8, documento data/users/<mi id>/agenda.
  - En "events", cada elemento lleva fecha (date), hora de inicio (s), hora de fin (e), título (t) y tipo (cat).
  - En "tasks" están mis tareas.
- Mi calendario: si tienes acceso, míralo también. Si no, dímelo y sigue solo con Mi Agenda.

CÓMO ES EL DOCUMENTO DEL PLAN (lo importante)
- La app CALCULA sola qué estudiar cada día a partir de estos datos. No hay que escribir el plan día a día: se cambian los datos y la app replanifica.
- Formatos:
  - Fechas "AAAA-MM-DD". Horas "HH:MM".
  - weekday: 0 = lunes … 6 = domingo.
  - En pins, start son los minutos desde las 00:00 (600 = 10:00).
- Campos principales:
  - schedule[]: semana tipo, más bloques de un solo día.
    - Forma: {id, weekday, start, end, kind:"fijo"|"estudio", label, sets:["clase","vacaciones"], from?, until?, place?:"casa"|"fuera", placeName?, note?}
    - kind "estudio" es un hueco para estudiar. kind "fijo" es algo que no se pisa (comida, recoger a alguien…).
    - Para algo de UN solo día, pon from y until con esa fecha, y weekday el de ese día.
  - placeOverrides[]: cambia el sitio de los huecos entre dos fechas.
    - Forma: {id, from, to, place, placeName, scope:"todos"|"manana"|"tarde"}
    - Por ejemplo: hoy por la tarde estoy en la biblioteca.
  - exceptions[]: {date, type:"libre"|"manana", until?:"14:00", note?}. libre = no estudio ese día. manana = solo estudio por la mañana.
  - pins[]: bloque concreto fijado con candado: {id, unitId, date, start, minutes}. Úsalo solo si te pido algo a una hora exacta.
  - units[]: unidades de estudio {id, subjectId, title, minutes, phase, order, dependsOn[], place?, optional, cutRank, cut, doneMinutes}.
    - doneMinutes = minutos ya hechos. Si te digo que he hecho algo, súmalo ahí.
  - checks{fecha}{clave}: lo marcado en la pantalla Hoy, {status:"hecha"|"medias"|"no", missing?, minutes, unitId, start}. La clave es "fecha-minuto-unidad", por ejemplo "2026-12-21-565-ppt-t1".
    - Si te digo que HOY no he hecho algo, márcalo ahí como "no" y pon replanAt{hoy} = minuto actual: la app lo recoloca sola.
  - logs{fecha}: balance de la noche {date, crooked, closed:true, plannedMinutes, studiedMinutes, note, items:[]}.
    - Si un día no estudié, pon studiedMinutes 0 y una nota.
  - subjects[] (asignaturas y exámenes), periods[], recurring[] (Anki), settings, checks, weekTests: no los toques salvo que te lo pida.
- Mi Agenda tiene su propio plan de estudio en "tasks" y en eventos de tipo "est". NO lo copies: el plan lo hace la app.
  - De Mi Agenda solo me interesan los compromisos que no son estudio: familia, comidas, recoger a gente, viajes, médicos… Entran como bloques "fijo" de un solo día.

CÓMO ESCRIBIR SIN ROMPER NADA
1. Lee el documento del plan y apunta su versión.
2. Mira qué hay ya. No dupliques nada: busca si ya existe un bloque igual (mismo día y hora) o un id parecido.
3. Antes de escribir, enséñame una lista corta y sencilla de los cambios que vas a hacer, y espera a que te diga «sí».
4. Escribe con op "merge" e ifVersion igual a la versión que leíste.
   - Las listas (schedule, placeOverrides, exceptions, pins, units) se sustituyen enteras. Manda la lista completa con tu cambio dentro, nunca solo el elemento nuevo.
   - Pon rev = rev + 1, updatedBy = "claude" y updatedAt con la fecha y hora actuales.
   - Usa ids nuevos que empiecen por "claude-" seguido de la fecha, por ejemplo "claude-comida-1228".
5. Si la escritura falla porque la versión ha cambiado, vuelve a leer y repite.
6. Al final dime qué has cambiado. Dime también que abra la app (pestañas Hoy y Semana) para ver el plan nuevo; si ya la tengo abierta, se actualiza sola.

LO QUE QUIERO HOY
Organiza mi estudio de hoy: estoy en la biblioteca y tengo aquí mis apuntes. Ten en cuenta que ayer no estudié nada.
Actualiza la app con los compromisos de Mi Agenda y de mi calendario desde hoy hasta el 7 de enero, ambos incluidos.
Después hazme un resumen del plan día a día hasta el 7 de enero, y avísame de lo que no da tiempo a estudiar.
```
