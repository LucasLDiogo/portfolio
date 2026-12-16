# FreteLens — inteligência de frete a partir do CT-e

`Transporte · Business Intelligence` · **[Código da demonstração](../../apps/fretelens/)**

![Visão geral executiva do frete](../../assets/fretelens/desktop.webp)

## Resumo
Painel de frete em um único arquivo HTML. Lê os XML de CT-e, calcula a distância entre origem e destino, classifica cada frete e monta os indicadores. Os dados não saem do computador.

## Problema
O custo de frete está espalhado em milhares de XML. Sem juntar tudo, não dá para saber quanto custa a tonelada por rota, quem concentra o gasto nem onde negociar primeiro.

## O que faz
- Importa XML, ZIP, pasta inteira ou base em Excel, por botão ou arrastando para a tela.
- Classifica cada CT-e como compra, venda, transferência ou outros, pelo CNPJ das filiais.
- **Visão geral:** frete total, R$/t, ticket médio, frete sobre mercadoria e evolução mensal.
- **Transportadoras:** ranking, curva ABC e risco de concentração.
- **Geografia:** mapa por região e UF, com detalhe ao clicar.
- **Produtos:** custo e volume por produto.
- **Alertas:** CT-e com peso zerado, mercadoria zerada ou sem filial.
- Visões salvas, modo TV e exportação em Excel, CSV e PDF.

## Prints

<p align="center">
  <img src="../../assets/fretelens/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/fretelens/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/fretelens/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/fretelens/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  X["XML de CT-e<br/>arquivo · ZIP · pasta"] --> P["Leitor no navegador"]
  E["Base Excel"] --> P
  P --> K["Distância<br/>coordenadas + fator rodoviário"]
  K --> C["Classificação<br/>compra · venda · transferência"]
  C --> G["Painéis, filtros e alertas"]
  G --> S["Excel · CSV · PDF"]
```

## Como rodar
| Arquivo | Para quê |
|---|---|
| `apps/fretelens/index.html` | Demonstração com 3.200 CT-e fictícios. Clique em **Ver demonstração**. |
| `apps/fretelens/fretelens.html` | Ferramenta vazia, para importar os seus XML. |
| `apps/fretelens/exemplos-xml/` | Seis CT-e de teste para experimentar a importação. |

Use Chrome ou Edge para conectar uma pasta. É preciso internet para carregar as bibliotecas de gráfico, planilha e PDF.

## Cuidados na leitura
A distância é estimada por coordenadas com fator rodoviário. Serve para comparar rotas, não para pagar frete por quilômetro.

## Stack
HTML, CSS e JavaScript em arquivo único · leitura de XML no navegador · gráficos, Excel e PDF no lado do cliente

## Dados e privacidade
Empresas, CNPJ, valores e documentos da demonstração são inventados.

---
[← Voltar ao portfólio](../../README.md)
