import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { CULTIVO_GROUPS } from '../lib/cultivos.ts'
import { buscarRangoHumedad, umbralesHumedad } from '../lib/cultivos-humedad.ts'
import { INITIAL_PARCELS, getStatus } from '../lib/agro-data.ts'
import { generarLecturasEjemplo } from '../lib/lecturas-ejemplo.ts'

test('todos los cultivos de la lista tienen rango de humedad', () => {
  const sinRango = CULTIVO_GROUPS.flatMap((grupo) => grupo.items).filter((cultivo) => !buscarRangoHumedad(cultivo))
  assert.deepEqual(sinRango, [])
})

test('los rangos de la app coinciden con los del asistente del chat', () => {
  const ruta = new URL('../app/api/chat/route.ts', import.meta.url)
  const lineas = [...readFileSync(ruta, 'utf8').matchAll(/^- (.+?): Humedad (\d+)% - (\d+)% \|/gm)]
  assert.equal(lineas.length, 58)
  const diferencias = lineas
    .map(([, nombre, min, max]) => ({ nombre, esperado: [Number(min), Number(max)], real: buscarRangoHumedad(nombre) }))
    .filter(({ esperado, real }) => !real || real.min !== esperado[0] || real.max !== esperado[1])
  assert.deepEqual(diferencias, [])
})

test('reconoce tildes, mayúsculas, nombres alternativos y texto libre', () => {
  assert.deepEqual(buscarRangoHumedad('TOMATE'), { min: 60, max: 70 })
  assert.deepEqual(buscarRangoHumedad('Palta'), { min: 50, max: 65 })
  assert.deepEqual(buscarRangoHumedad('aguacate'), { min: 50, max: 65 })
  assert.deepEqual(buscarRangoHumedad('Piña'), { min: 40, max: 55 })
  assert.deepEqual(buscarRangoHumedad('Maíz amarillo duro'), { min: 35, max: 55 })
  assert.deepEqual(buscarRangoHumedad('choclo'), { min: 35, max: 55 })
  assert.deepEqual(buscarRangoHumedad('Frejol canario'), { min: 45, max: 60 })
})

test('no confunde cultivos con nombres parecidos', () => {
  assert.deepEqual(buscarRangoHumedad('Papa'), { min: 60, max: 75 })
  assert.deepEqual(buscarRangoHumedad('Papaya'), { min: 55, max: 70 })
  assert.equal(buscarRangoHumedad('Ajonjolí'), undefined)
  assert.equal(buscarRangoHumedad('Cultivo desconocido'), undefined)
  assert.equal(buscarRangoHumedad(''), undefined)
})

test('el estado depende del cultivo', () => {
  // Tomate: óptimo desde 60 %, en riesgo de 50 a 59 %, crítico por debajo.
  assert.equal(getStatus(60, 'Tomate'), 'optimo')
  assert.equal(getStatus(59, 'Tomate'), 'riesgo')
  assert.equal(getStatus(50, 'Tomate'), 'riesgo')
  assert.equal(getStatus(49, 'Tomate'), 'critico')
  // Tuna: óptimo desde 20 %, así que 25 % está bien (con el umbral general sería «En riesgo»).
  assert.equal(getStatus(25, 'Tuna (nopal)'), 'optimo')
  assert.equal(getStatus(25), 'riesgo')
  // La misma lectura cambia de estado según el cultivo.
  assert.equal(getStatus(40, 'Maíz'), 'optimo')
  assert.equal(getStatus(40, 'Arroz (bajo riego controlado)'), 'critico')
})

test('un suelo más húmedo que el máximo sigue en óptimo', () => {
  assert.equal(getStatus(90, 'Tomate'), 'optimo')
})

test('un cultivo desconocido conserva los umbrales de siempre', () => {
  assert.deepEqual(umbralesHumedad('Cultivo desconocido'), { optimoDesde: 35, riesgoDesde: 20 })
  assert.equal(getStatus(35, 'Cultivo desconocido'), 'optimo')
  assert.equal(getStatus(34, 'Cultivo desconocido'), 'riesgo')
  assert.equal(getStatus(19, 'Cultivo desconocido'), 'critico')
  assert.equal(getStatus(34), 'riesgo')
})

test('las parcelas de ejemplo conservan su historia: óptimo, en riesgo, crítico y óptimo', () => {
  const estados = Object.fromEntries(INITIAL_PARCELS.map((p) => [p.id, getStatus(p.moisture, p.crop)]))
  assert.deepEqual(estados, { norte: 'optimo', sur: 'riesgo', este: 'critico', simulada: 'optimo' })
})

test('las lecturas de las parcelas de ejemplo siempre están en óptimo para su cultivo', () => {
  const ejemplos = [
    { tipo: 'Básico', cultivo: 'Maíz' },
    { tipo: '7 en 1', cultivo: 'Tomate' },
  ]
  // Varios momentos distintos, porque las lecturas de ejemplo cambian con la hora.
  const momentos = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i * 3, 3 + i * 2)))
  for (const { tipo, cultivo } of ejemplos) {
    for (const ahora of momentos) {
      const lecturas = generarLecturasEjemplo('prueba', { id_parcela: 'P-001', nombre: 'Parcela de sensor', hectareas: 1, tipo_sensor: tipo }, ahora)
      for (const lectura of lecturas) {
        assert.equal(getStatus(lectura.humedad, cultivo), 'optimo', `${cultivo}: ${lectura.humedad}`)
      }
    }
  }
})

test('los sensores simulados quedan en el mismo estado que la parcela', () => {
  for (const parcela of INITIAL_PARCELS) {
    const estado = getStatus(parcela.moisture, parcela.crop)
    for (const sensor of parcela.sensors) {
      const estadoSensor = getStatus(sensor.moisture, parcela.crop)
      assert.ok(estadoSensor === estado || (estado === 'riesgo' && estadoSensor === 'optimo'), `${parcela.id}: ${sensor.moisture}`)
    }
  }
})
