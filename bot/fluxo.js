// Conversa com o banco e com o WhatsApp. Recebe os dois prontos, para os testes usarem um WhatsApp falso.
import { acharPendente, ajustarTel, classificar, lerMensagem, segundaDaSemanaAtual } from './logica.js'

const agora = () => new Date().toISOString()
const dormirDeVerdade = (ms) => new Promise((r) => setTimeout(r, ms))
const entre = (a, b) => Math.floor(a + Math.random() * (b - a))
const numero = (jid) => (/@(s\.whatsapp\.net|c\.us)$/.test(jid || '') ? jid.split('@')[0].split(':')[0] : '')

export function criarFluxo({ db, congregacao, sock, eu, log = console.log, anotar = () => {}, dormir = dormirDeVerdade }) {
  const base = db.collection('congregacoes').doc(congregacao)
  const confs = base.collection('confirmacoes')
  const tel = async (id) => ajustarTel((await base.collection('contatos').doc(id).get()).data()?.tel)
  const nome = async (id) => (await base.collection('pessoas').doc(id).get()).data()?.name || 'Pessoa sem ficha'
  const avisarLuccas = (text) => sock().sendMessage(eu(), { text }).catch((e) => log('Não consegui avisar você:', e.message))

  // Só leitura
  async function listar() {
    const semana = segundaDaSemanaAtual()
    const docs = (await confs.where('envio', 'in', ['fila', 'enviando']).get()).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id))
    const completos = await Promise.all(docs.map(async (d) => ({ ...d, nome: await nome(d.pessoaId), tel: await tel(d.pessoaId) })))
    return {
      fila: completos.filter((d) => d.envio === 'fila' && d.semana >= semana && d.tel),
      semTelefone: completos.filter((d) => d.envio === 'fila' && d.semana >= semana && !d.tel),
      passadas: completos.filter((d) => d.envio === 'fila' && d.semana < semana),
      paradas: completos.filter((d) => d.envio === 'enviando'),
    }
  }

  // Reserva antes de enviar: se o bot cair depois disso, a pessoa não recebe duas vezes
  const reservar = (item) => db.runTransaction(async (tx) => {
    const ref = confs.doc(item.id)
    const d = (await tx.get(ref)).data()
    if (!d || d.envio !== 'fila') return 'saiu'
    if (d.texto !== item.texto) return 'mudou' // o que você aprovou não é mais o que está na fila
    tx.update(ref, { envio: 'enviando', enviandoEm: agora() })
    return 'ok'
  })

  let ultimo = 0 // vale entre um lote e outro: dois lotes seguidos também respeitam a pausa
  async function enviar(fila) {
    let enviados = 0
    for (const item of fila) {
      const ref = confs.doc(item.id)
      const falta = ultimo ? ultimo + entre(60000, 180000) - Date.now() : 0
      if (falta > 0) {
        log(`Aguardando ${Math.ceil(falta / 1000)}s antes do próximo...`)
        await dormir(falta)
      }
      const vez = await reservar(item)
      if (vez !== 'ok') { log(`Pulando ${item.nome}: ${vez === 'mudou' ? 'a designação mudou agora. Rode de novo para ver o texto novo.' : 'saiu da fila.'}`); continue }
      let jid
      try {
        const [r] = await sock().onWhatsApp(item.tel)
        if (!r?.exists) {
          await ref.update({ envio: 'falhou', erro: 'o número não está no WhatsApp' })
          log(`${item.nome}: o número não está no WhatsApp.`)
          continue
        }
        jid = r.jid
        await sock().sendPresenceUpdate('composing', jid)
        await dormir(entre(3000, 6000))
      } catch (e) {
        await ref.update({ envio: 'fila' }) // nada saiu ainda
        log(`${item.nome}: a conexão falhou antes do envio e a pessoa continua na fila. (${e.message})`)
        continue
      }
      try {
        ultimo = Date.now()
        const m = await sock().sendMessage(jid, { text: item.texto })
        await ref.update({ envio: 'enviado', enviadoEm: agora(), mensagemId: m?.key?.id || '', erro: '' })
        enviados++
        log(`Enviado para ${item.nome}.`)
      } catch (e) {
        // Pode ter saído: fica "enviando", e o Cronos pede para conferir
        log(`${item.nome}: não sei se a mensagem saiu. Confira no WhatsApp e acerte no Cronos. (${e.message})`)
      }
    }
    return enviados
  }

  /* Bot aberto: percebe quem entrou na fila e pergunta antes de cada lote.
     perguntar(lote) devolve true só com o seu ok. Quem você deixou para depois não é perguntado de novo,
     a não ser que volte para a fila ou que o texto mude. Devolve a função que para de acompanhar. */
  function acompanhar({ perguntar, conectado = () => true, esperaMs = 15000, religarMs = 30000 }) {
    const vistos = new Set()
    const marca = (p) => [p.id, p.naFilaEm, p.texto].join('|')
    let relogio, ocupado = false, denovo = false, parou = false, soltar = () => {}
    // Espera um pouco: vários cliques seguidos no Cronos viram um lote só
    const agendar = (ms = esperaMs) => { if (!parou) { clearTimeout(relogio); relogio = setTimeout(rodar, ms) } }
    async function rodar() {
      if (parou) return
      if (ocupado) { denovo = true; return }
      if (!conectado()) return agendar()
      ocupado = true
      try {
        const { fila, semTelefone, passadas } = await listar()
        const avisar = (l, t) => { const n = l.filter((p) => !vistos.has(marca(p))); n.forEach((p) => vistos.add(marca(p))); if (n.length) log(`${t}: ${n.map((p) => p.nome).join(', ')}`) }
        avisar(semTelefone, 'Sem telefone completo na ficha')
        avisar(passadas, 'De semanas que já passaram, não envio')
        const lote = fila.filter((p) => !vistos.has(marca(p)))
        if (lote.length) {
          if (await perguntar(lote)) await enviar(lote)
          else lote.forEach((p) => vistos.add(marca(p)))
          denovo = true // pode ter entrado alguém enquanto isso
        }
      } catch (e) {
        log('Não consegui ver a fila, tento de novo:', e.message)
        agendar(religarMs)
      }
      ocupado = false
      if (denovo) { denovo = false; agendar() }
    }
    const ouvir = () => {
      if (parou) return
      soltar = confs.where('envio', '==', 'fila').onSnapshot(() => agendar(), (e) => { log('Perdi o contato com a fila, religando:', e.message); setTimeout(ouvir, religarMs) })
    }
    ouvir()
    return () => { parou = true; clearTimeout(relogio); soltar() }
  }

  async function abertas() {
    const semana = segundaDaSemanaAtual()
    const docs = (await confs.where('envio', '==', 'enviado').where('resposta', '==', '').get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => d.pede && d.semana >= semana)
    return Promise.all(docs.map(async (d) => ({ ...d, tel: await tel(d.pessoaId) })))
  }

  // O WhatsApp pode esconder o telefone de quem responde atrás de um código (@lid). Sem o telefone, a resposta se perderia
  async function telefones(key) {
    const jids = [key.remoteJid, key.remoteJidAlt].filter(Boolean)
    const achados = jids.map(numero).filter(Boolean)
    const lid = jids.find((j) => j.endsWith('@lid'))
    if (achados.length || !lid) return achados
    const jid = await Promise.resolve(sock().signalRepository?.lidMapping?.getPNForLID(lid)).catch(() => null)
    return [numero(jid)].filter(Boolean)
  }

  // Uma resposta por vez: duas mensagens seguidas da mesma pessoa não se atropelam
  let fila = Promise.resolve()
  const receber = (m) => (fila = fila.then(() => tratar(m)).catch((e) => log('Erro ao tratar resposta:', e.message)))

  async function tratar(m) {
    const de = m.key?.remoteJid || ''
    if (m.key?.fromMe || /@(g\.us|broadcast|newsletter)$/.test(de)) return
    const lida = m.message ? lerMensagem(m) : null
    if (m.message && !lida) return
    const pendentes = await abertas()
    if (!pendentes.length) return
    const quando = Number(String(m.messageTimestamp ?? 0)) * 1000
    const tels = await telefones(m.key)
    const achadas = acharPendente(pendentes, tels, lida || {}, quando)
    // Só o caminho da mensagem, para achar defeito: sem nome, número nem texto
    anotar(`${de.split('@')[1] || 'sem origem'}, telefone ${tels.length ? 'visto' : 'escondido'}, ${lida ? 'lida' : 'ilegível'}, ${achadas.length} de ${pendentes.length} em aberto`)
    if (!lida) {
      // O WhatsApp costuma mandar de novo em seguida: nada é gravado
      if (achadas.length) log(`Chegou uma mensagem de ${await nome(achadas[0].pessoaId)} que não consegui ler. Se não aparecer a resposta logo, confira no WhatsApp.`)
      return
    }
    // Quem não está aguardando confirmação é ignorado: nada é mostrado na tela
    if (!achadas.length) return

    const resposta = achadas.length === 1 ? classificar(lida.texto) : 'rever'
    const texto = lida.texto.slice(0, 200)
    const gravadas = []
    for (const a of achadas) {
      const ok = await db.runTransaction(async (tx) => {
        const d = (await tx.get(confs.doc(a.id))).data()
        if (!d || d.envio !== 'enviado' || d.resposta !== '') return false // você já decidiu no Cronos
        tx.update(confs.doc(a.id), { resposta, respondidoEm: agora(), textoResposta: resposta === 'sim' ? '' : texto })
        return true
      })
      if (ok) gravadas.push(a)
    }
    if (!gravadas.length) return
    const nomes = (await Promise.all(gravadas.map((a) => nome(a.pessoaId)))).filter((n, i, l) => l.indexOf(n) === i).join(' e ')
    const semanas = [...new Set(gravadas.map((a) => a.rotulo))].join(' e ')
    log(`${nomes}: ${{ sim: 'confirmou', nao: 'recusou', rever: 'respondeu algo para você conferir' }[resposta]}.`)
    if (resposta === 'sim') await sock().sendMessage(de, { text: 'Obrigado, anotado! ✅' })
    else if (resposta === 'nao') {
      await sock().sendMessage(de, { text: 'Tranquilo, obrigado por avisar!' })
      await avisarLuccas(`⚠️ ${nomes} NÃO vai poder fazer a designação da semana de ${semanas}. Resposta: "${texto}"`)
    } else await avisarLuccas(`❓ Confira no Cronos a resposta de ${nomes} (semana de ${semanas}): "${texto}"`)
  }

  return { listar, enviar, receber, abertas, acompanhar }
}
