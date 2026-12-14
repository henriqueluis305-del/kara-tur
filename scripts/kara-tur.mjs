/**
 * Kara-Tur: Artes Fundamentais do Cultivo, para o dnd5e 5.x (Foundry v13).
 *
 * - Nível de Cultivo e atributo de Cultivo: flags do ator (flags.kara-tur.nivel / .atributo), editados no Painel do Cultivo.
 * - Ki: system.resources.tertiary (barra de token nativa). O máximo é calculado aqui a cada preparo:
 *   (Ki base do nível + Fundamentos Consolidados + Meridianos Expandidos) × 1,5 com o Núcleo Dourado, arredondado para baixo.
 * - CD de Cultivo: flags.kara-tur.cd = 8 + BP + mod. do atributo de Cultivo (usada pelas salvaguardas das artes).
 * - Distâncias das artes em metros (valor "kt:+3" ou "kt:^18" em efeito CUSTOM) convertidas para a unidade do ator.
 */
import { NIVEIS, REINOS } from "../dados/niveis.mjs";
import { FORMA, tipoDaArte } from "./meridianos.mjs";

const ID = "kara-tur";
const PACK_ARTES = `${ID}.artes`;
const ATRIBUTOS = { int: "Inteligência", wis: "Sabedoria", cha: "Carisma", str: "Força", dex: "Destreza", con: "Constituição" };
const DANOS = { acid: "Ácido", lightning: "Elétrico", fire: "Fogo", cold: "Frio", thunder: "Trovejante" };

export const idArte = n => `ktarte${String(n).padStart(3, "0")}`.padEnd(16, "0");
const nivelArte = n => Math.ceil(n / 10);
const AUTOMATICAS = new Set(NIVEIS.flatMap(l => l.auto));
const TIPO_LETRA = { Passiva: "P", Marcial: "M", "Fortalecível": "F", Espiritual: "E", Cultivo: "C" };

/* -------------------------------------------- */
/*  Leitura do estado do Cultivador             */
/* -------------------------------------------- */

function artesDoAtor(actor) {
  const mapa = new Map();
  for ( const i of actor?.items ?? [] ) {
    const n = i.flags?.[ID]?.arte;
    if ( n ) mapa.set(n, i);
  }
  return mapa;
}

export function nivelCultivo(actor) {
  return Math.clamp(Number(actor?._source?.flags?.[ID]?.nivel ?? actor?.flags?.[ID]?.nivel) || 0, 0, 10);
}

const temArte = (actor, n) => actor?.items?.some(i => i.flags?.[ID]?.arte === n);

/** Ki máximo, CD e Reino. Roda depois do prepareDerivedData do dnd5e (os itens finalizam depois e já leem os flags). */
function prepararCultivo(actor) {
  const nivel = nivelCultivo(actor);
  if ( !nivel ) return;
  const f = actor.flags[ID] ??= {};
  const sys = actor.system;
  const prof = sys.attributes?.prof ?? 0;
  const artes = artesDoAtor(actor);
  const linha = NIVEIS[nivel - 1];
  const fixos = (artes.has(40) ? 2 : 0) + (artes.has(50) ? prof : 0) + (Number(f.kiBonus) || 0);
  const max = Math.floor((linha.ki + fixos) * (artes.has(71) ? 1.5 : 1));
  const atr = f.atributo in (sys.abilities ?? {}) ? f.atributo : "wis";
  f.nivel = nivel;
  f.reino = linha.reino;
  f.cd = 8 + prof + (sys.abilities?.[atr]?.mod ?? 0);
  f.ki = { max, base: linha.ki, fixos };

  const res = sys.resources?.tertiary;
  if ( res ) {
    res.max = max;
    res.label = "Ki";
    res.lr = true;
    res.sr = false;
    f.ki.value = Math.clamp(Number(res.value) || 0, 0, max);
  }

  // Voo: 74 (fortalecida) = deslocamento de caminhada; 94 = o dobro.
  const voo = Number(f.voo) || 0;
  const mov = sys.attributes?.movement;
  if ( voo && mov ) mov.fly = Math.max(Number(mov.fly) || 0, Math.floor((Number(mov.walk) || 0) * voo));
}

/* -------------------------------------------- */
/*  Distâncias em metros (efeito CUSTOM)        */
/* -------------------------------------------- */

function unidadePadrao() {
  try { return game.settings.get("dnd5e", "metricLengthUnits") ? "m" : "ft"; } catch(e) { return "ft"; }
}

function converterMetros(metros, unidade) {
  if ( unidade === "m" ) return metros;
  if ( unidade === "km" ) return metros / 1000;
  if ( unidade === "mi" ) return metros / 1609;
  return Math.round(metros / 1.5) * 5;
}

function aplicarDistancia(actor, change, current, delta, changes) {
  const m = String(change.value ?? "").match(/^kt:([+^])([\d.]+)$/);
  if ( !m ) return;
  const sentido = change.key.includes(".senses.");
  const at = actor.system?.attributes;
  const unidade = (sentido ? at?.senses?.units : at?.movement?.units) || unidadePadrao();
  const valor = converterMetros(Number(m[2]), unidade);
  const texto = typeof current === "string";
  const atual = texto ? current.trim() : (Number(current) || 0);
  let novo;
  if ( m[1] === "+" ) novo = texto ? (atual ? `${atual} + ${valor}` : `${valor}`) : atual + valor;
  else novo = texto ? (atual ? `max(${atual}, ${valor})` : `${valor}`) : Math.max(atual, valor);
  // O Foundry lê o valor gravado no ator depois do hook; o objeto changes fica como reserva.
  changes[change.key] = novo;
  foundry.utils.setProperty(actor, change.key, novo);
}

/* -------------------------------------------- */
/*  Escolhas (atributo, salvaguarda, dano, punho)*/
/* -------------------------------------------- */

async function perguntar(titulo, texto, opcoes, quantos = 1, padrao = null) {
  const tipo = quantos > 1 ? "checkbox" : "radio";
  const linhas = opcoes.map(([v, r], i) => `<label class="kt-opcao"><input type="${tipo}" name="kt" value="${v}"
    ${(padrao ? v === padrao : i === 0) && quantos === 1 ? "checked" : ""}> ${r}</label>`).join("");
  const r = await foundry.applications.api.DialogV2.prompt({
    window: { title: titulo },
    content: `<div class="kara-tur kt-escolha"><p>${texto}</p>${linhas}</div>`,
    ok: { label: "Confirmar", callback: (ev, btn) => [...btn.form.querySelectorAll('input[name="kt"]:checked')].map(i => i.value) },
    rejectClose: false
  });
  return r ?? [];
}

/** Resolve a escolha de uma arte recém-adicionada: cria o efeito e renomeia o item. */
async function resolverEscolha(item) {
  const esc = item.flags?.[ID]?.escolha;
  const actor = item.actor;
  if ( !esc || !actor || item.flags[ID].escolhido ) return;

  if ( esc.tipo === "punho" ) {
    const abl = actor.system.abilities;
    const melhor = (abl.dex?.mod ?? 0) > (abl.str?.mod ?? 0) ? "dex" : "str";
    const [v] = await perguntar(item.name, "Escolha o atributo das jogadas de ataque e dano desarmadas.",
      [["str", "Força"], ["dex", "Destreza"]], 1, melhor);
    const punho = v ?? melhor;
    await actor.setFlag(ID, "punho", punho);
    await item.update({ name: `${item.name} (${ATRIBUTOS[punho]})`, [`flags.${ID}.escolhido`]: [punho] });
    await sincronizarPunho(actor);
    return;
  }

  let opcoes = esc.opcoes.map(o => [o, esc.tipo === "dano" ? DANOS[o] : ATRIBUTOS[o]]);
  if ( esc.tipo === "salvaguarda" ) {
    const livres = opcoes.filter(([o]) => !(actor.system.abilities[o]?.proficient >= 1));
    if ( livres.length ) opcoes = livres;
  }
  const quantos = esc.quantos ?? 1;
  const textos = {
    atributo: "Escolha o atributo.",
    salvaguarda: "Escolha a salvaguarda em que você se torna proficiente.",
    dano: `Escolha ${quantos} tipos de dano.`
  };
  let sel = await perguntar(item.name, textos[esc.tipo], opcoes, quantos);
  if ( quantos > 1 ) sel = sel.slice(0, quantos);
  if ( !sel.length ) return ui.notifications.warn(`${item.name}: escolha pendente. Remova e adicione a arte de novo para escolher.`);
  const changes = sel.flatMap(x => esc.mud.map(([k, mode, v]) => ({ key: k.replaceAll("{x}", x), mode, value: v.replaceAll("{x}", x) })));
  await item.createEmbeddedDocuments("ActiveEffect", [{ name: item.name, img: item.img, transfer: true, changes }]);
  const rotulo = sel.map(x => esc.tipo === "dano" ? DANOS[x] : ATRIBUTOS[x]).join(" e ");
  await item.update({ name: `${item.name} (${rotulo})`, [`flags.${ID}.escolhido`]: sel });
}

/** Ataques desarmados das artes usam o atributo escolhido em Punhos Refinados. */
async function sincronizarPunho(actor) {
  const punho = actor.getFlag(ID, "punho");
  if ( !punho ) return;
  for ( const item of artesDoAtor(actor).values() ) {
    const upd = {};
    for ( const a of item.system.activities ?? [] ) {
      if ( a.type === "attack" && a.flags?.[ID]?.punho && a.attack.ability !== punho ) upd[`system.activities.${a.id}.attack.ability`] = punho;
    }
    if ( Object.keys(upd).length ) await item.update(upd);
  }
}

/* -------------------------------------------- */
/*  Painel do Cultivo                           */
/* -------------------------------------------- */

class PainelCultivo extends foundry.applications.api.ApplicationV2 {
  constructor(actor, options = {}) {
    super({ id: `kara-tur-painel-${actor.id}`, ...options });
    this.actor = actor;
  }

  static DEFAULT_OPTIONS = {
    classes: ["kara-tur", "kt-painel"],
    window: { icon: "fas fa-yin-yang", resizable: true },
    position: { width: 760, height: 760 },
    actions: {
      receber: PainelCultivo.#receber,
      aprender: PainelCultivo.#aprender,
      mapa: PainelCultivo.#mapa
    }
  };

  get title() { return `Cultivo: ${this.actor.name}`; }

  async _renderHTML() {
    const actor = this.actor;
    const nivel = nivelCultivo(actor);
    const f = actor.flags[ID] ?? {};
    const artes = artesDoAtor(actor);
    const gm = game.user.isGM;
    const editavel = actor.isOwner;
    const aura = f.aura ?? {};
    const cor = /^#[0-9a-f]{6}$/i.test(aura.cor ?? "") ? aura.cor : "#3fbf8f";
    const opNivel = Array.from({ length: 11 }, (_, i) => `<option value="${i}" ${i === nivel ? "selected" : ""}>${i ? `${i}º nível` : "Não cultiva"}</option>`).join("");
    const atr = f.atributo ?? "wis";
    const opAtr = ["int", "wis", "cha"].map(a => `<option value="${a}" ${a === atr ? "selected" : ""}>${ATRIBUTOS[a]}</option>`).join("");
    const link = n => `@UUID[Compendium.${PACK_ARTES}.Item.${idArte(n)}]`;
    this._nomes ??= await carregarNomes();
    const nome = n => this._nomes?.get(n) ?? `Arte ${n}`;
    const icone = n => `<svg class="kt-pl-icone" viewBox="-11 -11 22 22" data-tooltip="${tipoDaArte(n)}"><path d="${FORMA[TIPO_LETRA[tipoDaArte(n)]]}" fill-rule="evenodd"/></svg>`;
    const linha = nivel ? NIVEIS[nivel - 1] : null;

    const fichas = [`<label class="kt-mer-ficha kt-pl-campo"><span>Nível de Cultivo</span><select name="nivel" ${gm || editavel ? "" : "disabled"}>${opNivel}</select></label>`,
      `<label class="kt-mer-ficha kt-pl-campo"><span>Atributo de Cultivo</span><select name="atributo" ${editavel ? "" : "disabled"}>${opAtr}</select></label>`];
    if ( linha ) fichas.push(
      `<div class="kt-mer-ficha"><span class="kt-mer-reino">Reino ${"I II III".split(" ")[linha.reino - 1]}</span><strong>${REINOS[linha.reino]}</strong></div>`,
      `<div class="kt-mer-ficha"><span>${nivel}º nível</span><strong>${linha.nome}</strong></div>`,
      `<div class="kt-mer-ficha"><span>Ki</span><strong>${f.ki?.value ?? 0} / ${f.ki?.max ?? 0}</strong></div>`,
      `<div class="kt-mer-ficha"><span>CD de Cultivo</span><strong>${f.cd ?? "—"}</strong></div>`);
    const mapa = game.modules.get(ID).api?.abrirMeridianos
      ? `<div class="kt-mer-acoes"><button type="button" class="kt-mer-botao" data-action="mapa"><i class="fas fa-spa"></i> Mapa dos Meridianos</button></div>` : "";
    let corpo = `<header class="kt-mer-topo">${fichas.join("")}${mapa}</header><div class="kt-pl-corpo">`;

    if ( !nivel ) {
      corpo += `<p class="kt-pl-aviso">Escolha o nível de Cultivo para começar. O primeiro Cultivador chega à primeira aula no
        1º nível de Cultivo.</p></div>`;
      return this.#enriquecer(`<div class="kt-mer-app kt-pl" style="--kt-aura:${cor}">${corpo}</div>`);
    }

    // Fundamentos automáticos.
    const autoAte = new Set(NIVEIS.slice(0, nivel).flatMap(l => l.auto));
    const faltam = [...autoAte].filter(n => !artes.has(n));
    corpo += `<h3 class="kt-pl-titulo">Fundamentos automáticos</h3>`;
    corpo += faltam.length
      ? `<p>Faltam ${faltam.length}: ${faltam.map(n => link(n)).join(", ")}.</p>
         ${editavel ? `<button type="button" class="kt-mer-botao" data-action="receber"><i class="fas fa-download"></i> Receber os fundamentos</button>` : ""}`
      : `<p class="kt-pl-ok"><i class="fas fa-check"></i> Todos os fundamentos até o ${nivel}º nível estão na ficha.</p>`;

    // Eletivas.
    const permitidas = NIVEIS.slice(0, nivel).reduce((s, l) => s + l.escolhas, 0);
    const usadas = [...artes.entries()].filter(([n, i]) => !autoAte.has(n) && !i.flags[ID]?.aventura).length;
    const restam = permitidas - usadas;
    corpo += `<h3 class="kt-pl-titulo">Artes eletivas <span class="kt-contador ${restam < 0 ? "excesso" : ""}">${usadas} de ${permitidas} escolhas</span></h3>
      <p class="kt-pl-nota">Escolha artes do nível atual ou de qualquer nível anterior. Cada arte só pode ser escolhida uma vez.
      Artes aprendidas em aventura ficam fora da conta.</p>
      <ul class="kt-pl-legenda">${Object.entries(TIPO_LETRA).map(([t, k]) => `<li><svg class="kt-pl-icone" viewBox="-11 -11 22 22"><path d="${FORMA[k]}" fill-rule="evenodd"/></svg>${t}</li>`).join("")}</ul>`;
    for ( let lv = 1; lv <= nivel; lv++ ) {
      const lista = [];
      for ( let n = (lv - 1) * 10 + 1; n <= lv * 10; n++ ) {
        if ( AUTOMATICAS.has(n) && !(n === 43 && nivel === 5) ) continue;
        if ( autoAte.has(n) ) continue;
        const tem = artes.has(n);
        lista.push(`<label class="kt-eletiva ${tem ? "conhecida" : ""}">
          <input type="checkbox" name="eletiva" value="${n}" ${tem ? "checked disabled" : ""} ${editavel ? "" : "disabled"}>
          ${icone(n)}<span class="kt-num">${String(n).padStart(2, "0")}</span> ${link(n)}{${nome(n)}}</label>`);
      }
      corpo += `<details class="kt-pl-nivel" ${lv === nivel ? "open" : ""}><summary><span class="kt-pl-lv">${lv}º</span> ${NIVEIS[lv - 1].nome}</summary><div class="kt-grade">${lista.join("")}</div></details>`;
    }
    corpo += `</div>`;
    if ( editavel ) corpo += `<footer class="kt-pl-rodape"><button type="button" class="kt-mer-botao" data-action="aprender"><i class="fas fa-graduation-cap"></i> Aprender as marcadas</button></footer>`;
    return this.#enriquecer(`<div class="kt-mer-app kt-pl" style="--kt-aura:${cor}">${corpo}</div>`);
  }

  async #enriquecer(html) {
    return foundry.applications.ux.TextEditor.implementation.enrichHTML(html, { relativeTo: this.actor });
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
    content.querySelector('select[name="nivel"]')?.addEventListener("change", ev => definirNivel(this.actor, Number(ev.target.value)).then(() => this.render()));
    content.querySelector('select[name="atributo"]')?.addEventListener("change", ev => this.actor.setFlag(ID, "atributo", ev.target.value).then(() => this.render()));
  }

  static #mapa() { game.modules.get(ID).api?.abrirMeridianos?.(this.actor); }

  static async #receber() {
    const nivel = nivelCultivo(this.actor);
    const artes = artesDoAtor(this.actor);
    const faltam = NIVEIS.slice(0, nivel).flatMap(l => l.auto).filter(n => !artes.has(n));
    await adicionarArtes(this.actor, faltam);
    this.render();
  }

  static async #aprender() {
    const marcadas = [...this.element.querySelectorAll('input[name="eletiva"]:checked:not(:disabled)')].map(i => Number(i.value));
    if ( !marcadas.length ) return ui.notifications.info("Marque as artes que deseja aprender.");
    const nivel = nivelCultivo(this.actor);
    const autoAte = new Set(NIVEIS.slice(0, nivel).flatMap(l => l.auto));
    const artes = artesDoAtor(this.actor);
    const permitidas = NIVEIS.slice(0, nivel).reduce((s, l) => s + l.escolhas, 0);
    const usadas = [...artes.entries()].filter(([n, i]) => !autoAte.has(n) && !i.flags[ID]?.aventura).length;
    if ( (usadas + marcadas.length > permitidas) && !game.user.isGM ) {
      return ui.notifications.warn(`Você tem ${permitidas - usadas} escolha(s) disponível(is). O Mestre pode conceder artes extras.`);
    }
    await adicionarArtes(this.actor, marcadas);
    this.render();
  }
}

async function carregarNomes() {
  const pack = game.packs.get(PACK_ARTES);
  const idx = await pack?.getIndex({ fields: [`flags.${ID}.arte`] });
  return new Map((idx ?? []).map(e => [e.flags?.[ID]?.arte, e.name]).filter(([n]) => n));
}

export async function adicionarArtes(actor, numeros) {
  const pack = game.packs.get(PACK_ARTES);
  if ( !pack || !numeros.length ) return [];
  const docs = [];
  for ( const n of numeros ) {
    const d = await pack.getDocument(idArte(n));
    if ( d ) docs.push(game.items.fromCompendium(d));
  }
  // Ki cheio continua cheio quando uma arte aumenta o máximo.
  const res = actor.system.resources?.tertiary;
  const cheio = nivelCultivo(actor) && res && res.value >= res.max;
  const criados = await actor.createEmbeddedDocuments("Item", docs);
  const novo = actor.system.resources?.tertiary;
  if ( cheio && novo && novo.value < novo.max ) await actor.update({ "system.resources.tertiary.value": novo.max });
  return criados;
}

/**
 * Estado do Cultivo de um ator, para as telas (Painel e Mapa dos Meridianos).
 * artes: as 100 artes com { n, nivel, auto (fundamento automático até o nível atual), aprendida, disponivel (pode ser escolhida agora) }.
 */
export function estadoCultivo(actor) {
  const nivel = nivelCultivo(actor);
  const f = actor.flags?.[ID] ?? {};
  const artes = artesDoAtor(actor);
  const autoAte = new Set(NIVEIS.slice(0, nivel).flatMap(l => l.auto));
  const permitidas = NIVEIS.slice(0, nivel).reduce((s, l) => s + l.escolhas, 0);
  const usadas = [...artes.entries()].filter(([n, i]) => !autoAte.has(n) && !i.flags[ID]?.aventura).length;
  const lista = [];
  for ( let n = 1; n <= 100; n++ ) {
    const lv = nivelArte(n);
    const auto = AUTOMATICAS.has(n) && !(n === 43 && nivel === 5);
    const aprendida = artes.has(n);
    lista.push({ n, nivel: lv, automatica: AUTOMATICAS.has(n), aprendida, item: artes.get(n) ?? null,
      disponivel: !aprendida && lv <= nivel && !(auto && autoAte.has(n)) });
  }
  return { nivel, reino: nivel ? NIVEIS[nivel - 1].reino : 0, linha: nivel ? NIVEIS[nivel - 1] : null, ki: f.ki ?? { value: 0, max: 0 },
    cd: f.cd ?? null, atributo: f.atributo ?? "wis", permitidas, usadas, restam: permitidas - usadas,
    faltamAuto: [...autoAte].filter(n => !artes.has(n)), artes: lista };
}

/** Aprende artes eletivas respeitando as escolhas (o Mestre pode passar do limite). Devolve false se recusou. */
export async function aprenderArtes(actor, numeros) {
  const e = estadoCultivo(actor);
  const validas = numeros.filter(n => e.artes[n - 1]?.disponivel);
  if ( !validas.length ) return false;
  if ( (e.usadas + validas.length > e.permitidas) && !game.user.isGM ) {
    ui.notifications.warn(`Você tem ${Math.max(0, e.restam)} escolha(s) disponível(is). O Mestre pode conceder artes extras.`);
    return false;
  }
  await adicionarArtes(actor, validas);
  return true;
}

/** Recebe os fundamentos automáticos que faltam até o nível atual. */
export async function receberFundamentos(actor) {
  const faltam = estadoCultivo(actor).faltamAuto;
  if ( faltam.length ) await adicionarArtes(actor, faltam);
  return faltam.length;
}

export async function definirNivel(actor, nivel) {
  const antes = nivelCultivo(actor);
  await actor.update({ [`flags.${ID}.nivel`]: nivel });
  if ( !antes && nivel && actor.system.resources?.tertiary ) {
    const upd = { "system.resources.tertiary.value": actor.system.resources.tertiary.max };
    if ( !actor.prototypeToken.bar2?.attribute ) upd["prototypeToken.bar2.attribute"] = "resources.tertiary";
    await actor.update(upd);
  }
}

export function abrirPainel(actor) {
  if ( !actor ) return ui.notifications.warn("Selecione um personagem.");
  const app = foundry.applications.instances.get(`kara-tur-painel-${actor.id}`) ?? new PainelCultivo(actor);
  return app.render({ force: true });
}

/* -------------------------------------------- */
/*  Medidor de Ki na ficha                      */
/* -------------------------------------------- */

function lerDelta(texto, atual) {
  const raw = String(texto ?? "").trim();
  if ( !raw ) return atual;
  let v;
  if ( (raw[0] === "+") || (raw[0] === "-") ) v = atual + parseFloat(raw);
  else if ( raw[0] === "=" ) v = Number(raw.slice(1));
  else v = Number(raw);
  return Number.isFinite(v) ? Math.round(v) : atual;
}

function medidorKi(sheet, el) {
  const actor = sheet.document;
  el.querySelectorAll(".kt-ki-grupo").forEach(n => n.remove());
  const hp = el.querySelector(".sidebar .stats .meter.hit-points")?.closest(".meter-group");
  if ( !hp ) return;
  const nivel = nivelCultivo(actor);
  if ( !nivel ) {
    if ( !game.user.isGM ) return;
    const g = document.createElement("div");
    g.className = "meter-group kt-ki-grupo kt-iniciar";
    g.innerHTML = `<button type="button" class="unbutton kt-abrir" data-tooltip="Painel do Cultivo"><i class="fas fa-yin-yang"></i> Cultivo</button>`;
    hp.after(g);
    g.querySelector("button").addEventListener("click", ev => { ev.preventDefault(); abrirPainel(actor); });
    return;
  }
  const f = actor.flags[ID];
  const ki = f.ki ?? { value: 0, max: 0 };
  const pct = ki.max ? Math.clamp(Math.round(100 * ki.value / ki.max), 0, 100) : 0;
  const linha = NIVEIS[nivel - 1];
  const dica = `Reino ${"I II III".split(" ")[linha.reino - 1]} · ${REINOS[linha.reino]}<br>${nivel}º nível · ${linha.nome}<br>CD de Cultivo ${f.cd}`;
  const editavel = sheet.isEditable;
  const g = document.createElement("div");
  g.className = "meter-group kt-ki-grupo";
  g.innerHTML = `
    <div class="label roboto-condensed-upper">
      <span data-tooltip="${dica}">Ki</span>
      <span class="kt-botoes"><button type="button" class="config-button unbutton kt-abrir" data-tooltip="Painel do Cultivo"
        aria-label="Painel do Cultivo"><i class="fas fa-yin-yang" inert></i></button></span>
    </div>
    <div class="meter kt-ki">
      <div class="progress kt-ki" role="meter" aria-valuemin="0" aria-valuenow="${ki.value}" aria-valuemax="${ki.max}" style="--bar-percentage: ${pct}%">
        <div class="label">
          <span class="value">${ki.value}</span><span class="separator">&sol;</span><span class="max">${ki.max}</span>
          <span class="kt-ki-cd">CD ${f.cd}</span>
        </div>
        ${editavel ? `<input type="text" inputmode="numeric" value="${ki.value}" aria-label="Ki" hidden>` : ""}
      </div>
    </div>`;
  hp.after(g);
  g.querySelector(".kt-abrir").addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); abrirPainel(actor); });
  if ( !editavel ) return;
  const medidor = g.querySelector('[role="meter"]');
  const rotulo = medidor.querySelector(":scope > .label");
  const input = medidor.querySelector(":scope > input");
  const alternar = editar => { rotulo.hidden = editar; input.hidden = !editar; if ( editar ) { input.focus(); input.select(); } };
  medidor.addEventListener("click", ev => { if ( ev.target !== input ) alternar(true); });
  input.addEventListener("blur", () => alternar(false));
  input.addEventListener("keydown", ev => {
    if ( ev.key === "Enter" ) { ev.preventDefault(); input.blur(); }
    else if ( ev.key === "Escape" ) { ev.preventDefault(); input.value = ki.value; input.blur(); }
  });
  input.addEventListener("change", ev => {
    ev.stopPropagation();
    const v = Math.clamp(lerDelta(input.value, ki.value), 0, ki.max);
    if ( v !== ki.value ) actor.update({ "system.resources.tertiary.value": v });
  });
}

/* -------------------------------------------- */
/*  Registro                                    */
/* -------------------------------------------- */

Hooks.once("init", () => {
  CONFIG.DND5E.featureTypes.cultivo = {
    label: "Arte do Cultivo",
    subtypes: { passiva: "Passiva", marcial: "Marcial", fortalecivel: "Fortalecível", espiritual: "Espiritual", cultivo: "Cultivo" }
  };
  const alvo = "CONFIG.Actor.documentClass.prototype.prepareDerivedData";
  const depois = function(...args) {
    try { prepararCultivo(this); } catch(err) { console.error("Kara-Tur | preparo do Cultivo", err); }
    return args;
  };
  if ( globalThis.libWrapper ) {
    libWrapper.register(ID, alvo, function(wrapped, ...args) { const r = wrapped(...args); depois.call(this); return r; }, "WRAPPER");
  } else {
    const proto = CONFIG.Actor.documentClass.prototype;
    const original = proto.prepareDerivedData;
    proto.prepareDerivedData = function(...args) { const r = original.apply(this, args); depois.call(this); return r; };
  }
  game.modules.get(ID).api = { abrirPainel, adicionarArtes, aprenderArtes, receberFundamentos, estadoCultivo, definirNivel, nivelCultivo, idArte };
});

Hooks.on("applyActiveEffect", aplicarDistancia);

Hooks.on("renderCharacterActorSheet", (sheet, html) => {
  try { medidorKi(sheet, html instanceof HTMLElement ? html : sheet.element); } catch(err) { console.error("Kara-Tur | ficha", err); }
});

Hooks.on("createItem", async (item, options, userId) => {
  if ( (userId !== game.user.id) || !item.actor || !item.flags?.[ID]?.arte ) return;
  if ( item.flags[ID].escolha && !item.flags[ID].escolhido ) await resolverEscolha(item);
  else if ( [...(item.system.activities ?? [])].some(a => a.flags?.[ID]?.punho) ) await sincronizarPunho(item.actor);
});

// 17 Recuperação Muscular: no dado de vida, resultado mínimo = metade do dado.
Hooks.on("dnd5e.preRollHitDieV2", config => {
  const actor = config.subject;
  if ( !temArte(actor, 17) ) return;
  for ( const r of config.rolls ?? [] ) {
    r.parts = (r.parts ?? []).map(p => String(p).replace(/(^|[^\d])1d(\d+)(?![\d]|min)/, (m, a, d) => `${a}1d${d}min${Math.floor(Number(d) / 2)}`));
  }
});

// 89 Segundo Fluxo Celestial: ao rolar iniciativa, recupera Ki igual ao BP.
Hooks.on("dnd5e.rollInitiative", (actor) => {
  if ( !actor?.isOwner || !temArte(actor, 89) ) return;
  const r = actor.system.resources?.tertiary;
  if ( !r ) return;
  const novo = Math.min(r.max, (Number(r.value) || 0) + (actor.system.attributes.prof ?? 0));
  if ( novo !== r.value ) actor.update({ "system.resources.tertiary.value": novo });
});

// Descanso curto com meditação: recupera metade do Ki máximo (o longo recupera tudo pelo próprio dnd5e).
Hooks.on("dnd5e.preRestCompleted", (actor, result) => {
  if ( result.type !== "short" || !nivelCultivo(actor) ) return;
  const r = actor.system.resources?.tertiary;
  if ( !r?.max ) return;
  const plano = result.updateData?.["system.resources.tertiary.value"];
  const aninhado = result.updateData?.system?.resources?.tertiary?.value;
  const atual = Number(plano ?? aninhado ?? r.value) || 0;
  delete result.updateData["system.resources.tertiary.value"];
  foundry.utils.mergeObject(result.updateData, { system: { resources: { tertiary: { value: Math.min(r.max, atual + Math.floor(r.max / 2)) } } } });
});
