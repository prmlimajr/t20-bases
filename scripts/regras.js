/**
 * Regras de bases (Arsenal dos Heróis, cap. 3), sem dependência do Foundry (testáveis com node).
 *
 * Uma base é um objeto simples guardado na configuração do mundo:
 *   { id, nome, grupo, descricao, imagem, tipo, porte, planta, visivel, fundada,
 *     periciaPadrao, ajusteSeguranca, aventura, ultimoRendimento,
 *     residentes: [{ id, nome }],
 *     comodos: { "<vaga>": { id, danificado, mobilias: [id], moradores: [actorId], imagem, notas } },
 *     gargulas, obras: [obra], historico: [{ quando, texto }] }
 *
 * Obra: qualquer gasto que o grupo paga junto.
 *   { id, tipo, vaga?, comodo?, mobilia?, tipoNovo?, custo, cd?, teste, pericia, bonus,
 *     responsavel: { actorId, nome } | null, contribuicoes: [{ actorId, nome, valor }],
 *     tentativas, criada }
 * Tipos com teste: fundacao, comodo, porte, reforma. Sem teste: reparo, mobilia, manutencao.
 * Valores em T$ inteiros. As moedas só saem das fichas quando a obra é concluída.
 */
import { PORTES, PORTE, TIPOS, COMODOS, MOBILIAS, PLANTAS, CUSTO } from "./dados.js";

export const MAX_HISTORICO = 200;
export const TIPOS_COM_TESTE = ["fundacao", "comodo", "porte", "reforma"];

/** Erro de regra: `codigo` vira a chave de tradução T20BS.Erros.<codigo>. */
export class ErroBase extends Error {
	constructor(codigo, dados = {}) {
		super(codigo);
		this.name = "ErroBase";
		this.codigo = codigo;
		this.dados = dados;
	}
}
const falha = (codigo, dados) => {
	throw new ErroBase(codigo, dados);
};

const inteiro = (v) => {
	const n = Math.floor(Number(v));
	return Number.isFinite(n) && n > 0 ? n : 0;
};
const clonar = (o) => JSON.parse(JSON.stringify(o));

/* ---------------- Base ---------------- */

export function novaBase(dados = {}, ctx) {
	return normalizarBase({
		id: ctx.gerarId(),
		nome: dados.nome || "Nova base",
		grupo: dados.grupo || "",
		descricao: dados.descricao || "",
		imagem: dados.imagem || "",
		tipo: dados.tipo,
		porte: dados.porte ?? 0,
		planta: dados.planta,
		visivel: dados.visivel ?? true,
		fundada: dados.fundada ?? true,
		historico: [{ quando: ctx.agora ?? Date.now(), texto: "Base registrada." }]
	});
}

/** Preenche campos ausentes e descarta valores inválidos. */
export function normalizarBase(b = {}) {
	const base = clonar(b);
	base.nome = String(base.nome ?? "Base");
	base.grupo = String(base.grupo ?? "");
	base.descricao = String(base.descricao ?? "");
	base.imagem = String(base.imagem ?? "");
	if (!TIPOS[base.tipo]) base.tipo = "residencia";
	base.porte = Math.min(PORTES.length - 1, Math.max(0, Math.floor(Number(base.porte) || 0)));
	if (!PLANTAS[base.planta]) base.planta = "varanda";
	base.visivel = base.visivel !== false;
	base.fundada = base.fundada !== false;
	base.periciaPadrao = String(base.periciaPadrao || "nobr");
	base.ajusteSeguranca = Math.floor(Number(base.ajusteSeguranca) || 0);
	base.aventura = inteiro(base.aventura);
	base.ultimoRendimento = Number.isFinite(base.ultimoRendimento) ? base.ultimoRendimento : -1;
	base.gargulas = inteiro(base.gargulas);
	// o mestre libera os jogadores para mover mobílias entre cômodos
	base.moverLiberado = !!base.moverLiberado;
	base.residentes = Array.isArray(base.residentes) ? base.residentes.filter((r) => r?.id) : [];
	base.obras = Array.isArray(base.obras) ? base.obras.filter((o) => o?.id) : [];
	for (const o of base.obras) {
		o.contribuicoes = Array.isArray(o.contribuicoes) ? o.contribuicoes : [];
		o.responsavel ??= null;
		o.bonus = Math.floor(Number(o.bonus) || 0);
		o.tentativas = inteiro(o.tentativas);
		o.aprovada = o.aprovada !== false;
	}
	base.historico = Array.isArray(base.historico) ? base.historico.slice(-MAX_HISTORICO) : [];
	const comodos = {};
	for (const [vaga, c] of Object.entries(base.comodos ?? {})) {
		if (!c || !COMODOS[c.id]) continue;
		comodos[vaga] = {
			id: c.id,
			danificado: !!c.danificado,
			mobilias: (Array.isArray(c.mobilias) ? c.mobilias : []).filter((m) => MOBILIAS[m] && !MOBILIAS[m].exterior),
			moradores: Array.isArray(c.moradores) ? c.moradores.slice(0, COMODOS[c.id].moradores ?? 0) : [],
			imagem: String(c.imagem ?? ""),
			notas: String(c.notas ?? "")
		};
	}
	base.comodos = comodos;
	return base;
}

export const porteDe = (base) => PORTES[base.porte];
export const capacidade = (base) => PORTES[base.porte].comodos;
export const manutencao = (base) => PORTES[base.porte].manutencao;
export const proximoPorte = (base) => PORTES[base.porte + 1] ?? null;

/** Custo e CD para ampliar ao próximo porte (null se já é suprema). */
export function ampliacao(base) {
	const prox = proximoPorte(base);
	if (!prox) return null;
	return { porte: base.porte + 1, nome: prox.nome, custo: prox.custo - porteDe(base).custo, cd: CUSTO.cdBase + prox.comodos };
}

/** Cômodos construídos que exigem o tipo atual da base: somem se ela for reformada para `tipoNovo`. */
export const perdidosNaReforma = (base, tipoNovo) =>
	construidos(base).filter((c) => COMODOS[c.id].pre?.tipo && COMODOS[c.id].pre.tipo !== tipoNovo);

/** Custo e CD de uma reforma (troca de tipo). */
export const reforma = (base) => ({ custo: Math.ceil(porteDe(base).custo / 2), cd: CUSTO.cdBase + capacidade(base) });

export const cdComodo = (base) => CUSTO.cdBase + capacidade(base);

/** Vagas de 1 até a capacidade do porte, com o cômodo de cada uma (ou null). */
export function vagas(base) {
	return Array.from({ length: capacidade(base) }, (_, i) => {
		const n = i + 1;
		return { n, comodo: base.comodos[n] ?? null, obra: obraNaVaga(base, n) };
	});
}

export const obraNaVaga = (base, vaga) => base.obras.find((o) => ["comodo", "reparo"].includes(o.tipo) && Number(o.vaga) === Number(vaga)) ?? null;

/** Cômodos construídos (danificados incluídos), com a vaga. */
export const construidos = (base) => Object.entries(base.comodos).map(([vaga, c]) => ({ vaga: Number(vaga), ...c }));

export const temComodo = (base, id) => construidos(base).some((c) => c.id === id);
const ativo = (base, id) => construidos(base).some((c) => c.id === id && !c.danificado);

export const vagasLivres = (base) => vagas(base).filter((v) => !v.comodo).length;

/* ---------------- Pré-requisitos ---------------- */

/** Motivos pelos quais o cômodo não pode ser construído agora (lista vazia = pode). */
export function faltasDoComodo(base, comodoId) {
	const def = COMODOS[comodoId];
	if (!def) return [{ codigo: "ComodoInvalido" }];
	const faltas = [];
	if (!def.repetivel && temComodo(base, comodoId)) faltas.push({ codigo: "JaConstruido" });
	if (!def.repetivel && base.obras.some((o) => o.tipo === "comodo" && o.comodo === comodoId)) faltas.push({ codigo: "JaEmObra" });
	if (def.pre?.tipo && base.tipo !== def.pre.tipo) faltas.push({ codigo: "TipoErrado", dados: { tipo: TIPOS[def.pre.tipo]?.nome ?? def.pre.tipo } });
	if (def.pre?.porte !== undefined && base.porte < def.pre.porte) faltas.push({ codigo: "PortePequeno", dados: { porte: PORTES[def.pre.porte].nome } });
	for (const req of def.pre?.comodos ?? []) {
		if (!temComodo(base, req)) faltas.push({ codigo: "FaltaComodo", dados: { comodo: COMODOS[req].nome } });
	}
	return faltas;
}

/** Catálogo de cômodos com a situação de cada um para esta base. */
export function catalogoComodos(base) {
	return Object.entries(COMODOS)
		.map(([id, def]) => ({ id, ...def, faltas: faltasDoComodo(base, id) }))
		.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Quantas mobílias cabem no cômodo da vaga. */
export const vagasMobilia = (comodo) => (comodo ? COMODOS[comodo.id].mobilias ?? 1 : 0);

export const maxGargulas = (base) => Math.max(0, base.porte - PORTE.basica);

/** Motivos pelos quais a mobília não pode ir para a vaga ("exterior" para a gárgula). */
export function faltasDaMobilia(base, vaga, mobiliaId) {
	const def = MOBILIAS[mobiliaId];
	if (!def) return [{ codigo: "MobiliaInvalida" }];
	const emObra = base.obras.filter((o) => o.tipo === "mobilia" && String(o.vaga) === String(vaga));
	if (def.exterior || vaga === "exterior") {
		if (!def.exterior) return [{ codigo: "SoNoInterior" }];
		const total = base.gargulas + emObra.length;
		return total >= maxGargulas(base) ? [{ codigo: "LimiteGargulas", dados: { max: maxGargulas(base) } }] : [];
	}
	const comodo = base.comodos[vaga];
	if (!comodo) return [{ codigo: "VagaVazia" }];
	const faltas = [];
	if (def.onde && !def.onde.includes(comodo.id)) faltas.push({ codigo: "ComodoErrado", dados: { onde: def.onde.map((c) => COMODOS[c].nome).join(", ") } });
	const ocupadas = comodo.mobilias.length + emObra.length;
	if (ocupadas >= vagasMobilia(comodo)) faltas.push({ codigo: "SemVagaMobilia" });
	if (comodo.mobilias.includes(mobiliaId) || emObra.some((o) => o.mobilia === mobiliaId)) faltas.push({ codigo: "MobiliaRepetida" });
	return faltas;
}

export function catalogoMobilias(base, vaga) {
	return Object.entries(MOBILIAS)
		.filter(([, def]) => (vaga === "exterior" ? def.exterior : !def.exterior))
		.map(([id, def]) => ({ id, ...def, faltas: faltasDaMobilia(base, vaga, id) }))
		.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/* ---------------- Segurança ---------------- */

/** Segurança da base (0 a 20) com as parcelas que a compõem. */
export function seguranca(base) {
	const partes = [];
	if (TIPOS[base.tipo].seguranca) partes.push({ rotulo: TIPOS[base.tipo].nome, valor: TIPOS[base.tipo].seguranca });
	const guarita = ativo(base, "guarita");
	for (const id of ["guarita", "casaGuarda", "quartoCapitao", "domoProtetor", "sistemaSeguranca"]) {
		if (!ativo(base, id)) continue;
		// casa da guarda e quarto do capitão aumentam o bônus da guarita
		if (["casaGuarda", "quartoCapitao"].includes(id) && !guarita) continue;
		partes.push({ rotulo: COMODOS[id].nome, valor: COMODOS[id].seguranca });
	}
	if (base.gargulas) partes.push({ rotulo: `${MOBILIAS.gargulaAnimada.nome} ×${base.gargulas}`, valor: base.gargulas * MOBILIAS.gargulaAnimada.seguranca });
	if (base.ajusteSeguranca) partes.push({ rotulo: "Ajuste do mestre", valor: base.ajusteSeguranca });
	const soma = partes.reduce((t, p) => t + p.valor, 0);
	return { total: Math.min(20, Math.max(0, soma)), partes };
}

/* ---------------- Obras ---------------- */

export const totalContribuido = (obra) => obra.contribuicoes.reduce((t, c) => t + inteiro(c.valor), 0);
export const faltaPagar = (obra) => Math.max(0, obra.custo - totalContribuido(obra));
export const obraPorId = (base, id) => base.obras.find((o) => o.id === id) ?? falha("ObraInexistente");

/** A obra pode ser rolada (com teste) ou paga (sem teste)? */
export function pronta(obra) {
	if (faltaPagar(obra) > 0 || obra.aprovada === false) return false;
	return obra.teste ? !!obra.responsavel : true;
}

/**
 * Abre uma obra. `pedido`: { tipo, vaga?, comodo?, mobilia?, tipoNovo? }.
 * @returns {{ base, obra }}
 */
export function iniciarObra(b, pedido, ctx) {
	const base = normalizarBase(b);
	const tipo = pedido?.tipo;
	const obra = {
		id: ctx.gerarId(),
		tipo,
		teste: TIPOS_COM_TESTE.includes(tipo),
		pericia: base.periciaPadrao,
		bonus: 0,
		responsavel: null,
		contribuicoes: [],
		tentativas: 0,
		// reforma é "a critério do mestre": aberta por um jogador, espera a aprovação
		aprovada: !(tipo === "reforma" && ctx.mestre === false),
		criada: ctx.agora ?? Date.now(),
		// quem abriu: pode desistir enquanto ninguém mais entrou com dinheiro ou teste
		criador: ctx.userId ?? null
	};
	if (!base.fundada && tipo !== "fundacao") falha("NaoFundada");
	const mesmoTipo = (t) => base.obras.some((o) => o.tipo === t);

	switch (tipo) {
		case "fundacao":
			if (base.fundada) falha("JaFundada");
			if (mesmoTipo("fundacao")) falha("ObraRepetida");
			Object.assign(obra, { custo: CUSTO.fundacao, cd: CUSTO.cdBase });
			break;
		case "comodo": {
			const vaga = inteiro(pedido.vaga);
			if (!vaga || vaga > capacidade(base)) falha("VagaInvalida");
			if (base.comodos[vaga] || obraNaVaga(base, vaga)) falha("VagaOcupada");
			const faltas = faltasDoComodo(base, pedido.comodo);
			if (faltas.length) falha(faltas[0].codigo, faltas[0].dados);
			Object.assign(obra, { vaga, comodo: pedido.comodo, custo: CUSTO.comodo, cd: cdComodo(base) });
			break;
		}
		case "porte": {
			const amp = ampliacao(base);
			if (!amp) falha("PorteMaximo");
			if (mesmoTipo("porte")) falha("ObraRepetida");
			Object.assign(obra, { custo: amp.custo, cd: amp.cd, porteNovo: amp.porte });
			break;
		}
		case "reforma": {
			if (!TIPOS[pedido.tipoNovo] || pedido.tipoNovo === base.tipo) falha("TipoInvalido");
			if (mesmoTipo("reforma")) falha("ObraRepetida");
			const r = reforma(base);
			Object.assign(obra, { tipoNovo: pedido.tipoNovo, custo: r.custo, cd: r.cd });
			break;
		}
		case "reparo": {
			const vaga = inteiro(pedido.vaga);
			const c = base.comodos[vaga];
			if (!c?.danificado) falha("NaoDanificado");
			if (obraNaVaga(base, vaga)) falha("ObraRepetida");
			Object.assign(obra, { vaga, comodo: c.id, custo: Math.ceil(CUSTO.comodo / 2) });
			break;
		}
		case "mobilia": {
			const vaga = pedido.vaga === "exterior" ? "exterior" : inteiro(pedido.vaga);
			const faltas = faltasDaMobilia(base, vaga, pedido.mobilia);
			if (faltas.length) falha(faltas[0].codigo, faltas[0].dados);
			Object.assign(obra, { vaga, mobilia: pedido.mobilia, custo: MOBILIAS[pedido.mobilia].preco });
			break;
		}
		case "manutencao":
			if (mesmoTipo("manutencao")) falha("ObraRepetida");
			Object.assign(obra, { custo: manutencao(base) });
			break;
		default:
			falha("ObraInvalida");
	}
	base.obras.push(obra);
	return { base, obra };
}

/** Uma contribuição por personagem: contribuir de novo substitui o valor anterior. */
export function contribuir(b, obraId, { actorId, nome, valor }, carteiraTS) {
	const base = normalizarBase(b);
	const obra = obraPorId(base, obraId);
	const v = inteiro(valor);
	if (!v) falha("ValorInvalido");
	const anterior = obra.contribuicoes.find((c) => c.actorId === actorId);
	const semEsta = totalContribuido(obra) - (anterior ? inteiro(anterior.valor) : 0);
	const restante = Math.max(0, obra.custo - semEsta);
	if (v > restante) falha("PassaDoCusto", { restante });
	if (carteiraTS !== undefined && v > carteiraTS) falha("SaldoInsuficiente", { nome, valor: v });
	if (anterior) anterior.valor = v;
	else obra.contribuicoes.push({ actorId, nome, valor: v });
	return base;
}

export function retirarContribuicao(b, obraId, actorId) {
	const base = normalizarBase(b);
	const obra = obraPorId(base, obraId);
	obra.contribuicoes = obra.contribuicoes.filter((c) => c.actorId !== actorId);
	return base;
}

export function assumirTeste(b, obraId, responsavel) {
	const base = normalizarBase(b);
	const obra = obraPorId(base, obraId);
	if (!obra.teste) falha("SemTeste");
	obra.responsavel = responsavel ? { actorId: responsavel.actorId, nome: responsavel.nome } : null;
	return base;
}

/** O mestre aprova uma obra que esperava a decisão dele (reforma pedida por jogador). */
export function aprovarObra(b, obraId) {
	const base = normalizarBase(b);
	obraPorId(base, obraId).aprovada = true;
	return base;
}

export function ajustarTeste(b, obraId, { pericia, bonus }) {
	const base = normalizarBase(b);
	const obra = obraPorId(base, obraId);
	if (!obra.teste) falha("SemTeste");
	if (pericia) obra.pericia = String(pericia);
	if (bonus !== undefined) obra.bonus = Math.floor(Number(bonus) || 0);
	return base;
}

/**
 * Troca a perícia padrão da base. Obras com teste ainda abertas que usavam a perícia padrão
 * anterior passam para a nova (as que o mestre ajustou à mão ficam como estão).
 */
export function definirPericiaPadrao(b, pericia) {
	const base = normalizarBase(b);
	const nova = String(pericia || "nobr");
	const antiga = base.periciaPadrao;
	base.periciaPadrao = nova;
	for (const o of base.obras) if (o.teste && o.pericia === antiga) o.pericia = nova;
	return base;
}

/**
 * Quem pode cancelar a obra: o mestre, sempre; quem a abriu, enquanto as contribuições e o
 * responsável pelo teste forem só dos próprios personagens. Manutenção e reforma aprovada só o mestre.
 * @param {{ mestre?: boolean, userId?: string, meus?: string[] }} quem  meus = ids dos personagens do usuário
 */
export function podeCancelar(obra, { mestre = false, userId = null, meus = [] } = {}) {
	if (mestre) return true;
	if (!obra || !userId || obra.criador !== userId) return false;
	if (obra.tipo === "manutencao") return false;
	const meu = (id) => meus.includes(id);
	return obra.contribuicoes.every((c) => meu(c.actorId)) && (!obra.responsavel || meu(obra.responsavel.actorId));
}

/** Desfaz uma obra aberta (nada foi cobrado ainda). Sem `quem`, não confere permissão. */
export function cancelarObra(b, obraId, quem) {
	const base = normalizarBase(b);
	const obra = obraPorId(base, obraId);
	if (quem && !podeCancelar(obra, quem)) falha("SemPermissaoCancelar");
	base.obras = base.obras.filter((o) => o.id !== obraId);
	return base;
}

const registrar = (base, texto, ctx) => {
	base.historico.push({ quando: ctx.agora ?? Date.now(), texto });
	base.historico = base.historico.slice(-MAX_HISTORICO);
};

/** Descrição curta do que a obra faz. */
export function descreverObra(base, obra) {
	switch (obra.tipo) {
		case "fundacao": return `Fundar ${base.nome}`;
		case "comodo": return `Construir ${COMODOS[obra.comodo]?.nome ?? "cômodo"} (vaga ${String(obra.vaga).padStart(2, "0")})`;
		case "porte": return `Ampliar para ${PORTES[obra.porteNovo]?.nome ?? "o próximo porte"}`;
		case "reforma": return `Reformar para ${TIPOS[obra.tipoNovo]?.nome ?? "outro tipo"}`;
		case "reparo": return `Reparar ${COMODOS[obra.comodo]?.nome ?? "cômodo"} (vaga ${String(obra.vaga).padStart(2, "0")})`;
		case "mobilia": return obra.vaga === "exterior"
			? `Instalar ${MOBILIAS[obra.mobilia]?.nome}`
			: `Instalar ${MOBILIAS[obra.mobilia]?.nome} em ${COMODOS[base.comodos[obra.vaga]?.id]?.nome ?? "cômodo"}`;
		case "manutencao": return `Manutenção de ${base.nome}`;
		default: return "Obra";
	}
}

/** Aplica o efeito de uma obra concluída com sucesso (ou paga). */
function aplicarObra(base, obra, ctx) {
	switch (obra.tipo) {
		case "fundacao":
			base.fundada = true;
			break;
		case "comodo": {
			const faltas = faltasDoComodo(base, obra.comodo).filter((f) => f.codigo !== "JaEmObra");
			if (faltas.length) falha(faltas[0].codigo, faltas[0].dados);
			if (base.comodos[obra.vaga]) falha("VagaOcupada");
			base.comodos[obra.vaga] = { id: obra.comodo, danificado: false, mobilias: [], moradores: [], imagem: "", notas: "" };
			break;
		}
		case "porte":
			base.porte = Math.min(PORTES.length - 1, base.porte + 1);
			break;
		case "reforma": {
			const perdidos = perdidosNaReforma(base, obra.tipoNovo);
			for (const c of perdidos) delete base.comodos[c.vaga];
			if (perdidos.length) registrar(base, `Reforma: ${perdidos.map((c) => `${COMODOS[c.id].nome} (vaga ${String(c.vaga).padStart(2, "0")})`).join(", ")} destruído(s).`, ctx);
			base.tipo = obra.tipoNovo;
			break;
		}
		case "reparo":
			if (base.comodos[obra.vaga]) base.comodos[obra.vaga].danificado = false;
			break;
		case "mobilia":
			if (obra.vaga === "exterior") base.gargulas += 1;
			else {
				const c = base.comodos[obra.vaga];
				if (!c) falha("VagaVazia");
				c.mobilias.push(obra.mobilia);
			}
			break;
		case "manutencao":
			base.aventura += 1;
			break;
	}
	registrar(base, `${descreverObra(base, obra)}: concluído.`, ctx);
}

/**
 * Resultado de um teste: 20 natural no d20 é sempre sucesso e 1 natural é sempre falha,
 * seja qual for o total. Fora isso, sucesso se o total alcança a CD.
 * @param {number|null} natural  face do d20 (null = só o total conta)
 * @returns {{ sucesso: boolean, automatico: boolean }}
 */
export function resultadoDoTeste(total, natural, cd) {
	const d = Number(natural);
	if (d === 20) return { sucesso: true, automatico: true };
	if (d === 1) return { sucesso: false, automatico: true };
	return { sucesso: Number(total) >= Number(cd), automatico: false };
}

/**
 * Conclui o teste de uma obra. Pagando ou não, as contribuições são gastas (regra: quem falha
 * tenta de novo gastando outra vez). Em caso de falha, a obra continua aberta e sem contribuições.
 * @returns {{ base, cobrancas: [{ actorId, nome, valor }], sucesso }}
 */
export function concluirTeste(b, obraId, total, ctx, natural = null) {
	const base = normalizarBase(b);
	const obra = obraPorId(base, obraId);
	if (!obra.teste) falha("SemTeste");
	if (!pronta(obra)) falha("ObraIncompleta");
	const cobrancas = obra.contribuicoes.map((c) => ({ ...c }));
	const { sucesso, automatico } = resultadoDoTeste(total, natural, obra.cd);
	obra.tentativas += 1;
	if (sucesso) {
		aplicarObra(base, obra, ctx);
		base.obras = base.obras.filter((o) => o.id !== obraId);
	} else {
		obra.contribuicoes = [];
		const motivo = automatico ? "1 natural" : `${total} contra CD ${obra.cd}`;
		registrar(base, `${descreverObra(base, obra)}: falhou no teste (${motivo}).`, ctx);
	}
	return { base, cobrancas, sucesso, automatico };
}

/** Paga uma obra sem teste (reparo, mobília, manutenção). */
export function pagarObra(b, obraId, ctx) {
	const base = normalizarBase(b);
	const obra = obraPorId(base, obraId);
	if (obra.teste) falha("PrecisaTeste");
	if (!pronta(obra)) falha("ObraIncompleta");
	const cobrancas = obra.contribuicoes.map((c) => ({ ...c }));
	aplicarObra(base, obra, ctx);
	base.obras = base.obras.filter((o) => o.id !== obraId);
	return { base, cobrancas };
}

/** Manutenção não paga: a cobrança é encerrada e um cômodo fica danificado. */
export function recusarManutencao(b, obraId, sorteio, ctx) {
	const base = normalizarBase(b);
	const obra = obraPorId(base, obraId);
	if (obra.tipo !== "manutencao") falha("ObraInvalida");
	base.obras = base.obras.filter((o) => o.id !== obraId);
	base.aventura += 1;
	const intactos = construidos(base).filter((c) => !c.danificado);
	let vaga = null;
	if (intactos.length) {
		const escolhido = intactos[Math.min(intactos.length - 1, Math.floor((Number(sorteio) || 0) * intactos.length))];
		vaga = escolhido.vaga;
		base.comodos[vaga].danificado = true;
		registrar(base, `Manutenção não paga: ${COMODOS[escolhido.id].nome} (vaga ${String(vaga).padStart(2, "0")}) foi danificado.`, ctx);
	} else registrar(base, "Manutenção não paga (nenhum cômodo para danificar).", ctx);
	return { base, vaga };
}

/* ---------------- Edição direta (mestre) ---------------- */

export function definirComodo(b, vaga, comodoId, ctx) {
	const base = normalizarBase(b);
	const n = inteiro(vaga);
	if (!n || n > capacidade(base)) falha("VagaInvalida");
	if (!comodoId) {
		const antigo = base.comodos[n];
		delete base.comodos[n];
		if (antigo) registrar(base, `${COMODOS[antigo.id].nome} (vaga ${String(n).padStart(2, "0")}) foi demolido.`, ctx);
		return base;
	}
	if (!COMODOS[comodoId]) falha("ComodoInvalido");
	const anterior = base.comodos[n];
	base.comodos[n] = { id: comodoId, danificado: false, mobilias: anterior?.mobilias ?? [], moradores: [], imagem: anterior?.imagem ?? "", notas: anterior?.notas ?? "" };
	base.comodos[n].mobilias = base.comodos[n].mobilias.filter((m) => !MOBILIAS[m].onde || MOBILIAS[m].onde.includes(comodoId)).slice(0, vagasMobilia(base.comodos[n]));
	registrar(base, `${COMODOS[comodoId].nome} colocado na vaga ${String(n).padStart(2, "0")} pelo mestre.`, ctx);
	return base;
}

export function editarComodo(b, vaga, { imagem, notas, danificado, moradores }) {
	const base = normalizarBase(b);
	const c = base.comodos[inteiro(vaga)];
	if (!c) falha("VagaVazia");
	if (imagem !== undefined) c.imagem = String(imagem);
	if (notas !== undefined) c.notas = String(notas);
	if (danificado !== undefined) c.danificado = !!danificado;
	if (moradores !== undefined) {
		const max = COMODOS[c.id].moradores ?? 0;
		const lista = [...new Set(moradores)].filter((id) => base.residentes.some((r) => r.id === id));
		if (lista.length > max) falha("MoradoresDemais", { max });
		c.moradores = lista;
	}
	return base;
}

/** Mobília colocada sem custo (encontrada em aventura ou dada pelo mestre). */
export function adicionarMobilia(b, vaga, mobiliaId, ctx) {
	const base = normalizarBase(b);
	const alvo = vaga === "exterior" ? "exterior" : inteiro(vaga);
	const faltas = faltasDaMobilia(base, alvo, mobiliaId);
	if (faltas.length) falha(faltas[0].codigo, faltas[0].dados);
	if (alvo === "exterior") base.gargulas += 1;
	else base.comodos[alvo].mobilias.push(mobiliaId);
	registrar(base, `${MOBILIAS[mobiliaId].nome} instalado pelo mestre.`, ctx);
	return base;
}

export function removerMobilia(b, vaga, mobiliaId, ctx) {
	const base = normalizarBase(b);
	if (vaga === "exterior") {
		base.gargulas = Math.max(0, base.gargulas - 1);
	} else {
		const c = base.comodos[inteiro(vaga)];
		if (!c) falha("VagaVazia");
		c.mobilias = c.mobilias.filter((m) => m !== mobiliaId);
	}
	registrar(base, `${MOBILIAS[mobiliaId]?.nome ?? "Mobília"} removido.`, ctx);
	return base;
}

/* ---------------- Ação entre aventuras ---------------- */

/*
 * Cada personagem faz uma ação de obra por vez: rolar o teste de fundar, construir um cômodo,
 * reformar (tipo ou cômodo) ou ampliar. Depois disso, só age de novo quando o mestre o liberar.
 * Registro: { [actorId]: { quando, texto, base } } (ausente = disponível).
 */

/** Obras cujo teste gasta a ação do personagem que rola. */
export const gastaAcao = (obra) => !!obra?.teste;

export const jaAgiu = (acoes, actorId) => !!acoes?.[actorId];

export function gastarAcao(acoes, actorId, { texto, base }, ctx) {
	return { ...(acoes ?? {}), [actorId]: { quando: ctx.agora ?? Date.now(), texto: String(texto ?? ""), base: String(base ?? "") } };
}

/** Libera um personagem (ou todos, sem `actorId`) para agir de novo. */
export function liberarAcao(acoes, actorId = null) {
	if (!actorId) return {};
	const novo = { ...(acoes ?? {}) };
	delete novo[actorId];
	return novo;
}

/* ---------------- Reforma de cômodo e mudança de mobília ---------------- */

const doisDig = (n) => String(n).padStart(2, "0");

/**
 * Motivos pelos quais o cômodo da vaga não pode ser demolido agora (lista vazia = pode).
 * Bloqueia: vaga vazia, obra em andamento ali (reparo ou mobília) e cômodos que dependem dele.
 */
export function faltasParaDemolir(base, vaga) {
	const n = inteiro(vaga);
	const c = base.comodos[n];
	if (!c) return [{ codigo: "VagaVazia" }];
	const faltas = [];
	if (obraNaVaga(base, n) || base.obras.some((o) => o.tipo === "mobilia" && String(o.vaga) === String(n))) faltas.push({ codigo: "ObraNaVaga" });
	// outro exemplar (suíte) mantém o pré-requisito
	const outroIgual = construidos(base).some((x) => x.id === c.id && x.vaga !== n);
	if (!outroIgual) {
		const dependentes = construidos(base).filter((x) => COMODOS[x.id].pre?.comodos?.includes(c.id));
		if (dependentes.length) faltas.push({ codigo: "TemDependente", dados: { comodos: dependentes.map((x) => COMODOS[x.id].nome).join(", ") } });
	}
	return faltas;
}

/**
 * Demole o cômodo da vaga (reforma de cômodo): a vaga fica livre para construir outro.
 * As mobílias que estavam nele se perdem; mova-as antes.
 * @returns {{ base, perdidas: string[] }}
 */
export function demolirComodo(b, vaga, ctx, quem = "") {
	const base = normalizarBase(b);
	const n = inteiro(vaga);
	const faltas = faltasParaDemolir(base, n);
	if (faltas.length) falha(faltas[0].codigo, faltas[0].dados);
	const c = base.comodos[n];
	delete base.comodos[n];
	const perdidas = c.mobilias.map((m) => MOBILIAS[m].nome);
	registrar(base, `${COMODOS[c.id].nome} (vaga ${doisDig(n)}) foi demolido${quem ? ` por ${quem}` : ""}${perdidas.length ? `; perdeu ${perdidas.join(", ")}` : ""}.`, ctx);
	return { base, perdidas };
}

/** Cômodos para onde a mobília da vaga `origem` pode ir, com os motivos dos que não podem. */
export function destinosDaMobilia(base, origem, mobiliaId) {
	const o = inteiro(origem);
	return construidos(base)
		.filter((c) => c.vaga !== o)
		.sort((a, b) => a.vaga - b.vaga)
		.map((c) => ({ vaga: c.vaga, id: c.id, nome: COMODOS[c.id].nome, faltas: faltasDaMobilia(base, c.vaga, mobiliaId) }));
}

/** Leva uma mobília de um cômodo para outro, respeitando os requisitos do destino. */
export function moverMobilia(b, origem, destino, mobiliaId, ctx, quem = "") {
	const base = normalizarBase(b);
	const de = inteiro(origem);
	const para = inteiro(destino);
	const c = base.comodos[de];
	if (!c || !c.mobilias.includes(mobiliaId)) falha("MobiliaAusente");
	if (!para || para === de) falha("VagaInvalida");
	const faltas = faltasDaMobilia(base, para, mobiliaId);
	if (faltas.length) falha(faltas[0].codigo, faltas[0].dados);
	c.mobilias = c.mobilias.filter((m) => m !== mobiliaId);
	base.comodos[para].mobilias.push(mobiliaId);
	registrar(base, `${MOBILIAS[mobiliaId].nome} levado de ${COMODOS[c.id].nome} (vaga ${doisDig(de)}) para ${COMODOS[base.comodos[para].id].nome} (vaga ${doisDig(para)})${quem ? ` por ${quem}` : ""}.`, ctx);
	return base;
}

/* ---------------- Residentes ---------------- */

export function adicionarResidente(b, { id, nome }) {
	const base = normalizarBase(b);
	if (!id) falha("ResidenteInvalido");
	if (!base.residentes.some((r) => r.id === id)) base.residentes.push({ id, nome });
	return base;
}

export function removerResidente(b, id) {
	const base = normalizarBase(b);
	base.residentes = base.residentes.filter((r) => r.id !== id);
	for (const c of Object.values(base.comodos)) c.moradores = c.moradores.filter((m) => m !== id);
	return base;
}

/* ---------------- Empreendimento ---------------- */

/** Bônus do teste de Inteligência do empreendimento (o atributo vem da ficha). */
export const bonusEmpreendimento = (base) => capacidade(base);

export function registrarRendimento(b, { nome, total, administrou }, ctx) {
	const base = normalizarBase(b);
	if (base.tipo !== "empreendimento") falha("NaoEmpreendimento");
	if (base.ultimoRendimento === base.aventura) falha("RendimentoUsado");
	base.ultimoRendimento = base.aventura;
	const valor = Math.max(0, Math.floor(Number(total) || 0)) * (administrou ? 2 : 1);
	registrar(base, `${nome} administrou o negócio: a base rendeu T$ ${valor}.`, ctx);
	return { base, valor };
}

/* ---------------- Benefícios dos residentes ---------------- */

/**
 * Benefícios numéricos que um residente recebe desta base, somados por alvo, e as fontes.
 * @returns {{ mudancas: [{ alvo, chave?, valor }], fontes: [{ origem, efeitos }] }}
 */
export function beneficiosDoResidente(base, actorId) {
	if (!base.fundada || !base.residentes.some((r) => r.id === actorId)) return { mudancas: [], fontes: [] };
	const fontes = [];
	const tipo = TIPOS[base.tipo];
	// cada efeito leva `fonte`: de onde ele vem (tipo, cômodo ou mobília), para a dica na tela
	const de = (fonte, lista) => (lista ?? []).map((e) => ({ ...e, fonte }));
	if (tipo.efeitos?.length) fontes.push({ origem: tipo.nome, efeitos: de(`${tipo.nome} (tipo da base)`, tipo.efeitos) });

	for (const c of construidos(base).sort((a, b) => a.vaga - b.vaga)) {
		if (c.danificado) continue;
		const def = COMODOS[c.id];
		if (def.moradores && !c.moradores.includes(actorId)) continue; // suíte: só quem dorme nela
		const ondeEsta = `${def.nome} (vaga ${String(c.vaga).padStart(2, "0")})`;
		const efeitos = de(ondeEsta, def.efeitos);
		for (const m of c.mobilias) {
			const mob = MOBILIAS[m];
			if (!valeParaMorador(mob, def, c, actorId)) continue;
			const daMobilia = `${mob.nome}, em ${ondeEsta}`;
			efeitos.push(...de(daMobilia, mob.efeitos), ...de(daMobilia, mob.porComodo?.[c.id]));
			if (mob.idolo && def.pericias?.length) efeitos.push({ alvo: "pericia", chave: def.pericias[0], valor: 1, fonte: daMobilia });
		}
		if (efeitos.length) fontes.push({ origem: def.nome, efeitos });
	}
	const suite = beneficioDaSuite(base, actorId);
	if (suite) fontes.push(suite);

	const somas = new Map();
	for (const f of fontes) {
		for (const e of f.efeitos) {
			const k = `${e.alvo}|${e.chave ?? ""}`;
			somas.set(k, (somas.get(k) ?? 0) + e.valor);
		}
	}
	const mudancas = [...somas.entries()].map(([k, valor]) => {
		const [alvo, chave] = k.split("|");
		return chave ? { alvo, chave, valor } : { alvo, valor };
	});
	return { mudancas, fontes };
}

/**
 * Mobília "só para moradores" (ex.: colchão, espelho na suíte) vale só para quem dorme no
 * cômodo. Em cômodo sem moradores (espelho na chapelaria) vale para todos os residentes.
 */
const valeParaMorador = (mob, def, c, actorId) => !mob.soMoradores || !def.moradores || c.moradores.includes(actorId);

/** Efeito de uso que a mobília dá no cômodo (o específico do cômodo vence o geral). */
export const usoDaMobilia = (mobiliaId, comodoId) => MOBILIAS[mobiliaId]?.usoPorComodo?.[comodoId] ?? MOBILIAS[mobiliaId]?.uso ?? null;

/** O benefício do cômodo já é aplicado pelo módulo (efeito, efeito de uso ou marcado como automático)? */
export const comodoAutomatico = (comodoId) => {
	const def = COMODOS[comodoId];
	return !!(def?.efeitos?.length || def?.uso || def?.automatico || comodoId === "suite");
};

/** O benefício da mobília, naquele cômodo, já é aplicado pelo módulo? */
export const mobiliaAutomatica = (mobiliaId, comodoId) => {
	const mob = MOBILIAS[mobiliaId];
	return !!(mob?.efeitos?.length || mob?.porComodo?.[comodoId] || usoDaMobilia(mobiliaId, comodoId) || mob?.automatico);
};

/**
 * Efeitos de uso (opções marcadas na hora de usar um ataque, perícia, magia etc.) que a base dá
 * ao residente: um por cômodo intacto que dá um (oficina de trabalho, sistema de segurança,
 * laboratório arcano) e um por mobília instalada que dá um (bigorna, retratos...).
 * @returns {{ chave, comodo?, mobilia?, icone, vaga, nome, descricao, tipos: string[],
 *   mudancas: {key, valor}[], pericias: string[]|"oficios"|null, custo: number|null }[]}
 */
export function efeitosDeUso(base, actorId) {
	if (!base.fundada || !base.residentes.some((r) => r.id === actorId)) return [];
	const lista = [];
	const item = (uso, extra) => ({
		...extra,
		descricao: uso.descricao,
		tipos: [...uso.tipos],
		mudancas: uso.mudancas.map((x) => ({ ...x })),
		pericias: Array.isArray(uso.pericias) ? [...uso.pericias] : (uso.pericias ?? null),
		custo: uso.custo ?? null
	});
	for (const c of construidos(base).sort((a, b) => a.vaga - b.vaga)) {
		if (c.danificado) continue;
		const def = COMODOS[c.id];
		const vaga = String(c.vaga).padStart(2, "0");
		if (def.uso) {
			lista.push(item(def.uso, { chave: `${c.vaga}:${c.id}`, comodo: c.id, icone: `comodos/${c.id}`, vaga: c.vaga, nome: `${def.nome} ${vaga}` }));
		}
		for (const m of c.mobilias) {
			const mob = MOBILIAS[m];
			const uso = usoDaMobilia(m, c.id);
			if (!uso) continue;
			if (!valeParaMorador(mob, def, c, actorId)) continue;
			lista.push(item(uso, { chave: `${c.vaga}:${m}`, mobilia: m, icone: `mobilias/${m}`, vaga: c.vaga, nome: `${mob.nome} (${def.nome} ${vaga})` }));
		}
	}
	return lista;
}

/** Suíte: +3 PV para quem dorme nela (uma vez, mesmo com mais de uma suíte). */
function beneficioDaSuite(base, actorId) {
	const suites = construidos(base).filter((c) => c.id === "suite" && !c.danificado && c.moradores.includes(actorId));
	if (!suites.length) return null;
	const vagas = suites.map((c) => String(c.vaga).padStart(2, "0")).join(", ");
	return { origem: COMODOS.suite.nome, efeitos: [{ alvo: "pv", valor: 3, fonte: `${COMODOS.suite.nome} (vaga ${vagas}), para quem dorme nela` }] };
}

/** Residentes de outras bases (benefícios de estruturas não se acumulam). */
export const baseDoResidente = (bases, actorId) => bases.find((b) => b.residentes?.some((r) => r.id === actorId)) ?? null;

/* ---------------- Moedas ---------------- */

export const MOEDAS = ["to", "tp", "tc"];
export const TAXA = Object.freeze({ to: 100, tp: 10, tc: 1 });

const moedas = (m = {}) => ({ to: inteiro(m?.to), tp: inteiro(m?.tp), tc: inteiro(m?.tc) });
export const emTC = (m) => MOEDAS.reduce((t, k) => t + inteiro(m?.[k]) * TAXA[k], 0);
/** Total da bolsa em T$ inteiros (os trocados abaixo de T$ 1 não contam). */
export const emTS = (m) => Math.floor(emTC(m) / 10);

function decompor(tc) {
	let resto = inteiro(tc);
	const m = { to: 0, tp: 0, tc: 0 };
	for (const k of MOEDAS) {
		m[k] = Math.floor(resto / TAXA[k]);
		resto -= m[k] * TAXA[k];
	}
	return m;
}

/**
 * Tira `valorTS` tibares da bolsa, das moedas menores para as maiores, quebrando uma moeda
 * maior quando preciso (o troco volta em moedas menores).
 */
export function pagar(bolsa, valorTS, nome) {
	const conta = moedas(bolsa);
	let falta = inteiro(valorTS) * 10;
	if (emTC(conta) < falta) falha("SaldoInsuficiente", { nome, valor: inteiro(valorTS) });
	for (const k of [...MOEDAS].reverse()) {
		const q = Math.min(conta[k], Math.floor(falta / TAXA[k]));
		conta[k] -= q;
		falta -= q * TAXA[k];
	}
	if (falta > 0) {
		const k = [...MOEDAS].reverse().find((x) => conta[x] > 0 && TAXA[x] >= falta);
		conta[k] -= 1;
		const troco = decompor(TAXA[k] - falta);
		for (const x of MOEDAS) conta[x] += troco[x];
	}
	return conta;
}

/** "T$ 1.500" */
export const formatarTS = (v, lang = "pt-BR") => `T$ ${Number(v || 0).toLocaleString(lang)}`;
