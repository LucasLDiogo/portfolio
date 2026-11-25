# NewsReader — inteligência de notícias com coletor RSS

`Automação · Dados` · **[Abrir ao vivo ↗](https://newreader.lldworks.com.br/)**

![NewsReader — inteligência de notícias com coletor RSS](../../assets/newreader/desktop.webp)

## Resumo
Leitor que junta num painel só as notícias de agro, bioenergia, biodiesel, regulatório, logística, câmbio e clima, alimentado por um coletor RSS que roda sozinho a cada 20 minutos.

## Problema
Acompanhar o setor exigia abrir dezenas de portais todos os dias e ainda assim perder notícia relevante.

## O que faz
- Coleta automática de feeds diretos de portais do setor e de buscas temáticas no Google Notícias.
- Organização por temas e pastas (biodiesel, soja, milho, trigo, frete, petróleo, sucroenergético…).
- Busca, filtro por fonte e tema, marcar como lido e salvar para depois.
- Três visualizações: revista, lista e grade.
- Faixa de cotações e clima no topo.

## Prints

<p align="center">
  <img src="../../assets/newreader/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/newreader/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/newreader/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/newreader/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  F["Portais do setor (RSS)"] --> C["Worker coletor<br/>cron a cada 20 min"]
  GN["Google Notícias<br/>buscas por tema"] --> C
  C --> KV1[("KV · cache")]
  KV1 --> R["Worker do leitor"]
  R --> KV2[("KV · página")]
  U["Leitor"] --> R
```

## Stack
- Cloudflare Workers com Cron Triggers
- Cloudflare KV
- Parser RSS/Atom no Worker
- Front-end HTML/CSS/JS sem framework

## Como foi criado
- Lista curada de fontes por tema.
- Coletor serverless agendado, sem servidor para manter.
- Publicação da página protegida por chave.

## Dados e privacidade
Somente títulos e links públicos de notícias; o conteúdo pertence a cada veículo.

---
[← Voltar ao portfólio](../../README.md)
