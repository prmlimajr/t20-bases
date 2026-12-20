/**
 * Plantas baixas das bases, geradas para cada número de cômodos (3, 6, 9, 12 e 15) em três
 * variações inspiradas nas pranchas de exemplo: em L, com pátio central e com varanda.
 * Sem dependência do Foundry (testável com node).
 *
 * Coordenadas em metros (1 célula da grade = 1 m). O resultado:
 *   { largura, altura,
 *     comodos: [{ n, x, y, w, h, porta: { lado: "n"|"s"|"l"|"o", pos: 0..1 } }],
 *     areas:   [{ tipo: "corredor"|"patio"|"varanda"|"hall", x, y, w, h, rotulo? }],
 *     entrada: { x, y, dir: "n"|"s"|"l"|"o" } }
 * Os cômodos são as vagas numeradas de 1 a n; corredores, pátio e varanda não contam no limite.
 */

const RW = 4.4; // largura padrão de um cômodo
const RH = 4; // altura padrão de um cômodo
const C = 1.6; // largura de corredor

const arred = (v) => Math.round(v * 100) / 100;

function vaga(n, x, y, w, h, lado, pos = 0.5) {
	return { n, x: arred(x), y: arred(y), w: arred(w), h: arred(h), porta: { lado, pos } };
}
const area = (tipo, x, y, w, h, rotulo) => ({ tipo, x: arred(x), y: arred(y), w: arred(w), h: arred(h), ...(rotulo ? { rotulo } : {}) });

/* ---------------- Varanda: duas alas, corredor, varanda frontal ---------------- */

function varanda(n) {
	const cima = n <= 3 ? n : Math.ceil(n / 2);
	const baixo = n - cima;
	const colunas = Math.max(cima, baixo + 1);
	const largura = colunas * RW;
	const wCima = largura / cima;
	const comodos = [];
	let num = 1;
	for (let i = 0; i < cima; i++) comodos.push(vaga(num++, i * wCima, 0, wCima, RH, "s", i < cima / 2 ? 0.7 : 0.3));

	const yBaixo = RH + C;
	const hall = Math.floor(colunas / 2);
	let col = 0;
	for (let i = 0; i < baixo; i++) {
		if (col === hall) col++;
		comodos.push(vaga(num++, col * RW, yBaixo, RW, RH, "n", col < hall ? 0.7 : 0.3));
		col++;
	}
	const areas = [
		area("corredor", 0, RH, largura, C, "corredor"),
		area("hall", hall * RW, yBaixo, RW, RH),
		area("varanda", -0.6, yBaixo + RH, largura + 1.2, 1.8, "varanda")
	];
	return {
		largura,
		altura: yBaixo + RH + 1.8,
		comodos,
		areas,
		entrada: { x: arred(hall * RW + RW / 2), y: arred(yBaixo + RH + 1.8), dir: "n" }
	};
}

/* ---------------- Em L: ala superior e ala lateral à direita ---------------- */

function emL(n) {
	const ala = { 3: 3, 6: 3, 9: 5, 12: 6, 15: 7 }[n] ?? Math.ceil(n / 2);
	const lateral = n - ala;
	const larguraAla = Math.max(ala * RW, 2 * RW + C);
	const wCima = larguraAla / ala;
	const comodos = [];
	let num = 1;
	for (let i = 0; i < ala; i++) comodos.push(vaga(num++, i * wCima, 0, wCima, RH, "s", i === 0 ? 0.75 : 0.5));

	const areas = [area("corredor", 0, RH, larguraAla, C, "corredor")];
	let altura = RH + C;
	if (lateral > 0) {
		const esq = Math.ceil(lateral / 2);
		const dir = lateral - esq;
		const x0 = larguraAla - (2 * RW + C);
		const y0 = RH + C;
		const hEsq = RH;
		const hDir = dir ? (esq * RH) / dir : RH;
		for (let i = 0; i < esq; i++) {
			comodos.push(vaga(num++, x0, y0 + i * hEsq, RW, hEsq, "l"));
			if (i < dir) comodos.push(vaga(num++, x0 + RW + C, y0 + i * hDir, RW, hDir, "o"));
		}
		areas.push(area("corredor", x0 + RW, y0, C, esq * RH));
		altura = y0 + esq * RH;
	}
	// vestíbulo de entrada sob a ponta esquerda do corredor
	const vest = area("varanda", 0.6, RH + C, 2.6, 1.6);
	areas.push(vest);
	altura = Math.max(altura, RH + C + 1.6);
	return { largura: larguraAla, altura, comodos, areas, entrada: { x: arred(0.6 + 1.3), y: arred(RH + C + 1.6), dir: "n" } };
}

/* ---------------- Pátio: cômodos em U ao redor de um pátio ---------------- */

function patio(n) {
	const [cima, lado] = { 3: [1, 1], 6: [4, 1], 9: [5, 2], 12: [6, 3], 15: [7, 4] }[n] ?? [n - 2 * Math.floor(n / 3), Math.floor(n / 3)];
	const minimo = 2 * RW + 2 * C + 5;
	const largura = Math.max(cima * RW, minimo);
	const comodos = [];
	const areas = [];
	let num = 1;

	// ala superior (centralizada se tiver poucos cômodos; o resto da faixa é corredor)
	const wCima = Math.min(largura / cima, RW * 1.6);
	const x0 = (largura - wCima * cima) / 2;
	for (let i = 0; i < cima; i++) comodos.push(vaga(num++, x0 + i * wCima, 0, wCima, RH, "s"));
	if (x0 > 0.01) {
		areas.push(area("corredor", 0, 0, x0, RH));
		areas.push(area("corredor", x0 + wCima * cima, 0, largura - x0 - wCima * cima, RH));
	}
	areas.push(area("corredor", 0, RH, largura, C, "corredor"));

	// alas laterais com corredores internos
	const y0 = RH + C;
	const hLado = Math.max(RH * 0.85, 5 / lado);
	const alturaLado = lado * hLado;
	for (let i = 0; i < lado; i++) comodos.push(vaga(num++, 0, y0 + i * hLado, RW, hLado, "l"));
	for (let i = 0; i < lado; i++) comodos.push(vaga(num++, largura - RW, y0 + i * hLado, RW, hLado, "o"));
	areas.push(area("corredor", RW, y0, C, alturaLado));
	areas.push(area("corredor", largura - RW - C, y0, C, alturaLado));
	areas.push(area("patio", RW + C, y0, largura - 2 * (RW + C), alturaLado, "patio"));
	const altura = y0 + alturaLado;
	return { largura, altura, comodos, areas, entrada: { x: arred(largura / 2), y: arred(altura), dir: "n" } };
}

const GERADORES = { L: emL, patio, varanda };

/** Planta da variação para `n` cômodos (null se a base não tem cômodos). */
export function gerarPlanta(variacao, n) {
	if (!n || n < 1) return null;
	const gerar = GERADORES[variacao] ?? GERADORES.varanda;
	return gerar(n);
}
