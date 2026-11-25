# ProWorks — página de autoridade para especialistas

`Serviço · Marca pessoal` · **[Abrir ao vivo ↗](https://proworks.lldworks.com.br/)**

![ProWorks — página de autoridade para especialistas](../../assets/proworks/desktop.webp)

## Resumo
Página que mostra quem é o profissional, o que resolve, para quem e com quais provas, com botão para conversar — para consultores, especialistas e profissionais liberais.

## Problema
Quando o cliente pesquisa o nome do profissional, encontra um perfil solto ou nada.

## O que faz
- Entrevista de posicionamento.
- Texto e design sob medida.
- Publicação em subdomínio próprio.
- Atualização contínua.

## Prints

<p align="center">
  <img src="../../assets/proworks/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/proworks/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/proworks/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/proworks/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  P["Quem pesquisa o nome"] --> E["Cloudflare · borda"] --> R["Worker roteador"] --> S["Página estática"]
  S --> C["Contato / WhatsApp"]
```

## Stack
- HTML/CSS/JS + GSAP
- Cloudflare Workers (roteamento)

## Como foi criado
- Parte da plataforma LLD Works: mesmo hub de contas, cobrança e e-mail.
- Site comercial com demonstração navegável.
- Desenvolvido com engenharia assistida por IA (Claude Code com agentes e skills próprios) e testado no navegador com Playwright.

## Dados e privacidade
Demonstração com dados fictícios.

---
[← Voltar ao portfólio](../../README.md)
