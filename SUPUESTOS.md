# Supuestos

Detalles que el encargo no fijaba y cómo los he resuelto. Todo se puede cambiar en **Configuración**.

## Semana tipo

1. **Horas de los bloques espirituales** (no venían): oración personal 07:30-07:50 de lunes a sábado y 08:30-08:50 el domingo; lectura espiritual 08:35-09:00 entre semana, 09:20-09:45 el sábado y 09:00-09:25 el domingo; rosario 22:35-22:55 y lectura personal 23:00-24:00 todos los días. Los he puesto donde no pisan ningún hueco de estudio.
2. **Misa**: entre semana 07:55-08:30 en Moncada (miércoles y viernes llevan la nota «puede ser a las 08:50 en el Colegio Cumbres»); sábado 08:30-09:15 en Alfara; domingo 20:30-21:15. Duración supuesta: 35-45 min.
3. **Prácticas de fútbol, clases particulares y gimnasio** siguen activos en vacaciones. Como los bloques fijos nunca se solapan con el estudio, **recortan el hueco de 16:00-18:30 de vacaciones**: el lunes y el martes queda 16:00-17:30; el miércoles, 16:00-16:30 y 17:30-18:00; el jueves, 16:00-18:00; el viernes, 16:00-16:30 y 17:30-18:30. Si en vacaciones no los tienes, ponles una fecha «hasta» en Configuración → Semana tipo y ese tiempo vuelve al estudio.
4. **Clases de la universidad**: solo en la semana con clase y hasta el 22 de diciembre.
5. **Semana de vacaciones**: del 23 de diciembre al 18 de enero (las vacaciones y «enero hasta el último examen» usan la misma semana tipo).
6. **Casas de tu hermano y de tu hermana**: del 26 al 31 de diciembre (hermano) y del 2 al 4 de enero (hermana), **solo los huecos de mañana** cuentan como «fuera»; los de tarde siguen en casa. El 25 y el 1 siguen siendo libres. Al principio planteé que fueran todos los huecos, pero entonces Psicopatología (solo en casa) se quedaba sin 6 h y Psicometría sin 11 h. Con solo las mañanas, Psicofarmacología cabe entera y Psicopatología también. Se cambia en Configuración → Días especiales → Cambios de sitio.

## Reglas del planificador

7. **Sitio de la asignatura**: si una unidad no tiene sitio, hereda el de su asignatura (Psicopatología → casa; Adictivas → cualquiera).
8. **Orden de la lista**: las dependencias (`despuesDe`) son obligatorias; el orden de la lista se usa como prioridad entre las unidades disponibles. Así los resúmenes de Psicofarmacología pueden ir en cuanto se cumple su dependencia.
9. **Urgencia y prioridad en casa**: urgencia = minutos obligatorios pendientes ÷ minutos de hueco útil (en sus sitios) hasta la antevíspera. Si dos asignaturas están en el mismo tramo de urgencia (tramos de 0,1), en casa decide el orden Psicometría → Psicopatología.
10. **Un bloque diario para el examen más cercano**: se reserva un bloque (hasta 60 min) al final del último hueco del día compatible con su sitio. Si ese día no hay hueco compatible (por ejemplo, un día con solo huecos de fuera y Psicopatología, que va en casa), no se puede garantizar.
11. **Víspera**: solo unidades de fase «repaso» de esa asignatura, 2 h como máximo. Si no quedan unidades de repaso, se pone un bloque genérico «Repaso ligero». El resto del día queda libre. Hay una casilla en Reglas para aprovechar lo que sobre con otras asignaturas (ver «Lo que no cabe»).
12. **Día de examen**: la asignatura deja de planificarse; antes del examen (hasta 30 min antes) se pueden estudiar otras asignaturas y la tarde queda libre. Se supone que el examen dura 2 h.
13. **Día torcido**: la siguiente unidad de la asignatura del examen más cercano (hasta 2 h, editable) y el Anki.
14. **Anki**: 20 min al final del último hueco del día que tenga al menos 20 min, del 1 de diciembre al 6 de enero, salvo el 25 y el 1.
15. **Tareas sueltas** (sin asignatura): solo se planifican si están fijadas con candado. La Mentoría va el domingo 20 de 12:30 a 13:30.
16. **Orden de recorte** de la 2.ª pasada del dossier («los tipos menos importantes»): 22-32, luego 6-9, luego 1-5 y por último 10-21 (el Simulacro 2 depende de esta). Se cambia con el campo «Orden de recorte» de cada unidad.
17. **«Solo mañana»**: cuentan los huecos que empiezan antes de las 14:00 y se usan enteros.
18. **Balance**: lo que no marques cuenta como no hecho. Las horas estudiadas se calculan de lo marcado y se pueden corregir a mano.
19. **Racha**: días seguidos con balance cerrado y algo de estudio; los días libres no la rompen.
20. **Candado y dependencias**: si fijas una unidad más tarde, las que dependen de ella esperan a que termine.

## Lo que no cabe (con los datos de partida)

Con estas reglas **faltan unas 9 h de Psicometría** antes del 14 de enero. Psicometría y Psicopatología solo van en casa, y las horas de casa antes del 7 de enero se las lleva casi todas Psicopatología, que tiene el examen antes. La app lo avisa en rojo y propone recortar, por este orden: Carlson (opcional, 3 h) y la 2.ª pasada de los tipos 22-32, 6-9, 1-5 y 10-21.

Lo que más ayuda:

- Quitar la casilla «La víspera de un examen no se estudia nada más»: lo que falta de Psicometría baja a **1 h**, aunque entonces faltan 30 min de Psicofarmacología.
- Desactivar en vacaciones las clases particulares o el gimnasio (supuesto 3).
- Permitir que alguna unidad de Psicometría vaya también fuera de casa.

## Técnicos

- Para probar otro día: añade `?hoy=2026-12-24` a la dirección.
- Los datos se guardan en el navegador (IndexedDB) **de cada dispositivo**: el PC y el móvil no se sincronizan solos. Para pasar los datos de uno a otro, usa «Copia de seguridad (JSON)» e «Importar copia».
