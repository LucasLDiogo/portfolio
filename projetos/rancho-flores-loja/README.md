# Rancho Flores — loja online de hortifruti

`E-commerce · Cliente real` · **[Abrir ao vivo ↗](https://rancho.lldworks.com.br/)**

![Rancho Flores — loja online de hortifruti](../../assets/rancho/desktop.webp)

## Resumo
Loja online de um produtor de hortifruti da agricultura familiar: vitrine de produtos, pedido em três passos e entrega na região.

## Problema
Venda feita só por mensagem, sem catálogo, sem controle de pedido e sem histórico de cliente.

## O que faz
- Vitrine com produtos da estação.
- Pedido online ou pelo WhatsApp.
- Área de entrega por município.
- Painel administrativo privado para pedidos, estoque e clientes.

## Prints

<p align="center">
  <img src="../../assets/rancho/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/rancho/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/rancho/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/rancho/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  C["Cliente"] --> L["Loja online"] --> E["Cloudflare · borda"]
  E --> APP["Aplicação"] --> DB[("Banco de pedidos e produtos")]
  ADM["Produtor"] --> PA["Painel administrativo (privado)"] --> APP
```

## Stack
- React
- Cloudflare
- Painel administrativo privado

## Como foi criado
- Projeto entregue para cliente real; o código é privado.
- Requisitos levantados junto ao produtor (pedidos, estoque mínimo, recompra de clientes).

## Dados e privacidade
Só a vitrine pública aparece aqui. O painel e os dados do cliente não são exibidos.

---
[← Voltar ao portfólio](../../README.md)
