// Regras do banco no emulador oficial do Firestore, sem instalar nada no repositório:
//   npx firebase-tools emulators:exec --only firestore --project demo-cronos "node testes/regras.mjs"
import fs from 'node:fs'
const H = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080', P = 'demo-cronos', DOCS = `http://${H}/v1/projects/${P}/databases/(default)/documents`
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const token = (uid, email, ver = true) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: `https://securetoken.google.com/${P}`, aud: P, sub: uid, user_id: uid, email, email_verified: ver, iat: 1, exp: 9999999999, firebase: { sign_in_provider: 'google.com' } })}.`
const val = (v) => typeof v === 'boolean' ? { booleanValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : v && typeof v === 'object' ? { mapValue: { fields: campos(v) } } : { stringValue: String(v) }
const campos = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]))
const req = (t, m, c, o) => fetch(`${DOCS}/${c}`, { method: m, headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), 'content-type': 'application/json' }, body: o && JSON.stringify({ fields: campos(o) }) }).then((r) => r.status)

const r = await fetch(`http://${H}/emulator/v1/projects/${P}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }] } }) })
if (!r.ok) { console.log('As regras não compilam:', await r.text()); process.exit(1) }
const C = 'congregacoes/c1'
await req('owner', 'PATCH', `${C}/config/config`, { admins: ['adm@x'], equipe: { 'mec@x': ['mecanicas'] } })
await req('owner', 'PATCH', `${C}/membros/pub`, { pessoaId: 'p1' })
for (const d of ['pessoas/p1', 'contatos/p1', 'confirmacoes/2027-01-11_p1', 'programacao/2027-01', 'mecanicas/2027-01']) await req('owner', 'PATCH', `${C}/${d}`, { a: 'b' })

const quem = { admin: token('a', 'adm@x'), area: token('m', 'mec@x'), publicador: token('pub', 'pub@x'), fora: token('f', 'fora@x'), 'admin sem e-mail verificado': token('a', 'adm@x', false), 'sem login': null }
const espera = { // [ler, gravar] por documento
  'confirmacoes/2027-01-11_p1': { admin: 'LG' }, 'contatos/p1': { admin: 'LG' },
  'pessoas/p1': { admin: 'LG', area: 'L', publicador: 'L' }, 'programacao/2027-01': { admin: 'LG', area: 'L', publicador: 'L' }, 'mecanicas/2027-01': { admin: 'LG', area: 'LG', publicador: 'L' },
}
let ok = 0, falhas = 0
for (const [d, e] of Object.entries(espera)) for (const [n, t] of Object.entries(quem)) {
  const l = await req(t, 'GET', `${C}/${d}`), g = await req(t, 'PATCH', `${C}/${d}`, { a: 'c' }), q = e[n] || ''
  const certo = l === (q.includes('L') ? 200 : 403) && g === (q.includes('G') ? 200 : 403)
  certo ? ok++ : (falhas++, console.log('FALHA', n, d, l, g))
}
for (const [n, t] of Object.entries(quem)) { const l = await req(t, 'GET', `${C}/confirmacoes`), certo = l === (n === 'admin' ? 200 : 403); certo ? ok++ : (falhas++, console.log('FALHA listar a fila:', n, l)) }
console.log(ok, 'ok', falhas, 'falhas'); process.exit(falhas ? 1 : 0)
