# Sistema de Despesas de Viagem (corporativo)

`Sistema interno · Web e celular` · *uso interno — sem link público*

![Sistema de Despesas de Viagem (corporativo)](../../assets/despesas/desktop.webp)

## Resumo
Sistema web e mobile para o colaborador fotografar as notas da viagem, validar e enviar para aprovação, com fluxo gestor → contabilidade e relatórios.

## Problema
Prestação de contas de viagem em papel e e-mail: nota perdida, aprovação lenta e retrabalho na contabilidade.

## O que faz
- Lançamento pelo celular com foto da nota.
- Aprovação em duas etapas: primeiro o gestor, depois a contabilidade.
- Painel administrativo separado com extração de relatórios.
- Recuperação de senha por e-mail.

## Prints

<p align="center">
  <img src="../../assets/despesas/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/despesas/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/despesas/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/despesas/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  U["Colaborador (celular)"] --> W["Cloudflare Worker"]
  G["Gestor"] --> W
  A["Contabilidade (admin)"] --> W
  W --> DB[("Cloudflare D1")]
```

## Stack
- Cloudflare Workers + D1
- Web responsiva para uso no celular

## Como foi criado
- Regras de aprovação definidas com a área usuária.
- Credenciais do administrador guardadas como secret, fora do código.

## Dados e privacidade
Sistema de uso interno: sem link público e sem prints de dados — só a tela de entrada.

---
[← Voltar ao portfólio](../../README.md)
