# LinkWorks — link na bio com a cara da marca

`SaaS · Marketing` · **[Abrir ao vivo ↗](https://linkworks.lldworks.com.br/)**

![LinkWorks — link na bio com a cara da marca](../../assets/linkworks/desktop.webp)

## Resumo
Página de link na bio com logo ajustada sozinha, vídeo de fundo, música do Spotify, Pix com um toque, efeitos de luz e estatísticas.

## Problema
Página de link genérica não vende e não mostra o que funciona.

## O que faz
- Editor visual pronto em minutos.
- Logo inteligente (recorte e ajuste automáticos).
- Vídeo de fundo, música e efeitos.
- Botão de Pix e WhatsApp.
- Estatísticas de cliques.

## Prints

<p align="center">
  <img src="../../assets/linkworks/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/linkworks/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/linkworks/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/linkworks/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  V["Visitante do Instagram"] --> P["Página LinkWorks"]
  P --> W["Worker LinkWorks"]
  W --> KV[("KV · mídia")]
  W --> DB[("D1 · páginas e cliques")]
  W --> H["Hub LLD Works"]
```

## Stack
- Cloudflare Workers + D1 + KV (mídia)
- Service bindings
- HTML/CSS/JS + GSAP

## Como foi criado
- Parte da plataforma LLD Works: mesmo hub de contas, cobrança e e-mail.
- Site comercial com demonstração navegável.
- Desenvolvido com engenharia assistida por IA (Claude Code com agentes e skills próprios) e testado no navegador com Playwright.

## Dados e privacidade
Demonstração com dados fictícios.

---
[← Voltar ao portfólio](../../README.md)
