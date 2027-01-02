// npm test. Os testes de envio e resposta precisam do emulador do Firestore:
//   npx firebase-tools emulators:exec --only firestore --project demo-cronos "npm test"
import test from 'node:test'
import assert from 'node:assert/strict'
import { ajustarTel, chaveTel, classificar, lerMensagem, segundaDaSemanaAtual } from './logica.js'
import { planejar } from './levar-telefones.js'

test('SIM só quando é claro', () => {
  for (const t of ['Sim', 'sim!', 'Boa noite, irmão! Sim', 'Confirmado 👍', 'Claro que sim', 'ok', 'Pode contar comigo', '👍🏻', '👍', 'Sim, obrigado', 'Com certeza, irmão', 'Bom dia Luccas, sim']) assert.equal(classificar(t), 'sim', t)
})
test('NÃO só quando é claro', () => {
  for (const t of ['Não', 'nao', 'Claro que não', 'Infelizmente não', 'Bom dia. Não vou poder', 'Não posso, irmão']) assert.equal(classificar(t), 'nao', t)
})
test('dúvida fica para o Luccas', () => {
  for (const t of ['Pode ser outro dia?', 'Ok, vou ver', 'Posso te confirmar amanhã?', 'Certo, mas vou viajar', 'Não tem problema', 'Não se preocupe, estarei lá', 'sim, mas chego tarde', 'sim e não', 'Sim?', 'Vou estar viajando', '[áudio]', '👎', 'ok 😔', '🙏', 'Bom dia', '', 'Não sei', 'Sim, só a leitura', 'sim 1']) assert.equal(classificar(t), 'rever', t)
})
test('telefones', () => {
  assert.equal(ajustarTel('(17) 99999-0001'), '5517999990001'); assert.equal(ajustarTel('99999-0001'), ''); assert.equal(ajustarTel('+55 17 99999-0001'), '5517999990001')
  assert.equal(chaveTel('551799990001'), chaveTel('17999990001')) // com e sem o nono dígito
  assert.notEqual(chaveTel('11999990001'), chaveTel('17999990001')) // outro DDD é outra pessoa
})
test('formatos de mensagem', () => {
  assert.equal(lerMensagem({ message: { ephemeralMessage: { message: { extendedTextMessage: { text: 'Sim', contextInfo: { stanzaId: 'M1' } } } } } }).citada, 'M1')
  assert.equal(lerMensagem({ message: { audioMessage: {} } }).texto, '[áudio]')
  assert.equal(lerMensagem({ message: { protocolMessage: {} } }), null); assert.equal(lerMensagem({ message: { reactionMessage: { text: '', key: { id: 'x' } } } }), null)
})
test('segunda-feira da semana', () => { assert.equal(segundaDaSemanaAtual(new Date(2027, 0, 3)), '2026-12-28'); assert.equal(segundaDaSemanaAtual(new Date(2027, 0, 4)), '2027-01-04') })
test('levar telefones: não mistura nomes repetidos nem troca o que existe', () => {
  const r = planejar({ 'José A': '17999990001', 'Ana B': '17999990002', 'Rui C': '17999990003', Curto: '123', Ninguem: '17999990004', Vazio: '' }, [{ id: '1', name: 'Jose  A' }, { id: '2', name: 'Ana B' }, { id: '3', name: 'ana b' }, { id: '4', name: 'Rui C' }, { id: '5', name: 'Curto' }], { 4: 'x' })
  assert.deepEqual(r, { gravar: [{ id: '1', nome: 'José A', tel: '5517999990001' }], repetidos: ['Ana B'], incompletos: ['Curto'], semFicha: ['Ninguem'], jaTem: ['Rui C'] })
})

const comBanco = { skip: process.env.FIRESTORE_EMULATOR_HOST ? false : 'precisa do emulador do Firestore' }
test('fila inteira, com WhatsApp falso', comBanco, async (t) => {
  const { initializeApp } = await import('firebase-admin/app'), { getFirestore } = await import('firebase-admin/firestore')
  const { criarFluxo } = await import('./fluxo.js')
  initializeApp({ projectId: 'demo-cronos' }); const db = getFirestore(), C = 'congregacoes/bot'
  const seg = segundaDaSemanaAtual(), prox = segundaDaSemanaAtual(new Date(Date.now() + 7 * 864e5)), velha = '2020-01-06'
  let env, falha, log
  const notas = []
  const EU = '5517900000000@s.whatsapp.net'
  const sock = {
    onWhatsApp: async (n) => { if (falha === 'antes') throw Error('caiu'); return falha === 'semzap' ? [] : [{ exists: true, jid: n + '@s.whatsapp.net' }] },
    sendPresenceUpdate: async () => {}, sendMessage: async (jid, { text }) => { if (falha === 'durante') throw Error('caiu'); env.push([jid, text]); return { key: { id: 'M' + env.length } } },
  }
  const f = criarFluxo({ db, congregacao: 'bot', sock: () => sock, eu: () => EU, log: (...a) => log.push(a.join(' ')), anotar: (t) => notas.push(t), dormir: async () => {} })
  const doc = (id) => db.doc(`${C}/confirmacoes/${id}`), ler = async (id) => (await doc(id).get()).data()
  const por = (s, p, o = {}) => doc(`${s}_${p}`).set({ pessoaId: p, semana: s, rotulo: 'semana ' + s, texto: 'oi ' + p, pede: true, envio: 'fila', resposta: '', ...o })
  const limpar = async () => { env = []; log = []; falha = ''; for (const d of (await db.collection(`${C}/confirmacoes`).get()).docs) await d.ref.delete() }
  for (const [p, tel] of [['a', '17999990001'], ['b', '17999990002'], ['c', '17999990001'], ['d', null]]) { await db.doc(`${C}/pessoas/${p}`).set({ name: 'Nome ' + p }); if (tel) await db.doc(`${C}/contatos/${p}`).set({ tel }) }
  const msg = (tel, text, o = {}) => ({ key: { remoteJid: tel + '@s.whatsapp.net', ...o.key }, message: o.message || (o.citada ? { extendedTextMessage: { text, contextInfo: { stanzaId: o.citada } } } : { conversation: text }), messageTimestamp: Math.floor(Date.now() / 1000) + (o.s || 1) })
  const A = '5517999990001', B = '5517999990002'

  await t.test('lista sem gravar nem enviar', async () => {
    await limpar(); await por(seg, 'a'); await por(seg, 'd'); await por(velha, 'b'); await por(prox, 'b', { envio: 'enviando' })
    const l = await f.listar(); assert.deepEqual([l.fila, l.semTelefone, l.passadas, l.paradas].map((x) => x.map((p) => p.pessoaId).join()), ['a', 'd', 'b', 'b'])
    assert.equal(env.length, 0); assert.equal((await ler(`${seg}_a`)).envio, 'fila')
  })
  await t.test('envia uma vez só', async () => {
    await limpar(); await por(seg, 'a'); const { fila } = await f.listar()
    assert.equal(await f.enviar(fila), 1); assert.equal(await f.enviar(fila), 0); assert.equal(env.length, 1)
    const d = await ler(`${seg}_a`); assert.equal(d.envio, 'enviado'); assert.equal(d.mensagemId, 'M1')
  })
  await t.test('texto trocado depois do ok não sai', async () => { await limpar(); await por(seg, 'a'); const { fila } = await f.listar(); await doc(`${seg}_a`).update({ texto: 'outro' }); await f.enviar(fila); assert.equal(env.length, 0); assert.equal((await ler(`${seg}_a`)).envio, 'fila') })
  await t.test('quedas: antes volta à fila, durante fica para conferir', async () => {
    for (const [q, e] of [['antes', 'fila'], ['durante', 'enviando'], ['semzap', 'falhou']]) { await limpar(); await por(seg, 'a'); const { fila } = await f.listar(); falha = q; await f.enviar(fila); assert.equal((await ler(`${seg}_a`)).envio, e, q) }
  })
  await t.test('bot aberto: junta os cliques, pergunta uma vez e só envia com o ok', async () => {
    await limpar(); const lotes = []; let ok = false, ligado = false
    const ate = async (c, q) => { for (let i = 0; i < 100; i++) { if (await c()) return; await new Promise((r) => setTimeout(r, 30)) } assert.fail('não aconteceu: ' + q) }
    const quieto = () => new Promise((r) => setTimeout(r, 400))
    const parar = f.acompanhar({ perguntar: async (l) => { lotes.push(l.map((p) => p.pessoaId).join()); return ok }, conectado: () => ligado, esperaMs: 120, religarMs: 100 })
    try {
      await por(seg, 'a', { naFilaEm: '1' }); await por(seg, 'b', { naFilaEm: '1' }); await quieto(); assert.equal(lotes.length, 0) // sem conexão não pergunta
      ligado = true; await ate(() => lotes.length === 1, 'primeira pergunta'); assert.equal(lotes[0], 'a,b'); await quieto()
      assert.equal(lotes.length, 1); assert.equal(env.length, 0); assert.equal((await ler(`${seg}_a`)).envio, 'fila') // sem ok, fica e não insiste
      ok = true; await por(seg, 'a', { naFilaEm: '2' }); await ate(async () => (await ler(`${seg}_a`)).envio === 'enviado', 'envio de quem voltou à fila')
      assert.deepEqual(lotes, ['a,b', 'a']); assert.equal(env.length, 1); assert.equal((await ler(`${seg}_b`)).envio, 'fila')
      await por(seg, 'b', { naFilaEm: '1', texto: 'novo' }); await ate(() => env.length === 2, 'texto novo'); assert.equal(env[1][1], 'novo')
      await por(seg, 'd', { naFilaEm: '1' }); await ate(() => log.some((l) => /Sem telefone.*Nome d/.test(l)), 'aviso de sem telefone')
      await quieto(); assert.equal(lotes.length, 3); assert.equal(log.filter((l) => /Sem telefone/.test(l)).length, 1)
    } finally { parar() }
    await por(seg, 'c'); await quieto(); assert.equal(lotes.length, 3)
  })
  await t.test('pausa também entre um lote e outro', async () => { await limpar(); await por(seg, 'a'); await f.enviar((await f.listar()).fila); await por(seg, 'b'); log = []; await f.enviar((await f.listar()).fila); assert.match(log[0], /Aguardando/) })
  const enviada = { envio: 'enviado', enviadoEm: new Date().toISOString(), mensagemId: 'X1' }
  await t.test('SIM, NÃO e dúvida', async () => {
    await limpar(); await por(seg, 'a', enviada); await por(seg, 'b', enviada)
    await f.receber(msg(A, 'Sim')); let d = await ler(`${seg}_a`); assert.equal(d.resposta, 'sim'); assert.equal(d.textoResposta, ''); assert.match(env[0][1], /Obrigado/)
    await f.receber(msg(B, 'Claro que não')); d = await ler(`${seg}_b`); assert.equal(d.resposta, 'nao'); assert.equal(env.at(-1)[0], EU); assert.match(env.at(-1)[1], /Nome b NÃO vai/)
    await por(seg, 'b', enviada); await f.receber(msg(B, 'Pode ser outro dia?')); d = await ler(`${seg}_b`); assert.equal(d.resposta, 'rever'); assert.equal(env.at(-1)[0], EU)
    const n = env.length; await f.receber(msg(B, 'sim')); assert.equal((await ler(`${seg}_b`)).resposta, 'rever'); assert.equal(env.length, n) // depois da dúvida, decide o Luccas
  })
  await t.test('áudio vira dúvida; número escondido (@lid) é reconhecido', async () => {
    await limpar(); await por(seg, 'a', enviada); await por(seg, 'b', enviada)
    await f.receber(msg(A, '', { message: { audioMessage: {} } })); assert.equal((await ler(`${seg}_a`)).textoResposta, '[áudio]')
    await f.receber(msg('1', 'sim', { key: { remoteJid: '123456@lid', remoteJidAlt: '551799990002@s.whatsapp.net' } })); assert.equal((await ler(`${seg}_b`)).resposta, 'sim')
  })
  await t.test('@lid sem telefone junto: usa o mapa do WhatsApp', async () => {
    await limpar(); await por(seg, 'b', enviada); const oculta = { key: { remoteJid: '123456@lid' } }
    await f.receber(msg('1', 'sim', oculta)); assert.equal((await ler(`${seg}_b`)).resposta, ''); assert.match(notas.at(-1), /^lid, telefone escondido, lida, 0 de 1/)
    sock.signalRepository = { lidMapping: { getPNForLID: async (l) => (l === '123456@lid' ? '5517999990002:0@s.whatsapp.net' : null) } }
    try { await f.receber(msg('1', 'sim', oculta)) } finally { delete sock.signalRepository }
    assert.equal((await ler(`${seg}_b`)).resposta, 'sim'); assert.equal(env.at(-1)[0], '123456@lid')
  })
  await t.test('mensagem ilegível de quem está na espera aparece na janela e não grava', async () => {
    await limpar(); await por(seg, 'a', enviada); const m = msg(A, ''); delete m.message
    await f.receber(m); assert.match(log[0], /Nome a que não consegui ler/); assert.equal((await ler(`${seg}_a`)).resposta, '')
    await f.receber(msg(A, 'sim')); assert.equal((await ler(`${seg}_a`)).resposta, 'sim')
    await por(seg, 'b', enviada); await f.receber(msg('5517988887777', 'segredo')); assert.ok(!/segredo|55179|Nome/.test(notas.join()))
  })
  await t.test('mesmo telefone: citação resolve, sem citação fica para conferir', async () => {
    await limpar(); await por(seg, 'a', enviada); await por(seg, 'c', { ...enviada, mensagemId: 'X2' })
    await f.receber(msg(A, 'sim', { citada: 'X2' })); assert.equal((await ler(`${seg}_c`)).resposta, 'sim'); assert.equal((await ler(`${seg}_a`)).resposta, '')
    await por(prox, 'a', { ...enviada, mensagemId: 'X3' }); await f.receber(msg(A, 'sim')); assert.equal((await ler(`${seg}_a`)).resposta, 'rever'); assert.equal((await ler(`${prox}_a`)).resposta, 'rever')
  })
  await t.test('ignora quem não está na espera, grupos, mensagens antigas e lembretes', async () => {
    await limpar(); await por(seg, 'a', enviada); await por(seg, 'b', { ...enviada, pede: false }); await por(velha, 'b', enviada)
    await f.receber(msg('5517988887777', 'segredo')); await f.receber(msg(B, 'sim')); await f.receber(msg(A, 'sim', { s: -3600 })); await f.receber(msg(A, 'sim', { key: { fromMe: true } })); await f.receber(msg('1', 'sim', { key: { remoteJid: '1@g.us', remoteJidAlt: A + '@s.whatsapp.net' } }))
    await f.receber(msg(A, '', { message: { reactionMessage: { text: '👍', key: { id: 'OUTRA' } } } }))
    assert.equal((await ler(`${seg}_a`)).resposta, ''); assert.equal(env.length, 0); assert.equal(log.length, 0)
    await f.receber(msg(A, '', { message: { reactionMessage: { text: '👍', key: { id: 'X1' } } } })); assert.equal((await ler(`${seg}_a`)).resposta, 'sim')
  })
})
