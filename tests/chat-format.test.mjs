import assert from 'node:assert/strict'
import test from 'node:test'
import { limpiarMarkdown } from '../lib/chat-format.ts'

test('quita las negritas', () => {
  assert.equal(
    limpiarMarkdown('El pH orientativo para el cultivo de **arándano** es de **4.5 a 5.5** (requiere suelos ácidos).'),
    'El pH orientativo para el cultivo de arándano es de 4.5 a 5.5 (requiere suelos ácidos).',
  )
})

test('convierte las viñetas con asterisco y limpia el resto', () => {
  const entrada = 'Aquí tienes los datos orientativos para el **arándano**:\n* **Humedad orientativa del suelo:** 45% - 65%\n* **Profundidad orientativa para instalar el sensor:** 10 - 20 cm\n*Ten en cuenta que el rango es una referencia.*'
  assert.equal(
    limpiarMarkdown(entrada),
    'Aquí tienes los datos orientativos para el arándano:\n• Humedad orientativa del suelo: 45% - 65%\n• Profundidad orientativa para instalar el sensor: 10 - 20 cm\nTen en cuenta que el rango es una referencia.',
  )
})

test('quita títulos y deja intactas las viñetas con guion y los números', () => {
  assert.equal(limpiarMarkdown('### Pasos\n- Abre la parcela\n- Revisa las alertas (2 de 3)'), 'Pasos\n- Abre la parcela\n- Revisa las alertas (2 de 3)')
})

test('un texto sin formato no cambia', () => {
  const texto = 'Hola, soy el asistente de AgroSensor. ¿En qué te ayudo?'
  assert.equal(limpiarMarkdown(texto), texto)
})

test('no deja asteriscos sueltos mientras llega la respuesta', () => {
  assert.equal(limpiarMarkdown('El valor es **4.5'), 'El valor es 4.5')
})
