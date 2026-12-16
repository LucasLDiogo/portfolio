# Calculadora de Piso Mínimo de Frete (ANTT)

`Transporte · Cotação de frete` · **[Código](../../apps/piso-minimo-antt/)**

![Calculadora com resultado, memória de cálculo e comparativo](../../assets/piso-antt/desktop.webp)

## Resumo
Calcula o piso mínimo de frete da ANTT entre dois municípios, soma o pedágio da rota e compara só ida, ida e volta e ida com retorno vazio.

## Problema
Para conferir uma cotação é preciso abrir um site de rotas, a tabela da ANTT e a lista de pedágios. O retorno vazio costuma ficar de fora, e é ele que muda a conta.

## O que faz
- Origem e destino entre 5.571 municípios, com cidade de passagem opcional.
- Distância pela rota rodoviária, com rotas alternativas no mapa e correção manual.
- Tabelas A (lotação) e C (alto desempenho), 12 tipos de carga e de 2 a 15 eixos.
- Praças de pedágio federais encontradas no traçado, com inclusão manual das estaduais.
- Memória de cálculo aberta, valor por km e por tonelada.
- Copiar resumo, imprimir em PDF e exportar a tabela de coeficientes em CSV.

## A conta
```
piso de ida     = distância × CCD + CC
retorno vazio   = 0,92 × distância × CCD
valor total     = piso + pedágio por eixo × eixos
```
**CCD** é o coeficiente de deslocamento (R$/km) e **CC** o de carga e descarga (R$), conforme tabela, tipo de carga e eixos.

Conferência com a calculadora oficial: 547,8 km, 5 eixos, granel sólido, Tabela A → 547,8 × 6,8548 + 664,83 = **R$ 4.419,89**.

## Prints

<p align="center">
  <img src="../../assets/piso-antt/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/piso-antt/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/piso-antt/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/piso-antt/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  M["Municípios (IBGE)"] --> A["Página única"]
  C["Coeficientes ANTT"] --> A
  P["Praças federais<br/>receita ÷ tráfego equivalente"] --> A
  A -->|origem e destino| R["OSRM<br/>rota rodoviária"]
  R --> A
  A --> V["Piso · pedágio · comparativo · mapa"]
```

## Como rodar
Abra `apps/piso-minimo-antt/index.html` no navegador. O mapa e a rota precisam de internet. Os testes rodam com `node --test` na raiz do repositório.

## Cuidados na leitura
- Coeficientes da **Portaria SUROC nº 22/2026**, vigentes desde 30/09/2026 e consultados em 10/12/2026. Confira se houve atualização antes de usar.
- A tarifa de pedágio é **estimada** (receita ÷ tráfego equivalente de 2025), porque a ANTT não publica o valor por eixo em dados abertos.
- A tabela da ANTT traz 2, 3, 4, 5, 6, 7 e 9 eixos. Nos demais, a calculadora usa a faixa imediatamente inferior.
- Não substitui a calculadora oficial da ANTT.

## Stack
HTML, CSS e JavaScript · Leaflet · OSRM / OpenStreetMap · dados abertos da ANTT

## Dados e privacidade
Somente fontes públicas. Nada do que é digitado sai do navegador, exceto as coordenadas enviadas ao serviço de rotas.

---
[← Voltar ao portfólio](../../README.md)
