# PageWorks — sites profissionais sob medida

`Serviço · Sites` · **[Abrir ao vivo ↗](https://pageworks.lldworks.com.br/)**

![PageWorks — sites profissionais sob medida](../../assets/pageworks/desktop.webp)

## Resumo
Sites exclusivos, rápidos e preparados para o Google, com botão de WhatsApp, hospedagem e SSL inclusos. Dois exemplos navegáveis estão no ar.

## Problema
Se o Google não mostra o negócio, mostra o concorrente; site de modelo pronto parece genérico e carrega devagar.

## O que faz
- Briefing → protótipo → publicação → atualização mensal.
- SEO técnico e desempenho alto.
- Exemplos no ar: **Clínica Vértice** (clinica.lldworks.com.br) e **Araucária Imóveis** (imobiliaria.lldworks.com.br), com busca de imóveis e simulador de financiamento.
- Contratação online.

## Prints

<p align="center">
  <img src="../../assets/pageworks/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/pageworks/mobile.webp" width="22%" alt="Celular"/>
</p>

**Exemplo no ar: Clínica Vértice**

<p align="center"><img src="../../assets/clinica/desktop.webp" width="72%"/> <img src="../../assets/clinica/mobile.webp" width="22%"/></p>

![Exemplo no ar: Clínica Vértice — navegação](../../assets/clinica/preview.webp)

**Exemplo no ar: Araucária Imóveis**

<p align="center"><img src="../../assets/imobiliaria/desktop.webp" width="72%"/> <img src="../../assets/imobiliaria/mobile.webp" width="22%"/></p>

![Exemplo no ar: Araucária Imóveis — navegação](../../assets/imobiliaria/preview.webp)

## Vídeo — como funciona

![Navegação animada](../../assets/pageworks/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/pageworks/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  G["Google / visitante"] --> E["Cloudflare · borda e SSL"]
  E --> R["Worker roteador"]
  R --> S["Site estático otimizado"]
  S --> WA["WhatsApp do negócio"]
```

## Stack
- HTML/CSS/JS estático + GSAP
- Cloudflare (DNS, SSL, cache de borda)
- Worker roteador por subdomínio

## Como foi criado
- Parte da plataforma LLD Works: mesmo hub de contas, cobrança e e-mail.
- Site comercial com demonstração navegável.
- Desenvolvido com engenharia assistida por IA (Claude Code com agentes e skills próprios) e testado no navegador com Playwright.

## Dados e privacidade
Demonstração com dados fictícios.

---
[← Voltar ao portfólio](../../README.md)
