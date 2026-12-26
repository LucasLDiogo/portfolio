# Cubagem e Ocupação de Carga

`Transporte · Expedição` · **[Código da demonstração](../../apps/cubagem-carga/)**

![Plano de carregamento com a ocupação efetiva média das viagens, o custo do espaço vazio e as oportunidades de consolidação](../../assets/cubagem-carga/desktop.webp)

## Resumo
Ferramenta para o analista de expedição ou programador de transporte decidir qual veículo pedir para cada carga, quantas viagens ela precisa e quanto se paga por espaço vazio. A partir dos volumes do romaneio, calcula cubagem, peso cubado, encaixe no baú, viagens e ocupação em cada veículo do catálogo, sugere o mais barato que comporta tudo e aponta cargas do mesmo dia que valeria consolidar. É um projeto autoral com 14 cargas fictícias; não foi usado em empresa nem traz dados reais.

## Problema
Na expedição, o veículo costuma ser pedido "de olho": pede-se um truck por garantia e ele sai com metade do baú vazio, ou pede-se um veículo menor e um volume comprido não entra. O frete é pago por viagem, cheia ou não, então o espaço vazio é dinheiro perdido (o chamado frete morto). Falta uma conta rápida que olhe peso e volume ao mesmo tempo, considere o que não pode ser empilhado e mostre, carga a carga, o veículo certo e o custo de errar.

## O que faz
- **Plano de carregamento**: ocupação efetiva média das viagens contra a meta, com estado ok / atenção / crítico, escala com a meta marcada e texto do alerta; custo do espaço vazio; economia possível quando o veículo escolhido é mais caro que o sugerido; cargas que não cabem; quantas cargas são limitadas por peso e quantas por volume.
- **Oportunidades de consolidação**: cargas abaixo da meta com a mesma data de saída são simuladas juntas; aparece quando juntar sai mais barato, com o veículo, a ocupação e a diferença de custo.
- **Tabela de cargas** (vira cartões no celular) com busca por código ou destino, período de saída, situação, veículo e ordenação; contagem por situação clicável.
- **Detalhe da carga**: resumo (volume geométrico, peso real, peso cubado, peso taxável informativo, viagens, ocupação, custo, custo por m³), a conta escrita em números, **desenho técnico do baú em vista lateral** (SVG com cotas, escala real entre os veículos do catálogo, preenchimento de empilháveis e não empilháveis, linha do limite útil e barra de peso) e a **comparação de todos os veículos** com viagens, ocupação de peso e de volume, custo, viável ou não (com o volume culpado) e botão "Usar este".
- **Volumes** da carga com cadastro, edição e exclusão, validação campo a campo e prévia do m³ e do peso da linha.
- **Catálogo de veículos** editável (medidas úteis, capacidade, custo por viagem), com volume útil e densidade de equilíbrio.
- **Importação de CSV** de volumes (linhas da mesma carga se agrupam numa carga nova) e **exportação em CSV** do plano de carregamento e da comparação de veículos de uma carga; modelo de CSV para baixar.
- **Parâmetros**: meta, faixa de atenção, fator de cubagem e aproveitamento do baú; "Restaurar cenário" e "Apagar tudo", ambos com confirmação.

## Indicadores e fórmula

**Ocupação efetiva média das viagens** = Σ razão ÷ Σ viagens, das cargas planejadas no filtro, em que razão = máx(peso ÷ capacidade, volume efetivo ÷ volume útil). Cargas sem volumes ou que não cabem ficam fora até serem ajustadas.

| Estado | Regra (padrão: meta 85%, faixa 10 p.p.) |
|---|---|
| OK | ocupação ≥ meta |
| Atenção | meta − faixa ≤ ocupação < meta |
| Crítico | ocupação < meta − faixa |

Contas de cada carga num veículo (medidas dos volumes em cm, do baú em m):

- **Volume geométrico** = Σ qtd × C × L × A ÷ 1.000.000 (m³). **Peso real** = Σ qtd × peso unitário.
- **Peso cubado** = volume × fator de cubagem (padrão 300 kg/m³). **Peso taxável** = máx(real, cubado), só informativo.
- **Volume útil** do baú = comprimento × largura × altura × aproveitamento (padrão 90%, perdas de arrumação).
- **Volume efetivo** = empilháveis com o volume real + não empilháveis com C × L × **altura do baú** (nada vai em cima deles, então ocupam a coluna inteira).
- **Encaixe**: cada volume precisa ter altura ≤ altura do baú e a base precisa caber no piso de frente ou girada 90°.
- **Viagens** = teto da razão (mínimo 1). **Ocupação por viagem** = razão ÷ viagens. **Limitante** = o maior entre peso e volume.
- **Custo** = viagens × custo por viagem. **Custo do espaço vazio** = custo × (1 − ocupação). **Economia possível** = custo do escolhido − custo do sugerido, quando o escolhido é mais caro.
- **Sugestão**: entre os veículos viáveis, menor custo total; empate → maior ocupação; empate → menor capacidade.
- **Situação da carga**, nesta ordem: sem volumes → não cabe (no escolhido ou em nenhum) → frete morto (abaixo de meta − faixa) → atenção (abaixo da meta) → OK.

Exemplos do cenário (aproveitamento 90%):

- **CG-DEMO-02**, limitada por peso: 10.600 kg e 8,58 m³ no Truck (12.000 kg; 9,00 × 2,45 × 2,70 m × 90% = 53,58 m³ úteis). Razão = máx(10.600 ÷ 12.000; 8,58 ÷ 53,58) = máx(0,883; 0,160) = 0,883 → **1 viagem a 88,3%**, custo R$ 1.700, espaço vazio = 1.700 × (1 − 0,883) = **R$ 198**.
- **CG-DEMO-05**, limitada por volume e com não empilháveis: 32,63 m³ geométricos, mas as 12 cabeceiras (160 × 20 × 120 cm, não empilháveis) contam com a altura de 2,60 m do Toco, e o volume efetivo vai a 38,00 m³. Razão = 38,00 ÷ 40,13 = **94,7%** em 1 viagem; o peso (1.224 kg) ocupa só 20,4%. O peso cubado (9.788 kg) passa do real, por isso o peso taxável informativo é o cubado.

No cenário inteiro: 74,8% de ocupação média em 15 viagens (crítico), R$ 5.288 pagos por espaço vazio, R$ 1.500 de economia possível na CG-DEMO-06 (Carreta baú escolhida a 41,7%, quando o sugerido sai por R$ 1.700) e uma consolidação de três cargas do mesmo dia que cairia de R$ 2.500 para R$ 1.200.

## Prints

<p align="center">
  <img src="../../assets/cubagem-carga/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/cubagem-carga/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/cubagem-carga/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/cubagem-carga/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  U["Tela (index.html)"] -->|formulários, CSV, parâmetros| S["createStore<br/>validação · gravação"]
  S --> L[("Navegador<br/>localStorage")]
  S --> R["cubagem.js<br/>cubagem · encaixe · viagens · sugestão · situação"]
  R --> P["Plano, indicador<br/>e consolidação"]
  R --> D["Detalhe: comparação de veículos<br/>e desenho do baú em SVG"]
  R --> E["Exportação CSV"]
```

Toda regra e conta fica em `cubagem.js`, um módulo de funções puras que roda no navegador (`window.CubagemCore`) e no Node. A tela só lê o resultado e desenha. Trocar o localStorage por uma API muda só o `createStore`.

## Regras que o código garante
- Código da carga obrigatório e único (sem diferenciar maiúsculas); destino e data de saída válida obrigatórios.
- Volume: descrição obrigatória; quantidade inteira maior que zero; comprimento, largura, altura e peso maiores que zero; empilhável S/N (aceita também sim/não e 1/0). Números aceitam vírgula decimal e ponto de milhar.
- Veículo: nome único; medidas, capacidade maiores que zero; custo não negativo.
- Parâmetros recusados fora dos limites: meta e faixa de 0 a 100, fator de cubagem maior que 0 e até 1.000 kg/m³, aproveitamento de 50% a 100%.
- Viagens nunca ficam abaixo de 1; razão exatamente 1,0 é 1 viagem, 1,0001 já são 2.
- Veículo que não comporta todos os volumes nunca é sugerido; se o escolhido não comporta, a carga fica "não cabe" com o volume e o motivo (altura ou piso) nomeados.
- Excluir um veículo devolve ao sugerido as cargas que o tinham escolhido.
- Importação: cria cargas novas; código que já existe é recusado e a carga existente não é alterada; carga com qualquer linha inválida fica de fora inteira; cada erro volta com o número da linha e o motivo.
- CSV exportado com BOM UTF-8, separador `;` e vírgula decimal; texto que começa com `=`, `+`, `-`, `@`, tab ou CR recebe apóstrofo na frente para não virar fórmula (números negativos continuam números).
- Todo texto digitado é escapado antes de ir para a tela.
- Sem acesso ao armazenamento do navegador, a tela continua funcionando só em memória e avisa.

## Como rodar
Baixe o repositório e abra `apps/cubagem-carga/index.html` no navegador. Não precisa instalar nada nem subir servidor. Em **Parâmetros**, "Restaurar cenário" refaz as 14 cargas fictícias com saídas a partir da data de hoje.

Testes das regras (Node 22 ou mais novo), a partir da raiz do repositório:

```bash
node --test
```

CSV de volumes (`;` ou `,`, com ou sem aspas; data em DD/MM/AAAA ou AAAA-MM-DD; linhas com o mesmo código de carga viram uma carga só):

```csv
carga;destino;data_saida;descricao;quantidade;comprimento_cm;largura_cm;altura_cm;peso_kg;empilhavel
CG-EXEMPLO-01;Cliente Exemplo A — Região Leste;28/12/2026;Caixa de utilidades 60x40x40;80;60;40;40;14,5;S
CG-EXEMPLO-01;Cliente Exemplo A — Região Leste;28/12/2026;Palete de vasos de barro;4;120;100;160;420;N
```

## Cuidados na leitura
- A divisão em viagens supõe carga divisível: a razão 1,4 vira 2 viagens de 70%, como se os volumes pudessem ser repartidos à vontade entre elas.
- Não faz arranjo 3D: o volume efetivo e o aproveitamento aproximam as perdas de arrumação, mas não garantem que os volumes se encaixem na prática. Também não calcula distribuição de peso por eixo nem amarração.
- O encaixe confere cada volume sozinho contra as medidas do baú (com giro no piso); não considera porta, rampa ou volumes deitados de lado.
- Capacidades, medidas e custos dos veículos são exemplos editáveis — referência ilustrativa, não tabela oficial nem limite legal. Confirme com a transportadora.
- O fator de 300 kg/m³ é uma convenção usual do transporte rodoviário fracionado; cada transportadora pode usar outro. Confira a tabela dela. O peso taxável aparece só como informação; o custo da tela é por viagem.
- A consolidação só olha custo e data de saída; não sabe se a rota permite as entregas na mesma viagem nem se há janela de recebimento.
- Os dados ficam só no navegador de quem abre a página.

## Stack
HTML, CSS e JavaScript sem framework · SVG próprio · localStorage · Barlow e Barlow Condensed (Google Fonts, com fonte do sistema como reserva) · testes com `node:test`

## Dados e privacidade
As 14 cargas (`CG-DEMO-01` a `CG-DEMO-14`), destinos ("Cliente Demo 01 — Região Norte" e cidades-demonstração inventadas), volumes, pesos e os 5 veículos genéricos são inventados e gerados por código, de forma determinística. Nenhum dado, marca ou regra de empresa real.

---
[← Voltar ao portfólio](../../README.md)
