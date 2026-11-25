# AgentWorks — atendente de WhatsApp com IA

`SaaS · IA · WhatsApp` · **[Abrir ao vivo ↗](https://agentworks.lldworks.com.br/)**

![AgentWorks — atendente de WhatsApp com IA](../../assets/agentworks/desktop.webp)

## Resumo
Assistente com IA que responde o WhatsApp do negócio 24 h, mostra horários livres, agenda, envia lembrete e chama a equipe quando precisa.

## Problema
Mensagem sem resposta à noite vira cliente do concorrente; as mesmas perguntas tomam o dia da equipe; horário vago na agenda é receita perdida.

## O que faz
- Robô com IA treinado com as informações do negócio (serviços, preços, regras).
- Consulta e reserva de horários direto na conversa.
- Lembrete automático na véspera e confirmação.
- Passagem para atendente humano com o contexto da conversa.
- Conexão por QR Code ou pela API oficial da Meta.
- Painel com conversas, agenda e métricas.

## Prints

<p align="center">
  <img src="../../assets/agentworks/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/agentworks/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/agentworks/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/agentworks/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  CL["Cliente no WhatsApp"] --> GW["Gateway WhatsApp<br/>(QR Code via Cloudflare Tunnel<br/>ou API oficial da Meta)"]
  GW --> W["Worker AgentWorks"]
  W --> AI["Workers AI<br/>entende e responde"]
  W --> DB[("D1<br/>conversas · agenda")]
  W --> H["Hub LLD Works<br/>conta e assinatura"]
  W --> P["Painel do negócio"]
  P -->|handoff| EQ["Equipe humana"]
```

## Stack
- Cloudflare Workers + D1
- Workers AI
- Gateway WhatsApp próprio exposto por Cloudflare Tunnel
- Integração com o hub por service binding
- GSAP no site comercial

## Como foi criado
- Parte da plataforma LLD Works: mesmo hub de contas, cobrança e e-mail.
- Site comercial com demonstração navegável.
- Desenvolvido com engenharia assistida por IA (Claude Code com agentes e skills próprios) e testado no navegador com Playwright.

## Dados e privacidade
Demonstração com dados fictícios.

---
[← Voltar ao portfólio](../../README.md)
