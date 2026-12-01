import assert from 'node:assert/strict'
import test from 'node:test'
import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { responderConRespaldo } from '../lib/chat-fallback.ts'

const uso = {
  inputTokens: { total: 3, noCache: 3, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
}

function modeloQueResponde(texto) {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start', id: 't1' },
          ...texto.split(' ').map((palabra, i, todas) => ({ type: 'text-delta', id: 't1', delta: i < todas.length - 1 ? `${palabra} ` : palabra })),
          { type: 'text-end', id: 't1' },
          { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, logprobs: undefined, usage: uso },
        ],
      }),
    }),
  })
}

function modeloSaturado() {
  return new MockLanguageModelV4({
    doStream: async () => {
      throw Object.assign(new Error('This model is currently experiencing high demand.'), { statusCode: 503 })
    },
  })
}

function modeloQueNoRespondeNunca() {
  return new MockLanguageModelV4({
    doStream: ({ abortSignal }) =>
      new Promise((_, rechazar) => abortSignal?.addEventListener('abort', () => rechazar(new Error('abortado')))),
  })
}

const base = { system: 'prueba', messages: [{ role: 'user', content: 'hola' }] }

test('usa el primer modelo cuando responde bien', async () => {
  const principal = modeloQueResponde('Respuesta del principal')
  const respaldo = modeloQueResponde('Respuesta del respaldo')
  const respuesta = await responderConRespaldo({ ...base, modelos: [principal, respaldo] })
  assert.ok(respuesta)
  assert.equal(await respuesta.text(), 'Respuesta del principal')
  assert.equal(respaldo.doStreamCalls.length, 0)
})

test('si el modelo está saturado (503) usa el respaldo', async () => {
  const fallos = []
  const respuesta = await responderConRespaldo({
    ...base,
    modelos: [modeloSaturado(), modeloQueResponde('Respuesta del respaldo')],
    onFallo: (info) => fallos.push(info),
  })
  assert.ok(respuesta)
  assert.equal(respuesta.headers.get('content-type'), 'text/plain; charset=utf-8')
  assert.equal(await respuesta.text(), 'Respuesta del respaldo')
  assert.equal(fallos.length, 1)
  assert.equal(fallos[0].intento, 0)
  assert.equal(fallos[0].error.statusCode, 503)
})

test('si el primer modelo tarda demasiado en empezar, usa el respaldo', async () => {
  const inicio = Date.now()
  const respuesta = await responderConRespaldo({
    ...base,
    primeraRespuestaMs: 150,
    modelos: [modeloQueNoRespondeNunca(), modeloQueResponde('Respuesta del respaldo')],
  })
  assert.ok(respuesta)
  assert.equal(await respuesta.text(), 'Respuesta del respaldo')
  assert.ok(Date.now() - inicio < 3000)
})

test('devuelve null si ningún modelo responde', async () => {
  const respuesta = await responderConRespaldo({ ...base, modelos: [modeloSaturado(), modeloSaturado()] })
  assert.equal(respuesta, null)
})

test('entrega la respuesta completa en varios fragmentos', async () => {
  const texto = 'Uno dos tres cuatro cinco seis siete ocho'
  const respuesta = await responderConRespaldo({ ...base, modelos: [modeloSaturado(), modeloQueResponde(texto)] })
  assert.equal(await respuesta.text(), texto)
})
