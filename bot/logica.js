// Decisões do bot, sem WhatsApp nem banco: é o que os testes cobrem primeiro.

const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

// ---------------------------------------------------------------- telefones
export function ajustarTel(t) {
  const d = String(t ?? '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) return '55' + d // sem código do país: Brasil
  return d.length >= 12 ? d : '' // incompleto: não dá para enviar
}

// O WhatsApp às vezes entrega o número sem o nono dígito: no Brasil compara DDD + 8 últimos
export function chaveTel(t) {
  const d = ajustarTel(t)
  if (!d) return ''
  return d.startsWith('55') && d.length <= 13 ? d.slice(0, 4) + d.slice(-8) : d
}

// ---------------------------------------------------------------- respostas
const SIM = new Set(['sim', 's', 'ok', 'okay', 'claro', 'posso', 'posso sim', 'consigo', 'consigo sim', 'confirmo', 'confirmado', 'confirmada', 'com certeza', 'vou sim', 'vou fazer', 'vou poder', 'vou poder sim', 'farei', 'pode contar comigo', 'pode contar', 'pode confirmar', 'pode ser', 'combinado', 'fechado', 'beleza', 'certo', 'tranquilo', 'positivo', 'estarei la', 'claro que sim', 'sim posso', 'sim vou', 'sim vou poder', 'sim claro', 'sim com certeza', 'sim confirmado', 'sim confirmo', 'sim consigo', 'sim pode contar', 'sim estarei la', 'sim sem problemas', 'sim sem problema', 'sem problemas', 'sem problema', 'ok confirmado', 'ok pode contar', 'ok combinado'])
const NAO = new Set(['nao', 'n', 'nao posso', 'nao vou poder', 'nao consigo', 'nao vou conseguir', 'nao vai dar', 'nao da', 'nao poderei', 'nao vou', 'infelizmente nao', 'infelizmente nao posso', 'infelizmente nao vou poder', 'infelizmente nao vou conseguir', 'infelizmente nao vai dar', 'claro que nao', 'nao infelizmente', 'nao nao posso', 'nao vou poder fazer', 'nao vou conseguir fazer', 'desta vez nao', 'dessa vez nao'])

// 'sim', 'nao' ou 'rever'. Só vale a frase inteira conhecida: na dúvida, quem decide é o Luccas.
export function classificar(texto) {
  const bruto = String(texto ?? '').trim()
  if (/^(?:(?:👍|✅|🙏|👌)(?:[\u{1F3FB}-\u{1F3FF}]|\uFE0F)*\s*)+$/u.test(bruto)) return /👍|✅|👌/u.test(bruto) ? 'sim' : 'rever'
  if (bruto.includes('?')) return 'rever'
  // Emoji que muda o sentido não pode ser descartado em silêncio
  if (/[👎❌🚫😕😢😔😅🤔]/u.test(bruto)) return 'rever'
  let t = normalizar(bruto).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
  const trato = '(?:meu |minha )?(?:irmao|irma|querido|querida|amigo|amiga|luccas)'
  for (let k = 0; k < 4; k++) t = t.replace(new RegExp(`^(?:oi+|ola|bom dia|boa tarde|boa noite|tudo bem|paz|${trato})(?: |$)`), '').trim()
  for (let k = 0; k < 4; k++) t = t.replace(new RegExp(`(?:^| )(?:${trato}|obrigado|obrigada|muito obrigado|muito obrigada|por favor|abraco|abracos|bom dia|boa tarde|boa noite)$`), '').trim()
  if (SIM.has(t)) return 'sim'
  if (NAO.has(t)) return 'nao'
  return 'rever'
}

// Tira da mensagem do WhatsApp só o que interessa. null = não é resposta (reação a outra coisa, aviso do sistema).
export function lerMensagem(m) {
  let c = m?.message
  for (let k = 0; k < 4 && c; k++) c = c.ephemeralMessage?.message || c.viewOnceMessage?.message || c.viewOnceMessageV2?.message || c.documentWithCaptionMessage?.message || c
  if (!c) return null
  if (c.reactionMessage) {
    const texto = c.reactionMessage.text || ''
    return texto ? { texto, citada: c.reactionMessage.key?.id || '', reacao: true } : null
  }
  const tipos = [['audioMessage', '[áudio]'], ['imageMessage', '[imagem]'], ['videoMessage', '[vídeo]'], ['stickerMessage', '[figurinha]'], ['documentMessage', '[documento]']]
  const tipo = tipos.find(([k]) => c[k])
  const texto = (c.conversation || c.extendedTextMessage?.text || (tipo ? `${tipo[1]} ${c[tipo[0]].caption || ''}` : '')).trim()
  if (!texto) return null
  const ctx = c.extendedTextMessage?.contextInfo || (tipo && c[tipo[0]].contextInfo)
  return { texto, citada: ctx?.stanzaId || '', reacao: false }
}

/* De qual confirmação é esta resposta?
   abertas: [{id, tel, mensagemId, enviadoEm}] ainda sem resposta. Devolve a lista: 0 = não é com o bot,
   1 = certo, 2 ou mais = o mesmo telefone tem várias em aberto e a pessoa não citou nenhuma. */
export function acharPendente(abertas, telefones, { citada, reacao }, quandoMs) {
  const chaves = telefones.map(chaveTel).filter(Boolean)
  const dela = abertas.filter((a) => chaves.includes(chaveTel(a.tel)) && !(quandoMs && quandoMs < Date.parse(a.enviadoEm) - 5000))
  const exata = citada ? dela.filter((a) => a.mensagemId === citada) : []
  if (exata.length) return exata
  return reacao ? [] : dela
}

export function segundaDaSemanaAtual(hoje = new Date()) {
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - ((hoje.getDay() + 6) % 7), 12)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
