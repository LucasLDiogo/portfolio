# Ponto de Pedido

`Suprimentos · Estoque e reposição` · **[Código da demonstração](../../apps/ponto-de-pedido/)**

![Mesa de reposição com o indicador de SKUs em risco e o estoque projetado de um SKU](../../assets/ponto-de-pedido/desktop.webp)

## Resumo
Mesa de reposição para comprador ou planejador de estoque: calcula estoque de segurança, ponto de pedido e sugestão de compra de cada SKU, classifica a curva ABC e mostra, num gráfico dente-de-serra, como o estoque deve se comportar nos próximos 60 dias. É um projeto autoral com 30 SKUs fictícios de um CD de materiais; não foi usado em empresa nem traz dados reais.

## Problema
Planilha de reposição costuma ter um ponto de pedido fixo, digitado uma vez e esquecido. A demanda muda, o fornecedor atrasa, e o comprador só percebe quando o item já está zerado. No outro extremo, itens de pouco giro acumulam meses de cobertura e prendem capital. Falta uma tela que diga, todo dia, o que comprar, quanto, e mostre a conta por trás do número.

## O que faz
- **Painel de decisão**: % de SKUs em risco contra a meta, com estado ok / atenção / crítico e texto do alerta; contagem por situação; capital em estoque de segurança; valor da compra sugerida; cobertura mediana.
- **Estoque projetado (dente-de-serra)**: ao escolher um SKU, um gráfico em SVG mostra 60 dias de consumo, a faixa do estoque de segurança, a linha do ponto de pedido, a marca de hoje, os pedidos e as chegadas. Ao lado, o "porquê": Z, ES, PP, posição, cobertura e sugestão com a conta escrita em números.
- **Tabela de SKUs** com busca, filtro por situação e curva ABC, ordenação por risco, cobertura, valor da compra ou consumo; editar, excluir com confirmação e cadastrar com validação campo a campo e prévia do resultado.
- **Importação de CSV** do cadastro de SKUs e do **histórico de demanda** (recalcula d̄ e σd de cada SKU); linhas com erro voltam com o número da linha e o motivo; modelos de CSV para baixar.
- **Exportação em CSV** da sugestão de compra (só SKUs com compra) e da tabela completa.
- **Parâmetros**: meta, faixa de atenção, nível de serviço por classe ABC, dias de cobertura da compra e limite de excesso. "Restaurar cenário inicial" e "Apagar todos os SKUs".

## Indicadores e fórmula

**SKUs em risco (%)** = SKUs em ruptura, críticos ou a comprar ÷ SKUs ativos × 100. SKU ativo é o que tem demanda (d̄ > 0).

| Estado | Regra (padrão: meta 10%, faixa 5 p.p.) |
|---|---|
| OK | % em risco ≤ meta |
| Atenção | meta < % em risco ≤ meta + faixa |
| Crítico | % em risco > meta + faixa |

Contas de cada SKU (d̄ = demanda média diária, σd = desvio diário, LT = lead time médio em dias, σLT = desvio do lead time):

- **Z** = inversa da normal padrão no nível de serviço da classe ABC (aproximação racional de Acklam; NS 95% → 1,645; 98% → 2,054; aceito de 50% a 99,99%).
- **Estoque de segurança** ES = Z × √(LT × σd² + d̄² × σLT²).
- **Ponto de pedido** PP = d̄ × LT + ES.
- **Posição de estoque** = em mão + em trânsito − reservado.
- **Sugestão** (revisão contínua): se posição ≤ PP, necessidade = PP + d̄ × cobertura de compra − posição; quantidade = máx(lote mínimo, necessidade arredondada para cima ao múltiplo de compra). Senão, zero.
- **Cobertura** = em mão ÷ d̄ (dias).
- **Situação**, nesta ordem: sem giro (d̄ = 0) → ruptura (em mão ≤ 0) → crítico (em mão < ES) → comprar (posição ≤ PP) → excesso (cobertura > limite, padrão 90 dias) → OK.
- **Curva ABC** por consumo anual (d̄ × 365 × custo): A enquanto o acumulado antes do item é menor que 80%, B enquanto é menor que 95%, C no resto. Padrão de nível de serviço: A 98%, B 95%, C 90%.
- **Capital em ES** = Σ ES × custo unitário. **Compra sugerida** = Σ quantidade × custo.

Exemplo do cenário (SKU-DEMO-001, curva A, Z = 2,054): ES = 2,054 × √(6 × 12² + 40² × 1,5²) = 2,054 × 66,81 = 137,2 un; PP = 40 × 6 + 137,2 = 377,2 un; posição 0 + 150 − 0 = 150 ≤ PP; necessidade = 377,2 + 40 × 15 − 150 = 827,2 → múltiplo de 25 → **850 un**.

## Prints

<p align="center">
  <img src="../../assets/ponto-de-pedido/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/ponto-de-pedido/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/ponto-de-pedido/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/ponto-de-pedido/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  U["Tela (index.html)"] -->|formulário, CSV, parâmetros| S["createStore<br/>validação · gravação"]
  S --> L[("Navegador<br/>localStorage")]
  S --> R["reposicao.js<br/>Z · ES · PP · sugestão · ABC · situação"]
  R --> P["Painel e tabela"]
  R --> G["Dente-de-serra em SVG<br/>projectSawtooth"]
  R --> E["Exportação CSV"]
```

Toda regra e conta fica em `reposicao.js`, um módulo de funções puras que roda no navegador e no Node. A tela só lê o resultado e desenha. Trocar o localStorage por uma API muda só o `createStore`.

## Regras que o código garante
- Código do SKU obrigatório e único (sem diferenciar maiúsculas); descrição obrigatória.
- d̄, σd, σLT, estoque em mão, em trânsito, reservado, lote mínimo e custo não podem ser negativos; lead time precisa ser maior que zero; múltiplo de compra pelo menos 1. Números aceitam vírgula decimal.
- Nível de serviço fora de 50% a 99,99% é recusado.
- A compra sempre sai em múltiplo inteiro do múltiplo de compra e nunca abaixo do lote mínimo; SKU sem giro não gera compra automática.
- Histórico de demanda: o período é o do arquivo inteiro; dias sem venda entram como zero; lançamentos do mesmo dia são somados; desvio amostral (n − 1); SKUs que não estão no cadastro são avisados e ignorados; precisa de pelo menos 2 dias.
- CSV exportado com BOM UTF-8, separador `;` e vírgula decimal; texto que começa com `=`, `+`, `-`, `@`, tab ou CR recebe apóstrofo na frente para não virar fórmula.
- Todo texto digitado é escapado antes de ir para a tela.
- Sem acesso ao armazenamento do navegador, a tela continua funcionando só em memória e avisa.

## Como rodar
Baixe o repositório e abra `apps/ponto-de-pedido/index.html` no navegador. Não precisa instalar nada nem subir servidor. Em **Parâmetros**, o botão "Restaurar cenário inicial" refaz os 30 SKUs fictícios.

Testes das regras (Node 22 ou mais novo), a partir da raiz do repositório:

```bash
node --test
```

CSV de SKUs (`;` ou `,`, com ou sem aspas; os nomes das colunas são estes):

```csv
codigo;descricao;demanda_media_dia;desvio_demanda_dia;lead_time_dias;desvio_lead_time_dias;em_mao;em_transito;reservado;lote_minimo;multiplo_compra;custo_unitario
SKU-EXEMPLO-001;Fita adesiva 48 mm;40;12;7;1,5;320;0;20;100;50;6,9
```

CSV de histórico de demanda (data em DD/MM/AAAA ou AAAA-MM-DD):

```csv
sku;data;quantidade
SKU-DEMO-001;01/12/2026;38
SKU-DEMO-001;02/12/2026;45
```

## Cuidados na leitura
- O estoque de segurança supõe demanda diária e lead time independentes e aproximadamente normais. Para itens de demanda intermitente (muitos dias com zero), o ES tende a ficar subestimado; nesses casos vale outro método.
- A projeção consome exatamente d̄ por dia, sem variação, e não fica negativa (falta = venda perdida). Ela mostra a lógica de reposição, não uma previsão.
- O que já está em trânsito é considerado como chegando na metade do lead time, porque o cadastro não tem a data prevista de cada pedido aberto.
- A sugestão é de revisão contínua (compra quando a posição chega ao PP). Não considera capacidade de armazenagem, orçamento, validade nem desconto por quantidade.
- O histórico importado substitui d̄ e σd pelo período do arquivo; um período curto ou atípico distorce o resultado.
- Os dados ficam só no navegador de quem abre a página.

## Stack
HTML, CSS e JavaScript sem framework · SVG próprio · localStorage · DM Sans (Google Fonts, com fonte do sistema como reserva) · testes com `node:test`

## Dados e privacidade
Os 30 SKUs (`SKU-DEMO-001` a `SKU-DEMO-030`), descrições, custos e estoques são inventados e gerados por código, de forma determinística. Nenhum dado, marca ou regra de empresa real.

---
[← Voltar ao portfólio](../../README.md)
