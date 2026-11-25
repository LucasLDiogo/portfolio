# Cuidopê — marketplace de cuidado pet + SaaS para prestadores

`SaaS · Marketplace` · **[Abrir ao vivo ↗](https://lucasldiogo.lldworks.com.br/CUIDOPET/)** · [Código ↗](https://github.com/LucasLDiogo/CUIDOPET)

![Cuidopê — marketplace de cuidado pet + SaaS para prestadores](../../assets/cuidopet/desktop.webp)

## Resumo
Marketplace para encontrar passeador, cuidador, pet house e pet shop no bairro, com avaliações de quem contratou, agendamento e confirmação pelo WhatsApp — e um painel completo para o prestador.

## Problema
Tutor não sabe em quem confiar; prestador pequeno não tem agenda, CRM nem forma de receber com segurança.

## O que faz
- Busca por serviço, cidade, bairro, espécie e porte, em lista e mapa.
- Perfis com avaliações verificadas, pacotes e agendamento em 4 etapas.
- Área do tutor: agendamentos, pets, pacotes com saldo, favoritos.
- Painel do prestador: KPIs, agenda semanal, CRM do WhatsApp, serviços e automações.
- Fluxo transacional: solicitação → proposta → aceite idempotente → reserva de vaga → pagamento por webhook assinado → ledger.

## Prints

<p align="center">
  <img src="../../assets/cuidopet/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/cuidopet/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/cuidopet/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/cuidopet/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  T["Tutor"] --> WEB["apps/web"]
  PR["Prestador"] --> WEB
  WEB --> API["API Fastify<br/>(TypeScript)"]
  API --> DB[("Postgres / Supabase<br/>RLS por papel")]
  API --> PSP["Pagamento<br/>(sandbox)"]
  PSP -->|webhook assinado| API
  DB --> EF["Edge Functions<br/>WhatsApp"]
```

## Stack
- TypeScript (Node 22) · Fastify
- Postgres / Supabase com RLS e 93 testes SQL
- PGlite para testes locais
- OpenAPI gerado
- Alternativa Firebase (regras de Firestore e Storage)

## Como foi criado
- Especificação por incrementos com critérios de aceite.
- Segurança em camadas: papéis, RLS, grants por coluna, ledger imutável.
- Modo de homologação (QAS) com personas de teste.

## Dados e privacidade
Somente dados fictícios de demonstração.

---
[← Voltar ao portfólio](../../README.md)
