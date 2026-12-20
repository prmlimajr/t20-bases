/**
 * Pedidos ao mestre com resposta.
 *
 * As bases ficam numa configuração do mundo, que só o mestre grava, e as moedas saem das fichas
 * de vários jogadores: toda operação vai para o mestre ativo, que confere as regras, grava e responde.
 * Se este cliente é o mestre ativo, o pedido roda na hora, sem socket.
 */
import { SOCKET, L, log } from "./modulo.js";
import { formatarTS } from "./regras.js";

const tratadores = {};
const avisos = {};
const pendentes = new Map();
const ESPERA_MS = 15000;

/** Registra o que o mestre faz ao receber um pedido: fn(dados, usuario) → resultado. */
export function registrarTratador(tipo, fn) {
	tratadores[tipo] = fn;
}

export const souMestreAtivo = () => (game.users.activeGM ? game.users.activeGM.isSelf : game.user.isGM);

/* O mestre atende um pedido por vez: duas operações na mesma base não se sobrescrevem. */
let fila = Promise.resolve();
function enfileirar(fn) {
	const p = fila.then(fn, fn);
	fila = p.catch(() => {});
	return p;
}

async function atender(tipo, dados, usuario) {
	const fn = tratadores[tipo];
	if (!fn) throw new Error(`pedido desconhecido: ${tipo}`);
	return enfileirar(() => fn(dados, usuario));
}

/** Converte um erro em algo que atravessa o socket. */
const serializarErro = (erro) => ({ codigo: erro?.codigo ?? "Desconhecido", dados: erro?.dados ?? {}, mensagem: erro?.message });

export function registrarSocket() {
	game.socket.on(SOCKET, async (msg) => {
		if (!msg) return;

		// resposta para este cliente
		if (msg.resposta) {
			if (msg.para !== game.user.id) return;
			const p = pendentes.get(msg.resposta);
			if (!p) return;
			pendentes.delete(msg.resposta);
			clearTimeout(p.timer);
			if (msg.ok) p.resolve(msg.resultado);
			else p.reject(Object.assign(new Error(msg.erro?.mensagem ?? msg.erro?.codigo), msg.erro));
			return;
		}

		// aviso para todos (ex.: abrir a cobrança de manutenção)
		if (msg.aviso) {
			avisos[msg.aviso]?.(msg.dados ?? {});
			return;
		}

		// pedido para o mestre
		if (!souMestreAtivo()) return;
		const usuario = game.users.get(msg.userId);
		if (!usuario) return;
		let resposta;
		try {
			resposta = { ok: true, resultado: await atender(msg.tipo, msg.dados, usuario) };
		} catch (erro) {
			if (!erro?.codigo) console.error(`${SOCKET} | falha ao atender pedido`, msg, erro);
			resposta = { ok: false, erro: serializarErro(erro) };
		}
		game.socket.emit(SOCKET, { resposta: msg.id, para: msg.userId, ...resposta });
	});
}

/**
 * Envia um pedido ao mestre e espera a resposta.
 * Rejeita com { codigo } (erro de regra, ver T20BS.Erros) ou "SemMestre"/"SemResposta".
 */
export async function pedir(tipo, dados = {}) {
	if (!game.users.activeGM) throw Object.assign(new Error("SemMestre"), { codigo: "SemMestre" });
	if (souMestreAtivo()) return atender(tipo, dados, game.user);

	const id = foundry.utils.randomID();
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			pendentes.delete(id);
			reject(Object.assign(new Error("SemResposta"), { codigo: "SemResposta" }));
		}, ESPERA_MS);
		pendentes.set(id, { resolve, reject, timer });
		game.socket.emit(SOCKET, { id, tipo, dados, userId: game.user.id });
	});
}

/** Registra o que cada cliente faz ao receber um aviso: fn(dados). */
export function registrarAviso(tipo, fn) {
	avisos[tipo] = fn;
}

/** Envia um aviso a todos os clientes, este incluído. */
export function avisarTodos(tipo, dados = {}) {
	game.socket.emit(SOCKET, { aviso: tipo, dados });
	avisos[tipo]?.(dados);
}

/** Mensagem de erro traduzida para mostrar ao usuário. */
export function mensagemDeErro(erro) {
	const codigo = erro?.codigo;
	const chave = `T20BS.Erros.${codigo}`;
	if (codigo && game.i18n.has(chave)) {
		const d = { ...(erro.dados ?? {}) };
		for (const k of ["valor", "restante"]) if (typeof d[k] === "number") d[k] = formatarTS(d[k]);
		return game.i18n.format(chave, d);
	}
	log("erro", erro);
	return L("Erros.Desconhecido");
}
