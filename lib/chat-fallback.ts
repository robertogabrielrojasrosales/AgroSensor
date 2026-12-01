import { streamText, type LanguageModel, type ModelMessage } from 'ai'

export type OpcionesChat = {
  /** Modelos en orden de preferencia: si uno falla, se prueba el siguiente. */
  modelos: LanguageModel[]
  system: string
  messages: ModelMessage[]
  temperature?: number
  /** Tiempo máximo (ms) para recibir el primer texto de cada modelo. */
  primeraRespuestaMs?: number
  onFallo?: (info: { intento: number; error: unknown }) => void
}

/**
 * Responde con el primer modelo que entregue texto. Si un modelo está saturado, se cae o tarda demasiado
 * en empezar a responder, prueba con el siguiente. Devuelve null si ninguno respondió.
 */
export async function responderConRespaldo(opciones: OpcionesChat): Promise<Response | null> {
  const { modelos, system, messages, temperature, primeraRespuestaMs = 20_000, onFallo } = opciones

  for (let intento = 0; intento < modelos.length; intento++) {
    const control = new AbortController()
    const temporizador = setTimeout(() => control.abort(), primeraRespuestaMs)
    let error: unknown

    const resultado = streamText({
      model: modelos[intento],
      system,
      messages,
      temperature,
      maxRetries: intento === modelos.length - 1 ? 2 : 1,
      abortSignal: control.signal,
      onError({ error: e }) {
        error = e
      },
    })

    const iterador = resultado.textStream[Symbol.asyncIterator]()
    let primero: IteratorResult<string> | undefined
    try {
      primero = await iterador.next()
      while (!primero.done && !primero.value) primero = await iterador.next()
    } catch (e) {
      error = e
    }
    clearTimeout(temporizador)

    if (!primero || primero.done) {
      control.abort()
      onFallo?.({ intento, error: error ?? new Error('El modelo no devolvió texto') })
      continue
    }

    const textoInicial = primero.value
    const codificador = new TextEncoder()
    const cuerpo = new ReadableStream<Uint8Array>({
      start(controlador) {
        controlador.enqueue(codificador.encode(textoInicial))
      },
      async pull(controlador) {
        try {
          const siguiente = await iterador.next()
          if (siguiente.done) controlador.close()
          else controlador.enqueue(codificador.encode(siguiente.value))
        } catch (e) {
          onFallo?.({ intento, error: e })
          controlador.close()
        }
      },
      cancel() {
        control.abort()
      },
    })
    return new Response(cuerpo, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }

  return null
}
