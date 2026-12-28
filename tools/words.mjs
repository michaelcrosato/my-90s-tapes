// Checks the words: is every line of the page in every language, with its blanks and plural forms, and is every line there used?
// The rules are those of 52in1's languages.md. node tools/words.mjs
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { words } from '../build.mjs'
const root = fileURLToPath(new URL('../', import.meta.url)),
  LANGUAGES = ['zh-Hans', 'hi', 'es-419', 'ar', 'fr', 'bn', 'pt-BR', 'ru', 'id'],
  SCRIPT = {
    'zh-Hans': /\p{Script=Han}/u,
    hi: /\p{Script=Devanagari}/u,
    ar: /\p{Script=Arabic}/u,
    bn: /\p{Script=Bengali}/u,
    ru: /\p{Script=Cyrillic}/u,
  }
let bad = 0
for (const tape of ['interview', 'supper', 'breakfast', 'menu']) {
const { lines: { lines, notes, max, names, brief }, translations } = words(tape)
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  if (!ok) console.log(`✗ ${tape}: ${what.padEnd(48)} ${more}`)
}
const forms = (v) => (typeof v === 'string' ? { other: v } : v),
  tags = (s) => (s.match(/\{[^{}]*\}/g) || []).sort().join(),
  width = (s) =>
    [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s.replace(/\{[^{}]*\}/g, ''))].reduce(
      (n, { segment }) => n + (/\p{Script=Han}/u.test(segment) ? 2 : 1),
      0,
    )

// ---- the lines themselves
const odd = Object.keys(lines).filter((id) => !/^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(id))
tell(!odd.length && [...Object.keys(notes), ...Object.keys(max)].every((id) => id in lines), 'the ids are in order', odd.join(' '))
tell(brief.length > 200 && names.length > 0, 'translators have a brief and the names')
const source = (tape === 'menu' ? ['menu/page.js', 'menu/page.html'] : [...fs.readdirSync(root + 'src').map((f) => 'src/' + f), `tapes/${tape}/tape.js`])
  .filter((f) => /\.(js|html)$/.test(f))
  .map((f) => fs.readFileSync(root + f, 'utf8'))
  .join('\n')
// many ids are put together while the game runs, so a line counts as used if the code names it, or where it begins
const unused = Object.keys(lines).filter((id) => {
  const part = id.split('.')
  if (tape === 'menu' && /^(supper|breakfast|interview)\.(when|about)$/.test(id)) return false // menu/page.js asks for them by the tape that is chosen
  return (
    !source.includes(`'${id}'`) &&
    !source.includes(`"${id}"`) &&
    !part.some((_, i) => i && new RegExp(`['"\`]${part.slice(0, i).join('\\.')}\\.['"$]`).test(source))
  )
})
tell(!unused.length, 'every line is used', unused.join(' '))
const asked = [...source.matchAll(/\bt\('([a-z0-9_.]+)'/g)].map((m) => m[1]).filter((id) => !id.endsWith('.') && !(id in lines) && !(tape === 'interview' && id === 'menu.trick'))
tell(!asked.length, 'every line the code asks for exists', asked.join(' '))

// ---- the translations
for (const code of LANGUAGES) {
  const T = translations[code]
  if (!T) {
    tell(false, code, 'is missing')
    continue
  }
  const need = new Intl.PluralRules(code).resolvedOptions().pluralCategories,
    wrong = [],
    wide = []
  for (const id of Object.keys(T.lines)) if (!(id in lines)) wrong.push(id + ': not a line of the game')
  for (const [id, line] of Object.entries(lines)) {
    if (id.startsWith('dev.')) continue // who made what stays as it is
    const v = T.lines[id]
    if (!v) {
      wrong.push(id + ': missing')
      continue
    }
    const counts = typeof line === 'object'
    if (counts !== (typeof v === 'object')) wrong.push(id + ': one of them has plural forms')
    if (counts) for (const f of need) if (!v[f]) wrong.push(`${id}: no form for "${f}"`)
    if (counts && line.zero && !v.zero) wrong.push(id + ': no line for none')
    for (const [f, s] of Object.entries(forms(v))) {
      const want = tags(forms(line).other),
        got = tags(s)
      // a form for exactly one, two or none may do without its number
      const bare =
        counts && (f === 'zero' || f === 'two' || (f === 'one' && code === 'ar')) && got === tags(forms(line).other.replace('{count}', ''))
      if (got !== want && !bare) wrong.push(`${id} (${f}): ${got || 'no blanks'} instead of ${want}`)
      if (!s.trim()) wrong.push(id + ': empty')
      if (SCRIPT[code] && !SCRIPT[code].test(s) && !/^(PlayStation|Xbox|\W|\d)/.test(s) && /\p{L}/u.test(s.replace(/\{[^{}]*\}/g, '')))
        wrong.push(`${id}: not in its own writing: ${s}`)
      if (max[id] && width(s) > max[id]) wide.push(`${id} ${width(s)}/${max[id]}`)
    }
  }
  if (SCRIPT[code] && names.some((n) => !T.names?.[n])) wrong.push('a name has no spelling')
  tell(
    !wrong.length,
    `${code}: ${Object.keys(T.lines).length} lines`,
    wrong.slice(0, 6).join(' | ') + (wide.length ? ' wider than they should be: ' + wide.join(', ') : ''),
  )
}
}
console.log(bad ? `✗ ${bad} of them went wrong` : 'words: all three tapes and their menu in ten languages, all there')
process.exit(bad ? 1 : 0)
