# WMS 3D — gêmeo digital do armazém

`Armazenagem · Inventário · 3D` · *código em repositório privado*

![Armazém em 3D com 5.040 posições](../../assets/wms-3d/desktop.webp)

<sub>Imagem da bancada de teste: armazém sintético com 5.040 posições, gerado em memória.</sub>

## Resumo
Cada rua, módulo, nível e posição do armazém tem um endereço. O estoque é importado e aparece exatamente onde está, em 2D e 3D, com busca, mapa de calor e sugestão de endereçamento.

## Problema
No WMS tradicional o endereço é um código numa lista. Fica difícil enxergar corredor ocioso, item de alto giro longe da expedição ou palete parado há meses.

## O que faz
- Construtor de armazém: zonas, ruas, estruturas e geração automática de endereços.
- Navegação em 3D, com caminhada pelo corredor e clique na posição para ver palete, lote e SKU.
- Importação de estoque por CSV, com prévia e validação.
- Movimentação de paletes com atualização em tempo real.
- Mapas de calor por ocupação, peso, idade, curva ABC e giro.
- Slotting: cruza a curva ABC com a distância até a expedição.
- Perfis de administrador, gestor, operador e visualização.

## Arquitetura
```mermaid
flowchart LR
  I["Estoque (CSV)"] --> V["Validação"]
  V --> B[("Postgres<br/>acesso por perfil")]
  B --> D["Mapa 2D"]
  B --> T["Armazém 3D<br/>milhares de posições"]
  B --> A["Mapas de calor e slotting"]
```

## Stack
Next.js 16 · React 19 · TypeScript · three.js · Supabase (Postgres, RLS, Realtime) · Vitest (49 testes) · Playwright

## Dados e privacidade
A imagem usa dados sintéticos. O código não é público porque inclui configuração do projeto.

---
[← Voltar ao portfólio](../../README.md)
