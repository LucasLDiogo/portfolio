# Central Agro & Transporte — painel de TV

`Painel · Automação de dados` · **[Abrir ao vivo ↗](https://centralagrotransporte.lldworks.com.br/)**

![Central Agro & Transporte — painel de TV](../../assets/central-agro/desktop.webp)

## Resumo
Painel para TV (1920×1080) que roda sozinho na área de logística: tempo, câmbio, soja, trigo, diesel, clima no corredor até o porto de Rio Grande e uma central de notícias de frete, rotas, ANTT, combustíveis, agro e biodiesel — apresentado por um mascote animado.

## Problema
As informações que movem o dia da logística (dólar, diesel, frete mínimo, chuva na rota, safra) ficam espalhadas em dezenas de sites. A equipe precisava enxergar tudo num lugar só, sem ninguém operar a tela.

## O que faz
- Seis telas em rodízio automático: mercado agora, energia e biocombustível, combustíveis mês a mês, soja e trigo, frete mínimo e reforma tributária, cenário e impactos.
- Leitura automática de cenário por regras (chuva na janela de plantio, gatilho de ±5% do frete mínimo, custo do B15, revisão de safra), sempre mostrando regra e fonte.
- Clima e avisos do INMET nas cidades do corredor logístico.
- Mascote animado (vídeos curtos) que apresenta as telas, comenta números e “dorme” quando o painel fica parado.
- Atalhos de teclado e parâmetros na URL para operar pela TV.

## Prints

| Abertura | Tela de negócio | Tela de negócio |
|---|---|---|
| ![](../../assets/central-agro/desktop.webp) | ![](../../assets/central-agro/tela-2.webp) | ![](../../assets/central-agro/tela-4.webp) |

## Vídeo — como funciona

![Navegação animada](../../assets/central-agro/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/central-agro/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  subgraph Fontes públicas
    A["Open-Meteo · INMET"]
    B["Banco Central PTAX · AwesomeAPI"]
    C["CEPEA · CONAB · Emater"]
    D["ANP · Petrobras · ANTT"]
    F["CBOT/NYMEX/ICE"]
    G["Google Notícias RSS"]
  end
  B & C & D & F & G --> COL["Coletor Python<br/>(agendado)"]
  COL --> J[("dados.json")]
  F --> CW["Cloudflare Worker<br/>cotações com cache 60 s"]
  J --> PG["GitHub Pages<br/>HTML + JS + GSAP"]
  CW --> PG
  A --> PG
  PG --> TV["TV da operação"]
```

## Stack
- HTML, CSS e JavaScript puro + GSAP
- GitHub Pages com domínio próprio
- Coletor em Python (+ rotina PowerShell para a síntese semanal da ANP)
- Cloudflare Worker para cotações com cache e CORS
- `config.json` editável (vídeos, recados, rota, temas de notícia, tempo por tela)

## Como foi criado
- Mapeamento das fontes públicas confiáveis para cada indicador e da frequência de atualização de cada uma.
- Separação entre dado ao vivo (navegador), dado coletado (Python → JSON) e texto de referência (config).
- Regras de cenário explícitas no código, cada uma com a fonte citada — nada de número inventado.
- Mascote produzido com vídeos curtos de expressão (aceno, joinha, bocejo, dormir) sincronizados às telas.

## Dados e privacidade
Usa somente dados públicos (Banco Central, ANP, CONAB, CEPEA, INMET, Open-Meteo, bolsas). Nenhum dado interno da empresa.

---
[← Voltar ao portfólio](../../README.md)
