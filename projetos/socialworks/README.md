# SocialWorks — Instagram no piloto automático

`SaaS · IA · Redes sociais` · **[Abrir ao vivo ↗](https://socialworks.lldworks.com.br/)**

![SocialWorks — Instagram no piloto automático](../../assets/socialworks/desktop.webp)

## Resumo
Planejamento e agendamento de posts, carrosséis, reels e stories, resposta automática de comentário com mensagem no Direct e caixa de entrada centralizada.

## Problema
Comentário sem resposta é venda perdida; postar no horário certo todo dia toma tempo que o pequeno negócio não tem.

## O que faz
- Calendário de conteúdo com apoio de IA.
- Agendamento e publicação automática.
- Comentou → recebeu no Direct (automação por palavra-chave).
- Caixa de entrada unificada e relatórios.
- Somente recursos permitidos pela API oficial da Meta.

## Prints

<p align="center">
  <img src="../../assets/socialworks/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/socialworks/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/socialworks/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/socialworks/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  U["Negócio / agência"] --> PN["Painel SocialWorks"] --> W["Worker SocialWorks"]
  W --> AI["Workers AI<br/>legendas e ideias"]
  W --> KV[("KV · mídia")]
  W --> DB[("D1 · agenda e automações")]
  CR["Cron a cada 5 min"] --> W
  W <--> IG["Instagram Graph API<br/>(Meta, webhook verificado)"]
  W --> H["Hub LLD Works"]
```

## Stack
- Cloudflare Workers + D1 + KV
- Workers AI
- Instagram Graph API com webhook
- Cron Triggers
- Limites de uso por hora e cota de mídia

## Como foi criado
- Parte da plataforma LLD Works: mesmo hub de contas, cobrança e e-mail.
- Site comercial com demonstração navegável.
- Desenvolvido com engenharia assistida por IA (Claude Code com agentes e skills próprios) e testado no navegador com Playwright.

## Dados e privacidade
Demonstração com dados fictícios.

---
[← Voltar ao portfólio](../../README.md)
