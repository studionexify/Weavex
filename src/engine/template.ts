/** Fills in the vendor G-code templates: {if}/{elsif}/{else}/{endif}, {expression} and [name]. */
// shortcut: 24/20 is 1.2 here but 1 in the slicers, which divide whole numbers; write such cases out in the template
export type Vars = Record<string, number | string | boolean | (number | string | boolean)[]>

export function evaluate(src: string, vars: Vars): any {
  const tok = src.match(/"[^"]*"|\d+\.?\d*|[A-Za-z_]\w*|&&|\|\||[=!<>]=|[-+*/()<>![\],]/g) ?? []
  let i = 0
  const eat = (t: string) => (tok[i] === t ? (i++, true) : false)
  const need = (t: string) => { if (!eat(t)) throw new Error(`Printer template: expected ${t} in {${src}}`) }
  const levels: Record<string, (a: any, b: any) => any>[] = [
    { '||': (a, b) => a || b }, { '&&': (a, b) => a && b },
    { '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '<': (a, b) => a < b, '>': (a, b) => a > b },
    { '+': (a, b) => a + b, '-': (a, b) => a - b }, { '*': (a, b) => a * b, '/': (a, b) => a / b },
  ]
  const at = (l: number): any => {
    if (l === levels.length) return unary()
    let a = at(l + 1)
    while (tok[i] !== undefined && Object.hasOwn(levels[l], tok[i])) { const f = levels[l][tok[i++]]; a = f(a, at(l + 1)) }
    return a
  }
  const unary = (): any => {
    if (eat('-')) return -unary()
    if (eat('+')) return unary()
    if (eat('!')) return !unary()
    if (eat('(')) { const v = at(0); need(')'); return v }
    const t = tok[i++]
    if (t === undefined) throw new Error(`Printer template: {${src}} is incomplete`)
    if (t[0] === '"') return t.slice(1, -1)
    if (/^\d/.test(t)) return Number(t)
    if ((t === 'min' || t === 'max') && eat('(')) { const a = at(0); need(','); const b = at(0); need(')'); return Math[t](a, b) }
    if (!Object.hasOwn(vars, t)) throw new Error(`Printer template needs "${t}", which Weavex does not set`)
    let v: any = vars[t]
    if (eat('[')) { const k = at(0); need(']'); if (!Array.isArray(v) || v[k] === undefined) throw new Error(`Printer template: no ${t}[${k}]`); return v[k] }
    if (Array.isArray(v)) v = v[vars.current as number]
    return v
  }
  const v = at(0)
  if (i < tok.length) throw new Error(`Printer template: cannot read {${src}}`)
  return v
}

const show = (v: any) => {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('Printer template gave a value that is not a number')
    return String(Number(v.toPrecision(6)))
  }
  return String(v)
}

export function render(template: string, vars: Vars): string {
  // comments that mention slicer values are notes for people, not commands
  const text = template.replace(/\r/g, '').split('\n').filter(l => !/^\s*;.*[[{]/.test(l)).join('\n')
  const out: string[] = [], stack: { on: boolean; done: boolean; outer: boolean }[] = []
  const live = () => stack.every(s => s.on)
  const re = /\{([^{}]*)\}|\[([A-Za-z_]\w*(?:\[\w+\])?)\]/g
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (live()) out.push(text.slice(last, m.index))
    last = re.lastIndex
    const code = (m[1] ?? m[2]).trim(), top = stack[stack.length - 1]
    if (/^if\b/.test(code)) { const outer = live(), on = outer && !!evaluate(code.slice(2), vars); stack.push({ on, done: on, outer }) }
    else if (/^elsif\b/.test(code)) { top.on = top.outer && !top.done && !!evaluate(code.slice(5), vars); top.done ||= top.on }
    else if (code === 'else') { top.on = top.outer && !top.done; top.done = true }
    else if (code === 'endif') stack.pop()
    else if (live()) out.push(show(evaluate(code, vars)))
  }
  if (stack.length) throw new Error('Printer template has an {if} without {endif}')
  out.push(text.slice(last))
  return out.join('').replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').trim()
}
