/**
 * Golpes do corpo e mira por parte do corpo (anexo "Luta Desarmada"), para o dnd5e 5.3.x com o midi-qol.
 *
 * 1. Diálogo de todo ataque com arma ou desarmado (corpo a corpo, à distância, arremesso, arma de fogo; magia não):
 *    seletor "Parte do corpo" (Cabeça −4, Tronco −1, Braços −3, Pernas −2, Mãos −5, Pontos vitais −6). A penalidade
 *    entra na rolagem. A CD dos efeitos usa o atributo do ataque (FOR no soco, DES no arco).
 *    Sem diálogo (rolagem rápida do midi-qol), a parte vem do efeito "Mirando: X", posto pelo item "Mirar em parte do corpo"
 *    (uma atividade por parte); o efeito vale para o próximo ataque e se desfaz depois dele.
 * 2. O ataque guarda a parte, o crítico e os alvos (por atividade, 5 min). O dano de Pontos vitais ganha 2 dados do golpe.
 * 3. Depois do dano, um cartão com o efeito da parte, do tipo de dano e do golpe (recuo, chute que derruba, palma que
 *    empurra, cabeçada que machuca quem dá, mordida que infecciona), com botões de salvaguarda e de aplicar.
 *    Os botões valem para o dono do alvo, o dono de quem golpeou e o Mestre; quando quem clica não é dono do alvo,
 *    o Mestre conectado executa a ação (socketlib).
 * 4. Golpes como itens: `system.identifier` = `golpe-<tipo>`; o Ataque Desarmado comum conta como `soco`.
 *    Se o Ataque Desarmado comum do ator tiver dado maior (Artes Marciais do Monge, luvas), o golpe usa esse dado.
 * 5. Clinch: golpe desarmado contra quem você agarra (ou quem te agarra), adjacente, tem Vantagem; o chute agarrado tem Desvantagem.
 * Chaves de efeito do módulo (flags.kara-tur.*): mira.<parte> / mira.todas (reduz a penalidade), recuoBonus, recuoReducao,
 * caContraDistancia, caContraDesarmado (+N de CA só contra esse ataque), ataqueDesarmado, danoDesarmado (bônus nos ataques desarmados),
 * dadoDesarmado ("1d6", override). Na peça: flags.kara-tur.desvantagem (o ataque sai com Desvantagem).
 * Os efeitos curtos ("até o fim do seu próximo turno") somem sozinhos no fim desse turno (flags.kara-tur.golpeExpira).
 */
import { rolarFerida, aplicarCondicaoFerida } from "./feridas.mjs";

const ID = "kara-tur";
export const PARTES = {
  cabeca: { nome: "Cabeça", pen: 4 },
  tronco: { nome: "Tronco", pen: 1 },
  bracos: { nome: "Braços", pen: 3 },
  pernas: { nome: "Pernas", pen: 2 },
  maos: { nome: "Mãos", pen: 5 },
  vitais: { nome: "Pontos vitais", pen: 6 }
};
const CAMPO = "ktParte";
const COM_RECUO = new Set(["soco", "chute", "palma", "martelo"]);
const MEMORIA_MS = 5 * 60 * 1000;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/* -------------------------------------------- */
/*  Configurações                               */
/* -------------------------------------------- */

/** Ajuste de mundo do módulo; padrão ligado se a chave ainda não foi registrada. */
export function regraAtiva(chave) {
  try { return !!game.settings.get(ID, chave); } catch { return true; }
}

Hooks.once("init", () => {
  const regra = (chave, name, hint) => game.settings.register(ID, chave, { name, hint, scope: "world", config: true, type: Boolean, default: true });
  regra("miraPartes", "Mirar em partes do corpo",
    "Em todo ataque com arma ou desarmado (corpo a corpo, à distância, arremesso ou arma de fogo) aparece o campo Parte do corpo: cabeça, tronco, braços, pernas, mãos ou pontos vitais, com penalidade no ataque e efeito próprio depois do dano.");
  regra("clinch", "Luta agarrada (clinch)",
    "Golpe desarmado contra a criatura que você agarra ou que te agarra tem Vantagem; o chute, agarrado, tem Desvantagem.");
  regra("recuo", "Recuo dos golpes",
    "Soco, chute, palma e martelo de punho empurram o alvo 1 ft a cada 5 de dano acima da CON dele (máximo 10 ft).");
  regra("criticoMiradoFerida", "Críticos mirados dão Feridas Graves",
    "Um crítico mirado deixa Concussão, Costelas partidas, Braço ferido, Perna ferida ou Hemorragia interna, e o crítico cortante ou perfurante rola na tabela de Feridas do tipo. Desligada, o cartão não oferece essas feridas.");
});

/* -------------------------------------------- */
/*  Identificação                               */
/* -------------------------------------------- */

/** Tipo de golpe do item ("chute"), ou "soco" para o Ataque Desarmado comum; null se não for golpe. */
const APELIDO = { "martelo-de-punho": "martelo" };
export function golpeDe(item) {
  const id = String(item?.system?.identifier ?? "");
  if ( id.startsWith("golpe-") ) return APELIDO[id.slice(6)] ?? id.slice(6);
  if ( id === "unarmed-strike" ) return "soco";
  return null;
}

function desarmado(activity) {
  const item = activity?.item;
  if ( !item ) return false;
  if ( golpeDe(item) ) return true;
  const cls = activity.attack?.type?.classification;
  return cls === "unarmed" || (item.type === "weapon" && item.system.type?.value === "natural" && /desarmad|unarmed/i.test(item.name));
}

function corpoACorpo(activity, config = {}) {
  const modo = String(config.options?.attackMode ?? config.attackMode ?? "");
  return activity?.attack?.type?.value !== "ranged" && !modo.startsWith("thrown") && modo !== "ranged";
}

/** O ataque desta atividade pode mirar uma parte do corpo? Todo ataque com arma ou desarmado; magia não. */
export function podeMirar(activity) {
  if ( !activity?.attack || !regraAtiva("miraPartes") ) return false;
  if ( activity.attack.type?.classification === "spell" || activity.item?.type === "spell" ) return false;
  return true;
}

/** Modificador do atributo do ataque (FOR no soco, DES no arco ou na pistola); FOR se não houver. */
function modDoAtaque(activity, actor) {
  let ab = "";
  try { ab = activity?.ability ?? ""; } catch { ab = ""; }
  const m = actor?.system?.abilities?.[ab]?.mod ?? actor?.system?.abilities?.str?.mod;
  return Number(m) || 0;
}

const ehAtaque = process => (process?.hookNames ?? []).includes("attack");
const ehDano = process => (process?.hookNames ?? []).includes("damage");

/* -------------------------------------------- */
/*  Unidades                                    */
/* -------------------------------------------- */

const metrico = () => { try { return !!game.settings.get("dnd5e", "metricLengthUnits"); } catch { return false; } };
const fmtM = ft => `${String(Math.round(ft * 0.3 * 10) / 10).replace(".", ",")} m`;
/** Distância escrita no cartão: pés, ou metros quando o mundo usa o sistema métrico. */
const dist = ft => metrico() ? `${ft} ft (${fmtM(ft)})` : `${ft} ft`;

/** Mudança de deslocamento em pés convertida para os metros do ator (10 ft = 3 m). */
function ajustarMudanca(c, alvo) {
  if ( alvo?.system?.attributes?.movement?.units !== "m" ) return c;
  if ( !/^system\.attributes\.movement\.(walk|fly|swim|climb|burrow)$/.test(c.key) || Number(c.mode) !== 2 ) return c;
  return { ...c, value: String(Math.round(Number(c.value) * 0.3 * 2) / 2) };
}

/* -------------------------------------------- */
/*  Mira por efeito (rolagem rápida)            */
/* -------------------------------------------- */

/** Parte que o efeito "Mirando: X" do ator manda mirar, ou null. */
export function mirandoDoAtor(actor) {
  const e = actor?.effects?.find(x => !x.disabled && x.flags?.[ID]?.mirando);
  const p = e?.flags?.[ID]?.mirando;
  return PARTES[p] ? p : null;
}

/** Põe (ou tira, com parte vazia) o efeito "Mirando: X" no ator. Chamadas seguidas no mesmo ator entram em fila (sem efeito duplicado). */
const filaMira = new Map();
export function definirMira(actor, parte) {
  const antes = filaMira.get(actor.uuid) ?? Promise.resolve();
  const agora = antes.catch(() => null).then(() => trocarMira(actor, parte));
  filaMira.set(actor.uuid, agora);
  return agora;
}

async function trocarMira(actor, parte) {
  const antigos = actor.effects.filter(e => e.flags?.[ID]?.mirando).map(e => e.id);
  if ( antigos.length ) await actor.deleteEmbeddedDocuments("ActiveEffect", antigos);
  if ( !PARTES[parte] ) return null;
  const [ef] = await actor.createEmbeddedDocuments("ActiveEffect", [{ name: `Mirando: ${PARTES[parte].nome}`,
    img: "icons/skills/targeting/crosshair-pointed-orange.webp", duration: { seconds: 600, rounds: 100 },
    description: `<p>O próximo ataque mira em ${PARTES[parte].nome.toLowerCase()} (−${PARTES[parte].pen}).</p>`,
    flags: { [ID]: { mirando: parte } } }]);
  return ef;
}

/* -------------------------------------------- */
/*  Memória do último ataque                    */
/* -------------------------------------------- */

const memoria = new Map();
const chaveMem = activity => activity?.uuid ?? "";
function lembrar(activity) {
  const m = memoria.get(chaveMem(activity));
  if ( !m || Date.now() - m.t > MEMORIA_MS ) return null;
  return m;
}

const mira = (actor, parte) => {
  const f = actor?.flags?.[ID]?.mira ?? {};
  return (Number(f[parte]) || 0) + (Number(f.todas) || 0);
};

/* -------------------------------------------- */
/*  Dado do golpe                               */
/* -------------------------------------------- */

export const mediaDado = d => {
  const m = String(d).match(/^(\d*)d(\d+)$/);
  return m ? (Number(m[1] || 1)) * (Number(m[2]) + 1) / 2 : 0;
};

/** Escalas de dado marcial que valem para os golpes (o dado de Artes Marciais do Monge). */
const ESCALAS_MARCIAIS = /^(die|martial-arts|artes-marciais)$/;

/** Maior dado marcial do ator ("1d8"): escala do Monge, dano do Ataque Desarmado comum e flags.kara-tur.dadoDesarmado. */
export function dadoMarcial(actor) {
  const cands = [];
  try {
    const scale = actor?.getRollData?.()?.scale ?? {};
    for ( const vals of Object.values(scale) ) {
      for ( const [k, v] of Object.entries(vals ?? {}) ) if ( ESCALAS_MARCIAIS.test(k) && v?.faces ) cands.push(`${v.number || 1}d${v.faces}`);
    }
    const base = actor?.items?.find(i => i.system?.identifier === "unarmed-strike");
    if ( base ) {
      const dados = base.getRollData();
      const forms = [];
      const b = base.system.damage?.base;
      if ( b?.denomination ) forms.push(`${b.number || 1}d${b.denomination}`);
      if ( b?.custom?.enabled && b.custom.formula ) forms.push(b.custom.formula);
      for ( const act of base.system.activities ?? [] ) for ( const p of act.damage?.parts ?? [] ) {
        if ( p.denomination ) forms.push(`${p.number || 1}d${p.denomination}`);
        if ( p.custom?.enabled && p.custom.formula ) forms.push(p.custom.formula);
      }
      for ( const f of forms ) {
        const txt = Roll.replaceFormulaData(String(f), dados, { missing: "0" });
        for ( const m of txt.matchAll(/(\d*)d(\d+)/g) ) cands.push(`${m[1] || 1}d${m[2]}`);
      }
    }
    const fixo = actor?.flags?.[ID]?.dadoDesarmado;
    if ( fixo ) cands.push(String(fixo).startsWith("d") ? `1${fixo}` : String(fixo));
  } catch(e) { console.warn(`${ID} | dado marcial`, e); }
  return cands.sort((a, b) => mediaDado(b) - mediaDado(a))[0] ?? null;
}

/** Tipo de dano principal da atividade (antes de rolar). */
function tipoDaAtividade(act) {
  return act?.damage?.parts?.[0]?.types?.first?.() ?? [...(act?.damage?.parts?.[0]?.types ?? [])][0]
    ?? [...(act?.item?.system?.damage?.base?.types ?? [])][0] ?? null;
}

/** Faces do dado principal da rolagem de dano (1ª parte). */
function facesDaRolagem(config) {
  const m = String(config.parts?.[0] ?? "").match(/d(\d+)/);
  return m ? Number(m[1]) : 0;
}

/* -------------------------------------------- */
/*  Efeitos curtos que expiram no fim de um turno */
/* -------------------------------------------- */

/** Quando expira "até o fim do próximo turno de <ator>": { combatente, rodada }. Fora de combate, null. */
function fimDoProximoTurno(actor) {
  const c = game.combat;
  if ( !c?.started ) return null;
  const cb = c.combatants.find(x => x.actor === actor);
  if ( !cb ) return null;
  const idx = c.turns.findIndex(t => t.id === cb.id);
  // Se é o turno dele agora, ou ele já agiu nesta rodada, o "próximo turno" é o da rodada seguinte.
  const rodada = idx > c.turn ? c.round : c.round + 1;
  return { combatente: cb.id, rodada };
}

async function efeitoCurto(alvo, { nome, img, statuses = [], changes = [], ate = null, origem }) {
  const fim = ate ? fimDoProximoTurno(ate) : null;
  const data = {
    name: nome, img: img ?? "icons/skills/wounds/injury-pain-body-orange.webp", statuses,
    changes: changes.map(c => ajustarMudanca(c, alvo)),
    origin: origem, duration: fim ? { rounds: 1, startRound: game.combat?.round, startTurn: game.combat?.turn, combat: game.combat?.id } : {},
    flags: { [ID]: { golpeExpira: fim } }
  };
  return alvo.createEmbeddedDocuments("ActiveEffect", [data]);
}

function limparExpirados(combat) {
  if ( !game.user.isGM ) return;
  const prev = combat.previous;
  if ( !prev?.combatantId ) return;
  for ( const cb of combat.combatants ) {
    const actor = cb.actor;
    if ( !actor ) continue;
    const ids = actor.effects.filter(e => {
      const x = e.flags?.[ID]?.golpeExpira;
      return x && x.combatente === prev.combatantId && Number(prev.round) >= Number(x.rodada);
    }).map(e => e.id);
    if ( ids.length ) actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
}

/** Sangramento (corte na mira): no início do turno de quem sangra, o Mestre rola e aplica o dano cortante. */
async function sangrar(combat) {
  if ( !game.user.isGM ) return;
  const actor = combat.combatant?.actor;
  if ( !actor ) return;
  for ( const ef of actor.effects.filter(e => e.flags?.[ID]?.sangramento) ) {
    const roll = await new Roll(String(ef.flags[ID].sangramento)).evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${actor.name} sangra (dano cortante)` });
    await actor.applyDamage([{ value: roll.total, type: "slashing" }]);
  }
}

/* -------------------------------------------- */
/*  Consequências (texto e ações dos botões)    */
/* -------------------------------------------- */

/** CD dos efeitos: 8 + proficiência + o modificador do atributo usado no ataque. */
const cdDe = (actor, activity) => 8 + (Number(actor.system.attributes?.prof) || 0) + modDoAtaque(activity, actor);

const DESV_ATAQUE = { key: "flags.midi-qol.disadvantage.attack.all", mode: 0, value: "1" };

/**
 * Lista de linhas do cartão para um alvo: { texto, acao?, dados? }.
 * acao: "tr" (salvaguarda; dados.ability, dados.falha = lista de consequências), "aplicar" (sem salvaguarda),
 * "recuo" (dados.ft), "dano-proprio" (dados.formula), "infeccao", "ferida" (dados.tipo = tipo de dano da tabela).
 */
export function consequencias({ parte, golpe, total, critico, maximo, atacante, alvo, activity, tipo = null }) {
  const cd = cdDe(atacante, activity);
  const F = regraAtiva("criticoMiradoFerida");
  const L = [];
  const p = PARTES[parte];
  const cond = (id, nome) => ({ tipo: "condicao", id, nome });
  if ( p ) {
    if ( parte === "cabeca" ) {
      if ( total >= 10 ) L.push({ texto: `Acerto na cabeça (10+ de dano): salvaguarda de CON CD ${cd} ou fica Atordoado até o fim do próximo turno de ${atacante.name}.`,
        acao: "tr", dados: { ability: "con", cd, falha: [{ tipo: "curto", status: "stunned", nome: "Atordoado (acerto na cabeça)", ate: "atacante" }] } });
      if ( critico ) L.push({ texto: `Crítico na cabeça: salvaguarda de CON CD ${cd} ou fica Cego até o fim do próximo turno de ${atacante.name}${F ? " e com Concussão" : ""}.`,
        acao: "tr", dados: { ability: "con", cd, falha: [{ tipo: "curto", status: "blinded", nome: "Cego (acerto nos olhos)", ate: "atacante" }, ...(F ? [cond("concussao", "Concussão")] : [])] } });
      if ( maximo ) L.push({ texto: `Dano máximo na cabeça: ${atacante.name} tem Vantagem em Intimidação por 1 minuto.`,
        acao: "aplicar", dados: { noAtacante: true, consequencias: [{ tipo: "intimidacao" }] } });
    }
    if ( parte === "tronco" ) {
      L.push({ texto: `Acerto no tronco: o alvo tem Desvantagem nas salvaguardas de Concentração até o fim do próximo turno de ${atacante.name}.`,
        acao: "aplicar", dados: { consequencias: [{ tipo: "curto", nome: "Sem fôlego", ate: "atacante", changes: [{ key: "system.attributes.concentration.roll.mode", mode: 2, value: "-1" }] }] } });
      if ( total >= 12 ) L.push({ texto: `Acerto no tronco (12+ de dano): salvaguarda de CON CD ${cd} ou ganha 1 nível de Exaustão.`,
        acao: "tr", dados: { ability: "con", cd, falha: [{ tipo: "exaustao" }] } });
      if ( critico && F ) L.push({ texto: `Crítico no tronco: salvaguarda de CON CD ${cd} ou fica com Costelas partidas.`,
        acao: "tr", dados: { ability: "con", cd, falha: [cond("costelas-partidas", "Costelas partidas")] } });
    }
    if ( parte === "bracos" ) {
      const escudo = alvo.items.find(i => i.type === "equipment" && i.system.type?.value === "shield" && i.system.equipped);
      const ca = escudo ? (Number(escudo.system.armor?.value) || 2) : 0;
      L.push({ texto: `Acerto no braço: Desvantagem em Atletismo${escudo ? ` e −${ca} na CA (o escudo não protege)` : ""} até o fim do próximo turno de ${atacante.name}.`,
        acao: "aplicar", dados: { consequencias: [{ tipo: "curto", nome: "Braço machucado", ate: "atacante",
          changes: [{ key: "system.skills.ath.roll.mode", mode: 2, value: "-1" }, ...(ca ? [{ key: "system.attributes.ac.bonus", mode: 2, value: `-${ca}` }] : [])] }] } });
      if ( critico && F ) L.push({ texto: `Crítico no braço: salvaguarda de CON CD ${cd} ou fica com o Braço ferido.`,
        acao: "tr", dados: { ability: "con", cd, falha: [cond("braco-ferido", "Braço ferido")] } });
    }
    if ( parte === "maos" ) {
      L.push({ texto: `Acerto na mão: salvaguarda de FOR CD ${cd} ou larga o que estiver segurando.`,
        acao: "tr", dados: { ability: "str", cd, falha: [{ tipo: "desarmar" }] } });
      if ( critico && F ) L.push({ texto: `Crítico na mão: salvaguarda de CON CD ${cd} ou fica com o Braço ferido (mão quebrada).`,
        acao: "tr", dados: { ability: "con", cd, falha: [cond("braco-ferido", "Braço ferido")] } });
    }
    if ( parte === "pernas" ) {
      L.push({ texto: `Acerto na perna: −${dist(10)} de deslocamento e Desvantagem nas salvaguardas de DES até o fim do próximo turno do alvo.`,
        acao: "aplicar", dados: { consequencias: [{ tipo: "curto", nome: "Perna machucada", ate: "alvo",
          changes: [{ key: "system.attributes.movement.walk", mode: 2, value: "-10" }, { key: "system.abilities.dex.save.roll.mode", mode: 2, value: "-1" }] }] } });
      if ( total >= 10 ) L.push({ texto: `Acerto no joelho (10+ de dano): salvaguarda de FOR CD ${cd} ou fica Caído.`,
        acao: "tr", dados: { ability: "str", cd, falha: [{ tipo: "status", status: "prone" }] } });
      if ( critico && F ) L.push({ texto: `Crítico na perna: salvaguarda de CON CD ${cd} ou fica com a Perna ferida.`,
        acao: "tr", dados: { ability: "con", cd, falha: [cond("perna-ferida", "Perna ferida")] } });
    }
    if ( parte === "vitais" ) {
      if ( critico && F ) L.push({ texto: "Crítico nos pontos vitais: Hemorragia interna.", acao: "aplicar",
        dados: { consequencias: [cond("hemorragia-interna", "Hemorragia interna")] } });
      else if ( total >= 12 ) L.push({ texto: `Pontos vitais (12+ de dano): salvaguarda de CON CD ${cd} ou sofre Hemorragia interna.`,
        acao: "tr", dados: { ability: "con", cd, falha: [cond("hemorragia-interna", "Hemorragia interna")] } });
    }
  }
  // Extra pelo tipo de dano da arma: soma ao efeito da parte; no crítico, a ferida sai da tabela do tipo.
  const corte = tipo === "slashing", fura = tipo === "piercing";
  if ( p && corte ) {
    if ( parte === "cabeca" ) L.push({ texto: `Corte no rosto: salvaguarda de CON CD ${cd} ou fica Cego até o fim do próximo turno de ${atacante.name} (sangue nos olhos).`,
      acao: "tr", dados: { ability: "con", cd, falha: [{ tipo: "curto", status: "blinded", nome: "Cego (sangue nos olhos)", ate: "atacante" }] } });
    if ( parte === "tronco" || parte === "vitais" ) L.push({ texto: "Corte fundo: Sangramento (1d4 de dano cortante no início de cada turno do alvo, até alguém estancar com Medicina CD 10, uma Ação).",
      acao: "aplicar", dados: { consequencias: [{ tipo: "sangramento", formula: "1d4" }] } });
    if ( parte === "bracos" || parte === "maos" ) L.push({ texto: `Tendão cortado: Desvantagem nos ataques até o fim do próximo turno de ${atacante.name}.`,
      acao: "aplicar", dados: { consequencias: [{ tipo: "curto", nome: "Tendão cortado", ate: "atacante", changes: [DESV_ATAQUE] }] } });
    if ( parte === "pernas" ) L.push({ texto: "Jarrete cortado: deslocamento pela metade até o fim do próximo turno do alvo.",
      acao: "aplicar", dados: { consequencias: [{ tipo: "curto", nome: "Jarrete cortado", ate: "alvo", changes: [{ key: "system.attributes.movement.walk", mode: 1, value: "0.5" }] }] } });
  }
  if ( p && fura ) {
    if ( parte === "cabeca" ) L.push({ texto: "A ponta passa pela fresta do elmo: +2 de dano (já somado)." });
    if ( parte === "tronco" && total >= 8 && total < 12 ) L.push({ texto: `Perfuração no tronco (8+ de dano): salvaguarda de CON CD ${cd} ou ganha 1 nível de Exaustão.`,
      acao: "tr", dados: { ability: "con", cd, falha: [{ tipo: "exaustao" }] } });
    if ( parte === "bracos" || parte === "maos" ) L.push({ texto: `Mão presa: o alvo não usa Reação até o fim do próximo turno de ${atacante.name}.`,
      acao: "aplicar", dados: { consequencias: [{ tipo: "curto", nome: "Sem Reação (mão presa)", ate: "atacante" }] } });
    if ( parte === "pernas" ) L.push({ texto: `Cravado no chão: deslocamento 0 até o fim do próximo turno do alvo (soltar-se antes: Ação e Atletismo CD ${cd}).`,
      acao: "aplicar", dados: { consequencias: [{ tipo: "curto", nome: "Cravado no chão", ate: "alvo", changes: [{ key: "system.attributes.movement.walk", mode: 5, value: "0" }] }] } });
  }
  if ( p && critico && F && (corte || fura) ) {
    const nomeTabela = corte ? "Feridas Cortantes" : "Feridas Perfurantes";
    const i = L.findIndex(l => String(l.texto).startsWith("Crítico"));
    const linha = { texto: `Crítico: role 3d6 na tabela ${nomeTabela} (Feridas Graves).`, acao: "ferida", dados: { tipo: corte ? "slashing" : "piercing", dano: total } };
    for ( let k = L.length - 1; k >= 0; k-- ) if ( String(L[k].texto).startsWith("Crítico") ) L.splice(k, 1);
    L.splice(i >= 0 ? i : L.length, 0, linha);
  }
  // Golpes com efeito próprio.
  if ( golpe === "chute" && total >= 8 ) L.push({ texto: `Chute forte (8+ de dano): salvaguarda de DES CD ${cd} ou fica Caído.`,
    acao: "tr", dados: { ability: "dex", cd, falha: [{ tipo: "status", status: "prone" }] } });
  if ( golpe === "palma" ) L.push({ texto: `Palma: o alvo é empurrado ${dist(5)} para longe de você.`, acao: "recuo", dados: { ft: 5 } });
  if ( golpe === "cabecada" && !atacante.flags?.[ID]?.semAutolesao ) L.push({ texto: `Cabeçada: ${atacante.name} também sofre 1d4 de dano contundente.`, acao: "dano-proprio", dados: { formula: "1d4" } });
  if ( golpe === "mordida" ) L.push({ texto: "Mordida: role 1d100; com 10 ou menos, a ferida infecciona.", acao: "infeccao" });
  if ( COM_RECUO.has(golpe) && regraAtiva("recuo") ) {
    const con = Number(alvo.system.abilities?.con?.mod) || 0;
    const excesso = total - con;
    if ( excesso >= 5 ) {
      const bonus = Number(atacante.flags?.[ID]?.recuoBonus) || 0;
      const reducao = Number(alvo.flags?.[ID]?.recuoReducao) || 0;
      const ft = Math.max(0, Math.min(10, 1 + Math.floor((excesso - 5) / 5)) + bonus - reducao);
      if ( ft > 0 ) L.push({ texto: `Recuo: ${dist(ft)} (dano ${total} − CON ${con} = ${excesso}).`, acao: "recuo", dados: { ft } });
    }
  }
  return L;
}

async function executar(q, alvo, atacante, origem) {
  if ( q.tipo === "curto" ) return efeitoCurto(alvo, { nome: q.nome, statuses: q.status ? [q.status] : [], changes: q.changes ?? [],
    ate: q.ate === "alvo" ? alvo : atacante, origem });
  if ( q.tipo === "sangramento" ) return alvo.createEmbeddedDocuments("ActiveEffect", [{ name: "Sangramento",
    img: "icons/skills/wounds/blood-drip-droplet-red.webp", origin: origem,
    description: "<p>No início de cada turno, sofre o dano do sangramento. Uma criatura estanca com uma Ação e Medicina CD 10 (apague este efeito).</p>",
    flags: { [ID]: { sangramento: q.formula ?? "1d4" } } }]);
  if ( q.tipo === "status" ) return alvo.toggleStatusEffect(q.status, { active: true });
  if ( q.tipo === "condicao" ) return aplicarCondicaoFerida(alvo, q.id, q.nome, origem);
  if ( q.tipo === "exaustao" ) {
    const ex = Math.min(6, (Number(alvo.system.attributes?.exhaustion) || 0) + 1);
    return alvo.update({ "system.attributes.exhaustion": ex });
  }
  if ( q.tipo === "desarmar" ) {
    const arma = alvo.items.find(i => i.type === "weapon" && i.system.equipped && i.system.type?.value !== "natural");
    if ( !arma ) return ui.notifications.info(`${alvo.name} não segura nenhuma arma.`);
    await arma.update({ "system.equipped": false });
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: alvo }), content: `<p>${esc(alvo.name)} larga <strong>${esc(arma.name)}</strong>.</p>` });
  }
  if ( q.tipo === "intimidacao" ) {
    const [ef] = await efeitoCurto(alvo, { nome: "Intimidação após golpe brutal", img: "icons/skills/social/intimidation-impressing.webp",
      changes: [{ key: "system.skills.itm.roll.mode", mode: 2, value: "1" }], origem });
    // 1 minuto: 10 rodadas, sem a expiração por turno.
    if ( ef ) await ef.update({ duration: { rounds: 10, seconds: 60 }, [`flags.${ID}.golpeExpira`]: null });
    return ef;
  }
}

/** Empurra o token do alvo `ft` pés para longe do atacante (a unidade da cena é respeitada). */
async function empurrar(alvo, atacante, ft) {
  const tAlvo = alvo.getActiveTokens()[0];
  const tAtq = atacante.getActiveTokens()[0];
  if ( !tAlvo || !tAtq ) return ui.notifications.warn("Os dois tokens precisam estar na cena.");
  const g = canvas.scene.grid;
  const emMetros = /^(m|metros?|meters?|metres?)$/i.test(String(g.units ?? "").trim());
  const naCena = emMetros ? ft * 0.3 : ft;
  const px = naCena / g.distance * g.size;
  const a = tAtq.center, b = tAlvo.center;
  let dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  return tAlvo.document.update({ x: tAlvo.document.x + dx * px, y: tAlvo.document.y + dy * px });
}

/* -------------------------------------------- */
/*  Cartão                                      */
/* -------------------------------------------- */

const ROTULO = { tr: "Salvaguarda", recuo: "Empurrar", infeccao: "Rolar", ferida: "Rolar", aplicar: "Aplicar", "dano-proprio": "Aplicar" };

export async function postarCartao({ atacante, activity, parte, golpe, total, critico, maximo, alvos, tipo = null }) {
  const blocos = [];
  for ( const alvo of alvos ) {
    const linhas = consequencias({ parte, golpe, total, critico, maximo, atacante, alvo, activity, tipo });
    if ( !linhas.length ) continue;
    blocos.push(`<div class="kt-golpe-alvo"><strong>${esc(alvo.name)}</strong><ul>${linhas.map(l => `<li>${esc(l.texto)}${l.acao
      ? ` <button type="button" class="kt-golpe-botao" data-kt-golpe="${l.acao}" data-alvo="${alvo.uuid}" data-atacante="${atacante.uuid}"
          data-dados="${esc(JSON.stringify(l.dados ?? {}))}">${ROTULO[l.acao] ?? "Aplicar"}</button>` : ""}</li>`).join("")}</ul></div>`);
  }
  if ( !blocos.length ) return null;
  const titulo = [parte ? `Mirando: ${PARTES[parte].nome}` : null, golpe && golpe !== "soco" ? `Golpe: ${activity.item.name}` : null].filter(Boolean).join(" · ");
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: atacante }),
    content: `<div class="kt-golpe-cartao"><h3>${esc(titulo || "Golpe")}</h3>${blocos.join("")}</div>`,
    flags: { [ID]: { golpeCartao: { origem: activity.uuid } } } });
}

/* -------------------------------------------- */
/*  Botões do cartão (e socketlib)              */
/* -------------------------------------------- */

let socket = null;
Hooks.once("socketlib.ready", () => {
  socket = globalThis.socketlib?.registerModule(ID) ?? null;
  socket?.register("botao", botaoComoMestre);
  socket?.register("marcarUsado", marcarComoMestre);
});

/** Executa a ação de um botão. Quem chama garante a permissão. */
export async function rodarAcao({ acao, alvo: uAlvo, atacante: uAtacante, dados = {}, origem = null }) {
  const alvo = await fromUuid(uAlvo);
  const atacante = await fromUuid(uAtacante);
  if ( !alvo || !atacante ) throw new Error("criatura não encontrada");
  if ( acao === "tr" ) {
    const rolls = await alvo.rollSavingThrow({ ability: dados.ability, target: Number(dados.cd) }, { configure: false });
    const r = rolls?.[0];
    if ( r && r.total < Number(dados.cd) ) for ( const q of dados.falha ?? [] ) await executar(q, alvo, atacante, origem);
  }
  else if ( acao === "aplicar" ) for ( const q of dados.consequencias ?? [] ) await executar(q, dados.noAtacante ? atacante : alvo, atacante, origem);
  else if ( acao === "recuo" ) await empurrar(alvo, atacante, Number(dados.ft) || 0);
  else if ( acao === "dano-proprio" ) {
    const roll = await new Roll(dados.formula ?? "1d4").evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: atacante }), flavor: "Cabeçada: dano em quem golpeou (contundente)" });
    await atacante.applyDamage([{ value: roll.total, type: "bludgeoning" }]);
  }
  else if ( acao === "ferida" ) await rolarFerida(alvo, dados.tipo, Number(dados.dano) || 0);
  else if ( acao === "infeccao" ) {
    const roll = await new Roll("1d100").evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: alvo }), flavor: roll.total <= 10 ? "Mordida: a ferida infeccionou." : "Mordida: sem infecção." });
    if ( roll.total <= 10 ) await aplicarCondicaoFerida(alvo, "corte-infeccionado", "Corte infeccionado", origem);
  }
}

/** Quem a ação atinge (e portanto quem precisa de permissão para ela). */
const quemAtinge = (acao, dados, alvo, atacante) => (acao === "dano-proprio" || dados.noAtacante) ? atacante : alvo;

const permitido = (user, alvo, atacante) => !!user && (user.isGM || alvo.testUserPermission(user, "OWNER") || atacante.testUserPermission(user, "OWNER"));

async function marcar(mensagemId, chave) {
  const msg = game.messages.get(mensagemId);
  if ( !msg ) return;
  const usados = msg.getFlag(ID, "golpeUsados") ?? [];
  if ( !usados.includes(chave) ) await msg.setFlag(ID, "golpeUsados", [...usados, chave]);
}

/** Lado do Mestre: confere a permissão de quem pediu, executa e marca o botão como usado. */
async function botaoComoMestre(payload) {
  const userId = this?.socketdata?.userId ?? payload.userId;
  const alvo = await fromUuid(payload.alvo);
  const atacante = await fromUuid(payload.atacante);
  if ( !alvo || !atacante || !permitido(game.users.get(userId), alvo, atacante) ) throw new Error("sem permissão para este botão");
  await rodarAcao(payload);
  await marcar(payload.mensagem, payload.chave);
}
async function marcarComoMestre({ mensagem, chave }) { await marcar(mensagem, chave); }

const haMestre = () => game.users.some(u => u.isGM && u.active);

function registrarBotoes() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const el = html instanceof HTMLElement ? html : html?.[0];
    el?.querySelectorAll("[data-kt-golpe]").forEach(btn => {
      const usados = message.getFlag?.(ID, "golpeUsados") ?? [];
      const chave = `${btn.dataset.ktGolpe}|${btn.dataset.alvo}|${btn.dataset.dados}`;
      if ( usados.includes(chave) ) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        btn.disabled = true;
        try {
          const alvo = await fromUuid(btn.dataset.alvo);
          const atacante = await fromUuid(btn.dataset.atacante);
          if ( !alvo || !atacante ) throw new Error("criatura não encontrada");
          const dados = JSON.parse(btn.dataset.dados || "{}");
          const acao = btn.dataset.ktGolpe;
          const payload = { acao, alvo: btn.dataset.alvo, atacante: btn.dataset.atacante, dados,
            origem: message.getFlag(ID, "golpeCartao")?.origem ?? null, mensagem: message.id, chave, userId: game.user.id };
          if ( !permitido(game.user, alvo, atacante) ) { ui.notifications.warn("Só o dono do alvo, o dono de quem golpeou ou o Mestre pode usar este botão."); btn.disabled = false; return; }
          const quem = quemAtinge(acao, dados, alvo, atacante);
          if ( game.user.isGM || quem.isOwner ) {
            await rodarAcao(payload);
            if ( message.isOwner ) await message.setFlag(ID, "golpeUsados", [...usados, chave]);
            else if ( socket && haMestre() ) await socket.executeAsGM("marcarUsado", { mensagem: message.id, chave });
          } else if ( socket && haMestre() ) {
            await socket.executeAsGM("botao", payload);
          } else {
            ui.notifications.warn("Não há Mestre conectado para aplicar o efeito em uma criatura que não é sua.");
            btn.disabled = false;
          }
        } catch(e) {
          btn.disabled = false;
          console.warn(`${ID} | botão de golpe`, e);
          ui.notifications.error(`Não deu para aplicar: ${e.message}`);
        }
      });
    });
  });
}

/* -------------------------------------------- */
/*  Atividades: Mirar em parte do corpo, Exaustão */
/* -------------------------------------------- */

function registrarAtividades() {
  Hooks.on("dnd5e.postUseActivity", async activity => {
    try {
      const f = activity?.flags?.[ID];
      const actor = activity?.actor;
      if ( !f || !actor ) return;
      if ( f.mirar !== undefined ) await definirMira(actor, f.mirar || null);
      const somar = Number(f.exaustao?.somar) || 0;
      if ( somar ) {
        const ex = Math.max(0, Math.min(6, (Number(actor.system.attributes?.exhaustion) || 0) + somar));
        await actor.update({ "system.attributes.exhaustion": ex });
      }
    } catch(e) { console.warn(`${ID} | atividade`, e); }
  });
}

/* -------------------------------------------- */
/*  Registro                                    */
/* -------------------------------------------- */

function registrarRolagens() {
  // Diálogo do ataque: seletor da parte do corpo (o valor sobrevive às remontagens do diálogo).
  Hooks.on("renderRollConfigurationDialog", app => {
    const raiz = app.element;
    if ( !raiz || !ehAtaque(app.config) || !podeMirar(app.config.subject) ) return;
    if ( raiz.querySelector(".kt-parte-corpo") ) return;
    const actor = app.config.subject?.actor;
    const atual = app._ktParte ?? mirandoDoAtor(actor) ?? "";
    const fs = document.createElement("fieldset");
    fs.className = "kt-parte-corpo";
    fs.innerHTML = `<legend>Parte do corpo</legend><div class="form-group"><label>Mirar em</label><div class="form-fields">
      <select name="${CAMPO}"><option value="">— (sem mirar)</option>${Object.entries(PARTES).map(([id, p]) => {
        const pen = Math.max(0, p.pen - mira(actor, id));
        return `<option value="${id}" ${atual === id ? "selected" : ""}>${p.nome} (−${pen})</option>`;
      }).join("")}</select></div></div>`;
    fs.querySelector("select").addEventListener("change", ev => { app._ktParte = ev.target.value; });
    const alvo = raiz.querySelector('[data-application-part="configuration"]') ?? raiz.querySelector(".window-content") ?? raiz;
    alvo.append(fs);
  });

  Hooks.on("dnd5e.postBuildRollConfig", (process, config, index, { formData } = {}) => {
    if ( index > 0 ) return;
    const act = process.subject;
    const actor = act?.actor;
    if ( !actor ) return;
    const flags = actor.flags?.[ID] ?? {};
    if ( ehAtaque(process) ) {
      config.options ??= {};
      const o = config.options;
      // Clinch e chute agarrado (Luta Desarmada).
      if ( regraAtiva("clinch") && desarmado(act) ) {
        const alvo = [...game.user.targets][0];
        const eu = actor.getActiveTokens()[0];
        const perto = alvo && eu && canvas.grid.measurePath([eu.center, alvo.center]).distance <= (/^(m|metros?)$/i.test(canvas.scene?.grid?.units ?? "") ? 1.5 : 5);
        const agarrado = actor.statuses?.has("grappled");
        if ( golpeDe(act.item) === "chute" && agarrado ) o.disadvantage = true;
        else if ( perto && (agarrado || alvo.actor?.statuses?.has("grappled")) ) o.advantage = true;
      }
      if ( act.item?.flags?.[ID]?.desvantagem ) o.disadvantage = true;
      if ( o.advantage || o.disadvantage ) o.advantageMode = Math.sign((o.advantage ? 1 : 0) - (o.disadvantage ? 1 : 0));
      // CA a mais do alvo só contra ataque à distância ou desarmado (equivale a −N no ataque).
      const fAlvo = [...game.user.targets][0]?.actor?.flags?.[ID] ?? {};
      const contra = (!corpoACorpo(act, config) ? Number(fAlvo.caContraDistancia) || 0 : 0) + (desarmado(act) ? Number(fAlvo.caContraDesarmado) || 0 : 0);
      if ( contra ) config.parts = [...(config.parts ?? []), `-${contra}`];
      if ( desarmado(act) && Number(flags.ataqueDesarmado) ) config.parts = [...(config.parts ?? []), String(Number(flags.ataqueDesarmado))];
      if ( !podeMirar(act) ) return;
      // Com diálogo, vale o campo; sem diálogo (rolagem rápida), a opção da rolagem ou o efeito "Mirando".
      let parte = formData ? (formData.get(CAMPO) || null) : (o.ktParte ?? null);
      if ( !parte && !formData ) parte = mirandoDoAtor(actor);
      o.ktParte = PARTES[parte] ? parte : null;
      if ( o.ktParte ) {
        const pen = Math.max(0, PARTES[parte].pen - mira(actor, parte));
        if ( pen ) config.parts = [...(config.parts ?? []), `-${pen}`];
        // Perfurante nos pontos vitais: crítico com 19 ou 20.
        if ( parte === "vitais" && tipoDaAtividade(act) === "piercing" ) o.criticalSuccess = Math.min(Number(o.criticalSuccess) || 20, 19);
      }
      return;
    }
    if ( ehDano(process) ) {
      const golpe = golpeDe(act.item);
      // O golpe usa o maior dado marcial do ator (Monge, Ataque Desarmado comum), se for maior que o dele.
      if ( golpe ) {
        const p0 = String(config.parts?.[0] ?? "");
        const m = p0.match(/(?<![\d)])(\d*)d(\d+)(?![\dd])/);
        if ( m ) {
          let dado = `${m[1] || 1}d${m[2]}`;
          const marcial = act.item.system.identifier !== "unarmed-strike" ? dadoMarcial(actor) : null;
          if ( marcial && mediaDado(marcial) > mediaDado(dado) ) dado = marcial;
          if ( dado !== m[0] ) config.parts[0] = p0.replace(m[0], dado);
        }
      }
      if ( desarmado(act) && Number(flags.danoDesarmado) ) config.parts = [...(config.parts ?? []), String(Number(flags.danoDesarmado))];
      const mem = lembrar(act);
      // Perfurante na cabeça: a ponta passa pela fresta do elmo (+2 de dano).
      if ( mem?.parte === "cabeca" && tipoDaAtividade(act) === "piercing" ) config.parts = [...(config.parts ?? []), "2"];
      if ( mem?.parte === "vitais" ) {
        const f = facesDaRolagem(config) || 6;
        config.parts = [...(config.parts ?? []), `2d${f}`];
      }
    }
  });

  // Ataque rolado: guarda parte, crítico e alvos; a mira por efeito se gasta.
  Hooks.on("dnd5e.rollAttackV2", async (rolls, { subject } = {}) => {
    const r = rolls?.[0];
    const actor = subject?.actor;
    if ( !actor || !r ) return;
    const parte = r.options?.ktParte ?? null;
    const golpe = golpeDe(subject.item);
    if ( !parte && !golpe ) memoria.delete(chaveMem(subject));
    else {
      const alvos = r.options?.ktAlvos?.length ? r.options.ktAlvos : [...game.user.targets].map(t => t.actor?.uuid).filter(Boolean);
      memoria.set(chaveMem(subject), { t: Date.now(), parte, critico: !!r.isCritical, alvos });
    }
    // A mira por efeito vale para um ataque só.
    if ( podeMirar(subject) && actor.isOwner && actor.effects.some(e => e.flags?.[ID]?.mirando) ) await definirMira(actor, null);
  });

  // Dano rolado: o cartão das consequências.
  Hooks.on("dnd5e.rollDamageV2", async (rolls, { subject } = {}) => {
    const atacante = subject?.actor;
    if ( !atacante || !subject.item ) return;
    const mem = lembrar(subject);
    const golpe = golpeDe(subject.item);
    if ( !mem && !golpe ) return;
    const parte = mem?.parte ?? null;
    if ( !parte && !golpe ) return;
    const total = (rolls ?? []).reduce((s, r) => s + (Number(r.total) || 0), 0);
    const dados = (rolls ?? []).flatMap(r => r.dice ?? []);
    const maximo = dados.length > 0 && dados.every(d => d.results.every(x => x.result === d.faces));
    const uuids = mem?.alvos?.length ? mem.alvos : [...game.user.targets].map(t => t.actor?.uuid).filter(Boolean);
    const alvos = (await Promise.all(uuids.map(u => fromUuid(u)))).filter(Boolean);
    if ( !alvos.length ) return;
    const critico = !!(mem?.critico || rolls?.[0]?.isCritical);
    // Tipo de dano que mais pesou na rolagem (decide o extra da mira: cortante, perfurante ou o efeito base).
    const porTipo = {};
    for ( const r of rolls ?? [] ) { const t = r.options?.type; if ( t ) porTipo[t] = (porTipo[t] ?? 0) + (Number(r.total) || 0); }
    const tipo = Object.entries(porTipo).sort((a, b) => b[1] - a[1])[0]?.[0] ?? tipoDaAtividade(subject);
    await postarCartao({ atacante, activity: subject, parte, golpe, total, critico, maximo, alvos, tipo });
    memoria.delete(chaveMem(subject));
  });

  Hooks.on("updateCombat", (combat, changed) => {
    if ( ("turn" in changed) || ("round" in changed) ) {
      limparExpirados(combat);
      sangrar(combat);
    }
  });
}

registrarRolagens();
registrarBotoes();
registrarAtividades();

Hooks.once("ready", () => {
  const modulo = game.modules.get(ID);
  modulo.api ??= {};
  modulo.api.golpes = { PARTES, golpeDe, podeMirar, consequencias, postarCartao, rodarAcao, definirMira, mirandoDoAtor, dadoMarcial };
});
