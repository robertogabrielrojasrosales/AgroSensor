/**
 * El modelo suele responder con formato Markdown (**negritas**, * viñetas, # títulos), pero el chat
 * muestra texto simple. Esta función quita los símbolos y deja viñetas legibles.
 */
export function limpiarMarkdown(texto: string): string {
  return texto
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^([ \t]*)[*+][ \t]+/gm, '$1• ')
    .replace(/\*+/g, '')
    .replace(/`+/g, '')
}
