// Humedad óptima del suelo (%) por cultivo. Son los mismos rangos que usa el asistente del chat
// (app/api/chat/route.ts); una prueba comprueba que ambos coincidan.
export type RangoHumedad = { min: number; max: number }

// Puntos porcentuales por debajo del mínimo del cultivo en los que el estado es «En riesgo».
// Más abajo es «Crítico».
export const MARGEN_RIESGO = 10

// Umbrales cuando el cultivo no está en la lista (texto libre): los de siempre en la app.
export const UMBRALES_GENERALES = { optimoDesde: 35, riesgoDesde: 20 } as const

const RANGOS: Array<{ nombres: string[]; min: number; max: number }> = [
  // Hortalizas y cultivos intensivos
  { nombres: ['tomate'], min: 60, max: 70 },
  { nombres: ['esparrago'], min: 60, max: 70 },
  { nombres: ['aji', 'pimiento'], min: 60, max: 70 },
  { nombres: ['lechuga'], min: 65, max: 80 },
  { nombres: ['brocoli', 'coliflor'], min: 60, max: 75 },
  { nombres: ['pepino'], min: 65, max: 80 },
  { nombres: ['zapallo', 'calabaza'], min: 55, max: 70 },
  { nombres: ['alcachofa'], min: 55, max: 70 },
  { nombres: ['apio'], min: 70, max: 85 },
  { nombres: ['espinaca'], min: 65, max: 75 },
  // Tubérculos, raíces y bulbos
  { nombres: ['papa'], min: 60, max: 75 },
  { nombres: ['camote'], min: 50, max: 65 },
  { nombres: ['yuca'], min: 45, max: 65 },
  { nombres: ['cebolla'], min: 60, max: 75 },
  { nombres: ['ajo'], min: 55, max: 70 },
  { nombres: ['zanahoria'], min: 60, max: 70 },
  { nombres: ['betarraga', 'remolacha'], min: 60, max: 70 },
  { nombres: ['jengibre', 'kion'], min: 65, max: 80 },
  // Berries y frutales de clima templado
  { nombres: ['fresa'], min: 65, max: 75 },
  { nombres: ['arandano'], min: 45, max: 65 },
  { nombres: ['frambuesa', 'mora'], min: 55, max: 70 },
  { nombres: ['kiwi'], min: 55, max: 70 },
  { nombres: ['manzana'], min: 50, max: 65 },
  { nombres: ['durazno', 'melocoton'], min: 45, max: 65 },
  { nombres: ['pera'], min: 50, max: 65 },
  { nombres: ['uva', 'vid'], min: 35, max: 55 },
  // Frutales tropicales, cítricos y agroindustriales
  { nombres: ['banano', 'platano'], min: 65, max: 80 },
  { nombres: ['maracuya'], min: 55, max: 70 },
  { nombres: ['papaya'], min: 55, max: 70 },
  { nombres: ['palta', 'aguacate'], min: 50, max: 65 },
  { nombres: ['limon', 'citricos', 'citrico', 'naranja', 'mandarina'], min: 45, max: 60 },
  { nombres: ['mango'], min: 40, max: 60 },
  { nombres: ['pina'], min: 40, max: 55 },
  { nombres: ['sandia', 'melon'], min: 50, max: 65 },
  { nombres: ['granadilla', 'chirimoya'], min: 55, max: 70 },
  { nombres: ['lucuma'], min: 45, max: 60 },
  { nombres: ['olivo', 'aceituna'], min: 30, max: 45 },
  { nombres: ['cana de azucar'], min: 50, max: 70 },
  { nombres: ['cafe'], min: 50, max: 65 },
  { nombres: ['cacao'], min: 60, max: 75 },
  // Frutos secos y oleaginosas
  { nombres: ['mani', 'cacahuate'], min: 45, max: 60 },
  { nombres: ['pistacho'], min: 30, max: 45 },
  { nombres: ['almendra'], min: 35, max: 55 },
  { nombres: ['nuez', 'nogal'], min: 45, max: 65 },
  { nombres: ['pecana'], min: 50, max: 65 },
  { nombres: ['avellana'], min: 45, max: 65 },
  { nombres: ['maranon', 'anacardo'], min: 35, max: 50 },
  { nombres: ['girasol'], min: 35, max: 55 },
  // Cereales, leguminosas, aromáticas y zonas áridas
  { nombres: ['maiz', 'choclo'], min: 35, max: 55 },
  { nombres: ['arroz'], min: 70, max: 85 },
  { nombres: ['trigo', 'cebada'], min: 35, max: 55 },
  { nombres: ['quinua'], min: 30, max: 50 },
  { nombres: ['frijol', 'frejol', 'pallar', 'lenteja'], min: 45, max: 60 },
  { nombres: ['alfalfa'], min: 45, max: 65 },
  { nombres: ['algodon'], min: 30, max: 50 },
  { nombres: ['oregano', 'albahaca', 'hierbabuena'], min: 45, max: 60 },
  { nombres: ['pitahaya'], min: 25, max: 45 },
  { nombres: ['tuna', 'nopal'], min: 20, max: 35 },
]

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Busca el rango del cultivo por su nombre (acepta tildes, mayúsculas y nombres alternativos). */
export function buscarRangoHumedad(cultivo: string | undefined): RangoHumedad | undefined {
  if (!cultivo) return undefined
  const texto = normalizar(cultivo)
  const encontrado = RANGOS.find(({ nombres }) =>
    nombres.some((nombre) => new RegExp(`(^|[^a-z])${nombre}([^a-z]|$)`).test(texto)),
  )
  return encontrado ? { min: encontrado.min, max: encontrado.max } : undefined
}

/** Humedad mínima para «Óptimo» y mínima para «En riesgo» (por debajo de esta es «Crítico»). */
export function umbralesHumedad(cultivo?: string) {
  const rango = buscarRangoHumedad(cultivo)
  if (!rango) return { ...UMBRALES_GENERALES }
  return { optimoDesde: rango.min, riesgoDesde: Math.max(1, rango.min - MARGEN_RIESGO) }
}
