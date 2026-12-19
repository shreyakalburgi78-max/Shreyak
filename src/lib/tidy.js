// Deterministic clean-up that runs in the browser, with or without the AI clean-up step.
// Only safe fixes: dollar signs around code, spacing inside code, a short list of common spelling slips.
const MATH = /\\[a-zA-Z]+|\^|_\{|\{[^}]*\}/
const CODE = /[A-Za-z_][\w.]*\s*\(|\[[^\]]*\]|["']|[A-Za-z_]\w*\.[A-Za-z_]\w*/
const ASSIGN = /^\s*[A-Za-z_]\w*\s*=\s*\S/
const KEYW = /^(if|elif|while|for|in|and|or|not|return|def|class|with|is|lambda|else|assert|yield|import|from|as)$/
const BUILTIN = /^(print|len|range|input|int|float|str|list|dict|set|sum|min|max|abs|round|open|type|sorted|enumerate|zip|map)$/
const SPELL = { teh: 'the', recieve: 'receive', recieved: 'received', seperate: 'separate', definately: 'definitely', occured: 'occurred', wich: 'which', becuase: 'because', untill: 'until', thier: 'their', adress: 'address', beleive: 'believe', accomodate: 'accommodate', enviroment: 'environment', fucntion: 'function', funtion: 'function', retrun: 'return', pritn: 'print', lenght: 'length' }
const fixCase = (src, to) => src === src.toUpperCase() && src.length > 1 ? to.toUpperCase() : src[0] === src[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to

import { protectedLines } from './grid.js'
function stripDollars(text, prot) {
  const hasCode = CODE.test(text.replace(/\$[^$\n]*\$/g, ''))
  return text.split('\n').map((line, n) => prot[n] ? line : line.replace(/(?<!\$)\$([^$\n]+?)\$(?!\$)/g, (m, inner) => {
    if (MATH.test(inner)) return m
    if (CODE.test(inner) || (ASSIGN.test(inner) && (hasCode || /[\[\(]/.test(inner)))) return inner.trim()
    return m
  })).join('\n')
}
function fixCodeSpacing(text, prot) {
  return text.split('\n').map((line, n) => {
    if (prot[n]) return line
    let l = line
    l = l.replace(/\b(plt|np|pd|math|os|sys|random|df|ax|fig|sns)\.\s+(?=[A-Za-z_])/g, '$1.')
    l = l.replace(/([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*) +\(/g, (m, name) => {
      if (KEYW.test(name)) return m
      if (/^[A-Za-z_]\w*$/.test(name) && !BUILTIN.test(name)) return m
      return name + '('
    })
    l = l.replace(/([(\[]) +/g, '$1').replace(/ +([)\]])/g, '$1').replace(/ +,/g, ',').replace(/,(?=[^\s\d"')\]])/g, ', ')
    return l
  }).join('\n')
}
const fixSpelling = (text, prot) => text.split('\n').map((l, n) => prot[n] ? l : l.replace(/\b[A-Za-z]+\b/g, w => { const k = SPELL[w.toLowerCase()]; return k ? fixCase(w, k) : w })).join('\n')
export function tidy(text) {
  if (!text) return text
  const prot = protectedLines(text) // matrix and math lines are copied through unchanged
  return fixSpelling(fixCodeSpacing(stripDollars(text, prot), prot), prot)
}
