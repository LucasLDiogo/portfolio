# ServiceWorks — agenda, CRM e caixa para negócios de serviço

`SaaS · Gestão` · **[Abrir ao vivo ↗](https://serviceworks.lldworks.com.br/)**

![ServiceWorks — agenda, CRM e caixa para negócios de serviço](../../assets/serviceworks/desktop.webp)

## Resumo
Sistema completo para pet shop, salão, barbearia e clínica: agenda online, vitrine com o nome do negócio, CRM, caixa com estoque e comissão e promoções no WhatsApp.

## Problema
Negócio de serviço que vive de agenda costuma controlar tudo em caderno, planilha e WhatsApp pessoal — sem histórico de cliente, sem controle de comissão e sem saber quem parou de voltar.

## O que faz
- Agenda online com vitrine pública para o cliente marcar sozinho.
- Versões por segmento (pet shop com porte, vacinas e pacotes; salão; barbearia; clínica).
- CRM com histórico e alerta de cliente que sumiu.
- Caixa com estoque e comissão por profissional.
- Promoções e lembretes pelo WhatsApp.

## Prints

<p align="center">
  <img src="../../assets/serviceworks/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/serviceworks/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/serviceworks/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/serviceworks/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  CL["Cliente final"] --> V["Vitrine pública<br/>agendamento"]
  V --> W["Worker ServiceWorks"]
  N["Dono / equipe"] --> PN["Painel"] --> W
  W --> DB[("D1<br/>agenda · clientes · caixa")]
  W --> H["Hub LLD Works"]
  W -.-> AW["AgentWorks<br/>(opcional)"]
```

## Stack
- Cloudflare Workers + D1
- Tokens assinados para links do cliente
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
