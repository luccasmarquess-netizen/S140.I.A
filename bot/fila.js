// Envia a fila de confirmação montada no Cronos e devolve as respostas.
//   node fila.js                -> TESTE: mostra a fila e os textos, não envia nada
//   node fila.js --para-mim     -> manda só o primeiro texto da fila, e só para você. Não muda a fila
//   node fila.js --enviar       -> mostra, pede seu ok, envia e fica recebendo respostas
import readline from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { abrirBanco } from './config.js'
import { criarFluxo } from './fluxo.js'

// A biblioteca de criptografia imprime erros e até chaves na tela
const RUIDO = ['Closing session', 'Closing open session', 'Session error', 'Decrypted message with closed session', 'Failed to decrypt', 'Bad MAC', 'Removing old closed session', 'Opening session', 'Migrating session']
for (const nivel of ['log', 'info', 'warn', 'error']) {
  const original = console[nivel].bind(console)
  console[nivel] = (...a) => { if (!(typeof a[0] === 'string' && RUIDO.some((r) => a[0].includes(r)))) original(...a) }
}

const args = process.argv.slice(2)
const estranho = args.find((a) => !['--enviar', '--para-mim'].includes(a))
if (estranho || args.length > 1) {
  console.log('Use: node fila.js   ou   node fila.js --para-mim   ou   node fila.js --enviar')
  process.exit(1)
}
const [modo] = args

let sockAtual, eu
const fluxo = criarFluxo({ ...abrirBanco(), sock: () => sockAtual, eu: () => eu })
const { fila, semTelefone, passadas, paradas } = await fluxo.listar()

for (const p of fila) console.log(`\n=== ${p.nome} (semana de ${p.rotulo}) -> ${p.tel}\n${p.texto}`)
console.log(`\n${fila.length} na fila.`)
if (semTelefone.length) console.log(`Sem telefone completo na ficha: ${semTelefone.map((p) => p.nome).join(', ')}`)
if (passadas.length) console.log(`De semanas que já passaram, não envio: ${passadas.map((p) => p.nome).join(', ')}`)
if (paradas.length) console.log(`Envio interrompido, confira no Cronos: ${paradas.map((p) => p.nome).join(', ')}`)

if (!modo) {
  console.log('\nTESTE: nada foi enviado. Para enviar: node fila.js --enviar')
  process.exit(0)
}
if (modo === '--para-mim' && !fila.length) {
  console.log('\nPonha alguém na fila no Cronos para ter um texto de teste.')
  process.exit(0)
}
if (modo === '--enviar' && fila.length) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const r = await rl.question(`\nEnviar para ${fila.length === 1 ? '1 pessoa' : fila.length + ' pessoas'}? Digite ENVIAR para confirmar: `)
  rl.close()
  if (r.trim().toUpperCase() !== 'ENVIAR') { console.log('Nada foi enviado.'); process.exit(0) }
}

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, jidNormalizedUser, fetchLatestBaileysVersion } = await import('@whiskeysockets/baileys')
const { default: pino } = await import('pino')
const { default: qrcode } = await import('qrcode-terminal')

let comecou = false, falhas = 0
async function conectar() {
  console.log('Conectando ao WhatsApp...')
  const { state, saveCreds } = await useMultiFileAuthState(fileURLToPath(new URL('./sessao', import.meta.url)))
  const { version } = await fetchLatestBaileysVersion().catch(() => ({})) // evita o erro 405
  const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }), ...(version ? { version } : {}) })
  sockAtual = sock
  sock.ev.on('creds.update', saveCreds)
  if (modo === '--enviar') sock.ev.on('messages.upsert', ({ messages }) => messages.forEach(fluxo.receber))
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) qrcode.generate(qr, { small: true })
    if (connection === 'open') {
      console.log('Conectado!')
      falhas = 0
      eu = jidNormalizedUser(sock.user.id)
      if (comecou) return
      comecou = true
      try {
        if (modo === '--para-mim') {
          await sock.sendMessage(eu, { text: `[TESTE]\n${fila[0].texto}` })
          console.log('Enviado para a sua conversa "Você". A fila não mudou. Pode fechar com Ctrl+C.')
          return
        }
        await fluxo.enviar(fila)
        console.log(`\nEnvio concluído. ${(await fluxo.abertas()).length} sem resposta. Deixe esta janela aberta (Ctrl+C encerra).`)
      } catch (e) { console.log('O envio parou:', e.message) }
    }
    if (connection === 'close') {
      const codigo = lastDisconnect?.error?.output?.statusCode
      if (codigo === DisconnectReason.loggedOut) { console.log('A sessão do WhatsApp foi encerrada. Apague a pasta "sessao" e rode de novo.'); process.exit(1) }
      if (codigo === DisconnectReason.connectionReplaced) { console.log('Outra janela do bot usa esta sessão. Feche a outra e rode de novo.'); process.exit(1) }
      if (codigo === 405 && ++falhas >= 4) { console.log('Versão recusada (erro 405). Rode: npm i @whiskeysockets/baileys@latest'); process.exit(1) }
      console.log(`A conexão caiu (código ${codigo}). Reconectando em 3s...`)
      setTimeout(() => conectar().catch((e) => { console.log('Não consegui reconectar:', e.message); process.exit(1) }), 3000)
    }
  })
}
await conectar()
