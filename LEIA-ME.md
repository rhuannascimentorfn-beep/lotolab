# LotoLab 4

Resultados, estatística, gerador e conferência das loterias da CAIXA: **Lotofácil, Mega-Sena,
Quina, Lotomania e Dia de Sorte**. Funciona sem internet com o histórico completo que vem dentro do
app e baixa sozinho os concursos novos da API pública da CAIXA.

## Como usar

- **Celular:** instale o `LotoLab.apk`. Ele entra por cima do LotoLab antigo (mesmo pacote
  `br.com.lotolab`) e traz para "Meus jogos" as apostas que estavam salvas no aparelho.
- **Computador:** abra o `LotoLab.html` no Chrome ou no Edge. É o app inteiro num arquivo só.

## A cara do app

Desde a 4.1 o LotoLab segue o mesmo desenho dos outros apps (Oficina Maneger, Loja CarManager):
cabeçalho em degradê com a marca e uma faixa de números, linha de situação ("Atualizado · hoje às
19:43"), cartões de menu com ícone, telas internas com barra de título e voltar, seções separadas por
fio, fontes Barlow / Barlow Condensed / IBM Plex Mono (embutidas em `www/fontes/`, funcionam sem
internet). No PC o app fica no meio da tela, na largura de um celular.

A cor é a da loteria escolhida (as cores da CAIXA): roxo na Lotofácil, verde na Mega-Sena, azul na
Quina, laranja na Lotomania, dourado no Dia de Sorte. `js/cores.js` tira dela a paleta inteira com a
mesma conta do Oficina e da Loja (`paletaDe`), para o tema claro e o escuro, sempre com contraste de
leitura (há teste para isso). No APK o cabeçalho passa por trás da barra de status do Android.

## As telas

O início mostra a loteria escolhida (troca no próprio cabeçalho), o último concurso, o próximo
prêmio e o próximo sorteio, e os cartões abaixo. Dentro das telas a loteria troca pelo botão da
barra de título; a engrenagem do início tem atualizar todas, backup e sobre.

| Tela | O que faz |
|---|---|
| Sugestão do dia | Uma aposta sugerida para o próximo concurso (na Lotofácil, uma por dia) e o placar das sugestões dos últimos 10 concursos: acertos de cada uma, média, premiadas e melhor, contra o que uma aposta qualquer faria. A sugestão sai do Gerador com os filtros padrão e uma semente fixa pelo número do concurso: é sempre a mesma e fica decidida antes do resultado; a que o app mostrou fica guardada (`js/sugestao.js`). |
| Resultado | Último concurso com a premiação por faixa, ganhadores, próximo concurso e estimativa; concursos anteriores (toque num para ver o rateio); tabela de preços e chances. |
| Estatísticas | Frequência de cada dezena no formato do volante, comparada com o esperado pelo acaso (desvio em σ e teste de uniformidade), atrasos, e a estrutura dos sorteios (pares, soma, repetidas, moldura, primos, sequência) contra a distribuição teórica. |
| Gerador | Apostas ao acaso com dezenas fixas/excluídas e filtros de formato. Mostra quanto das combinações possíveis e dos sorteios reais os filtros aceitam. |
| Meus jogos | Apostas guardadas no aparelho, conferidas sozinhas a cada concurso novo. O ✓ de cada aposta abre os **Detalhes da aposta**: custo, chance de cada faixa, acertos no último concurso, retrospecto em todo o histórico e o formato. Backup por texto copiado e colado. |

**Parabéns, você ganhou!** Ao abrir o app (e a cada concurso novo que chega), as apostas de Meus jogos
são conferidas nos sorteios dos últimos 7 dias. Prêmio novo abre uma tela de comemoração com confete,
troféu e o valor subindo até o prêmio (valor do rateio da CAIXA quando dá para buscar). Cada prêmio é
comemorado uma vez só.

## O que mudou na 4.5

- Estatísticas → **Avalie seus números**: marque (ou digite, ou puxe de Meus jogos) uma aposta e o app
  dá uma nota de 0 a 10 (`js/avaliacao.js`). Metade é **formato** (o quanto cada medida parece com uma
  aposta ao acaso, pela distribuição exata; a medida mais fora do comum vale metade) e metade é
  **divisão do prêmio** (desenhos que muita gente joga: sequência longa, progressão, linha ou coluna
  inteira do volante, só números até 31, resultado antigo copiado — "desenho" = menos de 2% das
  apostas ao acaso teriam aquilo, medido por simulação). Apostas ao acaso tiram 8 ou mais em ~90% das
  vezes; 01 a 15 na Lotofácil tira 2,2. A nota não mede chance de ganhar, e a tela diz isso.

## O que mudou na 4.4

- Estatísticas → **Formato · monte seu jogo**: cada medida tem um desenho em cima do último concurso
  (repetidas: os dois concursos lado a lado com as repetidas em ouro; moldura, primos e pares: o
  volante com o conjunto em ouro; soma: a conta; sequência: o trecho seguido). O gráfico marca (▼)
  onde caiu o último concurso, e a tabela compara o formato dos dois últimos sorteios com o típico e
  com a sua escolha.
- Tocar numa barra escolhe aquela faixa para o seu jogo (uma por medida, guardada por loteria). A
  barra de baixo diz em quantos sorteios esse formato já apareceu e gera o jogo ali mesmo (salvar,
  copiar, gerar outro ou levar as escolhas para o Gerador). Na Lotomania não vale: a aposta tem 50
  dezenas e o sorteio 20.
- Meus jogos: botão **Ordenar** (mais recentes, mais antigas, mais acertos no último concurso, melhor
  resultado, por loteria).

## O que mudou na 4.3

- Sugestão do dia com os botões das 5 loterias dentro da própria tela.
- "Conferir aposta" saiu do início, do Gerador e da Sugestão: a conferência fica em Meus jogos.
- Tela de "Parabéns, você ganhou!" quando uma aposta salva é premiada.

## O que mudou na 4.2

Voltou, a pedido, a sugestão de jogo — agora como "Sugestão do dia" com placar honesto dos últimos
10 concursos (a média é comparada com a margem normal do acaso, ±2 desvios-padrão).

## O que mudou na 4.1

Só a aparência: a 4.0 tinha ficado com cara de página branca genérica. Agora segue o padrão dos
outros apps (ver "A cara do app"). Abas viraram tela de início com cartões; o motor, os dados e os
jogos guardados são os mesmos da 4.0.

## O que mudou da v3 para a v4

Saiu (era o que deixava o app inconsistente):
- login, cadastro, senha, e-mail de recuperação, painel "master" e feed da comunidade — num app de
  uma pessoa só não serviam para nada; os jogos agora ficam no próprio aparelho;
- "Palpite da casa" / previsão do próximo concurso — contradizia o próprio aviso do app de que o
  passado não muda a chance;
- espiral 3D, fundo de trevos e ferraduras, grupo de WhatsApp;
- o servidor Node que rodava dentro do WebView (188 KB de `server.js`, o mesmo código copiado seis
  vezes, uma por loteria) — virou um motor só, para todas as loterias;
- **Super Sete**: a API da CAIXA para ele responde erro desde setembro de 2026 (o app antigo parou de
  atualizar em silêncio no concurso 894). Volta se a API voltar.

Entrou:
- tudo comparado com o acaso: valor esperado, desvio em σ, teste qui-quadrado corrigido para sorteio
  sem reposição, distribuições teóricas exatas;
- conferência automática de "Meus jogos" com aviso de prêmio;
- rateio de qualquer concurso, preços e chances oficiais (conferidos em 12/11/2026);
- tema escuro automático e versão para computador no mesmo código.

Corrigido nos dados: os meses de sorte dos concursos 1 a 207 do Dia de Sorte (a CAIXA manda como
número, "2", e o app antigo esperava o nome).

## Um achado nos dados

No histórico completo da Lotofácil as diferenças entre dezenas passam do que o acaso costuma
produzir (p ≈ 0,0002; a 20 saiu em 62,3% dos concursos, a 16 em 57,2%, contra 60% esperados). Os
dados foram conferidos com a CAIXA (60 concursos sorteados ao acaso, todos idênticos). O desvio está
nos concursos 1.901 a 3.827 e não aparece nos últimos 1.000. O app mostra isso como é: um desvio
real e pequeno do passado, que não garante nada sobre o próximo sorteio.

## Gerar uma versão nova

```
node gerar.mjs 4.6 "o que mudou"
```

Atualiza o histórico com a CAIXA, roda os testes (para se algum falhar), monta o `LotoLab.html`,
compila o APK, guarda `versoes/LotoLab-v4.6.apk` e `.html`, anota no `VERSOES.md` e grava a versão
no Git com a etiqueta `v4.6`. Opções: `--sem-base` (não consulta a CAIXA), `--sem-apk` (pula o
Gradle), `--sem-git`.

Para ver o código de uma versão antiga: `git log --oneline` e `git checkout v4.0` (volte com
`git checkout master`).

## Pastas

| Caminho | O que é |
|---|---|
| `app/src/main/assets/www/` | O app (HTML, CSS e JS). `js/loterias.js` tem as regras, os preços e a cor de cada loteria. |
| `app/src/main/assets/www/js/cores.js` | A paleta de cada loteria (mesma conta do Oficina e da Loja). |
| `app/src/main/assets/www/fontes/` | Barlow, Barlow Condensed e IBM Plex Mono (só o alfabeto latino). |
| `app/src/main/java/.../MainActivity.java` | A casca Android: serve a página, busca a CAIXA em código nativo e pinta as barras do sistema. |
| `ferramentas/atualizar-base.mjs` | Baixa os concursos novos para `ferramentas/base/` e gera `www/dados/sementes.js`. |
| `testes/teste.mjs` | 303 conferências do motor contra números oficiais (preços, chances, prêmios), uma CAIXA falsa e o contraste das cores. |
| `testes/telas.mjs` | Anda pelo app num Chrome sem janela (cartões, voltar, troca de loteria) e fotografa as telas (celular, PC, claro, escuro) em `testes/fotos/`. |
| `versoes/` | Todos os APKs e HTMLs gerados; `versoes/legado/` tem o código do app antigo (v2/v3). |

Se a CAIXA reajustar os preços, troque o `preco` da loteria em `js/loterias.js` e rode
`node testes/teste.mjs` (os preços oficiais estão no teste: atualize lá também).

O projeto antigo continua intacto em `Documentos\Codex\2026-06-08\quero-criar-um-c-digo-onde`.

Loteria é jogo de azar: nenhuma estatística muda a chance de acerto.

## Na nuvem (GitHub)

- Código: https://github.com/rhuannascimentorfn-beep/lotolab (público, sem senha nem dado pessoal)
- Site / app instalável no PC e no celular: https://rhuannascimentorfn-beep.github.io/lotolab/
  (no Chrome/Edge: ícone "Instalar" na barra de endereço; no celular: menu ⋮ → "Instalar app")
- APK de cada versão: https://github.com/rhuannascimentorfn-beep/lotolab/releases

`node gerar.mjs X.Y "nota"` envia a versão sozinho (`--sem-push` para não enviar). Aí entram os robôs de `.github/workflows`:
- **Site**: a cada envio para a master, testa e publica no GitHub Pages com trava de segurança (CSP).
- **APK**: a cada etiqueta vX.Y, compila e publica em Releases. A chave do PC fica no segredo `ASSINATURA_APK`,
  e o robô só publica se a assinatura bater com a do PC (senão o APK não instalaria por cima).

A API da CAIXA responde 403 aos servidores do GitHub, então o robô não atualiza o histórico. Quem abre
o site ou o app no Brasil busca os concursos novos direto na CAIXA, e o histórico embutido sai do PC a cada versão.

Proteções ligadas no repositório: bloqueio de envio de senha/chave (push protection), alertas e correções
do Dependabot, master sem apagar nem reescrever, robôs só com ações do GitHub ou verificadas e presas por
versão, token dos robôs só leitura, relato privado de falhas (SECURITY.md).
