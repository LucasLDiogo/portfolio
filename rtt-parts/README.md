# Portfólio RTT Parts · v2 · processo completo, regras e pastas

Currículo-portfólio de Lucas L. Diogo para a vaga de **Coordenador de Transporte da RTT Parts** (Itajaí/SC), com a apresentação da empresa embutida e o currículo em PDF.
No ar em **https://rtt.lldworks.com.br** (v2 publicada em 09/12/2026, substituindo a v1 do mesmo dia).

| Página | Endereço | Arquivo |
|---|---|---|
| Portfólio (currículo interativo) | `/` | `index.html` |
| Apresentação RTT (14 telas) | `/apresentacao` | `apresentacao.html` |
| Currículo A4 (HTML imprimível) | `/curriculo` | `curriculo.html` |
| Currículo em PDF (2 páginas, links clicáveis) | `/curriculo-lucas-diogo-rtt.pdf` | `curriculo-lucas-diogo-rtt.pdf` |
| Design system | `/design-system` | `design-system.html` |
| Versão anterior (v1) | `/v1` e `/v1/apresentacao` | `_v1/` |

---

## 1. O processo, passo a passo

1. **Levantar o candidato.** Fontes: memória do Claude, a página lucasldiogo.lldworks.com.br (vídeo noir, retrato e números públicos) e o **LinkedIn lido pelo navegador do app Claude** (experiência, datas, formação, "Sobre").
2. **Pesquisar a empresa.** Fontes: página de carreiras da RTT na Gupy (identidade e cultura), rech.com ("Nossa história", lojas e governança), telmac.com.br, LinkedIn da RTT, Relatório de Sustentabilidade Rech 2022, Revista Cultivar, CB Insights e o canal da Rech no YouTube.
3. **Cruzar a vaga com a trajetória.** As 14 atribuições da descrição da vaga viram a tabela "onde já fiz → como entrego na RTT".
4. **Definir as frentes de IA.** São cinco: auditoria de frete, negociação/BID, rotas e novos negócios, torre de controle/SLA e apresentações executivas em HTML.
5. **Gerar imagens.** Fotos realistas no Gamma (`generate_image`, tipo *photo*), convertidas para WebP de 1600 px e 960 px.
6. **Construir as páginas.** HTML único por página, GSAP via CDN, sem etapa de build de front-end.
7. **Rodar o build** (`_build/build.py`). Ele injeta o mapa do Brasil e o QR code, gera o PDF do currículo e a imagem de compartilhamento (OG).
8. **Fazer o QA** (`_build/qa.py`). Captura desktop, celular, os 14 slides e o diálogo; procura erros de console e estouro horizontal no celular.
9. **Publicar.** Push na branch `rtt-site` deste repositório. O Worker `lldworks-rtt` serve os arquivos direto do GitHub.

### Atualizar o site
```bash
# editar os HTML em rtt-parts/
python3 rtt-parts/_build/serve.py 8787 &          # servidor local com as mesmas rotas do Worker
python3 rtt-parts/_build/build.py http://127.0.0.1:8787   # PDF + OG
python3 rtt-parts/_build/qa.py http://127.0.0.1:8787      # conferência visual
git add rtt-parts && git commit -m "..." && git push origin rtt-site
```
O Worker guarda as páginas em cache por 5 minutos e os arquivos por 1 hora. Não é preciso reenviar o Worker.

---

## 2. Regras de criação

### Conteúdo
- Só fontes oficiais ou públicas e nenhum dado inventado. O que não foi confirmado fica de fora ou aparece como "a preencher".
- Quando duas fontes divergem, vale a mais formal, e a divergência é anotada. Exemplo: a Rech Agrícola aparece com 2008 no relatório e com 2011 no blog.
- Dado com data diferente aparece com a data. Exemplo: 4 CDs em 2022, segundo o relatório, e 2 CDs hoje, segundo o site.
- Dados internos da Be8 e de outros empregadores ficam genéricos: sem parceiro, cliente, fornecedor ou valor de contrato.
- Os números de carreira usados são só os que já são públicos: LinkedIn e o site do Lucas.
- **Contato:** LinkedIn e o e-mail lucasldiogo@lldworks.com.br, os dois públicos no LinkedIn. O WhatsApp fica fora até o Lucas confirmar.
- Simuladores usam valores fictícios, marcados como tal.
- Toda apresentação termina com "Onde cada fato foi lido".
- A apresentação é **independente**: não usa logos da RTT, só a linguagem visual (cor, tipografia, pílulas e círculos). Ela traz o aviso de que não tem vínculo oficial com a empresa.

### Visual e movimento
- Fotos realistas, nunca vetor nem cartoon. Toda foto de cena leva a marca "foto ilustrativa".
- Nenhuma tremida ou oscilação. Usar só `transform` e `opacity`, tudo dentro de `gsap.matchMedia()` e desligado em `prefers-reduced-motion`.
- Cards preenchem a altura disponível.
- **Portfólio:** cobalto LLD (`#1739a6`, `#0f2a80`, `#29b6f6`) sobre noir `#07090f`; Inter Tight, Inter e IBM Plex Mono.
- **Apresentação:** azul-petróleo RTT (`#074c6b`, `#0a5a80`, `#04324a`), gelo `#eceef1` e ciano `#7dc6e6`; fonte Ubuntu.
- GSAP 3.13 com ScrollTrigger, SplitText e Flip. Recursos usados: título dividido, reveal em lote, contadores, marquee, parallax, rolagem horizontal fixada (desktop), linha da trajetória em scrub, botões magnéticos, filtro com Flip e troca de slide por máscara circular.
- No celular, as tabelas viram cartões e a rolagem horizontal vira lista vertical.

### Publicação
- Domínio padrão `<projeto>.lldworks.com.br`; para este projeto, `rtt.lldworks.com.br`, aprovado pelo Lucas.
- Antes de usar outro domínio, perguntar.

---

## 3. Fontes usadas

**Sobre o Lucas**
- LinkedIn (lido em 09/12/2026):
  - Rech, Analista de transporte, jan/2020–jan/2022
  - Agro Competence, Especialista em frete, jan/2022–jun/2023
  - CantuStore, Analista de transporte sênior, jun/2023–set/2024
  - Zaffari/Stok Center, Analista de transporte de set/2024 e Coordenador de transporte de jan a abr/2026
  - Be8, Analista de logística, abr/2026–hoje
  - LLD, Fundador, jun/2026–hoje
  - Univali, Logística, 2015–2018; pós em Gestão em Logística (Faculdade Metropolitana), 2020–2021
- lucasldiogo.lldworks.com.br: vídeo `lucas-noir`, retrato `lucas-busto` e números públicos.

**Sobre a empresa:** ver o slide 14 da apresentação.

---

## 4. Pastas e infraestrutura

| O quê | Onde |
|---|---|
| Código-fonte | GitHub `LucasLDiogo/portfolio`, branch `rtt-site`, pasta `rtt-parts/` |
| Imagens e vídeos | `rtt-parts/assets/` (WebP otimizado, vídeo noir em MP4/WebM) |
| Prints e vídeos dos produtos | `assets/` na raiz do repositório, servidos em `/p/...` |
| Build, servidor local, QA e Worker | `rtt-parts/_build/` |
| Worker Cloudflare | `lldworks-rtt`, rota `rtt.lldworks.com.br/*` na zona `lldworks.com.br` |
| Imagens geradas | Gamma, biblioteca de mídia (originais em 2752×1536) |

## 5. Ainda a decidir
- Incluir o WhatsApp no site e no PDF (hoje fica fora).
- Levar a branch `rtt-site` para a `main` do portfólio, se o Lucas quiser.
