# LLD Works — plataforma SaaS para pequenos negócios

`SaaS · Plataforma` · **[Abrir ao vivo ↗](https://produtos.lldworks.com.br/)**

![LLD Works — plataforma SaaS para pequenos negócios](../../assets/produtos/desktop.webp)

## Resumo
Ecossistema de oito sistemas (atendimento no WhatsApp com IA, agenda/CRM, loja online, triagem de currículos, link na bio, Instagram, sites e páginas de autoridade) que compartilham um núcleo único de contas, cobrança e e-mail.

## Problema
Pequenos negócios de serviço e comércio perdem cliente por falta de sistema: mensagem sem resposta no WhatsApp, agenda no caderno, pedido no papel e nenhum dado para decidir. Ferramentas grandes são caras e complexas para esse porte.

## O que faz
- Vitrine comercial com planos, combos e contratação online (Pix ou cartão).
- Oito produtos independentes que podem ser combinados e usam a mesma conta do cliente.
- Núcleo central (hub) com cadastro, assinatura, cobrança recorrente, e-mails transacionais e suporte.
- Console administrativo protegido por autenticação de borda (Cloudflare Access).
- Cada produto tem página comercial e ambiente de demonstração navegável.

## Prints

<p align="center">
  <img src="../../assets/produtos/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/produtos/mobile.webp" width="22%" alt="Celular"/>
</p>

**Página institucional da marca — lldworks.com.br**

<p align="center"><img src="../../assets/lldworks/desktop.webp" width="72%"/> <img src="../../assets/lldworks/mobile.webp" width="22%"/></p>

![Página institucional da marca — lldworks.com.br — navegação](../../assets/lldworks/preview.webp)

## Vídeo — como funciona

![Navegação animada](../../assets/produtos/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/produtos/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  U["Cliente / visitante"] --> E["Cloudflare · DNS e borda<br/>*.lldworks.com.br"]
  E --> R["Worker roteador<br/>(por subdomínio)"]
  R -->|service binding| AW["AgentWorks"]
  R --> SV["ServiceWorks"]
  R --> SA["SalesWorks"]
  R --> RH["RHWorks"]
  R --> LW["LinkWorks"]
  R --> SO["SocialWorks"]
  R --> PG["PageWorks · ProWorks<br/>(sites estáticos)"]
  AW & SV & SA & RH & LW & SO --> H["Hub central<br/>contas · assinatura · e-mail · suporte"]
  H --> DB[("Cloudflare D1<br/>bancos por produto")]
  H --> MP["Mercado Pago<br/>Pix e cartão"]
  H --> RS["Resend<br/>e-mail transacional"]
  AW & RH & SO --> AI["Workers AI"]
  C["Console admin"] --> ACC["Cloudflare Access"] --> H
```

## Stack
- Cloudflare Workers (um Worker por produto + roteador + hub)
- Service bindings entre Workers
- Cloudflare D1 (SQLite na borda) e KV
- Workers AI
- Mercado Pago (checkout e webhook assinado)
- Resend (e-mail com SPF/DKIM no domínio)
- Cloudflare Access (console)
- HTML/CSS/JS + GSAP no front-end
- Cron Triggers para rotinas a cada 5 minutos

## Como foi criado
- Desenho de produto a partir de dores reais de pet shop, salão, hortifruti, clínica e RH.
- Arquitetura de micro-Workers: cada produto isolado com banco próprio, falando com o hub por service binding (sem tráfego público entre eles).
- Um único domínio com roteamento por subdomínio — `produto.lldworks.com.br` e `produto-demo.lldworks.com.br`.
- Cobrança com webhook assinado e idempotente; segredos guardados como *secrets* do Cloudflare, nunca no código.
- Desenvolvimento assistido por IA (Claude Code com agentes e skills próprios) e validação no navegador com Playwright.

## Dados e privacidade
Páginas comerciais e demonstrações usam dados fictícios. Nenhum dado de cliente aparece aqui.

---
[← Voltar ao portfólio](../../README.md)
