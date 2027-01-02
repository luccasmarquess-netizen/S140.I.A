# Cronos

App web que programa a reunião do meio de semana (folha S-140), as mecânicas, o campo e a limpeza de uma congregação. O dono é o Luccas. Um segundo administrador também usa.

- Site: https://luccasmarquess-netizen.github.io/S140.I.A/
- Repositório: `luccasmarquess-netizen/S140.I.A`, branch `main`. O GitHub Pages publica o que entra na `main`, então **um push na `main` vai direto para quem usa**.
- **O repositório é público.** Nunca grave nele nomes reais, e-mails, telefones, backups exportados ou o código da congregação.

## Como trabalhar com o Luccas

- Responda em português do Brasil, direto e curto. Comece pelo ponto fraco. Não elogie nem concorde por padrão.
- Nas telas, prefira mudanças simples e gratuitas. Nada de servidor pago.
- Mudança visual grande: mostre a ideia antes e espere o "sim".
- Diga sempre o que não foi testado.
- Antes de cada push na `main`, rode os testes. Para mudança arriscada, use uma branch.

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html` | O app inteiro: HTML, CSS, JavaScript e o modelo Word em base64 (`TEMPLATE_B64`). Edite direto; não há etapa de build |
| `sw.js`, `manifest.json`, `icon-*.png` | Instalação como app. O `sw.js` busca a página sempre da rede |
| `firestore.rules` | Cópia das regras do banco. **Um push não as publica**: é preciso colar no Firebase, em Firestore, Regras |
| `testes/testes.py` | 117 testes num navegador real, com banco simulado |
| `testes/regras.mjs` | Regras do banco no emulador oficial do Firestore (comando no topo do arquivo) |
| `bot/` | Bot de confirmação por WhatsApp. Roda no PC do Luccas, não no site |
| `testes/fotos.py` | Capturas de cada tela, em computador e celular, temas claro e escuro, em `/tmp/cronos` |
| `testes/apoio/` | Firebase falso e bibliotecas usadas pelos testes |
| `worker/worker.js` | Cópia do proxy do Cloudflare que busca a apostila no jw.org. Não foi comparada com a versão publicada |

O `index.html` tem linhas enormes de base64. Procure com `grep -n` e corte a saída com `cut -c1-200`.

## Testes

```
pip install playwright && playwright install chromium
python3 testes/testes.py     # termina com "117 ok 0 falhas"
python3 testes/fotos.py      # depois, abra as imagens e olhe
```

As imitações não substituem o Firebase de verdade. As regras de leitura e gravação das coleções principais rodam no emulador com `testes/regras.mjs`; convites e membros só foram imitados. O `firebase-tools` atual pede Java 25; com Java 21, use `firebase-tools@14`.

## Banco (Firestore, projeto `s140-497817`)

Tudo fica em `congregacoes/{congId}/`:

| Caminho | Conteúdo |
|---|---|
| `config/config` | nome, horário, dia da reunião, eventos, `admins`, `equipe` (acesso por área), funções das mecânicas, `descanso`, `diaVisita` |
| `pessoas/{id}` | nome, papel, `restrict` (habilitações), ausências, `familia`, `pausada`, `reunioes` |
| `programacao/{AAAA-MM}` | `weeks` com 5 posições, índice 0 a 4 |
| `mecanicas/{AAAA-MM}` | mecânicas, grupos e limpeza, avisos |
| `campo/{AAAA-MM}` | dirigentes por saída |
| `contatos/{id}` | telefones. Só administradores leem |
| `confirmacoes/{segunda}_{pessoaId}` | fila do bot e respostas. Só administradores |
| `convites/{token}`, `membros/{uid}` | acesso de quem só vê as próprias partes |

Fora dela há `usuarios/{uid}`, com a congregação de cada conta.

**Apesar do nome, `restrict` lista o que a pessoa PODE fazer.**

Papéis: `elder`, `servant`, `publisher`, `female`.

Quem acessa: administrador (tudo), área (`equipe[email] = ['mecanicas']` ou `['campo']`, variável `_areas`) e publicador (entra por convite de uso único e só lê).

### Gravação: não quebre isto

Uma versão antiga perdia dados. Hoje:

- `save()` chama `agendarGravacao()`, que chama `gravarAgora()`: uma transação que lê o banco, junta e grava só o que mudou.
- `juntar(base, meu, outro)` faz a junção de três vias, com `_base` como última versão conhecida.
- Campo novo salvo no banco precisa entrar em `PARTES`, em `doBanco`, `ler` e `por`. Sem isso ele não é gravado.
- Pessoas têm um documento cada. Telefones ficam fora do `state` e do backup, de propósito.
- `redesenhar()` espera quando o painel de escolha está aberto.

## Bot de confirmação (`bot/`)

O Cronos põe a pessoa em `confirmacoes` com o texto pronto (`porNaFila`, `atualizarFila`, `situacaoBot`). O bot envia e devolve `sim`, `nao` ou `rever`.

- `logica.js` decide (sem banco nem WhatsApp), `fluxo.js` envia e recebe, `fila.js` é o comando, `levar-telefones.js` copia o `contatos.json` para `contatos`.
- Sem argumento, o `fila.js` só mostra. `--enviar` manda a fila de agora; `--aberto` (ou `abrir-bot.bat`) fica ligado e pergunta a cada lote. O Luccas escolheu dar o ok no PC: não troque por envio direto sem ele pedir. Rode `npm test` em `bot/` com o emulador ligado.
- O bot nunca grava em `programacao`. Resposta que não é claramente SIM ou NÃO vira `rever`.
- O WhatsApp pode mandar a resposta com um código (`@lid`) no lugar do telefone: `telefones()` busca o número no mapa do Baileys. O `diagnostico.log`, no PC, mostra por onde cada mensagem passou, sem nome, número nem texto.
- `enviando` parado significa que o bot caiu no meio: não reenviar sem conferir.
- Nunca grave no repositório `config.json`, `contatos.json`, `respostas.json` nem `sessao/`.

## Mapa do código

- **Partes da reunião:** `PARTS`, `partesDaSemana(w)`, `parteCompleta`, `rotuloParte`, `calcHorarios(w)`
- **Quem pode:** `eligible`, `habilitado`, `regraAviso`, `avisoPessoa(p, tag, n, par)`, `ausente(p, n, r)`
- **Sugestão automática:** `sugerirDesignacoes`, `choosePerson`, `sugerirMecanicas`, `sugerirCampo`
- **Histórico de 3 meses:** `carregarPassado`, `_passado`, `historicoCompleto`, `linhaDoTempo`
- **Painel de escolha:** `abrirPainel({t:'parte'|'mec'|'campo', …})`, `dadosDoPainel`, `escolher`, `proximaVaga`
- **Mecânicas:** `funcoesMec`, `vagasMec`, `linhasMec(n)`; a segunda vaga da função vira `indicador2`
- **Campo:** `localCampo(d)` é o local que vale; o fixo fica em `campoDias[i].locais` por mês (`{'2027-01':'Centro'}`, dali em diante) e `campoDesignacoes[key].local` guarda só a exceção. `podemDirigir`, `setLocalFixo`, `verSemanaCampo`. Quem tem só a área Campo não grava `config`, então não muda o local fixo
- **Telas:** `switchView`, `heroDaTela`, `renderSchedule`, `renderMecanicas`, `renderPeople`, `renderFicha`, `renderEscala`, `renderCfg`
- **Listas que rolam sozinhas (computador):** `ajustarAlto` mede o espaço livre (`--alto`) para a lista de Pessoas e o "Vezes no mês"; `mostrarNaLista` traz a pessoa aberta para a parte visível
- **Apostila:** `parseJwHtml`, `applyApostila`
- **Folha:** `montarFolhaSemana` preenche o modelo Word
- **Avisos por WhatsApp:** `avisarPessoa`, `avisarMec`, `abrirZap`

## Regras da reunião (S-38-T 8/26 e decisões da congregação)

- Estudante: 1 minuto de conselho depois de cada parte. Reunião de 1h45.
- Discurso no ministério: só homem. Consideração: ancião ou servo. Necessidades locais: só ancião.
- Ajudante do mesmo sexo. De outro sexo, só da família, e só em "Iniciando conversas" e "Explicando suas crenças".
- **Nesta congregação, servos presidem e dirigem o estudo bíblico.**
- Visita do superintendente: a reunião passa para a **terça**; o discurso de serviço (30 min) substitui o estudo; os comentários finais vêm antes dele; o superintendente escolhe o cântico final.
- Assembleia ou congresso: sem reunião. Celebração em dia de semana: sem reunião do meio de semana.
- Avisar cada pessoa com três semanas de antecedência.
- Mecânicas: 1 em áudio e vídeo, 1 no microfone, 1 no palco, 2 indicadores.
- Não há sala B. A folha impressa tem 1 semana por página e deve ficar igual ao S-140 original.

## Visual

Verde-escuro no topo, fonte Schibsted Grotesk, título grande que já dá a resposta ("Faltam 2 partes"). Vagas têm borda tracejada. Cores por seção: `--f-n` abertura, `--f-t` Tesouros, `--f-f` Ministério, `--f-v` Vida Cristã, `--f-s` mecânicas e visita. Use as variáveis: cor fixa quebra o tema escuro. Botões com pelo menos 44 px. O usuário usa o tema escuro no computador e também abre no celular.

## Situação em 30/12/2026

No ar: PR 1 (commit `6e3312a`), com a fila do bot, painel de escolha, Mecânicas, Pessoas, Escala, Configurações e acesso por área.

Regras do `firestore.rules`, com `confirmacoes`: publicadas no Firebase em 30/12/2026 às 18:54 e conferidas. Publicar de novo só com a confirmação do Luccas.

**A confirmar com o Luccas**

- O dia da reunião foi escolhido em Configurações? Sem ele, os avisos saem sem a data exata.
- Há duas fichas com o mesmo nome no cadastro. São a mesma pessoa? Não apague sem confirmar.

**Nunca testado de verdade**

- Regras no Firebase, principalmente o acesso por área: libere uma pessoa só no começo
- Importação real do jw.org trazendo cena, lição e trecho da leitura
- Folha aberta no Microsoft Word (conferida só no LibreOffice)
- Uso num celular real

**Ideias pendentes**

- S-89 em PDF para cada estudante: falta o modelo atual e saber se pode ser enviado pelo celular
- Reimportar dezembro para trazer leitura e cenas
- Mandar novos convites aos publicadores

**Fora do escopo, por decisão:** relatórios de campo, territórios, literatura e presença.
