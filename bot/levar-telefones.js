// Copia os telefones do contatos.json para o Cronos (coleção contatos, só administradores leem).
//   node levar-telefones.js            -> TESTE: mostra o que faria
//   node levar-telefones.js --gravar   -> grava. Nunca troca um telefone que já está no Cronos
import { fileURLToPath } from 'node:url'
import { ajustarTel } from './logica.js'

const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export function planejar(contatos, pessoas, noCronos) {
  const r = { gravar: [], repetidos: [], incompletos: [], semFicha: [], jaTem: [] }
  for (const [nome, t] of Object.entries(contatos)) {
    if (!String(t ?? '').trim()) continue
    const iguais = pessoas.filter((p) => normalizar(p.name) === normalizar(nome))
    const tel = ajustarTel(t)
    if (!tel) r.incompletos.push(nome)
    else if (!iguais.length) r.semFicha.push(nome)
    else if (iguais.length > 1) r.repetidos.push(nome)
    else if (noCronos[iguais[0].id]) r.jaTem.push(nome)
    else r.gravar.push({ id: iguais[0].id, nome, tel })
  }
  return r
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { abrirBanco, lerJson } = await import('./config.js')
  const { db, congregacao } = abrirBanco()
  const base = db.collection('congregacoes').doc(congregacao)
  const pessoas = (await base.collection('pessoas').get()).docs.map((d) => ({ id: d.id, name: d.data().name }))
  const noCronos = Object.fromEntries((await base.collection('contatos').get()).docs.map((d) => [d.id, d.data().tel]))
  const p = planejar(lerJson('./contatos.json'), pessoas, noCronos)
  const lista = (t, l) => l.length && console.log(`\n${t} (${l.length}):\n  ${l.map((x) => x.nome ? `${x.nome}: ${x.tel}` : x).join('\n  ')}`)
  lista('Vão para o Cronos', p.gravar)
  lista('Já têm telefone no Cronos, não mexo', p.jaTem)
  lista('Nome repetido no cadastro, preencha à mão', p.repetidos)
  lista('Número incompleto (falta o DDD?)', p.incompletos)
  lista('Sem ficha com esse nome no Cronos', p.semFicha)
  if (!process.argv.includes('--gravar')) console.log('\nTESTE: nada foi gravado. Para gravar: node levar-telefones.js --gravar')
  else {
    for (const x of p.gravar) await base.collection('contatos').doc(x.id).create({ tel: x.tel })
    console.log(`\n${p.gravar.length} telefones gravados.`)
  }
}
