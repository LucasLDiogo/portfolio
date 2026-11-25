# Painel de Safra, Energia e Frete

`Business Intelligence · Modelo preditivo` · **[Abrir ao vivo ↗](https://safra.lldworks.com.br/)**

![Painel de Safra, Energia e Frete](../../assets/safra/desktop.webp)

## Resumo
Painel gerencial da produção agrícola do Brasil por estado e município (2020–2026) cruzado com energia, biocombustíveis e frete, com modelo de previsão de produtividade e mapa de rentabilidade.

## Problema
Quem decide compra de grãos, logística e biocombustível precisa juntar IBGE, ANP, ANTT, câmbio e clima — cada um num formato. O painel junta tudo e responde “onde, quanto e com que risco”.

## O que faz
- Visão geral com KPIs de câmbio, diesel, frete mínimo ANTT, biodiesel e safra.
- Área plantada × colhida, valor da produção nominal × real e mapa de rentabilidade por município.
- Previsão da produtividade 2026 com erro histórico por safra (WMAPE) e explicação das variáveis usadas.
- Clima do ano agrícola e perfis produtivos dos municípios.
- Módulo de energia: biocombustíveis, refinarias e combustíveis.
- Modo TV, exportação em CSV, seção de fontes, cuidados na leitura e cronograma de atualização.

## Prints

<p align="center">
  <img src="../../assets/safra/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/safra/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/safra/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/safra/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  I["IBGE · PAM e LSPA"] --> ETL["Pipeline Python<br/>limpeza · séries · modelo"]
  AN["ANP · ANTT · Banco Central"] --> ETL
  CL["Dados de clima"] --> ETL
  ETL --> H["Painel HTML único<br/>dados embutidos"]
  H -->|PUT autenticado| W["Cloudflare Worker"]
  W --> KV[("KV")]
  U["Usuário / TV"] --> W
```

## Stack
- HTML único com dados embutidos
- ECharts, Leaflet, D3 e GSAP
- Pipeline em Python (pandas)
- Cloudflare Worker + KV para publicar e servir
- Endpoint de publicação protegido por chave

## Como foi criado
- Bases oficiais do IBGE (PAM e LSPA) normalizadas por município e safra.
- Modelo de previsão validado contra safras anteriores, com o erro (WMAPE) exposto no próprio painel.
- Publicação com um comando: o arquivo vai por PUT autenticado para o Worker, que guarda no KV e serve na borda.

## Dados e privacidade
Dados públicos (IBGE, ANP, ANTT, Banco Central, CONAB).

---
[← Voltar ao portfólio](../../README.md)
