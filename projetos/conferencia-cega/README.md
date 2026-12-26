# Conferência Cega

`Armazenagem · Recebimento` · **[Código da demonstração](../../apps/conferencia-cega/)**

![Painel do recebimento com o indicador de NF perfeita, os indicadores secundários e o ranking de fornecedores](../../assets/conferencia-cega/desktop.webp)

## Resumo
Ferramenta de recebimento de mercadoria com conferência cega: o conferente conta o que chegou sem ver a quantidade da nota fiscal, as linhas que divergem voltam para uma recontagem (ainda cega) e o resultado mostra NF × contado com o tipo de cada divergência. O líder de recebimento acompanha o % de NF perfeita, decide entre aceitar a NF ou abrir ocorrência com o fornecedor, e vê quais fornecedores reincidentes precisam ser escalados. É um projeto autoral com 36 recebimentos fictícios de 6 fornecedores inventados; não foi usado em empresa nem traz dados reais.

## Problema
Quando o conferente recebe a NF impressa junto com a carga, a tendência é "conferir" olhando o número esperado e confirmando, e a contagem deixa de ser medição. Falta, sobra e avaria passam batido, a nota de débito não é aberta e o fornecedor que manda errado sempre parece igual aos outros. Faltam três coisas: contar sem ver o esperado, recontar só o que divergiu para separar erro de contagem de erro do fornecedor, e um número que mostre, por fornecedor, quantas NFs chegaram certas.

## O que faz
- **Painel**: % de NF perfeita contra a meta, com estado ok / atenção / crítico, régua e texto de alerta; acurácia de linhas, % de unidades divergentes, valor em falta + avaria, acurácia da 1ª contagem, linhas recontadas (corrigidas e confirmadas) e fila de conferência; barra de linhas divergentes por tipo; **ranking de fornecedores** do pior para o melhor, com tipo principal de divergência e decisão (escalar, acompanhar, OK); últimas divergências.
- **Recebimentos**: tabela com filtros por período, fornecedor, status, resultado (perfeita / divergente) e busca por NF, fornecedor, SKU ou descrição; cadastro de NF por formulário com linhas dinâmicas e validação campo a campo; importação do aviso de recebimento em CSV com modelo para baixar; exclusão com confirmação.
- **Conferência**: fila (recontagens primeiro, depois da NF mais antiga para a mais nova). A folha de contagem mostra SKU e descrição e pede quantidade **boa** e **avariada**, sem mostrar a quantidade da NF. Dá para incluir **item não previsto**. Ao finalizar, se alguma linha divergiu, a NF vai para **recontagem só dessas linhas**, ainda às cegas. Ao concluir, a tela compara NF × 1ª contagem × 2ª contagem, mostra falta, sobra, avaria, resultado e valor de cada linha, e diz o que fazer: aceitar a NF ou abrir ocorrência (com o CSV das divergências daquela NF) e, se for o caso, escalar o fornecedor.
- **Exportação em CSV**: divergências (base para ocorrência / nota de débito), lista de recebimentos (respeita os filtros) e ranking de fornecedores.
- **Parâmetros**: meta, faixa de atenção, tolerância por linha e NFs mínimas para alerta; "Restaurar cenário inicial" e "Apagar todos os recebimentos", com confirmação.

## Indicadores e fórmula

**NF perfeita (%)** = NFs concluídas sem nenhuma linha divergente ÷ NFs concluídas × 100. NFs aguardando ou em recontagem não entram.

| Estado | Regra (padrão: meta 95%, faixa 5 p.p.) |
|---|---|
| OK | % NF perfeita ≥ meta |
| Atenção | meta − faixa ≤ % < meta |
| Crítico | % < meta − faixa |
| Sem dados | nenhuma NF concluída |

Conta de cada linha (contagem que prevalece: a 2ª, quando houve recontagem):

- **Total contado** = boa + avariada; **falta** = máx(0, qtd da NF − total); **sobra** = máx(0, total − qtd da NF).
- **Tolerância em unidades** = piso(qtd da NF × tolerância% ÷ 100). Padrão 0%, aceito de 0% a 20%.
- **Resultado**, nesta ordem: não previsto (SKU fora da NF) → avaria (avariada > 0) → falta (> tolerância) → sobra (> tolerância) → conforme.
- **Valor** = (falta + avaria) × custo unitário.

Secundários (só NFs concluídas): **acurácia de linhas** = linhas conformes ÷ linhas; **% unidades divergentes** = Σ (falta + sobra + avaria) ÷ Σ qtd da NF; **valor em falta + avaria** = Σ valor; **acurácia da 1ª contagem** = linhas em que a 1ª contagem bateu com a final ÷ linhas; **linhas recontadas**; contagem por tipo.

**Fornecedor em alerta**: tem pelo menos "NFs mínimas" concluídas (padrão 3) e o próprio % de NF perfeita não está OK.

Exemplo do cenário de demonstração: 26 de 31 NFs concluídas sem divergência → 26 ÷ 31 = **83,9%**, crítico (abaixo de 95 − 5 = 90%). A NF 3.432 do Fornecedor Demo Basalto tem 4 linhas:

| SKU | Qtd NF | 1ª contagem | 2ª contagem | Conta | Resultado | Valor |
|---|---|---|---|---|---|---|
| SKU-DEMO-103 | 30 | 30 | — | total 30 | conforme | — |
| SKU-DEMO-112 | 84 | 81 + 3 avariadas | 81 + 3 (confirmada) | avaria 3 | avaria | 3 × R$ 24,90 = R$ 74,70 |
| SKU-DEMO-119 | 36 | 24 | 30 (corrigida) | falta = 36 − 30 = 6 | falta | 6 × R$ 59,90 = R$ 359,40 |
| SKU-DEMO-123 | 48 | 48 | — | total 48 | conforme | — |

NF divergente, R$ 434,10 em falta + avaria. Na linha do SKU-DEMO-119 a recontagem mudou o número (24 → 30): a 1ª contagem estava errada, mas a falta continua. O Basalto fecha com 4 de 6 NFs perfeitas (66,7%) e entra em alerta, com falta como tipo principal.

## Prints

<p align="center">
  <img src="../../assets/conferencia-cega/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/conferencia-cega/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/conferencia-cega/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/conferencia-cega/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  U["Tela (index.html)<br/>painel · recebimentos · conferência · parâmetros"] -->|formulário, CSV, contagens| S["createStore<br/>validação · gravação"]
  S --> L[("Navegador<br/>localStorage")]
  S --> R["conferencia.js<br/>1ª contagem · recontagem · classificação"]
  R --> I["summary · supplierRanking<br/>NF perfeita, secundários, alerta"]
  I --> P["Painel, ranking e resultado da NF"]
  R --> E["Exportação CSV<br/>divergências · recebimentos · ranking"]
```

Toda regra e conta fica em `conferencia.js`, um módulo de funções puras que roda no navegador (`window.ConferenciaCore`) e no Node. A tela só lê o resultado e desenha. Trocar o localStorage por uma API muda só o `createStore`.

## Regras que o código garante
- Número da NF só com dígitos, até 9, zeros à esquerda removidos; NF + fornecedor únicos (sem diferenciar maiúscula, acento e espaços repetidos).
- Data em DD/MM/AAAA ou AAAA-MM-DD, guardada como AAAA-MM-DD; dia inexistente é recusado.
- SKU em maiúsculo, único dentro da NF; quantidade da NF inteira e maior que zero; custo não negativo.
- Na contagem, todo campo é obrigatório: **branco não vira zero** (o erro pede para digitar 0). Quantidades inteiras e não negativas.
- Item não previsto precisa de SKU fora da NF e quantidade maior que zero; entra com quantidade esperada 0. Se zerar na recontagem, sai da NF.
- Status segue aguardando → recontagem → concluído. Sem divergência na 1ª contagem, conclui direto; com divergência, só as linhas divergentes são recontadas, e a 2ª contagem prevalece.
- A quantidade da NF não aparece na 1ª contagem nem na recontagem; a recontagem também não mostra a 1ª contagem.
- Cada NF guarda a tolerância usada quando foi contada; mudar o parâmetro depois não reclassifica NFs já contadas.
- Importação: linhas com a mesma NF + fornecedor formam um recebimento; erros voltam com número da linha e motivo (colunas faltando, arquivo vazio, só cabeçalho, datas diferentes na mesma NF, SKU repetido, quantidade inválida, NF já cadastrada). Uma NF com qualquer linha errada fica de fora inteira, para não conferir NF pela metade.
- Parâmetros: meta e faixa de 0 a 100, tolerância de 0% a 20%, NFs mínimas inteiro de 1 a 100.
- CSV exportado com BOM UTF-8, separador `;` e vírgula decimal; texto que começa com `=`, `+`, `-`, `@`, tab ou CR recebe apóstrofo na frente para não virar fórmula (número negativo continua número).
- Todo texto digitado é escapado antes de ir para a tela.
- Sem acesso ao armazenamento do navegador, a tela continua funcionando só em memória e avisa.

## Como rodar
Baixe o repositório e abra `apps/conferencia-cega/index.html` no navegador. Não precisa instalar nada nem subir servidor. Em **Parâmetros**, o botão "Restaurar cenário inicial" refaz os 36 recebimentos fictícios (datas relativas ao dia em que a página é aberta).

Testes das regras (Node 22 ou mais novo), a partir da raiz do repositório:

```bash
node --test
```

CSV do aviso de recebimento (`;` ou `,`, com ou sem aspas; também aceita nomes como `nota_fiscal`, `emitente`, `codigo`, `qtd`, `valor_unitario`). Custo em branco vale R$ 0:

```csv
nf;fornecedor;data;sku;descricao;quantidade;custo_unitario
4521;Fornecedor Exemplo Ltda;21/12/2026;SKU-EXEMPLO-01;Garrafa térmica inox 1 L;24;64,90
4521;Fornecedor Exemplo Ltda;21/12/2026;SKU-EXEMPLO-02;Jarra de vidro 1,5 L;12;27,90
4522;Fornecedor Exemplo Ltda;22/12/2026;SKU-EXEMPLO-01;Garrafa térmica inox 1 L;36;64,90
```

## Cuidados na leitura
- A NF perfeita só mede alguma coisa se a contagem for de fato cega. Se o conferente tiver a nota impressa ao lado, o indicador sobe sem que o recebimento melhore.
- A tolerância é por linha, em unidades com arredondamento para baixo: com 2%, uma linha de 49 unidades não tem tolerância nenhuma. Ela muda a classificação da linha, não apaga a diferença: as unidades divergentes e o valor contam a falta real. Avaria não tem tolerância.
- O valor considera só falta e avaria. Sobra não entra (em geral vira devolução ou ajuste, não débito), e item não previsto entra com custo zero porque não está na NF.
- Uma NF com uma linha divergente pesa igual a uma NF com dez. Para ver o tamanho do problema, olhe junto a acurácia de linhas, as unidades e o valor.
- Fornecedor com poucas NFs oscila muito: uma única NF divergente em cinco já derruba o % para 80%. Por isso o alerta só liga a partir das NFs mínimas.
- Item não previsto avariado conta na sobra e na avaria ao mesmo tempo.
- Os dados ficam só no navegador de quem abre a página.

## Stack
HTML, CSS e JavaScript sem framework · localStorage · IBM Plex Sans e IBM Plex Mono (Google Fonts, com fonte do sistema como reserva) · testes com `node:test` · prints e vídeo gravados com Playwright e ffmpeg

## Dados e privacidade
Os 6 fornecedores ("Fornecedor Demo Aurora" a "Fornecedor Demo Farol"), as NFs, os SKUs (`SKU-DEMO-101` a `SKU-DEMO-124`, utilidades domésticas), as quantidades e os custos são inventados e gerados por código, de forma determinística (PRNG mulberry32 com semente fixa). Nenhum dado, marca ou regra de empresa real.

---
[← Voltar ao portfólio](../../README.md)
