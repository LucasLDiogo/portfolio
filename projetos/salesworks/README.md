# SalesWorks — loja online sem comissão por venda

`SaaS · E-commerce` · **[Abrir ao vivo ↗](https://salesworks.lldworks.com.br/)**

![SalesWorks — loja online sem comissão por venda](../../assets/salesworks/desktop.webp)

## Resumo
Loja online para mercado, hortifruti, padaria e comércio local, com link próprio, pedidos em quadro, separação, entrega e CRM — sem comissão sobre a venda.

## Problema
Marketplaces cobram comissão alta e escondem o cliente; vender só pelo WhatsApp não escala e não gera dado.

## O que faz
- Catálogo com fotos, carrinho e checkout para entrega ou retirada.
- Pagamento por Pix ou cartão.
- Pedidos em quadro (Kanban) com separação e entregador.
- Estoque e CRM de clientes.
- Endereço próprio: `sualoja.lldworks.com.br`.

## Prints

<p align="center">
  <img src="../../assets/salesworks/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/salesworks/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/salesworks/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/salesworks/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  C["Comprador"] --> L["Loja · sualoja.lldworks.com.br"]
  L --> W["Worker SalesWorks"]
  W --> DB[("D1<br/>produtos · pedidos · clientes")]
  W --> H["Hub LLD Works<br/>cobrança"]
  LO["Lojista"] --> K["Painel Kanban<br/>separação · entrega"] --> W
```

## Stack
- Cloudflare Workers + D1
- Roteamento por subdomínio
- Service binding com o hub
- HTML/CSS/JS + GSAP

## Como foi criado
- Parte da plataforma LLD Works: mesmo hub de contas, cobrança e e-mail.
- Site comercial com demonstração navegável.
- Desenvolvido com engenharia assistida por IA (Claude Code com agentes e skills próprios) e testado no navegador com Playwright.

## Dados e privacidade
Demonstração com dados fictícios.

---
[← Voltar ao portfólio](../../README.md)
