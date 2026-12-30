# Fila de confirmação: plano

**Objetivo:** o Cronos põe pessoas numa fila; o bot, no PC, envia e devolve a resposta.

**Desenho aprovado:** https://claude.ai/artifact/6HArWraV8ynqTrsZuYN856

## Contrato entre os dois lados

`congregacoes/{congId}/confirmacoes/{segunda}_{pessoaId}`, só administradores:

| Campo | Quem grava | Valor |
|---|---|---|
| `pessoaId`, `semana` (segunda, AAAA-MM-DD), `rotulo` | Cronos | identificação |
| `assinatura` | Cronos | `assinaturaAviso(w,id)`; diferente da atual = "mudou" |
| `texto`, `pede` | Cronos | mensagem; `pede` = espera SIM/NÃO |
| `envio` | os dois | `fila`, `enviando`, `enviado`, `falhou` |
| `resposta` | os dois | `''`, `sim`, `nao`, `rever` |
| `erro`, `textoResposta`, `mensagemId` | bot | texto só em `nao` e `rever`, até 200 caracteres |
| `naFilaEm`, `enviandoEm`, `enviadoEm`, `respondidoEm` | os dois | ISO |

O bot nunca grava em `programacao`. O telefone fica só em `contatos/{pessoaId}`.

## Tarefas

- [x] 1. `index.html`: `segundaDaSemana` respeita o nome do mês. Teste: semana de 30/11 guardada em 2026-12.
- [x] 2. `firestore.rules`: `confirmacoes` só para administrador. Teste no emulador oficial (`testes/regras.mjs`).
- [x] 3. `index.html`: `porNaFila`, `tirarDaFila`, `atualizarFila`, `decidirResposta`, situações no bloco de avisos. Testes em `testes/testes.py`.
- [x] 4. `bot/logica.js`: `classificar`, `ajustarTel`, `chaveTel`, `acharPendente`, `lerMensagem`. Testes em `bot/teste.mjs`.
- [x] 5. `bot/fluxo.js` e `bot/fila.js`: listar, enviar, receber. Testes com o emulador e WhatsApp falso.
- [x] 6. `bot/levar-telefones.js`: copia `contatos.json`; sem `--gravar` só mostra.

## Casos que mais podem dar errado

1. A parte muda com a pessoa já na fila: o texto da fila acompanha, ou a pessoa sai dela.
2. O bot cai no meio do envio: fica `enviando` e não reenvia sozinho.
3. Mesmo telefone em duas confirmações abertas, sem citação: `rever`.
4. Resposta em áudio ou figurinha: `rever`, em vez de sumir.
5. Regras não publicadas: o Cronos avisa e o resto do bloco continua funcionando.
