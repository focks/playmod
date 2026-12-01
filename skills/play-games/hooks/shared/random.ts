/** Injectable for deterministic game tests; production uses the engine's Web Crypto. */
export type Random = () => number

export const cryptoRandom: Random = () => {
  const word = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
  return word / 2 ** 32
}
