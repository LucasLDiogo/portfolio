# Gestão de Docas

`Centro de distribuição · Operação ao vivo` · **[Código da demonstração](../../apps/gestao-docas/)**

![Painel de docas com situação e tempo de cada caminhão](../../assets/gestao-docas/desktop.webp)

## Resumo
Painel que mostra, em tempo real, qual caminhão está em cada doca, em que etapa e há quanto tempo. Nasceu de um sistema que desenvolvi e que foi usado na operação de um centro de distribuição. Esta versão não tem marca, dados nem acesso da empresa.

## Problema
Sem um quadro único, a ocupação das docas fica no rádio e no papel. O atraso só aparece quando o caminhão já passou do tempo, e ninguém sabe dizer quanto durou cada etapa.

## O que faz
- Quadro por pavilhão com docas livres, ocupadas, carregadas, bloqueadas e em manutenção.
- Registro de chegada e avanço por etapa: na doca → carregando → carregado → liberado.
- Alerta de tempo por etapa: âmbar a partir de 75% do limite e vermelho ao atingir o limite.
- Bloqueio de doca com motivo e cancelamento com justificativa obrigatória.
- Histórico com filtro por data e pavilhão e exportação em CSV.
- Limites de tempo ajustáveis pela própria operação.

## Indicadores que o sistema permite medir
Tempo de espera na doca, tempo de carregamento, tempo total de permanência, ocupação por pavilhão e atendimentos fora do limite.

## Prints

<p align="center">
  <img src="../../assets/gestao-docas/desktop.webp" width="72%" alt="Desktop"/>
  <img src="../../assets/gestao-docas/mobile.webp" width="22%" alt="Celular"/>
</p>

## Vídeo — como funciona

![Navegação animada](../../assets/gestao-docas/preview.webp)

🎬 [Baixar o vídeo completo (MP4)](../../assets/gestao-docas/tour.mp4)

## Arquitetura
```mermaid
flowchart LR
  T["Tela (index.html)"] -->|interface DocaData| D["Camada de dados"]
  D --> R["Regras<br/>etapas · bloqueio · tempo limite"]
  R --> L[("Navegador<br/>localStorage")]
  R -. "em produção" .-> N[("Banco em tempo real")]
```

A tela só conversa com a interface `DocaData`. Trocar o armazenamento do navegador por um banco em tempo real não muda a tela.

## Regras que o código garante
- Uma doca não recebe dois caminhões.
- Nenhuma etapa é pulada: não dá para liberar sem carregar.
- Só doca livre pode ser bloqueada.
- O dia operacional vira às 5h, para o turno da noite não se dividir em duas datas.

## Como rodar
Baixe o repositório e abra `apps/gestao-docas/index.html` no navegador. Não precisa instalar nada. Em **Configurações**, o botão "Restaurar cenário inicial" refaz os dados de exemplo.

Testes das regras (Node 22 ou mais novo), a partir da raiz do repositório:

```bash
node --test
```

## Stack
HTML, CSS e JavaScript sem framework · GSAP · localStorage · testes com `node:test`

## Dados e privacidade
Transportadoras, placas, lojas e horários são fictícios e gerados por código.

---
[← Voltar ao portfólio](../../README.md)
