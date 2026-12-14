/**
 * Feridas Graves (regra de mesa do anexo "Feridas Graves"), para o dnd5e 5.3.x.
 *
 * Um acerto crítico sofrido, o dano depois de 1 natural numa salvaguarda ou a 2ª falha contra a morte geram um cartão
 * (só para o Mestre). O botão rola 3d6 na tabela do tipo de dano que causou a maior parte do dano (compêndio
 * kara-tur.tabelas, 13 tabelas), sorteia a parte do corpo e entrega ao personagem o item de ferida
 * (compêndio kara-tur.feridas). Variantes: toda queda a 0 PV dá ferida; cicatriz dá 1 nível de Exaustão.
 *
 * Os golpes mirados (golpes.mjs) usam `rolarFerida` e `aplicarCondicaoFerida` daqui: aplicar uma condição de ferida
 * (Concussão, Costelas partidas, Braço ferido…) é criar na ficha o item correspondente do compêndio de feridas.
 */
const ID = "kara-tur";
const PACK_FERIDAS = `${ID}.feridas`;
const PACK_TABELAS = `${ID}.tabelas`;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/* -------------------------------------------- */
/*  Configurações                               */
/* -------------------------------------------- */

/** Ajuste de mundo do módulo; padrão ligado se a chave ainda não foi registrada. */
export function regraAtiva(chave) {
  try { return !!game.settings.get(ID, chave); } catch { return true; }
}

Hooks.once("init", () => {
  CONFIG.DND5E.featureTypes.ferida = { label: "Ferida Grave", subtypes: {} };
  const regra = (chave, name, hint, padrao) => game.settings.register(ID, chave, { name, hint, scope: "world", config: true, type: Boolean, default: padrao });
  regra("feridasGraves", "Feridas Graves",
    "Um acerto crítico sofrido, o dano depois de 1 natural numa salvaguarda ou a segunda falha contra a morte geram um cartão para o Mestre, que rola a ferida na tabela do tipo de dano.", true);
  regra("feridasTodaQueda", "Ferida Grave em toda queda a 0 PV",
    "Qualquer queda a 0 Pontos de Vida também gera um cartão de ferida, além do crítico e do 1 natural na salvaguarda. Para mesas de horror.", false);
  regra("cicatrizExaustao", "Cicatriz dá Exaustão",
    "Toda ferida que deixa cicatriz dá também 1 nível de Exaustão.", false);
});

/* -------------------------------------------- */
/*  Lógica pura                                 */
/* -------------------------------------------- */

/** Os 13 tipos de dano com tabela de feridas. */
export const TIPOS_FERIDA = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison",
  "psychic", "radiant", "slashing", "thunder"];

/** Tipo de dano que causou a maior parte do dano (lista [{ type, value }]); null se nenhum tem tabela. */
export function tipoMajoritario(danos) {
  const soma = {};
  for ( const d of danos ?? [] ) {
    const t = d?.type, v = Number(d?.value) || 0;
    if ( !TIPOS_FERIDA.includes(t) || v <= 0 ) continue;
    soma[t] = (soma[t] ?? 0) + v;
  }
  const [melhor] = Object.entries(soma).sort((a, b) => b[1] - a[1]);
  return melhor ? melhor[0] : null;
}

/** Tabela de Membro Grande (d20): lado, parte e membro ("braco" | "perna"). */
export function membroDoD20(n) {
  const lado = (n <= 10 ? n : n - 10) <= 5 ? "esquerdo" : "direito";
  const i = ((n - 1) % 5);
  if ( n <= 10 ) return { membro: "braco", lado, parte: ["o braço inteiro", "o braço acima do cotovelo", "o braço abaixo do cotovelo", "a mão", "a mão"][i] };
  return { membro: "perna", lado, parte: ["a perna inteira", "a perna acima do joelho", "a perna abaixo do joelho", "o pé", "o pé"][i] };
}

/** Tabela de Apêndice Pequeno (d20): { tipo: "dedo"|"dedo-pe", lado, nome, qtd }. */
export function apendiceDoD20(n) {
  const DEDOS = ["indicador", "médio", "anelar", "mínimo"], DPE = ["dedão", "segundo dedo", "dedo do meio", "quarto dedo", "dedo mínimo"];
  if ( n <= 8 ) return { tipo: "dedo", lado: n <= 4 ? "esquerda" : "direita", nome: `o ${DEDOS[(n - 1) % 4]} da mão ${n <= 4 ? "esquerda" : "direita"}`, qtd: 1 };
  if ( n <= 18 ) {
    const lado = n <= 13 ? "esquerdo" : "direito";
    return { tipo: "dedo-pe", lado, nome: `o ${DPE[(n - 9) % 5]} do pé ${lado}`, qtd: 1 };
  }
  if ( n === 19 ) return { tipo: "dedo", lado: null, nome: "dois dedos das mãos", qtd: 2 };
  return { tipo: "dedo-pe", lado: null, nome: "dois dedos dos pés", qtd: 2 };
}

/** Tabela de Cicatriz (d100). */
const CICATRIZ = [[2, "a cabeça"], [4, "o rosto"], [5, "a testa"], [6, "a bochecha esquerda"], [7, "a bochecha direita"], [8, "o queixo"],
  [9, "o couro cabeludo, cabelo ou chifres"], [10, "o nariz"], [11, "a língua"], [12, "os lábios e a boca"], [13, "os olhos"],
  [14, "o olho esquerdo"], [15, "o olho direito"], [16, "as orelhas"], [17, "a orelha esquerda"], [18, "a orelha direita"], [20, "o pescoço"],
  [21, "a nuca"], [22, "a garganta"], [25, "o peito"], [28, "o lado esquerdo do peito"], [31, "o lado direito do peito"], [34, "o alto das costas"],
  [37, "o alto das costas, à esquerda"], [40, "o alto das costas, à direita"], [41, "a espinha"], [44, "a lombar"], [47, "a barriga"],
  [49, "o quadril esquerdo"], [51, "o quadril direito"], [54, "o braço esquerdo"], [57, "o braço esquerdo até o cotovelo"], [59, "a mão esquerda"],
  [60, "a palma esquerda"], [61, "o dorso da mão esquerda"], [62, "o polegar esquerdo"], [63, "o indicador esquerdo"], [64, "o dedo médio esquerdo"],
  [65, "o anelar esquerdo"], [66, "o mínimo esquerdo"], [69, "o braço direito"], [72, "o braço direito até o cotovelo"], [74, "a mão direita"],
  [75, "a palma direita"], [76, "o dorso da mão direita"], [77, "o polegar direito"], [78, "o indicador direito"], [79, "o dedo médio direito"],
  [80, "o anelar direito"], [81, "o mínimo direito"], [84, "a perna esquerda"], [87, "a perna esquerda até o joelho"], [89, "o pé esquerdo"],
  [90, "os dedos do pé esquerdo"], [93, "a perna direita"], [96, "a perna direita até o joelho"], [98, "o pé direito"], [99, "os dedos do pé direito"],
  [100, "um lugar à escolha do jogador"]];
export const cicatrizDoD100 = n => (CICATRIZ.find(([max]) => n <= max) ?? CICATRIZ.at(-1))[1];

/**
 * Condições de parte do corpo depois de perder (ou inutilizar) partes. `conta` = { dedos: { esquerda, direita }, dedosPe, olhos, ouvidos }.
 * Devolve os ids que devem estar ligados por causa de dedos, olhos e ouvidos.
 */
export function condicoesDeContagem(conta) {
  const ids = new Set();
  for ( const lado of ["esquerda", "direita"] ) {
    const n = conta.dedos?.[lado] ?? 0;
    if ( n >= 4 ) ids.add("braco-perdido"); else if ( n === 3 ) ids.add("sem-tres-dedos"); else if ( n === 2 ) ids.add("sem-dois-dedos");
  }
  const pe = conta.dedosPe ?? 0;
  if ( pe >= 9 ) ids.add("sem-nove-dedos-pe"); else if ( pe >= 5 ) ids.add("sem-cinco-dedos-pe");
  if ( (conta.olhos ?? 0) >= 2 ) ids.add("sem-visao"); else if ( conta.olhos === 1 ) ids.add("sem-um-olho");
  if ( (conta.ouvidos ?? 0) >= 2 ) ids.add("sem-audicao"); else if ( conta.ouvidos === 1 ) ids.add("sem-um-ouvido");
  return [...ids];
}

/** Índice da faixa de `escala` ([["1-10","1d2"], …, ["41+","1d10"]]) em que cai o dano; -1 sem escala. Dano 0 = 1ª faixa. */
export function faixaDoDano(escala, dano) {
  if ( !Array.isArray(escala) || !escala.length ) return -1;
  const n = Math.max(1, Number(dano) || 0);
  const i = escala.findIndex(([faixa]) => {
    const [a, b] = String(faixa).replace(/^>/, "").replace("+", "-").split("-").map(x => x === "" ? Infinity : Number(x));
    if ( String(faixa).startsWith(">") ) return n > a;
    return n >= a && n <= (Number.isFinite(b) ? b : Infinity);
  });
  return i >= 0 ? i : escala.length - 1;
}

/** Condições que se substituem: a de cima tira a de baixo do mesmo grupo. */
const GRUPOS = [["sem-dois-dedos", "sem-tres-dedos"], ["sem-cinco-dedos-pe", "sem-nove-dedos-pe"], ["sem-um-olho", "sem-visao"], ["sem-um-ouvido", "sem-audicao"]];

/* -------------------------------------------- */
/*  Unidades                                    */
/* -------------------------------------------- */

/** Valores de deslocamento e de sentido dos itens estão em pés; num ator em metros eles valem 0,3 por pé (10 ft = 3 m). */
function converterUnidades(data, actor) {
  const metrico = actor?.system?.attributes?.movement?.units === "m";
  if ( !metrico ) return data;
  for ( const e of data.effects ?? [] ) for ( const c of e.changes ?? [] ) {
    if ( !/^system\.attributes\.(movement\.(walk|fly|swim|climb|burrow)|senses\.ranges\.[a-z]+)$/.test(c.key) ) continue;
    const v = Number(c.value);
    // Só soma e substituição vêm em pés; multiplicar não muda de unidade.
    if ( !Number.isFinite(v) || ![2, 4, 3, 5].includes(Number(c.mode)) ) continue;
    c.value = String(Math.round(v * 0.3 * 2) / 2);
  }
  return data;
}

/* -------------------------------------------- */
/*  Compêndios                                  */
/* -------------------------------------------- */

/** Item de ferida de uma condição ("concussao") no compêndio de feridas. */
async function itemDaCondicao(id) {
  const pack = game.packs.get(PACK_FERIDAS);
  if ( !pack ) return null;
  const idx = await pack.getIndex({ fields: [`flags.${ID}.condicao`] });
  const e = idx.find(x => x.flags?.[ID]?.condicao === id);
  return e ? pack.getDocument(e._id) : null;
}

/** Cria na ficha o item da condição de ferida (Concussão, Braço ferido, Sem visão…). Sem o item no compêndio, cria um efeito simples. */
export async function aplicarCondicaoFerida(actor, id, nome, origem = null) {
  if ( !actor ) return null;
  const ja = actor.items.find(i => i.getFlag(ID, "condicao") === id);
  if ( ja ) return ja;
  const grupo = GRUPOS.find(g => g.includes(id));
  if ( grupo ) {
    const menores = actor.items.filter(i => grupo.indexOf(i.getFlag(ID, "condicao")) >= 0 && grupo.indexOf(i.getFlag(ID, "condicao")) < grupo.indexOf(id));
    if ( menores.length ) await actor.deleteEmbeddedDocuments("Item", menores.map(i => i.id));
  }
  const doc = await itemDaCondicao(id);
  if ( !doc ) {
    const [ef] = await actor.createEmbeddedDocuments("ActiveEffect", [{ name: nome ?? id, img: "icons/skills/wounds/injury-pain-body-orange.webp",
      statuses: CONFIG.statusEffects.some(s => s.id === id) ? [id] : [], origin: origem, flags: { [ID]: { ferida: id } } }]);
    return ef;
  }
  const data = converterUnidades(doc.toObject(), actor);
  delete data._id;
  const [item] = await actor.createEmbeddedDocuments("Item", [data]);
  return item;
}

/** Tabela de feridas do tipo de dano (compêndio de tabelas ou do mundo). */
async function tabelaDoTipo(tipo) {
  const pack = game.packs.get(PACK_TABELAS);
  if ( pack ) {
    const idx = await pack.getIndex({ fields: [`flags.${ID}.tipoDano`] });
    const e = idx.find(x => x.flags?.[ID]?.tipoDano === tipo);
    if ( e ) return pack.getDocument(e._id);
  }
  return game.tables.find(t => t.getFlag(ID, "tipoDano") === tipo) ?? null;
}

/** Entradas do compêndio de feridas de um tipo de dano (reserva quando a tabela não existe). */
async function feridasDoTipo(tipo) {
  const pack = game.packs.get(PACK_FERIDAS);
  if ( !pack ) return [];
  const idx = await pack.getIndex({ fields: [`flags.${ID}.ferida`] });
  return idx.filter(e => e.flags?.[ID]?.ferida?.dano === tipo).map(e => ({ uuid: e.uuid, resultado: [].concat(e.flags[ID].ferida.resultado ?? []).map(Number) }));
}

const DANO_PT = { acid: "Ácido", bludgeoning: "Concussão", cold: "Frio", fire: "Fogo", force: "Força", lightning: "Elétrico", necrotic: "Necrótico",
  piercing: "Perfurante", poison: "Veneno", psychic: "Psíquico", radiant: "Radiante", slashing: "Cortante", thunder: "Trovejante" };
const rotuloDano = t => DANO_PT[t] ?? CONFIG.DND5E.damageTypes?.[t]?.label ?? t;

/** Rola 3d6 na tabela do tipo e devolve { roll, uuid } da ferida sorteada. */
async function sortearFerida(tipo) {
  const tabela = await tabelaDoTipo(tipo);
  if ( tabela ) {
    for ( let i = 0; i < 20; i++ ) {
      const { roll, results } = await tabela.roll();
      const uuid = results?.[0]?.documentUuid;
      if ( uuid ) return { roll, uuid };
    }
    throw new Error("a tabela não deu nenhuma ferida");
  }
  const lista = await feridasDoTipo(tipo);
  if ( !lista.length ) throw new Error(`o compêndio de Feridas não tem a tabela de ${rotuloDano(tipo)}`);
  for ( let i = 0; i < 20; i++ ) {
    const roll = await new Roll("3d6").evaluate();
    const e = lista.find(x => x.resultado.includes(roll.total));
    if ( e ) return { roll, uuid: e.uuid };
  }
  throw new Error("nenhuma ferida encontrada na tabela");
}

/**
 * Sorteia e aplica uma Ferida Grave: rola 3d6 na tabela do tipo de dano, sorteia a parte do corpo e cria o item de ferida
 * (mais as condições de parte do corpo). `dano` escolhe a faixa das feridas que escalam pelo dano.
 */
export async function rolarFerida(actor, tipo, dano = 0) {
  if ( !TIPOS_FERIDA.includes(tipo) ) throw new Error("escolha o tipo de dano");
  const { roll, uuid } = await sortearFerida(tipo);
  const doc = await fromUuid(uuid);
  if ( !doc ) throw new Error("a ferida sorteada não está no compêndio");
  const f = doc.getFlag(ID, "ferida") ?? {};
  const data = doc.toObject();
  const { local, condicoes, conta } = await sortearLocal(actor, f);
  if ( local ) data.name = `${data.name} (${local})`;
  foundry.utils.setProperty(data, `flags.${ID}.ferida`, { ...f, tipo, resultado: roll.total, dano, local });
  if ( conta ) foundry.utils.setProperty(data, `flags.${ID}.ferida.conta`, conta);
  // Ferida que escala pelo dano: só o efeito da faixa fica ligado (os das outras faixas vêm desligados).
  const iFaixa = faixaDoDano(f.escala, dano);
  const opcoes = data.flags?.[ID]?.opcoes ?? [];
  if ( iFaixa >= 0 && opcoes[iFaixa] ) {
    foundry.utils.setProperty(data, `flags.${ID}.opcao`, opcoes[iFaixa].nome);
    for ( const e of data.effects ?? [] ) if ( e.flags?.[ID]?.opcao === opcoes[iFaixa].nome ) e.disabled = false;
  }
  converterUnidades(data, actor);
  delete data._id;
  const [item] = await actor.createEmbeddedDocuments("Item", [data]);
  for ( const id of condicoes ) await aplicarCondicaoFerida(actor, id, id);
  let extra = "";
  if ( /^cicatriz/.test(f.anatomia ?? "") && regraAtiva("cicatrizExaustao") ) {
    const ex = Math.min(6, (Number(actor.system.attributes?.exhaustion) || 0) + 1);
    await actor.update({ "system.attributes.exhaustion": ex });
    extra += ` A cicatriz pesa: Exaustão ${ex}.`;
  }
  if ( iFaixa >= 0 ) extra += ` Pelo dano (${dano}): ${esc(f.escala[iFaixa][1])}.`;
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `Ferida Grave (${esc(rotuloDano(tipo))}, 3d6 = ${roll.total}): <strong>${esc(item.name)}</strong>.${extra}` });
  return item;
}

const pernaPerdida = () => "perna-perdida";

/** Parte do corpo atingida e condições que ela liga. Conta dedos, olhos e ouvidos já perdidos no ator. */
async function sortearLocal(actor, f) {
  const an = f.anatomia, perde = f.estado === "ausente" || f.estado === "nao-funcional";
  const d = async formula => (await new Roll(formula).evaluate()).total;
  const lado = async (a, b) => (await d("1d2")) === 1 ? a : b;
  const conta = foundry.utils.deepClone(actor.getFlag(ID, "contaFeridas") ?? { dedos: { esquerda: 0, direita: 0 }, dedosPe: 0, olhos: 0, ouvidos: 0 });
  let local = null, condicoes = [], mudouConta = false;
  if ( an === "membro" ) {
    const m = membroDoD20(await d("1d20"));
    local = `${m.parte} ${m.lado}`.replace(/^(o|a) /, "");
    if ( perde ) condicoes.push(m.membro === "braco" ? "braco-perdido" : pernaPerdida());
  } else if ( an === "apendice" || an === "apendice2" ) {
    const partes = [];
    for ( let i = 0; i < (an === "apendice2" ? 2 : 1); i++ ) {
      const a = apendiceDoD20(await d("1d20"));
      partes.push(a.nome.replace(/^(o|a) /, ""));
      if ( !perde ) continue;
      mudouConta = true;
      if ( a.tipo === "dedo-pe" ) conta.dedosPe += a.qtd;
      else if ( a.lado ) conta.dedos[a.lado] += a.qtd;
      else { const l = await lado("esquerda", "direita"); conta.dedos[l] += a.qtd; }
    }
    local = partes.join(" e ");
  } else if ( an === "cicatriz" || an === "cicatriz2" ) {
    const locs = [cicatrizDoD100(await d("1d100"))];
    if ( an === "cicatriz2" ) locs.push(cicatrizDoD100(await d("1d100")));
    local = locs.join(" e ");
  } else if ( an === "olho" || an === "ouvido" || an === "braco" || an === "perna" ) {
    const nomes = { olho: ["olho esquerdo", "olho direito"], ouvido: ["ouvido esquerdo", "ouvido direito"],
      braco: ["braço esquerdo", "braço direito"], perna: ["perna esquerda", "perna direita"] }[an];
    local = await lado(...nomes);
    if ( perde && an === "olho" ) { conta.olhos += 1; mudouConta = true; }
    if ( perde && an === "ouvido" ) { conta.ouvidos += 1; mudouConta = true; }
    if ( perde && an === "braco" ) condicoes.push("braco-perdido");
    if ( perde && an === "perna" ) condicoes.push(pernaPerdida());
  } else if ( an === "olhos" || an === "ouvidos" ) {
    local = an === "olhos" ? "os dois olhos" : "os dois ouvidos";
    if ( perde ) { conta[an] = 2; mudouConta = true; }
  }
  if ( mudouConta ) {
    await actor.setFlag(ID, "contaFeridas", conta);
    condicoes.push(...condicoesDeContagem(conta));
  }
  return { local, condicoes: [...new Set(condicoes)], conta: mudouConta ? conta : null };
}

/* -------------------------------------------- */
/*  Gatilhos: crítico, 1 natural, morte, queda  */
/* -------------------------------------------- */

const destinatarios = () => game.users.filter(u => u.isGM).map(u => u.id);
const comPV = actor => ["character", "npc"].includes(actor?.type) && actor.system?.attributes?.hp;
/** Feridas Graves valem para personagens; criaturas só com flags[ID].feridasGraves. */
const usaFeridas = actor => actor?.type === "character" || (actor?.type === "npc" && !!actor.getFlag?.(ID, "feridasGraves"));

export function cartaoFerida(actor, motivo, tipo, dano) {
  const opcoes = TIPOS_FERIDA.map(t => ({ t, r: rotuloDano(t) })).sort((a, b) => a.r.localeCompare(b.r, "pt-BR"))
    .map(({ t, r }) => `<option value="${t}"${t === tipo ? " selected" : ""}>${esc(r)}</option>`).join("");
  const corpo = `<p><strong>${esc(actor.name)}</strong> ${motivo}</p>`
    + `<p>Tabela de feridas: <select class="kt-ferida-tipo">${opcoes}</select></p>`
    + (tipo ? "" : `<p><em>O dano não indicou o tipo: escolha o tipo que causou a maior parte.</em></p>`);
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), whisper: destinatarios(),
    content: `<div class="kt-ferida-cartao"><h4>Ferida Grave</h4>${corpo}`
      + `<button type="button" class="kt-ferida-botao" data-kt-ferida="rolar" data-actor="${esc(actor.uuid)}" data-dano="${Number(dano) || 0}">`
      + `<i class="fas fa-dice"></i> Rolar 3d6 na tabela de feridas</button></div>`,
    flags: { [ID]: { feridaCartao: { actor: actor.uuid } } } });
}

function registrarQuedas() {
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    try {
      if ( !comPV(actor) ) return;
      const hp = actor.system.attributes.hp;
      options.ktFerida = { hp: Number(hp.value) || 0, temp: Number(hp.temp) || 0, falhas: Number(actor.system.attributes.death?.failure) || 0 };
    } catch(e) { console.warn(`${ID} | feridas (preUpdateActor)`, e); }
  });

  // Tipos de dano antes de resistências (escolhe a tabela pelo tipo que causou mais dano).
  Hooks.on("dnd5e.calculateDamage", (actor, damages) => {
    try { actor._ktTipos = { tipo: tipoMajoritario(damages), t: Date.now() }; } catch(e) { console.warn(`${ID} | feridas (dano)`, e); }
  });

  // Crítico: a mensagem de dano que originou a aplicação (botões do cartão ou menu de contexto).
  Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    try {
      const msg = options?.originatingMessage ?? options?.origin;
      const rolls = msg?.rolls ?? [];
      const critico = rolls.length ? rolls.some(r => r.isCritical || r.options?.isCritical) : null;
      let tipo = (actor._ktTipos && Date.now() - actor._ktTipos.t < 3000) ? actor._ktTipos.tipo : null;
      if ( !tipo && rolls.length ) tipo = tipoMajoritario(rolls.map(r => ({ type: r.options?.type, value: r.total })));
      actor._ktDano = { critico, tipo, total: Number(amount) || 0, t: Date.now() };
    } catch(e) { console.warn(`${ID} | feridas (preApplyDamage)`, e); }
  });

  Hooks.on("updateActor", (actor, changes, options, userId) => {
    if ( userId !== game.user.id || !options.ktFerida ) return;
    const antes = options.ktFerida;
    const hp = actor.system.attributes?.hp;
    if ( !hp ) return;
    const agora = Number(hp.value) || 0;
    const sofreuDano = (agora < antes.hp) || ((Number(hp.temp) || 0) < antes.temp);
    try {
      if ( !regraAtiva("feridasGraves") || !usaFeridas(actor) ) return;
      const info = (actor._ktDano && (Date.now() - actor._ktDano.t < 3000)) ? actor._ktDano : null;
      const salvaUm = (Date.now() - (Number(actor.getFlag(ID, "salvaUm")) || 0)) < 60000;
      let motivo = null;
      if ( sofreuDano && info?.critico === true ) motivo = "sofreu um acerto crítico.";
      else if ( sofreuDano && salvaUm ) motivo = "sofreu dano depois de tirar 1 natural na salvaguarda.";
      else if ( antes.hp > 0 && agora <= 0 && regraAtiva("feridasTodaQueda") ) motivo = "caiu a 0 PV (toda queda).";
      if ( motivo ) {
        if ( salvaUm ) actor.unsetFlag(ID, "salvaUm");
        cartaoFerida(actor, motivo, info?.tipo ?? null, info?.total ?? Math.max(0, antes.hp - agora));
      }
      delete actor._ktDano;
      const falhas = Number(actor.system.attributes.death?.failure) || 0;
      if ( antes.falhas < 2 && falhas >= 2 && falhas < 3 ) cartaoFerida(actor, "chegou a duas falhas contra a morte.", null, 0);
    } catch(e) { console.warn(`${ID} | feridas (updateActor)`, e); }
  });

  // 1 natural numa salvaguarda: se o dano vier logo em seguida, ele dá Ferida.
  Hooks.on("dnd5e.rollSavingThrow", (rolls, data) => {
    try {
      const actor = data?.subject;
      const d20 = rolls?.[0]?.d20 ?? rolls?.[0]?.dice?.[0];
      if ( actor?.isOwner && d20?.total === 1 && regraAtiva("feridasGraves") && usaFeridas(actor) ) actor.setFlag(ID, "salvaUm", Date.now());
    } catch(e) { console.warn(`${ID} | feridas (salvaguarda)`, e); }
  });
}

/* -------------------------------------------- */
/*  Botão do cartão                             */
/* -------------------------------------------- */

function registrarBotoes() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const el = html instanceof HTMLElement ? html : html?.[0];
    el?.querySelectorAll("[data-kt-ferida]").forEach(btn => {
      if ( message.getFlag?.(ID, "feridaUsada") ) { btn.disabled = true; return; }
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        if ( !game.user.isGM ) return ui.notifications.warn("Só o Mestre rola a Ferida Grave.");
        btn.disabled = true;
        try {
          const actor = await fromUuid(btn.dataset.actor);
          if ( !actor ) throw new Error("personagem não encontrado");
          await rolarFerida(actor, el.querySelector(".kt-ferida-tipo")?.value, Number(btn.dataset.dano) || 0);
          if ( message.isOwner ) await message.setFlag(ID, "feridaUsada", true);
        } catch(e) {
          btn.disabled = false;
          console.warn(`${ID} | botão de ferida`, e);
          ui.notifications.error(`Não deu para aplicar a ferida: ${e.message}`);
        }
      });
    });
  });
}

registrarQuedas();
registrarBotoes();

Hooks.once("ready", () => {
  const modulo = game.modules.get(ID);
  modulo.api ??= {};
  modulo.api.feridas = { rolarFerida, aplicarCondicaoFerida, cartaoFerida, tipoMajoritario, faixaDoDano, condicoesDeContagem, TIPOS_FERIDA };
});
