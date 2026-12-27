/** Letters only, without accents, so that moire finds Moiré. */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** The items in which every word asked for starts some word, those with it in their own name first. Leaves finds leaf too. */
export function search<T extends { name: string; more: string }>(ask: string, items: T[]): T[] {
  const want = plain(ask).split(/[^a-z0-9]+/).filter(Boolean).map(w => (w.length > 4 ? w.replace(/ves$/, '').replace(/ies$/, '') : w)).map(w => (w.length > 3 ? w.replace(/s$/, '') : w))
  const has = (text: string, w: string) => (' ' + plain(text).replace(/[^a-z0-9]+/g, ' ')).includes(' ' + w), rank = (x: T) => want.filter(w => !has(x.name, w)).length
  return want.length ? items.filter(x => want.every(w => has(`${x.name} ${x.more}`, w))).sort((a, b) => rank(a) - rank(b)) : []
}
