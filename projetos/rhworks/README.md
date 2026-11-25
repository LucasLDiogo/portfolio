# RHWorks — triagem de currículos com IA

`SaaS · IA · RH` · **[Abrir ao vivo ↗](https://rhworks.lldworks.com.br/)**

![RHWorks — triagem de currículos com IA](../../assets/rhworks/desktop.webp)

## Resumo
Do anúncio da vaga à indicação: o candidato se inscreve por link, a IA dá uma nota de aderência com a explicação e o RH decide.

## Problema
Triagem manual de currículos é lenta, subjetiva e difícil de justificar; planilhas não registram por que alguém foi aprovado ou descartado.

## O que faz
- Cadastro da vaga com critérios objetivos.
- Link público de inscrição (currículo em PDF/Word ou perfil do LinkedIn).
- Nota de aderência por candidato com evidência de cada critério.
- Indicação dos melhores perfis para entrevista.
- Critérios neutros e alinhados à Lei 9.029/95 (sem discriminação).

## Prints

<p align="center">
  <img src="../../assets/rhworks/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/rhworks/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/rhworks/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/rhworks/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  CA["Candidato"] --> F["Link de inscrição"]
  F --> W["Worker RHWorks"]
  W --> M["Motor de triagem<br/>(Worker com Workers AI)"]
  M --> KV[("KV · controle de uso")]
  W --> DB[("D1 · vagas e candidaturas")]
  RH["RH"] --> PN["Painel"] --> W
  W --> H["Hub LLD Works"]
```

## Stack
- Cloudflare Workers + D1 + KV
- Workers AI (análise de aderência)
- Leitura de PDF/Word
- Service binding com o hub

## Como foi criado
- Parte da plataforma LLD Works: mesmo hub de contas, cobrança e e-mail.
- Site comercial com demonstração navegável.
- Desenvolvido com engenharia assistida por IA (Claude Code com agentes e skills próprios) e testado no navegador com Playwright.

## Dados e privacidade
Demonstração com dados fictícios.

---
[← Voltar ao portfólio](../../README.md)
