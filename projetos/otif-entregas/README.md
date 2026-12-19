# OTIF de Entregas

`Transporte · Indicador de nível de serviço` · **[Código da demonstração](../../apps/otif-entregas/)**

![Painel com o OTIF contra a meta e a barra que mostra onde os pedidos saem do OTIF](../../assets/otif-entregas/desktop.webp)

## Resumo
Painel que mede o OTIF (*On Time In Full*: entregue no prazo e completo) e mostra onde a entrega falha: em qual transportadora, em qual região e por qual causa. É um projeto autoral, com dados fictícios gerados por código, feito para o analista de transportes ou o coordenador de distribuição decidir o que atacar primeiro.

## Problema
O OTIF costuma aparecer como um número só no fim do mês. Ele diz que a entrega piorou, mas não diz se o problema foi atraso ou corte de quantidade, se a culpa é da transportadora ou de dentro de casa (CD, estoque, faturamento), nem quantos pedidos faltaram para bater a meta. Sem isso, a conversa com a transportadora vira opinião e a falha interna fica escondida.

## O que faz
- **OTIF contra a meta** com estado (na meta, atenção ou crítico), o texto do alerta e quantos pedidos perfeitos faltaram para bater a meta. Ao lado: OT, IF, entregues, em aberto vencidos, atraso médio dos atrasados e falhas sem causa.
- **Barra "Onde os pedidos saem do OTIF"**: divide os entregues em Perfeitos, Só atraso, Só incompleto e Atrasado e incompleto, com quantidade, % e quantos pontos cada parte tira do OTIF. A linha da meta fica sobre a barra. Clicar numa parte abre a lista desses pedidos.
- **Ranking por transportadora**, pior primeiro: entregues, OT, IF, OTIF com sinal de nível, falhas a **cobrar** da transportadora, falhas **internas e outras**, falhas sem causa e vencidos em aberto.
- **Pareto das falhas** (barras e linha acumulada, com a marca de 80%), por causa ou por responsável.
- **Tendência semanal** do OTIF pela semana da data prometida (segunda a domingo), com a linha da meta e a faixa de atenção.
- **Pedidos**: lista filtrável (período, transportadora, UF, situação, "todas as falhas", "falhas sem causa" e busca), cadastro e edição com validação, exclusão com confirmação, importação de CSV com a lista das linhas recusadas e o motivo, modelo de CSV para baixar e exportação em CSV do filtro atual com as colunas calculadas.
- **Parâmetros**: meta, faixa de atenção, tolerância de prazo e de quantidade; "Restaurar cenário inicial" e "Apagar todos os pedidos".
- Os filtros de período, transportadora e UF valem também para o painel.

## Indicadores e fórmula
| Indicador | Conta |
|---|---|
| No prazo | `data de entrega − data prometida ≤ tolerância de prazo` (padrão 0 dia; entregar antes conta como no prazo) |
| Completo | `qtd entregue ≥ qtd pedida × (1 − tolerância de quantidade ÷ 100)` (padrão 0%) |
| **OTIF %** | `pedidos entregues no prazo e completos ÷ pedidos entregues × 100` |
| OT % | `entregues no prazo ÷ entregues × 100` |
| IF % | `entregues completos ÷ entregues × 100` |
| Pedidos que faltaram | `arredondar para cima(entregues × meta ÷ 100 − perfeitos)` |
| Em aberto vencido | sem data de entrega e `hoje − data prometida > tolerância de prazo` |
| Falhas sem causa | entregues fora do OTIF sem causa informada (meta 0) |

**Meta** editável, padrão 95%. **Alerta**: *na meta* se OTIF ≥ meta; *atenção* se OTIF ≥ meta − faixa (faixa padrão 5 p.p.); *crítico* abaixo disso. Sem nenhum pedido entregue no filtro, o painel mostra **sem dados** em vez de 0%.

Exemplo: 151 entregues, 133 perfeitos → OTIF = 133 ÷ 151 × 100 = 88,1%. Com meta de 95% e faixa de 5 p.p., fica crítico (abaixo de 90%), e faltaram `⌈151 × 0,95 − 133⌉ = 11` pedidos perfeitos.

## Prints

<p align="center">
  <img src="../../assets/otif-entregas/desktop.webp" width="72%" alt="Painel no computador"/>
  <img src="../../assets/otif-entregas/mobile.webp" width="22%" alt="Painel no celular"/>
</p>

## Vídeo — como funciona

![Navegação animada: barra de decomposição, ranking, Pareto, cadastro, importação com linha recusada e mudança de meta](../../assets/otif-entregas/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/otif-entregas/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  T["Tela (index.html)<br/>painel · pedidos · parâmetros"] --> R["Regras (otif.js)<br/>funções puras"]
  R --> A["evaluate · summarize<br/>pareto · byCarrier · weekly"]
  R --> V["validateOrder · importOrders<br/>exportOrders"]
  T --> S["createStore"]
  S --> L[("Navegador<br/>localStorage")]
  X["tests/otif-entregas.test.js"] --> R
```

A tela só desenha. Toda conta e toda regra ficam em `otif.js`, que roda igual no navegador e no Node (por isso os testes cobrem as regras sem abrir o navegador). Os gráficos são SVG feitos à mão, sem biblioteca.

## Regras que o código garante
- Pedido em aberto não entra no OTIF; só vira alerta quando passa da data prometida + tolerância.
- Datas aceitam AAAA-MM-DD e DD/MM/AAAA e recusam datas que não existem (31/02, 29/02 fora de ano bissexto). As contas de dias são feitas em UTC, então fuso e horário de verão não mudam o resultado.
- Número do pedido obrigatório, único (sem diferenciar maiúsculas) e com até 30 caracteres; UF válida; quantidade pedida maior que zero; quantidade entregue zero ou mais; data de entrega não pode estar no futuro.
- Quantidade entregue vazia com data de entrega é tratada como entrega completa.
- A causa precisa estar na lista fixa; o CSV aceita o código (`transito`) ou o texto (`Atraso em trânsito`), com ou sem acento.
- Cada causa tem um responsável: Transportadora (coleta, trânsito), CD (expedição, separação), Planejamento (estoque), Faturamento (fiscal), Cliente (ausente, recusa), Comercial (endereço) ou Externo (clima e rodovia).
- Importação: aceita `;` ou `,`, aspas, BOM e quebra de linha dentro de aspas; linhas com erro (inclusive pedido repetido dentro do próprio arquivo) voltam com número da linha e motivo, e as boas entram.
- Exportação: separador `;`, BOM UTF-8, vírgula decimal; texto que começa com `=`, `+`, `-`, `@`, tab ou CR recebe apóstrofo para não virar fórmula na planilha.
- Todo texto digitado é escapado antes de ir para a tela.
- Parâmetros validados: meta 1–100, faixa 0–50, tolerância de prazo inteira 0–10 dias, tolerância de quantidade 0–20%.

## Como rodar
Baixe o repositório e abra `apps/otif-entregas/index.html` no navegador. Não precisa instalar nada nem subir servidor. Em **Parâmetros**, o botão "Restaurar cenário inicial" refaz os dados de exemplo e "Apagar todos os pedidos" deixa a base vazia para testar com os seus dados.

Testes das regras (Node 22 ou mais novo), a partir da raiz do repositório:

```bash
node --test
```

Formato do CSV de importação (o modelo pode ser baixado na própria tela). Colunas obrigatórias: `pedido`, `cliente`, `transportadora`, `uf`, `data_prometida`, `qtd_pedida`.

```csv
pedido;cliente;transportadora;uf;data_prometida;data_entrega;qtd_pedida;qtd_entregue;causa
PED-EX-0001;Cliente Exemplo 001;Rota Exemplo Cargas;SP;13/12/2026;13/12/2026;120;120;
PED-EX-0002;Cliente Exemplo 002;Via Fictícia Log;PR;14/12/2026;16/12/2026;80;80;Atraso em trânsito
PED-EX-0003;Cliente Exemplo 003;Carga Amostra Sul;RS;15/12/2026;15/12/2026;50;42;estoque
PED-EX-0004;Cliente Exemplo 004;TransModelo Express;MG;21/12/2026;;30;;
```

## Cuidados na leitura
- O OTIF aqui é **por pedido**: um pedido conta inteiro como perfeito ou não. Há empresas que medem por linha de item ou por unidade; o resultado muda.
- O prazo é comparado em **dias corridos**, sem calendário de feriados nem janela de horário de recebimento.
- A semana da tendência é a da **data prometida**, não a da entrega. Semanas com poucos pedidos oscilam muito.
- "Cobrar da transportadora" usa a causa informada; se a causa estiver errada ou vazia, o ranking também fica. Por isso as falhas sem causa aparecem como indicador próprio.
- Entregar quantidade a mais conta como completo. Entregar antes do prazo conta como no prazo.
- Os dados ficam só no navegador (localStorage). Se ele bloquear o armazenamento, a tela avisa e funciona só na aba aberta.
- O cenário inicial é gerado a partir da data de hoje, então os números mudam um pouco conforme o dia da semana em que a página é aberta.

## Stack
HTML, CSS e JavaScript sem framework · gráficos em SVG próprio · Fira Sans (Google Fonts, com fonte do sistema de reserva) · localStorage · testes com `node:test`

## Dados e privacidade
Transportadoras (Rota Exemplo Cargas, TransModelo Express, Via Fictícia Log, Carga Amostra Sul, Expresso Demonstração), clientes ("Cliente Exemplo 001" a "040"), pedidos e quantidades são fictícios e gerados por código, sempre iguais para a mesma data. Nenhum dado, marca ou regra de empresa real.

---
[← Voltar ao portfólio](../../README.md)
