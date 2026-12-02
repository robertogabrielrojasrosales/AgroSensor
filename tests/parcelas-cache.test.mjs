import assert from 'node:assert/strict'
import test from 'node:test'
import { CACHE_PARCELAS_MS, createParcelasHandler } from '../lib/parcelas-handler.ts'

const usuario = 'roberto@gmail.com'
const otroUsuario = 'lucero@gmail.com'
const hoja = (nombre, id) => ({
  usuario,
  id_parcela: id,
  nombre,
  hectareas: 1,
  cultivo: 'Maíz',
  tipo_sensor: 'Básico',
  antiguedad: 'Hace 2 meses',
  fecha_instalacion: '2026-10-01',
})

// Simula a Make y cuenta cuántas consultas recibe de cada tipo.
function crearEntorno({ lecturas = [] } = {}) {
  const llamadas = { parcelas_listar: 0, lecturas_listar: 0, parcelas_insertar: 0, parcelas_actualizar: 0 }
  let parcelas = [hoja('Parcela Norte', 'P-001')]
  let fallar = false
  const reloj = { ahora: 1_000_000 }
  const handler = createParcelasHandler({
    makeConfig: { url: 'https://hook.us2.make.com/test-hook', apiKey: 'test-secret' },
    cache: new Map(),
    ahora: () => reloj.ahora,
    fetcher: async (_url, opciones) => {
      const { accion, usuario: quien } = JSON.parse(opciones.body)
      llamadas[accion] += 1
      if (fallar && accion === 'parcelas_listar') return Response.json({ success: false }, { status: 500 })
      if (accion === 'parcelas_listar') return Response.json({ success: true, parcelas: parcelas.map((p) => ({ ...p, usuario: quien })) })
      if (accion === 'lecturas_listar') return Response.json({ success: true, lecturas })
      if (accion === 'parcelas_insertar') {
        parcelas = [...parcelas, hoja('Parcela Nueva', 'P-002')]
        return Response.json({ success: true, id_parcela: 'P-002' }, { status: 201 })
      }
      return Response.json({ success: true })
    },
  })
  return { handler, llamadas, reloj, fallar: (valor) => { fallar = valor } }
}

test('listar parcelas dos veces seguidas consulta a Make una sola vez', async () => {
  const { handler, llamadas } = crearEntorno()
  const a = await (await handler.listar(usuario)).json()
  const b = await (await handler.listar(usuario)).json()
  assert.deepEqual(a, b)
  assert.equal(llamadas.parcelas_listar, 1)
})

test('lo guardado vence al pasar el tiempo', async () => {
  const { handler, llamadas, reloj } = crearEntorno()
  await handler.listar(usuario)
  reloj.ahora += CACHE_PARCELAS_MS - 1
  await handler.listar(usuario)
  assert.equal(llamadas.parcelas_listar, 1)
  reloj.ahora += 2
  await handler.listar(usuario)
  assert.equal(llamadas.parcelas_listar, 2)
})

test('cada usuario tiene lo suyo guardado por separado', async () => {
  const { handler, llamadas } = crearEntorno()
  await handler.listar(usuario)
  await handler.listar(otroUsuario)
  assert.equal(llamadas.parcelas_listar, 2)
  await handler.listar(usuario.toUpperCase())
  assert.equal(llamadas.parcelas_listar, 2)
})

test('las lecturas de una parcela sin datos gastan una consulta de lecturas y una de parcelas, y no se repiten', async () => {
  const { handler, llamadas } = crearEntorno()
  await handler.listarLecturas(usuario, 'P-001')
  await handler.listarLecturas(usuario, 'P-001')
  assert.equal(llamadas.lecturas_listar, 1)
  assert.equal(llamadas.parcelas_listar, 1)
})

test('varias tarjetas comparten una sola consulta de parcelas', async () => {
  const { handler, llamadas } = crearEntorno()
  await handler.listar(usuario)
  await Promise.all(['P-001', 'P-002', 'P-003'].map((id) => handler.listarLecturas(usuario, id)))
  assert.equal(llamadas.parcelas_listar, 1)
  assert.equal(llamadas.lecturas_listar, 3)
})

test('un error no se guarda: el siguiente intento vuelve a consultar', async () => {
  const { handler, llamadas, fallar } = crearEntorno()
  fallar(true)
  const respuesta = await handler.listar(usuario)
  assert.equal(respuesta.ok, false)
  fallar(false)
  const segunda = await handler.listar(usuario)
  assert.equal(segunda.status, 200)
  assert.equal(llamadas.parcelas_listar, 2)
})

test('al registrar una parcela se pide la lista fresca y se descarta lo guardado', async () => {
  const { handler, llamadas } = crearEntorno()
  await handler.listar(usuario)
  const nueva = await handler.insertar(
    new Request('http://localhost/api/parcelas', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Parcela Nueva', hectareas: 1, cultivo: 'Maíz', tipo_sensor: 'Básico', fecha_instalacion: '2026-10-01' }),
    }),
    usuario,
  )
  assert.equal(nueva.status, 201)
  assert.equal(llamadas.parcelas_listar, 2) // la guardada no sirve para asignar el ID nuevo
  const lista = await (await handler.listar(usuario)).json()
  assert.equal(llamadas.parcelas_listar, 3) // tras registrar, hay que volver a consultar
  assert.equal(lista.parcelas.length, 2)
})

test('al actualizar una parcela se descarta lo guardado', async () => {
  const { handler, llamadas } = crearEntorno()
  await handler.listar(usuario)
  const respuesta = await handler.actualizar(
    new Request('http://localhost/api/parcelas', {
      method: 'PATCH',
      body: JSON.stringify({ id_parcela: 'P-001', cultivo: 'Papa', hectareas: 2, tipo_sensor: 'Básico' }),
    }),
    usuario,
  )
  assert.equal(respuesta.status, 200)
  await handler.listar(usuario)
  assert.equal(llamadas.parcelas_listar, 2)
})

test('sin memoria compartida cada consulta va a Make, como antes', async () => {
  let consultas = 0
  const handler = createParcelasHandler({
    makeConfig: { url: 'https://hook.us2.make.com/test-hook', apiKey: 'test-secret' },
    fetcher: async () => {
      consultas += 1
      return Response.json({ success: true, parcelas: [hoja('Parcela Norte', 'P-001')] })
    },
  })
  await handler.listar(usuario)
  await handler.listar(usuario)
  assert.equal(consultas, 2)
})
