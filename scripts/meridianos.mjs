/**
 * Kara-Tur: Mapa dos Meridianos.
 *
 * Uma silhueta de frente, com o canal central (Vaso da Concepção e Vaso Governador), os três dantians, a coroa do espírito
 * e os meridianos dos braços, das pernas e do tronco. Cada uma das 100 Artes do Cultivo é um nó num desses canais.
 *
 * MAPA DAS ARTES NO CORPO: pelo que cada arte faz (ver REGIOES): pernas = movimento; braços = golpes e toque; peito = respiração
 * e coração; flancos = o corpo; canal central = cultivo e núcleo; coroa da mente = sentidos e mente; halo = espírito.
 * O formato do nó mostra o tipo (Passiva, Marcial, Fortalecível, Espiritual, Cultivo).
 * Estados do nó: acesa (aprendida), disponível (pulsa, pode ser escolhida), pendente (fundamento automático ainda não recebido)
 * e trancada (nível acima do atual). O trecho entre dois nós acesos seguidos se liga. O Reino acende os dantians e o canal
 * central; o nível aumenta o brilho geral.
 *
 * montarSvg(estado, aura) é uma função pura (sem `game`), usada pela tela e pela prévia.
 */
import { NIVEIS, REINOS } from "../dados/niveis.mjs";

const ID = "kara-tur";
const PACK_ARTES = `${ID}.artes`;

/** Tipo de cada arte (1 a 100): P passiva, M marcial, F fortalecível, E espiritual, C cultivo. */
const TIPO_N = "PPPFPPFCPPPFFPPPCPFPPPFFPPPFPCPPPMFFPEPCFMEFCFPPPCFMPPEFEEMEPPPCPFEEPCCPPFEFPEEPCPEEFCPECEPPPPPCEEEC";
const TIPOS = { P: "Passiva", M: "Marcial", F: "Fortalecível", E: "Espiritual", C: "Cultivo" };
export const tipoDaArte = n => TIPOS[TIPO_N[n - 1]] ?? "";

export const FLUXOS = {
  calmo: { nome: "Calmo", dica: "Respiração lenta e serena." },
  irritado: { nome: "Irritado", dica: "Pulso rápido e tremido, a cor se avermelha." },
  chama: { nome: "Chama", dica: "O Ki sobe em labaredas." },
  raios: { nome: "Raios", dica: "Descargas em zigue-zague." },
  rio: { nome: "Rio", dica: "Correnteza contínua e ondulada." },
  sombrio: { nome: "Sombrio", dica: "Núcleo escuro, halo e fumaça." },
  neutro: { nome: "Neutro", dica: "Ki parado, sem movimento." },
  luz: { nome: "Luz", dica: "Núcleo branco, brilho e raios." }
};
export const COR_PADRAO = "#3fbf8f";
export const FLUXO_PADRAO = "calmo";

export function limparAura(aura) {
  const cor = /^#[0-9a-f]{6}$/i.test(aura?.cor ?? "") ? aura.cor.toLowerCase() : COR_PADRAO;
  const fluxo = aura?.fluxo in FLUXOS ? aura.fluxo : FLUXO_PADRAO;
  return { cor, fluxo };
}

/* -------------------------------------------- */
/*  Geometria                                   */
/* -------------------------------------------- */

const CX = 300;
const L_VB = 600, A_VB = 800;
const espelhar = pts => pts.map(([x, y]) => [2 * CX - x, y]);
const f1 = v => Math.round(v * 10) / 10;

/** Catmull-Rom: devolve pontos densos pela curva que passa pelos pontos de controle. */
function curva(ctrl, por = 12, fechada = false) {
  const n = ctrl.length;
  const P = fechada ? [ctrl[n - 1], ...ctrl, ctrl[0], ctrl[1]] : [ctrl[0], ...ctrl, ctrl[n - 1]];
  const total = fechada ? n : n - 1;
  const out = [];
  for ( let i = 0; i < total; i++ ) {
    const [p0, p1, p2, p3] = [P[i], P[i + 1], P[i + 2], P[i + 3]];
    for ( let s = 0; s < por; s++ ) {
      const t = s / por, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
        + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  if ( !fechada ) out.push(ctrl[n - 1]);
  return out;
}

/** Mede uma polilinha: comprimento acumulado em cada ponto. */
function medir(pts) {
  const cum = [0];
  for ( let i = 1; i < pts.length; i++ ) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, L: cum.at(-1) };
}

function pontoEm(m, d) {
  d = Math.max(0, Math.min(m.L, d));
  let i = 1;
  while ( i < m.cum.length - 1 && m.cum[i] < d ) i++;
  const span = (m.cum[i] - m.cum[i - 1]) || 1;
  const t = (d - m.cum[i - 1]) / span;
  return [m.pts[i - 1][0] + (m.pts[i][0] - m.pts[i - 1][0]) * t, m.pts[i - 1][1] + (m.pts[i][1] - m.pts[i - 1][1]) * t];
}

function trecho(m, d0, d1) {
  const pts = [pontoEm(m, d0)];
  for ( let i = 0; i < m.pts.length; i++ ) if ( m.cum[i] > d0 && m.cum[i] < d1 ) pts.push(m.pts[i]);
  pts.push(pontoEm(m, d1));
  return "M" + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join("L");
}

const caminho = pts => "M" + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join("L");

/** Desloca os pontos de controle de um membro para o lado (normal), com um fator por ponto para afinar nas pontas. */
function deslocar(ctrl, o, esc) {
  return ctrl.map((p, i) => {
    const a = ctrl[Math.max(0, i - 1)], b = ctrl[Math.min(ctrl.length - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], len = Math.hypot(tx, ty) || 1;
    const k = o * (esc?.[i] ?? 1);
    return [p[0] - (ty / len) * k, p[1] + (tx / len) * k];
  });
}

const DANTIANS = [
  { id: "inferior", nome: "Dantian inferior", x: 300, y: 338, r: 16 },
  { id: "medio", nome: "Dantian médio", x: 300, y: 252, r: 15 },
  { id: "superior", nome: "Dantian superior", x: 300, y: 100, r: 13 }
];

const BRACO = [[430, 468], [426, 436], [420, 408], [410, 366], [400, 322], [389, 266], [376, 214]]; // da ponta dos dedos ao ombro
const BRACO_ESC = [0.35, 0.5, 0.75, 0.95, 1, 1, 1];
const PERNA = [[329, 752], [329, 716], [333, 650], [331, 582], [333, 520], [334, 468], [334, 428]]; // do pé ao quadril
const PERNA_ESC = [0.3, 0.45, 0.8, 1, 1, 1, 1];
const MERIDIANO = ["externo", "médio", "interno"];

/**
 * Onde cada arte fica no corpo, pelo que ela faz (o formato do nó continua dizendo o tipo):
 *  pernas: deslocamento, saltos, equilíbrio, quedas e esquiva; braços: golpes, dano, defesa com as mãos e toque;
 *  peito: respiração e coração (coragem); flancos: o corpo (pele, ossos, resistências, atributos físicos);
 *  canal central: cultivo, meditação, cura e sustento do núcleo; coroa da mente: sentidos e mente;
 *  halo do espírito: presença, percepção espiritual e projeção.
 */
const REGIOES = {
  pernas: [2, 4, 6, 7, 11, 13, 23, 32, 35, 36, 56, 63, 67, 74, 84, 94],
  bracos: [5, 12, 19, 20, 24, 28, 44, 58, 59, 60, 66, 85],
  peito: [3, 34, 48, 77, 33, 68, 82],
  flancos: [1, 14, 16, 21, 22, 26, 31, 37, 47, 61, 72, 76, 87, 91],
  central: [8, 17, 25, 30, 38, 40, 45, 50, 64, 70, 71, 75, 81, 86, 88, 89, 95, 96, 100],
  mente: [9, 10, 15, 18, 27, 39, 42, 49, 53, 54, 55, 62, 65, 69, 73, 92],
  halo: [29, 41, 43, 46, 51, 52, 57, 78, 79, 80, 83, 90, 93, 97, 98, 99]
};
/** Reparte uma lista em k canais, em rodízio na ordem do número. */
const repartir = (lista, k, c) => [...lista].sort((a, b) => a - b).filter((_, i) => i % k === c);

function geometria() {
  const canais = [];

  // Canal central: Vaso da Concepção (esquerda da tela) e Vaso Governador (direita).
  const vaso = [[300, 438], [284, 420], [279, 392], [279, 300], [279, 214], [284, 168], [293, 130], [300, 108]];
  canais.push({ id: "concepcao", nome: "Vaso da Concepção", grupo: "central", ctrl: vaso, fase: 0, artes: repartir(REGIOES.central, 2, 0) });
  canais.push({ id: "governador", nome: "Vaso Governador", grupo: "central", ctrl: espelhar(vaso), fase: 0, artes: repartir(REGIOES.central, 2, 1) });

  // Cabeça: a coroa da mente (anel interno) e o halo do espírito (anel externo), do maxilar ao topo.
  const arco = (r, de, ate) => Array.from({ length: 13 }, (_, k) => {
    const a = (de + (ate - de) * k / 12) * Math.PI / 180;
    return [300 + r * Math.cos(a), 112 + r * Math.sin(a)];
  });
  canais.push({ id: "mente-e", nome: "Coroa da Mente (esquerda)", grupo: "coroa", ctrl: arco(66, 128, 262), fase: 0, artes: repartir(REGIOES.mente, 2, 0) });
  canais.push({ id: "mente-d", nome: "Coroa da Mente (direita)", grupo: "coroa", ctrl: arco(66, 52, -82), fase: 0, artes: repartir(REGIOES.mente, 2, 1) });
  canais.push({ id: "halo-e", nome: "Halo do Espírito (esquerda)", grupo: "coroa", ctrl: arco(98, 150, 264), fase: 0, artes: repartir(REGIOES.halo, 2, 0) });
  canais.push({ id: "halo-d", nome: "Halo do Espírito (direita)", grupo: "coroa", ctrl: arco(98, 30, -84), fase: 0, artes: repartir(REGIOES.halo, 2, 1) });

  // Braços: golpes, defesa das mãos e toque, por seis meridianos.
  for ( let c = 0; c < 6; c++ ) {
    const lado = c % 2, m = Math.floor(c / 2);
    const base = lado === 0 ? espelhar(BRACO) : BRACO;
    const o = (m - 1) * 9 * (lado === 0 ? -1 : 1);
    const cauda = [[352, 200], [321, 206 + 9 * m]];
    const ctrl = [...deslocar(base, o, BRACO_ESC), ...(lado === 0 ? espelhar(cauda) : cauda)];
    canais.push({ id: `braco-${lado}-${m}`, nome: `Meridiano ${MERIDIANO[m]} do braço ${lado === 0 ? "direito" : "esquerdo"}`, grupo: "braco", ctrl,
      fase: m / 3 * 0.9, faseMax: 0.6, artes: repartir(REGIOES.bracos, 6, c) });
  }

  // Peito: os pulmões (respiração) e o coração (coragem), um de cada lado do esterno.
  const pulmao = [[330, 232], [346, 238], [355, 256], [353, 276], [341, 292]];
  canais.push({ id: "peito-0", nome: "Meridiano do pulmão direito", grupo: "tronco", ctrl: espelhar(pulmao), fase: 0, artes: repartir(REGIOES.peito, 2, 0) });
  canais.push({ id: "peito-1", nome: "Meridiano do pulmão esquerdo", grupo: "tronco", ctrl: pulmao, fase: 0, artes: repartir(REGIOES.peito, 2, 1) });

  // Flancos (o corpo) e pernas (o movimento).
  const flanco = [[340, 424], [345, 396], [347, 362], [346, 330], [341, 300]];
  for ( const l of [0, 1] ) canais.push({ id: `flanco-${l}`, nome: `Meridiano do flanco ${l === 0 ? "direito" : "esquerdo"}`, grupo: "tronco",
    ctrl: l === 0 ? espelhar(flanco) : flanco, fase: 0, artes: repartir(REGIOES.flancos, 2, l) });
  [0, 1, 2].flatMap(m => [{ l: 0, m }, { l: 1, m }]).forEach((d, c) => {
    const lado = d.l === 0 ? "direito" : "esquerdo";
    const o = (d.m - 1) * 10 * (d.l === 0 ? -1 : 1);
    const base = d.l === 0 ? espelhar(PERNA) : PERNA;
    const cauda = [[332, 410], [321, 396 + 9 * d.m]];
    const ctrl = [...deslocar(base, o, PERNA_ESC), ...(d.l === 0 ? espelhar(cauda) : cauda)];
    canais.push({ id: `perna-${d.l}-${d.m}`, nome: `Meridiano ${MERIDIANO[d.m]} da perna ${lado}`, grupo: "perna", ctrl,
      fase: d.m / 3 * 0.9, faseMax: 0.6, artes: repartir(REGIOES.pernas, 6, c) });
  });

  for ( const c of canais ) {
    c.med = medir(curva(c.ctrl, c.grupo === "coroa" ? 4 : 14));
    const n = c.artes.length, L = c.med.L, fm = c.faseMax ?? 0;
    c.nos = c.artes.map((arte, k) => {
      const t = n === 1 ? 0.5 : 0.1 + 0.8 * (k + c.fase) / (n - 1 + fm);
      const d = L * t;
      const [x, y] = pontoEm(c.med, d);
      return { n: arte, d, x: f1(x), y: f1(y) };
    });
  }
  return canais;
}

let _GEO = null;
const GEO = () => (_GEO ??= geometria());
const POR_ARTE = () => {
  const m = new Map();
  for ( const c of GEO() ) for ( const no of c.nos ) m.set(no.n, { canal: c, no });
  return m;
};
let _POR = null;
/** Nome do canal em que uma arte está. */
export const canalDaArte = n => (_POR ??= POR_ARTE()).get(n)?.canal.nome ?? "";

/* -------------------------------------------- */
/*  Desenho                                     */
/* -------------------------------------------- */

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Formas dos nós, por tipo (centradas na origem). */
export const FORMA = {
  P: "M-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z",
  F: "M-3.6 -6.4L3.6 -6.4L7.2 0L3.6 6.4L-3.6 6.4L-7.2 0Z",
  M: "M0 -8.6L8.6 0L0 8.6L-8.6 0Z",
  E: "M0 -9.5L2.2 -2.2L9.5 0L2.2 2.2L0 9.5L-2.2 2.2L-9.5 0L-2.2 -2.2Z",
  C: "M-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0ZM-2.8 -2.8L2.8 -2.8L2.8 2.8L-2.8 2.8Z"
};

const CORPO_DIREITO = [[312, 140], [313, 172], [340, 184], [368, 192], [372, 214], [366, 250], [360, 292], [354, 336], [362, 386], [364, 424],
  [364, 470], [358, 525], [352, 575], [352, 610], [355, 645], [348, 685], [341, 708], [340, 724], [352, 738], [357, 747], [345, 753], [322, 753],
  [318, 741], [318, 712], [314, 680], [311, 640], [310, 585], [306, 530], [303, 470], [301, 428], [300, 414]];

function formaDoCorpo() {
  const dir = CORPO_DIREITO;
  const pts = [...dir, ...espelhar(dir).reverse().slice(1)];
  return caminho(curva(pts, 6, true)) + "Z";
}

const BRACOS_LINHAS = [
  [[372, 208], [399, 322], 34], [[399, 322], [419, 410], 25], [[419, 410], [431, 468], 17]
];

function bracosSvg(classe, extra) {
  const lados = [0, 1].map(l => BRACOS_LINHAS.map(([a, b, w]) => {
    const [pa, pb] = l ? [a, b] : [[2 * CX - a[0], a[1]], [2 * CX - b[0], b[1]]];
    return `<path class="${classe}" d="M${pa.join(" ")}L${pb.join(" ")}" stroke-width="${w + extra}"/>`;
  }).join("")).join("");
  return lados;
}

const brilhoDantian = (id, nivel) => {
  if ( id === "inferior" ) return Math.min(1, nivel / 4);
  if ( id === "medio" ) return nivel < 5 ? 0 : Math.min(1, (nivel - 4) / 3);
  return nivel < 8 ? 0 : Math.min(1, (nivel - 7) / 3);
};

/**
 * Monta a SVG do mapa.
 * estado: o que `api.estadoCultivo(actor)` devolve (artes[].nome é opcional); aura: { cor, fluxo }.
 */
export function montarSvg(estado, aura = {}, opcoes = {}) {
  const { cor, fluxo } = limparAura(aura);
  const uid = opcoes.uid ?? "x";
  const sel = opcoes.selecionada ?? null;
  const nivel = estado?.nivel ?? 0, reino = estado?.reino ?? 0;
  const arte = new Map((estado?.artes ?? []).map(a => [a.n, a]));
  const pend = new Set(estado?.faltamAuto ?? []);
  const situacao = n => {
    const a = arte.get(n);
    if ( !a ) return "trancada";
    if ( a.aprendida ) return "acesa";
    if ( a.disponivel ) return "disponivel";
    if ( pend.has(n) ) return "pendente";
    return "trancada";
  };

  const defs = [], halos = [], fios = [], corre = [], bases = [], nos = [];
  const acesas = [];
  let sid = 0;
  for ( const c of GEO() ) {
    bases.push(`<path class="kt-mer-canal kt-mer-g-${c.grupo}" d="${caminho(c.med.pts)}"/>`);
    const acesos = c.nos.map(no => situacao(no.n) === "acesa");
    const trechos = [];
    if ( acesos[0] ) trechos.push([0, c.nos[0].d]);
    for ( let k = 0; k < c.nos.length - 1; k++ ) if ( acesos[k] && acesos[k + 1] ) trechos.push([c.nos[k].d, c.nos[k + 1].d]);
    if ( acesos.at(-1) && c.nos.length ) trechos.push([c.nos.at(-1).d, c.med.L]);
    for ( const [d0, d1] of trechos ) {
      if ( d1 - d0 < 1 ) continue;
      const i = `t${sid++}-${uid}`;
      defs.push(`<path id="${i}" d="${trecho(c.med, d0, d1)}"/>`);
      halos.push(`<use href="#${i}"/>`);
      fios.push(`<use href="#${i}"/>`);
      corre.push(`<use href="#${i}"/>`);
    }
    for ( const no of c.nos ) {
      const a = arte.get(no.n);
      const est = situacao(no.n);
      const tipo = TIPO_N[no.n - 1];
      if ( est === "acesa" ) acesas.push(no);
      const nome = a?.nome ?? `Arte ${no.n}`;
      nos.push(`<g class="kt-mer-no${sel === no.n ? " sel" : ""}" data-n="${no.n}" data-estado="${est}" data-tipo="${tipo}" role="button" tabindex="0"
        aria-label="${esc(nome)}, ${TIPOS[tipo]}, ${est}" transform="translate(${no.x} ${no.y})" style="--d:${((no.n * 0.37) % 3).toFixed(2)}s">
        <circle class="kt-mer-sel" r="12.5"/><circle class="kt-mer-hit" r="12"/>
        <path class="kt-mer-forma" d="${FORMA[tipo]}" fill-rule="evenodd"/><circle class="kt-mer-miolo" r="2.3"/></g>`);
    }
  }

  // Dantians, canal central em etapas e núcleo dourado.
  const eixo = [[300, 440, 338], [300, 338, 252], [300, 252, 100]];
  const eixoSvg = eixo.map(([x, a, b], k) => `<path class="kt-mer-eixo${reino > k ? " on" : ""}" d="M${x} ${a}L${x} ${b}"/>`).join("");
  const dantSvg = DANTIANS.map((d, k) => {
    const on = reino > k;
    const b = brilhoDantian(d.id, nivel);
    const nucleo = d.id === "inferior" && nivel >= 8
      ? `<circle class="kt-mer-nucleo-halo" r="${(11 + (nivel - 8) * 2.2).toFixed(1)}"/><circle class="kt-mer-nucleo" r="${(6 + (nivel - 8) * 1.2).toFixed(1)}"/>` : "";
    return `<g class="kt-mer-dantian" data-d="${d.id}" data-aceso="${on ? 1 : 0}" data-nome="${d.nome}" transform="translate(${d.x} ${d.y})" style="--b:${b.toFixed(2)}">
      <circle class="kt-mer-dt-bruma" r="${d.r * 2.6}" fill="url(#kt-g-aura-${uid})"/><circle class="kt-mer-dt-anel" r="${d.r}"/><circle class="kt-mer-dt-anel2" r="${d.r * 0.62}"/>
      <path class="kt-mer-dt-onda" d="M0 ${-d.r * 0.62}a${d.r * 0.31} ${d.r * 0.31} 0 0 1 0 ${d.r * 0.62}a${d.r * 0.31} ${d.r * 0.31} 0 0 0 0 ${d.r * 0.62}a${d.r * 0.62} ${d.r * 0.62} 0 0 1 0 ${-d.r * 1.24}Z"/>
      ${nucleo}<circle class="kt-mer-dt-hit" r="${d.r + 4}"/></g>`;
  }).join("");

  const raios = DANTIANS.map(d => {
    const lin = Array.from({ length: 16 }, (_, k) => `<path d="M${d.r + 4} -1.6L${(k % 2 ? 62 : 108) * (d.id === "medio" ? 0.85 : 1)} 0L${d.r + 4} 1.6Z" transform="rotate(${k * 22.5})"/>`).join("");
    return `<g class="kt-mer-raios" transform="translate(${d.x} ${d.y})"><g class="kt-mer-gira">${lin}</g></g>`;
  }).join("");

  // Chama: labaredas sobem dos dantians acesos e dos nós acesos (no máximo 40), com brasas soltas.
  const LABAREDA = "M0 0C-5 -4 -6 -11 -2 -18C-1 -12 2 -12 1 -20C5 -14 6 -6 0 0Z";
  const chamas = [];
  DANTIANS.forEach((d, k) => {
    if ( reino <= k ) return;
    for ( let j = 0; j < 7; j++ ) {
      const x = d.x + (j - 3) * d.r * 0.42, esc2 = (2.7 - Math.abs(j - 3) * 0.4).toFixed(2);
      chamas.push(`<g transform="translate(${x.toFixed(1)} ${(d.y - d.r * 0.55).toFixed(1)}) scale(${esc2})"><path class="kt-mer-labareda" d="${LABAREDA}" style="--d:${(j * 0.17 + k * 0.29).toFixed(2)}s"/></g>`);
    }
  });
  const passo = Math.max(1, Math.ceil(acesas.length / 40));
  acesas.filter((_, i) => i % passo === 0).forEach((no, i) => {
    chamas.push(`<g transform="translate(${no.x} ${no.y - 5}) scale(1.6)"><path class="kt-mer-labareda" d="${LABAREDA}" style="--d:${((no.n * 0.23) % 1.2).toFixed(2)}s"/></g>`);
    if ( i % 2 === 0 ) chamas.push(`<circle class="kt-mer-brasa" cx="${no.x + ((no.n % 5) - 2) * 2}" cy="${no.y - 6}" r="1.3" style="--d:${((no.n * 0.41) % 2.4).toFixed(2)}s;--dx:${((no.n % 7) - 3) * 3}px"/>`);
  });

  const fumaca = DANTIANS.map(d => `<ellipse cx="${d.x}" cy="${d.y}" rx="${d.r * 4.6}" ry="${d.r * 3}"/>`).join("")
    + `<ellipse cx="300" cy="420" rx="70" ry="48"/><ellipse cx="300" cy="170" rx="46" ry="60"/>`;

  const brilho = Math.min(1, nivel / 10);
  const stop = (o, c, a, k = "") => `<stop ${k ? `class="${k}" ` : ""}offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`;
  const filtro = (id, regiao, freq, escala, dur, oct = 2, valores = null) => `<filter id="kt-f-${id}-${uid}" ${regiao}>
    <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${oct}" seed="4" result="r">${valores
      ? `<animate attributeName="baseFrequency" values="${valores}" dur="${dur}" calcMode="${opcoes.discreto === false ? "linear" : (id === "rio" ? "linear" : "discrete")}" repeatCount="indefinite"/>` : ""}</feTurbulence>
    <feDisplacementMap in="SourceGraphic" in2="r" scale="${escala}" xChannelSelector="R" yChannelSelector="G"/></filter>`;

  return `<svg class="kt-mer kt-mer-svg" data-fluxo="${fluxo}" data-nivel="${nivel}" data-reino="${reino}" viewBox="0 14 ${L_VB} ${A_VB - 28}"
    preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" style="--kt-aura:${cor};--kt-brilho:${brilho.toFixed(2)};
    --kt-f-irritado:url(#kt-f-irritado-${uid});--kt-f-chama:url(#kt-f-chama-${uid});--kt-f-raios:url(#kt-f-raios-${uid});--kt-f-rio:url(#kt-f-rio-${uid})">
  <defs>
    <linearGradient id="kt-g-corpo-${uid}" x1="0" y1="0" x2="0" y2="1">${stop(0, "#1b2523", 1)}${stop(0.55, "#121918", 1)}${stop(1, "#0c1110", 1)}</linearGradient>
    <radialGradient id="kt-g-aura-${uid}" cx="0.5" cy="0.5" r="0.5">${stop(0, "#fff", 1, "ga")}${stop(0.35, "#fff", 0.45, "ga")}${stop(1, "#fff", 0, "ga")}</radialGradient>
    <linearGradient id="kt-g-raio-${uid}" x1="0" y1="0" x2="1" y2="0">${stop(0, "#fff", 0.95)}${stop(1, "#fff", 0)}</linearGradient>
    <pattern id="kt-p-onda-${uid}" width="36" height="18" patternUnits="userSpaceOnUse"><g class="kt-mer-onda">
      ${[[0, 0], [36, 0], [18, 9], [0, 18], [36, 18]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="18"/><circle r="12.5"/><circle r="7"/></g>`).join("")}</g></pattern>
    <radialGradient id="kt-g-mascara-${uid}" cx="0.5" cy="1" r="0.5" gradientTransform="translate(0 0)">${stop(0, "#fff", 1)}${stop(0.7, "#fff", 0.35)}${stop(1, "#fff", 0)}</radialGradient>
    <mask id="kt-m-onda-${uid}" maskUnits="userSpaceOnUse" x="-200" y="660" width="${L_VB + 400}" height="160"><ellipse cx="300" cy="800" rx="330" ry="150" fill="url(#kt-g-mascara-${uid})"/></mask>
    ${filtro("irritado", 'x="-8%" y="-8%" width="116%" height="116%"', "0.06 0.06", 3.4, "0.42s", 2, "0.05 0.06;0.09 0.05;0.06 0.1;0.1 0.08;0.05 0.09;0.08 0.05")}
    ${filtro("chama", 'x="-10%" y="-10%" width="120%" height="120%"', "0.02 0.09", 8, "0.9s", 2, "0.02 0.09;0.028 0.075;0.018 0.1;0.03 0.085;0.022 0.11;0.026 0.08")}
    ${filtro("raios", 'x="-10%" y="-10%" width="120%" height="120%"', "0.09 0.09", 11, "0.5s", 2, "0.09 0.09;0.13 0.07;0.07 0.12;0.11 0.1;0.15 0.08;0.08 0.14;0.12 0.06")}
    ${filtro("rio", 'x="-10%" y="-10%" width="120%" height="120%"', "0.007 0.018", 10, "12s", 1, "0.007 0.018;0.011 0.024;0.008 0.02;0.012 0.016;0.007 0.018")}
    <filter id="kt-f-fumaca-${uid}" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="3" seed="2" result="r">
      <animate attributeName="baseFrequency" values="0.012 0.02;0.016 0.026;0.011 0.018;0.012 0.02" dur="22s" repeatCount="indefinite"/></feTurbulence>
      <feDisplacementMap in="SourceGraphic" in2="r" scale="70" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="7"/></filter>
    ${defs.join("")}
  </defs>

  <g class="kt-mer-enso"><circle cx="300" cy="400" r="318"/><circle cx="300" cy="400" r="330"/></g>
  <rect class="kt-mer-ondas" x="-200" y="660" width="${L_VB + 400}" height="160" fill="url(#kt-p-onda-${uid})" mask="url(#kt-m-onda-${uid})"/>
  <ellipse class="kt-mer-brilho-geral" cx="300" cy="400" rx="${230 + brilho * 90}" ry="${300 + brilho * 90}" fill="url(#kt-g-aura-${uid})"/>

  <g class="kt-mer-corpo">
    <g class="kt-mer-borda"><path d="${formaDoCorpo()}" stroke-width="5"/>${bracosSvg("", 5)}<ellipse cx="300" cy="112" rx="30" ry="38" stroke-width="5"/></g>
    <g class="kt-mer-miolo-corpo" fill="url(#kt-g-corpo-${uid})"><path d="${formaDoCorpo()}"/>${bracosSvg("", 0)}<ellipse cx="300" cy="112" rx="30" ry="38"/></g>
    <g class="kt-mer-detalhes"><path d="M284 124q8 5 16 0M300 118l-2 18q2 3 4 0"/><path d="M290 106q-6 -5 -10 0M310 106q6 -5 10 0"/></g>
  </g>

  <g class="kt-mer-canais">${bases.join("")}</g>
  ${eixoSvg}
  <g class="kt-mer-fumaca" filter="url(#kt-f-fumaca-${uid})">${fumaca}</g>
  <g class="kt-mer-vivo">
    <g class="kt-mer-halos">${halos.join("")}</g>
    <g class="kt-mer-fios">${fios.join("")}</g>
    <g class="kt-mer-corre">${corre.join("")}</g>
  </g>
  <g class="kt-mer-bloom"><g class="kt-mer-fios">${fios.join("")}</g></g>
  <g class="kt-mer-dantians">${dantSvg}</g>
  <g class="kt-mer-todos-raios" fill="url(#kt-g-raio-${uid})">${raios}</g>
  <g class="kt-mer-chamas">${chamas.join("")}</g>
  <g class="kt-mer-nos">${nos.join("")}</g>
</svg>`;
}

/* -------------------------------------------- */
/*  Tela (só roda dentro do Foundry)            */
/* -------------------------------------------- */

const ROMANO = ["", "I", "II", "III"];
export const SELO = `<svg class="kt-mer-selo" viewBox="0 0 40 40" aria-hidden="true"><rect x="2" y="2" width="36" height="36" rx="3"/><g><circle cx="20" cy="20" r="11"/>
  <path d="M20 9a5.5 5.5 0 0 1 0 11a5.5 5.5 0 0 0 0 11"/><circle cx="20" cy="14.5" r="1.4"/><circle cx="20" cy="25.5" r="1.4"/></g></svg>`;

function criarClasse() {
  const { ApplicationV2 } = foundry.applications.api;
  const api = () => game.modules.get(ID).api;
  const enriquecer = (html, rel) => foundry.applications.ux.TextEditor.implementation.enrichHTML(html, { relativeTo: rel });

  return class MapaMeridianos extends ApplicationV2 {
    constructor(actor, options = {}) {
      super({ id: `kara-tur-meridianos-${actor.id}`, ...options });
      this.actor = actor;
      this.selecionada = null;
      this._nomes = null;
    }

    static DEFAULT_OPTIONS = {
      classes: ["kara-tur", "kt-mer-janela"],
      window: { icon: "fas fa-spa", resizable: true },
      position: { width: 1120, height: 880 },
      actions: {
        aprender: MapaMeridianos.acaoAprender,
        receber: MapaMeridianos.acaoReceber,
        painel: MapaMeridianos.acaoPainel,
        fluxo: MapaMeridianos.acaoFluxo
      }
    };

    get title() { return `Mapa dos Meridianos: ${this.actor.name}`; }

    get aura() { return limparAura(this.actor.getFlag(ID, "aura")); }

    async _renderHTML() {
      this._nomes ??= await this.#carregarNomes();
      const e = this.#estado();
      const a = this.aura;
      const linha = e.linha;
      const edit = this.actor.isOwner;
      const chips = Object.entries(FLUXOS).map(([k, v]) => `<button type="button" class="kt-mer-chip${k === a.fluxo ? " ativo" : ""}" data-action="fluxo" data-fluxo="${k}"
        data-tooltip="${v.dica}" ${edit ? "" : "disabled"}><i class="kt-mer-chip-icone" data-f="${k}"></i>${v.nome}</button>`).join("");
      const topo = e.nivel
        ? `<div class="kt-mer-ficha"><span class="kt-mer-reino">Reino ${ROMANO[e.reino]}</span><strong>${REINOS[e.reino]}</strong></div>
           <div class="kt-mer-ficha"><span>${e.nivel}º nível</span><strong>${linha.nome}</strong></div>
           <div class="kt-mer-ficha"><span>Ki</span><strong>${e.ki.value ?? 0} / ${e.ki.max ?? 0}</strong></div>
           <div class="kt-mer-ficha"><span>CD de Cultivo</span><strong>${e.cd ?? "—"}</strong></div>
           <div class="kt-mer-ficha kt-mer-escolhas ${e.restam <= 0 ? "zero" : ""}"><span>Escolhas restantes</span><strong>${Math.max(0, e.restam)}</strong></div>`
        : `<div class="kt-mer-ficha kt-mer-larga"><span>Cultivo</span><strong>Os canais ainda dormem. Defina o nível de Cultivo no Painel.</strong></div>`;
      const receber = e.faltamAuto.length && edit
        ? `<button type="button" class="kt-mer-botao" data-action="receber"><i class="fas fa-download"></i> Receber fundamentos (${e.faltamAuto.length})</button>` : "";
      const parado = game.settings.get(ID, "mapaSemMovimento") ? " kt-mer-parado" : "";
      return `<div class="kt-mer-app${parado}" data-fluxo="${a.fluxo}" style="--kt-aura:${a.cor}">
        <header class="kt-mer-topo">${topo}<div class="kt-mer-acoes">${receber}
          <button type="button" class="kt-mer-botao" data-action="painel"><i class="fas fa-list"></i> Painel em lista</button></div></header>
        <div class="kt-mer-corpo">
          <div class="kt-mer-palco">${montarSvg(e, a, { uid: this.actor.id, selecionada: this.selecionada })}
            <div class="kt-mer-titulo" aria-hidden="true">Mapa dos Meridianos</div>${SELO}
            <div class="kt-mer-dica" hidden></div>
            <ul class="kt-mer-legenda">${Object.entries(TIPOS).map(([k, v]) => `<li><svg viewBox="-11 -11 22 22"><path d="${FORMA[k]}" fill-rule="evenodd"/></svg>${v}</li>`).join("")}</ul>
          </div>
          <aside class="kt-mer-lateral"></aside>
        </div>
        <footer class="kt-mer-aura">
          <label class="kt-mer-cor"><span>Cor do Ki</span><input type="color" name="cor" value="${a.cor}" ${edit ? "" : "disabled"}></label>
          <div class="kt-mer-fluxos" role="group" aria-label="Fluxo do Ki">${chips}</div>
        </footer>
      </div>`;
    }

    _replaceHTML(result, content) {
      content.innerHTML = result;
      const raiz = content.querySelector(".kt-mer-app");
      const svg = raiz.querySelector("svg.kt-mer");
      const reduz = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if ( reduz ) svg.pauseAnimations?.();
      svg.addEventListener("click", ev => { const g = ev.target.closest(".kt-mer-no"); if ( g ) this.selecionar(Number(g.dataset.n)); });
      svg.addEventListener("keydown", ev => {
        const g = ev.target.closest?.(".kt-mer-no");
        if ( g && (ev.key === "Enter" || ev.key === " ") ) { ev.preventDefault(); this.selecionar(Number(g.dataset.n)); }
      });
      svg.addEventListener("pointerover", ev => this.#dica(ev.target.closest(".kt-mer-no, .kt-mer-dantian")));
      svg.addEventListener("pointerout", ev => { if ( !ev.relatedTarget?.closest?.(".kt-mer-no, .kt-mer-dantian") ) this.#dica(null); });
      svg.addEventListener("focusin", ev => this.#dica(ev.target.closest?.(".kt-mer-no")));
      svg.addEventListener("focusout", () => this.#dica(null));
      const cor = raiz.querySelector('input[name="cor"]');
      cor?.addEventListener("input", () => { this.#aplicarAura({ cor: cor.value }); this.#salvarDepois(); });
      cor?.addEventListener("change", () => this.#salvar());
      if ( this._vista ) this.#pintar(this._vista);
      this.#mostrar(this.selecionada);
    }

    /** Estado do Cultivo com os nomes das artes. */
    #estado() {
      const e = api().estadoCultivo(this.actor);
      for ( const a of e.artes ) a.nome = a.item?.name ?? this._nomes?.get(a.n) ?? `Arte ${a.n}`;
      return e;
    }

    async #carregarNomes() {
      const pack = game.packs.get(PACK_ARTES);
      const idx = await pack?.getIndex({ fields: [`flags.${ID}.arte`] });
      return new Map((idx ?? []).map(i => [i.flags?.[ID]?.arte, i.name]).filter(([n]) => n));
    }

    /** Muda cor e fluxo (a escolha fica na janela até ser gravada), sem refazer a tela. */
    #aplicarAura(parcial) {
      const a = limparAura({ ...(this._vista ?? this.aura), ...parcial });
      this._vista = a;
      this._sujo = true;
      this.#pintar(a);
    }

    #pintar(a) {
      const raiz = this.element?.querySelector(".kt-mer-app");
      if ( !raiz ) return;
      raiz.style.setProperty("--kt-aura", a.cor);
      raiz.dataset.fluxo = a.fluxo;
      const svg = raiz.querySelector("svg.kt-mer");
      svg.style.setProperty("--kt-aura", a.cor);
      svg.dataset.fluxo = a.fluxo;
      raiz.querySelectorAll(".kt-mer-chip").forEach(c => c.classList.toggle("ativo", c.dataset.fluxo === a.fluxo));
      const campo = raiz.querySelector('input[name="cor"]');
      if ( campo && campo.value !== a.cor ) campo.value = a.cor;
    }

    #salvarDepois() {
      clearTimeout(this._tSalvar);
      this._tSalvar = setTimeout(() => this.#salvar(), 600);
    }

    async #salvar() {
      clearTimeout(this._tSalvar);
      if ( !this.actor.isOwner || !this._sujo ) return;
      this._sujo = false;
      await this.actor.setFlag(ID, "aura", { ...this._vista });
    }

    #dica(alvo) {
      const dica = this.element?.querySelector(".kt-mer-dica");
      if ( !dica ) return;
      if ( !alvo ) { dica.hidden = true; return; }
      let html;
      if ( alvo.classList.contains("kt-mer-dantian") ) {
        html = `<strong>${alvo.dataset.nome}</strong><span>${alvo.dataset.aceso === "1" ? "Aceso" : "Dormente"}</span>`;
      } else {
        const n = Number(alvo.dataset.n);
        const nome = this.element.querySelector(`.kt-mer-no[data-n="${n}"]`)?.getAttribute("aria-label")?.split(",")[0] ?? `Arte ${n}`;
        html = `<strong>${esc(nome)}</strong><span>${TIPOS[alvo.dataset.tipo]} · ${Math.ceil(n / 10)}º nível</span>`;
      }
      dica.innerHTML = html;
      dica.hidden = false;
      const palco = dica.parentElement.getBoundingClientRect();
      const r = alvo.getBoundingClientRect();
      const x = r.left + r.width / 2 - palco.left;
      dica.style.left = `${Math.min(Math.max(x, 70), palco.width - 70)}px`;
      dica.style.top = `${r.top - palco.top - 8}px`;
    }

    selecionar(n) {
      this.selecionada = n;
      this.element.querySelectorAll(".kt-mer-no.sel").forEach(g => g.classList.remove("sel"));
      this.element.querySelector(`.kt-mer-no[data-n="${n}"]`)?.classList.add("sel");
      return this.#mostrar(n);
    }

    /** Painel lateral: texto da arte (do compêndio), estado e botão de aprender. */
    async #mostrar(n) {
      const lateral = this.element?.querySelector(".kt-mer-lateral");
      if ( !lateral ) return;
      if ( !n ) {
        lateral.innerHTML = `<div class="kt-mer-vazio"><h3>Os canais do Ki</h3>
          <p>Cada nó do mapa é uma arte do Cultivo. Passe o mouse para ver o nome e toque num nó para ler a arte.</p>
          <p>Nós acesos são artes que você já domina. Os que pulsam podem ser aprendidos agora, e os apagados pedem um nível mais alto.
          Quando dois nós seguidos de um canal se acendem, o Ki passa a correr entre eles.</p>
          <p>O Reino acende os dantians: o inferior no Refinamento Corporal, o médio na Fundação Espiritual e o superior no Núcleo Dourado.</p></div>`;
        return;
      }
      const token = (this._token = (this._token ?? 0) + 1);
      const e = this.#estado();
      const a = e.artes[n - 1];
      const pack = game.packs.get(PACK_ARTES);
      let doc = a.item;
      doc ??= await pack?.getDocument(api().idArte(n));
      const desc = await enriquecer(doc?.system?.description?.value ?? "", this.actor);
      if ( token !== this._token ) return;
      const pendente = e.faltamAuto.includes(n);
      const edit = this.actor.isOwner;
      let situacao, botao = "";
      if ( a.aprendida ) situacao = "Aprendida";
      else if ( a.disponivel ) {
        situacao = "Disponível: custa 1 escolha";
        const semEscolha = e.restam <= 0 && !game.user.isGM;
        botao = edit ? `<button type="button" class="kt-mer-botao kt-mer-aprender" data-action="aprender" data-n="${n}" ${semEscolha ? "disabled" : ""}>
          <i class="fas fa-graduation-cap"></i> Aprender</button>${semEscolha ? `<p class="kt-mer-aviso">Sem escolhas restantes. O Mestre pode conceder artes extras.</p>` : ""}` : "";
      } else if ( pendente ) situacao = "Fundamento automático: receba-o pelo botão do topo";
      else situacao = `Trancada: exige o ${a.nivel}º nível de Cultivo (${NIVEIS[a.nivel - 1].nome})`;
      const auto = a.automatica ? ` · Fundamento automático` : "";
      lateral.innerHTML = `<article class="kt-mer-arte" data-estado="${a.aprendida ? "acesa" : a.disponivel ? "disponivel" : pendente ? "pendente" : "trancada"}">
        <header>${doc?.img ? `<img src="${doc.img}" alt="">` : ""}<div><h3>${String(n).padStart(2, "0")} · ${esc(a.nome)}</h3>
          <p class="kt-mer-meta">${tipoDaArte(n)} · ${a.nivel}º nível${auto}</p><p class="kt-mer-meta">${canalDaArte(n)}</p></div></header>
        <p class="kt-mer-situacao">${situacao}</p>${botao}
        <div class="kt-mer-texto">${desc}</div></article>`;
    }

    /** Reage a mudanças do ator e dos itens, sem refazer a tela por uma troca só de aura. */
    reagir(auraSomente = false) {
      if ( auraSomente ) {
        if ( this._sujo ) return;
        this._vista = this.aura;
        return this.#pintar(this._vista);
      }
      clearTimeout(this._tRender);
      this._tRender = setTimeout(() => { if ( this.rendered ) this.render(); }, 60);
    }

    async _onClose(options) {
      clearTimeout(this._tRender);
      if ( this._sujo ) await this.#salvar();
      return super._onClose(options);
    }

    static async acaoAprender(ev, alvo) {
      const n = Number(alvo.dataset.n);
      alvo.disabled = true;
      await api().aprenderArtes(this.actor, [n]);
      alvo.disabled = false;
    }

    static async acaoReceber() { await api().receberFundamentos(this.actor); }

    static acaoPainel() { api().abrirPainel(this.actor); }

    static acaoFluxo(ev, alvo) {
      if ( !this.actor.isOwner ) return;
      this.#aplicarAura({ fluxo: alvo.dataset.fluxo });
      this.#salvar();
    }
  };
}

let Classe = null;

export function abrirMeridianos(actor) {
  if ( !actor ) return ui.notifications.warn("Selecione um personagem.");
  Classe ??= criarClasse();
  const app = foundry.applications.instances.get(`kara-tur-meridianos-${actor.id}`) ?? new Classe(actor);
  return app.render({ force: true });
}

/* -------------------------------------------- */
/*  Ligações com o resto do módulo              */
/* -------------------------------------------- */

function abertas(actorId) {
  if ( !Classe ) return [];
  return [...foundry.applications.instances.values()].filter(a => a instanceof Classe && a.actor.id === actorId);
}

function botaoNaFicha(sheet, html) {
  const raiz = html instanceof HTMLElement ? html : sheet.element;
  const grupo = raiz?.querySelector(".kt-ki-grupo .kt-botoes");
  if ( !grupo || grupo.querySelector(".kt-mer-abrir") ) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "config-button unbutton kt-mer-abrir";
  b.dataset.tooltip = "Mapa dos Meridianos";
  b.setAttribute("aria-label", "Mapa dos Meridianos");
  b.innerHTML = '<i class="fas fa-spa" inert></i>';
  b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); abrirMeridianos(sheet.document); });
  grupo.append(b);
}

function botaoNoPainel(app, el) {
  if ( !el?.classList?.contains("kt-painel") || !app.actor ) return;
  const conteudo = el.querySelector(".window-content");
  if ( !conteudo || conteudo.querySelector(".kt-mer-atalho") ) return;
  const d = document.createElement("div");
  d.className = "kt-mer-atalho";
  d.innerHTML = '<button type="button"><i class="fas fa-spa"></i> Mapa dos Meridianos</button>';
  d.querySelector("button").addEventListener("click", ev => { ev.preventDefault(); abrirMeridianos(app.actor); });
  conteudo.prepend(d);
}

if ( typeof Hooks !== "undefined" ) {
  Hooks.once("init", () => {
    game.settings.register(ID, "mapaSemMovimento", {
      name: "Mapa dos Meridianos sem animação",
      hint: "Deixa o Mapa dos Meridianos parado: sem tremor, labaredas, raios ou correnteza. Vale só para este computador.",
      scope: "client", config: true, type: Boolean, default: false
    });
  });
  Hooks.once("ready", () => {
    const mod = game.modules.get(ID);
    if ( !mod ) return;
    mod.api ??= {};
    mod.api.abrirMeridianos = abrirMeridianos;

    // Registrados aqui, depois do hook de kara-tur.mjs, para o botão entrar depois do medidor.
    Hooks.on("renderCharacterActorSheet", (sheet, html) => {
      try { botaoNaFicha(sheet, html); } catch(err) { console.error("Kara-Tur | botão dos meridianos", err); }
    });
    // O Painel do Cultivo já traz o botão do Mapa no topo (kara-tur.mjs).
    Hooks.on("updateActor", (actor, changes) => {
      const apps = abertas(actor.id);
      if ( !apps.length ) return;
      const k = changes.flags?.[ID];
      const soAura = k && Object.keys(k).every(x => x === "aura" || x === "-=aura") && Object.keys(changes).every(x => ["flags", "_id", "_stats"].includes(x))
        && Object.keys(changes.flags).length === 1;
      for ( const app of apps ) app.reagir(!!soAura);
    });
    const porItem = item => {
      if ( !item.parent || !item.flags?.[ID]?.arte ) return;
      for ( const app of abertas(item.parent.id) ) app.reagir();
    };
    Hooks.on("createItem", porItem);
    Hooks.on("deleteItem", porItem);
    Hooks.on("updateItem", porItem);
  });
}
