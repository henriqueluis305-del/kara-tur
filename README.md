# Kara-Tur: Artes Fundamentais do Cultivo

Módulo para o **dnd5e 5.x** no **Foundry VTT v13**, com base no *Kara-Tur: Livro dos Jogadores*.

## O que vem no módulo

- **Kara-Tur: Livro dos Jogadores** (diário): o livro inteiro, com as ilustrações e um link para cada arte.
- **Kara-Tur: Artes do Cultivo** (itens): as 100 artes, organizadas por Reino e nível, já automatizadas (efeitos, custo de Ki, CD de Cultivo, curas, ataques desarmados, condições).
- **Kara-Tur: Brindes** (itens, só o Mestre vê): armas orientais, vestes, máscaras e relíquias para entregar aos discípulos.
- **Kara-Tur: Golpes e Manobras** (itens): cabeçada, chute, cotovelada, palma, mordida, estrangulamento e outros golpes do corpo, manobras (imobilizar, arremessar, truque sujo, golpe de pressão, rajada de jabs), tratamento, treinos e o item *Mirar em parte do corpo*.
- **Kara-Tur: Feridas Graves** (itens) e **Tabelas de Feridas** (13 tabelas, uma por tipo de dano).
- **Kara-Tur: Luta e Feridas** (diário): as regras de Luta Desarmada e de Feridas Graves.
- **Kara-Tur: Macros**: *Painel do Cultivo*.

## Instalação

Na tela inicial do Foundry, em **Módulos › Instalar módulo**, cole no campo **URL do manifesto**:

```
https://github.com/henriqueluis305-del/kara-tur/releases/latest/download/module.json
```

O Foundry instala o Kara-Tur e oferece instalar junto os módulos obrigatórios (libWrapper, socketlib, Midi-QOL, DAE e Times Up). As próximas versões chegam pelo botão **Atualizar**.

## Como começar

1. Ative o módulo e as dependências no mundo.
2. Na ficha do personagem, o Mestre clica em **Cultivo** (abaixo dos Pontos de Vida).
3. Escolha o nível e o atributo de Cultivo, receba os fundamentos e aprenda as eletivas.

O **Ki** fica numa barra abaixo dos PV (clique para editar) e na segunda barra do token. Ele usa o campo `resources.tertiary` do dnd5e: não use esse campo para outra coisa.

## Criar uma habilidade que gasta Ki

Qualquer item (característica, arma, técnica nova) pode gastar Ki, do mesmo jeito que as artes do módulo:

1. Abra o item e vá à aba **Atividades**. Crie uma atividade (Utilidade, Ataque, Salvaguarda, Cura...) ou abra uma existente.
2. Na aba **Consumo** da atividade, clique em **+** e preencha:
   - **Tipo:** Atributo
   - **Atributo:** `resources.tertiary.value`
   - **Quantidade:** o custo em Ki (ex.: `2`).
3. Para deixar o jogador **gastar mais Ki** para fortalecer o efeito: na mesma aba, ligue o escalonamento do consumo (o máximo pode ser `@flags.kara-tur.ki.max`) e, no alvo de Ki, escale por **quantidade** (cada degrau gasta +1 Ki). Depois, na parte de dano ou cura, ative o escalonamento **a cada degrau** com **+1 dado**. Ao usar, a janela pergunta quanto Ki extra gastar.
4. Para uma habilidade que **recupera** Ki, use uma quantidade negativa (ex.: `-2`).

Ao usar, o dnd5e desconta o Ki da barra e recusa o uso se não houver Ki suficiente. Na CD da salvaguarda, `@flags.kara-tur.cd` é a CD de Cultivo e `@flags.kara-tur.nivel` o nível de Cultivo.

## Mapa dos Meridianos

O botão de flor ao lado do Ki (ou o botão no topo do Painel) abre o **Mapa dos Meridianos**: o corpo do discípulo com as 100 artes nos canais. As pernas guardam o movimento, os braços os golpes, o peito a respiração, os flancos o corpo, o canal central o cultivo e a cabeça a mente e o espírito.

- Nó aceso: arte aprendida. Nó que pulsa: pode ser aprendida agora (clique nele e em **Aprender**). Nó apagado: pede um nível maior.
- Dois nós acesos seguidos ligam o trecho entre eles; o Reino acende os três dantians, e o Núcleo Dourado aparece no Reino III.
- Embaixo, cada jogador escolhe a **cor do Ki** e o **fluxo**: calmo, irritado, chama, raios, rio, sombrio, neutro ou luz.
- O Mapa é animado (no Irritado a rede treme; na Chama sobem labaredas). Quem preferir parado liga **Mapa dos Meridianos sem animação** em Configurações › Kara-Tur.

## Golpes e mira

- Todo ataque com arma ou desarmado pode mirar uma **parte do corpo** (cabeça −4, tronco −1, braços −3, pernas −2, mãos −5, pontos vitais −6): o campo aparece na janela do ataque.
- Com a rolagem rápida do Midi-QOL (sem janela), use antes o item **Mirar em parte do corpo**: o próximo ataque mira a parte escolhida.
- Depois do dano, um cartão no chat mostra o efeito da parte e do tipo de dano (cortes sangram e cortam tendões, perfurações cravam), com botões de salvaguarda e de aplicar. O jogador pode clicar no cartão mesmo contra criaturas do Mestre, se o Mestre estiver conectado.
- **Feridas Graves:** um crítico sofrido, o dano após um 1 natural numa salvaguarda ou a 2ª falha contra a morte geram um cartão para o Mestre, que rola 3d6 na tabela do tipo de dano e põe a ferida na ficha.
- Tudo isso se liga e desliga em **Configurações › Kara-Tur**.

## Módulos

Feito para o **Foundry v13** com o **dnd5e 5.2 a 5.3**. Os links de instalação dos outros módulos já apontam para as versões do v13 testadas com o Kara-Tur:

| Módulo | Versão |
|---|---|
| **Obrigatórios** | |
| libWrapper | 1.13.5.1 |
| socketlib | 1.1.4 |
| Midi-QOL | 13.0.64 |
| DAE | 13.0.29 |
| Times Up | 13.1.8 |
| **Recomendados** | |
| Dice So Nice | 5.3.4 |
| Token Action HUD Core / D&D 5e | 2.1.1 / 2.1.0 |
| Sequencer | 4.2.3 |
| JB2A | 0.9.2 |
| Automated Animations | 6.4.4 |
| Convenient Effects | 8.1.3 |
| Chris's Premades | 1.5.44 |
| Item Piles | 3.3.4 |

Ao atualizar módulos pelo Foundry, recuse versões que pedem o Foundry v14 (Dice So Nice 6, Token Action HUD D&D 5e 2.2, Midi-QOL e DAE 14, Chris's Premades 2, Convenient Effects 9, Automated Animations 8). Se um módulo já veio na versão do v14, desinstale-o e instale de novo colando o link da versão do v13 em **Instalar módulo › URL do manifesto** (os links estão no `module.json` do Kara-Tur, em `relationships`).

## Créditos

- Texto e ilustrações do livro: autor de *Kara-Tur*.
- Ícones das artes e de parte dos brindes: arte de Pathfinder 2e (Paizo), Loot Tavern e Magic Items, usada sem fins comerciais. Não redistribua este módulo publicamente.
