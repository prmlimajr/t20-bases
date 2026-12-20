import assert from "node:assert/strict";
import * as R from "../scripts/regras.js";
import { gerarPlanta } from "../scripts/plantas.js";
import { PORTES } from "../scripts/dados.js";

let n = 0;
const ctx = () => ({ gerarId: () => `id${++n}`, agora: 1000 });
const erro = (fn, codigo) =>
	assert.throws(fn, (e) => e instanceof R.ErroBase && e.codigo === codigo, `esperava o erro ${codigo}`);

/** Base básica (6 vagas) do tipo pedido. */
const base = (extra = {}) => R.novaBase({ nome: "Bastilha", porte: 2, tipo: "residencia", ...extra }, ctx());

/** Abre, financia e conclui a obra de um cômodo. */
function construir(b, vaga, comodo) {
	let r = R.iniciarObra(b, { tipo: "comodo", vaga, comodo }, ctx());
	let x = R.assumirTeste(r.base, r.obra.id, { actorId: "ana", nome: "Ana" });
	x = R.contribuir(x, r.obra.id, { actorId: "ana", nome: "Ana", valor: 1000 }, 5000);
	return R.concluirTeste(x, r.obra.id, 99, ctx()).base;
}

const testes = {
	"portes: custo, manutenção, cômodos e ampliação"() {
		const b = base();
		assert.equal(R.capacidade(b), 6);
		assert.equal(R.manutencao(b), 600);
		assert.deepEqual(R.ampliacao(b), { porte: 3, nome: "Formidável", custo: 4000, cd: 29 });
		assert.equal(R.ampliacao(base({ porte: 5 })), null);
		assert.deepEqual(R.reforma(b), { custo: 3000, cd: 26 });
		assert.equal(R.cdComodo(b), 26);
	},
	"normalização descarta lixo"() {
		const b = R.normalizarBase({ tipo: "xx", porte: 99, planta: "?", comodos: { 1: { id: "nada" }, 2: { id: "biblioteca", mobilias: ["lareira", "gargulaAnimada", "zz"] } } });
		assert.equal(b.tipo, "residencia");
		assert.equal(b.porte, 5);
		assert.equal(b.planta, "varanda");
		assert.deepEqual(Object.keys(b.comodos), ["2"]);
		assert.deepEqual(b.comodos[2].mobilias, ["lareira"]);
	},
	"pré-requisitos de cômodos"() {
		const b = base();
		assert.equal(R.faltasDoComodo(b, "suite").length, 0);
		assert.equal(R.faltasDoComodo(base({ porte: 1 }), "suite")[0].codigo, "PortePequeno");
		assert.equal(R.faltasDoComodo(b, "forjaria")[0].codigo, "FaltaComodo");
		const c = construir(b, 1, "oficinaTrabalho");
		assert.equal(R.faltasDoComodo(c, "forjaria").length, 0);
		assert.equal(R.faltasDoComodo(c, "oficinaTrabalho")[0].codigo, "JaConstruido");
		const d = construir(construir(c, 2, "suite"), 3, "suite");
		assert.equal(Object.values(d.comodos).filter((x) => x.id === "suite").length, 2);
	},
	"obra de cômodo: contribuições, responsável e teste"() {
		const b = base();
		const { base: b1, obra } = R.iniciarObra(b, { tipo: "comodo", vaga: 4, comodo: "biblioteca" }, ctx());
		assert.equal(obra.custo, 1000);
		assert.equal(obra.cd, 26);
		assert.equal(obra.pericia, "nobr");
		erro(() => R.iniciarObra(b1, { tipo: "comodo", vaga: 4, comodo: "cozinha" }, ctx()), "VagaOcupada");
		erro(() => R.iniciarObra(b1, { tipo: "comodo", vaga: 7, comodo: "cozinha" }, ctx()), "VagaInvalida");

		let x = R.contribuir(b1, obra.id, { actorId: "ana", nome: "Ana", valor: 600 }, 900);
		erro(() => R.contribuir(x, obra.id, { actorId: "bia", nome: "Bia", valor: 500 }, 900), "PassaDoCusto");
		erro(() => R.contribuir(x, obra.id, { actorId: "bia", nome: "Bia", valor: 400 }, 100), "SaldoInsuficiente");
		x = R.contribuir(x, obra.id, { actorId: "bia", nome: "Bia", valor: 400 }, 400);
		// Ana muda o valor: substitui o anterior
		x = R.contribuir(x, obra.id, { actorId: "ana", nome: "Ana", valor: 500 }, 900);
		assert.equal(R.faltaPagar(R.obraPorId(x, obra.id)), 100);
		x = R.contribuir(x, obra.id, { actorId: "ana", nome: "Ana", valor: 600 }, 900);
		assert.equal(R.pronta(R.obraPorId(x, obra.id)), false, "sem responsável");
		erro(() => R.concluirTeste(x, obra.id, 30, ctx()), "ObraIncompleta");
		x = R.assumirTeste(x, obra.id, { actorId: "bia", nome: "Bia" });
		x = R.ajustarTeste(x, obra.id, { pericia: "ofic", bonus: 2 });
		assert.equal(R.obraPorId(x, obra.id).pericia, "ofic");

		// falha: gasta o dinheiro e a obra continua aberta, sem contribuições
		let r = R.concluirTeste(x, obra.id, 10, ctx());
		assert.equal(r.sucesso, false);
		assert.equal(r.cobrancas.reduce((t, c) => t + c.valor, 0), 1000);
		const aberta = R.obraPorId(r.base, obra.id);
		assert.equal(aberta.contribuicoes.length, 0);
		assert.equal(aberta.tentativas, 1);
		assert.equal(aberta.responsavel.nome, "Bia");

		// sucesso
		let y = R.contribuir(r.base, obra.id, { actorId: "ana", nome: "Ana", valor: 1000 }, 1000);
		r = R.concluirTeste(y, obra.id, 26, ctx());
		assert.equal(r.sucesso, true);
		assert.equal(r.base.comodos[4].id, "biblioteca");
		assert.equal(r.base.obras.length, 0);
	},
	"ampliar porte e reformar"() {
		let r = R.iniciarObra(base(), { tipo: "porte" }, ctx());
		let x = R.assumirTeste(r.base, r.obra.id, { actorId: "ana", nome: "Ana" });
		x = R.contribuir(x, r.obra.id, { actorId: "ana", nome: "Ana", valor: 4000 });
		erro(() => R.iniciarObra(x, { tipo: "porte" }, ctx()), "ObraRepetida");
		const amp = R.concluirTeste(x, r.obra.id, 29, ctx()).base;
		assert.equal(amp.porte, 3);
		assert.equal(R.capacidade(amp), 9);

		erro(() => R.iniciarObra(amp, { tipo: "reforma", tipoNovo: "residencia" }, ctx()), "TipoInvalido");
		r = R.iniciarObra(amp, { tipo: "reforma", tipoNovo: "fortificacao" }, ctx());
		assert.equal(r.obra.custo, 5000);
		assert.equal(r.obra.cd, 29);
	},
	"perícia padrão: obras abertas acompanham, as ajustadas à mão não"() {
		let r = R.iniciarObra(base({ porte: 0, fundada: false }), { tipo: "fundacao" }, ctx());
		const fundacao = r.obra.id;
		let b = R.definirPericiaPadrao(r.base, "dipl");
		assert.equal(R.obraPorId(b, fundacao).pericia, "dipl");
		b = R.ajustarTeste(b, fundacao, { pericia: "ofic" });
		b = R.definirPericiaPadrao(b, "inve");
		assert.equal(R.obraPorId(b, fundacao).pericia, "ofic");
		assert.equal(b.periciaPadrao, "inve");
	},
	"reforma: jogador pede, mestre aprova; troca o tipo"() {
		const b = construir(base({ tipo: "residencia" }), 1, "biblioteca");
		let r = R.iniciarObra(b, { tipo: "reforma", tipoNovo: "esconderijo" }, { ...ctx(), mestre: false });
		assert.equal(r.obra.aprovada, false);
		let x = R.assumirTeste(r.base, r.obra.id, { actorId: "ana", nome: "Ana" });
		x = R.contribuir(x, r.obra.id, { actorId: "ana", nome: "Ana", valor: 3000 });
		assert.equal(R.pronta(R.obraPorId(x, r.obra.id)), false, "falta a aprovação");
		erro(() => R.concluirTeste(x, r.obra.id, 40, ctx()), "ObraIncompleta");
		x = R.aprovarObra(x, r.obra.id);
		assert.equal(R.pronta(R.obraPorId(x, r.obra.id)), true);
		const fim = R.concluirTeste(x, r.obra.id, 26, ctx()).base;
		assert.equal(fim.tipo, "esconderijo");
		assert.equal(fim.comodos[1].id, "biblioteca", "cômodos sem pré-requisito de tipo ficam");
		assert.deepEqual(R.perdidosNaReforma(fim, "residencia"), []);
		// aberta pelo mestre (ou sem informar): já aprovada
		assert.equal(R.iniciarObra(b, { tipo: "reforma", tipoNovo: "movel" }, { ...ctx(), mestre: true }).obra.aprovada, true);
		assert.equal(R.iniciarObra(b, { tipo: "comodo", vaga: 2, comodo: "cozinha" }, { ...ctx(), mestre: false }).obra.aprovada, true);
	},
	"fundação: base nova sem estar pronta"() {
		const b = base({ porte: 0, fundada: false });
		erro(() => R.iniciarObra(b, { tipo: "manutencao" }, ctx()), "NaoFundada");
		const r = R.iniciarObra(b, { tipo: "fundacao" }, ctx());
		assert.equal(r.obra.custo, 1000);
		assert.equal(r.obra.cd, 20);
		let x = R.assumirTeste(r.base, r.obra.id, { actorId: "ana", nome: "Ana" });
		x = R.contribuir(x, r.obra.id, { actorId: "ana", nome: "Ana", valor: 1000 });
		assert.equal(R.concluirTeste(x, r.obra.id, 20, ctx()).base.fundada, true);
	},
	"segurança"() {
		let b = base({ tipo: "fortificacao", porte: 5 });
		assert.equal(R.seguranca(b).total, 5);
		b = construir(b, 1, "guarita");
		b = construir(b, 2, "casaGuarda");
		b = construir(b, 3, "quartoCapitao");
		b = construir(b, 4, "sistemaSeguranca");
		assert.equal(R.seguranca(b).total, 19);
		b.gargulas = 2;
		assert.equal(R.seguranca(b).total, 20, "limite de 20");
		b.comodos[1].danificado = true; // sem guarita, casa da guarda e capitão não somam
		b.gargulas = 0;
		assert.equal(R.seguranca(b).total, 9);
	},
	"mobílias: onde, vagas e gárgulas"() {
		let b = construir(construir(base({ porte: 4 }), 1, "salaEstar"), 2, "cozinha");
		assert.equal(R.faltasDaMobilia(b, 2, "lareira").length, 0);
		assert.equal(R.faltasDaMobilia(b, 2, "banheira")[0].codigo, "ComodoErrado");
		b = R.adicionarMobilia(b, 2, "lareira", ctx());
		assert.equal(R.faltasDaMobilia(b, 2, "prataria")[0].codigo, "SemVagaMobilia");
		// sala de estar: três mobílias diferentes
		b = R.adicionarMobilia(b, 1, "bar", ctx());
		b = R.adicionarMobilia(b, 1, "lareira", ctx());
		assert.equal(R.faltasDaMobilia(b, 1, "bar")[0].codigo, "MobiliaRepetida");
		const r = R.iniciarObra(b, { tipo: "mobilia", vaga: 1, mobilia: "lustreCristal" }, ctx());
		assert.equal(r.obra.custo, 2500);
		assert.equal(r.obra.teste, false);
		assert.equal(R.faltasDaMobilia(r.base, 1, "obraArte")[0].codigo, "SemVagaMobilia");
		// gárgulas: grandiosa = 2
		assert.equal(R.maxGargulas(b), 2);
		let g = R.adicionarMobilia(b, "exterior", "gargulaAnimada", ctx());
		g = R.adicionarMobilia(g, "exterior", "gargulaAnimada", ctx());
		assert.equal(R.faltasDaMobilia(g, "exterior", "gargulaAnimada")[0].codigo, "LimiteGargulas");
		assert.equal(R.maxGargulas(base()), 0);
	},
	"obra sem teste: pagar quando completa"() {
		let b = construir(base(), 1, "cozinha");
		const r = R.iniciarObra(b, { tipo: "mobilia", vaga: 1, mobilia: "prataria" }, ctx());
		erro(() => R.pagarObra(r.base, r.obra.id, ctx()), "ObraIncompleta");
		let x = R.contribuir(r.base, r.obra.id, { actorId: "ana", nome: "Ana", valor: 1500 });
		x = R.contribuir(x, r.obra.id, { actorId: "bia", nome: "Bia", valor: 500 });
		const p = R.pagarObra(x, r.obra.id, ctx());
		assert.deepEqual(p.base.comodos[1].mobilias, ["prataria"]);
		assert.equal(p.cobrancas.length, 2);
	},
	"manutenção: paga ou danifica um cômodo; reparo"() {
		let b = construir(construir(base(), 1, "cozinha"), 2, "biblioteca");
		let r = R.iniciarObra(b, { tipo: "manutencao" }, ctx());
		assert.equal(r.obra.custo, 600);
		const rec = R.recusarManutencao(r.base, r.obra.id, 0.99, ctx());
		assert.equal(rec.vaga, 2);
		assert.equal(rec.base.comodos[2].danificado, true);
		assert.equal(rec.base.aventura, 1);
		erro(() => R.iniciarObra(rec.base, { tipo: "reparo", vaga: 1 }, ctx()), "NaoDanificado");
		r = R.iniciarObra(rec.base, { tipo: "reparo", vaga: 2 }, ctx());
		assert.equal(r.obra.custo, 500);
		const x = R.contribuir(r.base, r.obra.id, { actorId: "ana", nome: "Ana", valor: 500 });
		assert.equal(R.pagarObra(x, r.obra.id, ctx()).base.comodos[2].danificado, false);
	},
	"benefícios dos residentes"() {
		let b = base({ tipo: "fortificacao", porte: 4 });
		b = R.adicionarResidente(b, { id: "ana", nome: "Ana" });
		b = R.adicionarResidente(b, { id: "bia", nome: "Bia" });
		b = construir(b, 1, "salaGuerra");
		b = construir(b, 2, "suite");
		b = construir(b, 3, "biblioteca");
		b = R.adicionarMobilia(b, 1, "mapaMundi", ctx());
		b = R.adicionarMobilia(b, 3, "idoloDourado", ctx());
		b = R.adicionarMobilia(b, 2, "colchaoPenas", ctx());
		b = R.editarComodo(b, 2, { moradores: ["ana"] });
		// repetidos e não residentes são ignorados; mais de dois não cabem
		assert.deepEqual(R.editarComodo(b, 2, { moradores: ["ana", "ana", "zz"] }).comodos[2].moradores, ["ana"]);
		const tres = R.adicionarResidente(b, { id: "cid", nome: "Cid" });
		erro(() => R.editarComodo(tres, 2, { moradores: ["ana", "bia", "cid"] }), "MoradoresDemais");

		const mapa = (m) => Object.fromEntries(m.mudancas.map((x) => [`${x.alvo}${x.chave ? "." + x.chave : ""}`, x.valor]));
		const ana = mapa(R.beneficiosDoResidente(b, "ana"));
		assert.deepEqual(ana, { defesa: 1, "pericia.guer": 2, "pericia.inic": 2, "pericia.conh": 2, pv: 6 });
		const bia = mapa(R.beneficiosDoResidente(b, "bia"));
		assert.equal(bia.pv, undefined, "Bia não dorme na suíte");
		assert.equal(R.beneficiosDoResidente(b, "zz").mudancas.length, 0);
		b.comodos[1].danificado = true;
		assert.equal(mapa(R.beneficiosDoResidente(b, "ana"))["pericia.guer"], undefined);
		b = R.removerResidente(b, "ana");
		assert.deepEqual(b.comodos[2].moradores, []);
	},
	"empreendimento: uma vez por intervalo"() {
		let b = base({ tipo: "empreendimento" });
		const r = R.registrarRendimento(b, { nome: "Ana", total: 18, administrou: true }, ctx());
		assert.equal(r.valor, 36);
		erro(() => R.registrarRendimento(r.base, { nome: "Ana", total: 18 }, ctx()), "RendimentoUsado");
		erro(() => R.registrarRendimento(base(), { nome: "Ana", total: 1 }, ctx()), "NaoEmpreendimento");
	},
	"desistir: quem abriu cancela a obra e libera a vaga de mobília"() {
		const b = R.definirComodo(base(), 1, "salaEstar", ctx());
		const jog = { userId: "u1", meus: ["ana"] };
		let r = R.iniciarObra(b, { tipo: "mobilia", vaga: 1, mobilia: "lareira" }, { ...ctx(), userId: "u1" });
		assert.equal(r.obra.criador, "u1");
		assert.ok(R.podeCancelar(r.obra, jog));
		assert.ok(!R.podeCancelar(r.obra, { userId: "u2", meus: ["bia"] }));
		erro(() => R.cancelarObra(r.base, r.obra.id, { userId: "u2", meus: ["bia"] }), "SemPermissaoCancelar");
		// a própria contribuição não impede; a de outro jogador, sim (só o mestre)
		let x = R.contribuir(r.base, r.obra.id, { actorId: "ana", nome: "Ana", valor: 100 }, 5000);
		assert.ok(R.podeCancelar(R.obraPorId(x, r.obra.id), jog));
		const y = R.contribuir(x, r.obra.id, { actorId: "bia", nome: "Bia", valor: 100 }, 5000);
		assert.ok(!R.podeCancelar(R.obraPorId(y, r.obra.id), jog));
		assert.ok(R.podeCancelar(R.obraPorId(y, r.obra.id), { mestre: true }));
		// cancelada: a mesma mobília pode ser pedida de novo
		x = R.cancelarObra(x, r.obra.id, jog);
		assert.equal(x.obras.length, 0);
		assert.ok(R.iniciarObra(x, { tipo: "mobilia", vaga: 1, mobilia: "lareira" }, { ...ctx(), userId: "u1" }).obra);
	},
	"reforma de cômodo: demolir libera a vaga; dependentes e obras bloqueiam"() {
		let b = R.definirComodo(base(), 1, "gabineteMistico", ctx());
		b = R.definirComodo(b, 2, "domoProtetor", ctx());
		b = R.definirComodo(b, 3, "salaEstar", ctx());
		b = R.adicionarMobilia(b, 3, "lareira", ctx());
		assert.equal(R.faltasParaDemolir(b, 1)[0].codigo, "TemDependente");
		assert.equal(R.faltasParaDemolir(b, 4)[0].codigo, "VagaVazia");
		const comObra = R.iniciarObra(b, { tipo: "mobilia", vaga: 3, mobilia: "bar" }, ctx()).base;
		assert.equal(R.faltasParaDemolir(comObra, 3)[0].codigo, "ObraNaVaga");
		const r = R.demolirComodo(b, 3, ctx(), "Paulo");
		assert.deepEqual(r.perdidas, ["Lareira"]);
		assert.equal(r.base.comodos[3], undefined);
		assert.match(r.base.historico.at(-1).texto, /demolido por Paulo; perdeu Lareira/);
		// a vaga livre aceita outro cômodo
		assert.ok(R.iniciarObra(r.base, { tipo: "comodo", vaga: 3, comodo: "cozinha" }, ctx()).obra);
		// demolir o dependente primeiro libera o pré-requisito
		const d = R.demolirComodo(b, 2, ctx()).base;
		assert.deepEqual(R.faltasParaDemolir(d, 1), []);
	},
	"mover mobília: respeita os requisitos do destino"() {
		let b = R.definirComodo(base(), 1, "salaEstar", ctx());
		b = R.definirComodo(b, 2, "biblioteca", ctx());
		b = R.definirComodo(b, 3, "suite", ctx());
		b = R.definirComodo(b, 4, "salaEstar", ctx());
		b = R.adicionarMobilia(b, 1, "lareira", ctx());
		b = R.adicionarMobilia(b, 2, "colmeiaPergaminhos", ctx());
		// colmeia só vai para biblioteca/gabinete; não há outro
		assert.ok(R.destinosDaMobilia(b, 2, "colmeiaPergaminhos").every((d) => d.faltas.length));
		erro(() => R.moverMobilia(b, 2, 3, "colmeiaPergaminhos", ctx()), "ComodoErrado");
		erro(() => R.moverMobilia(b, 1, 2, "bar", ctx()), "MobiliaAusente");
		// lareira: não vai para a biblioteca; a suíte (1 vaga) cheia recusa; a outra sala de estar aceita
		erro(() => R.moverMobilia(b, 1, 2, "lareira", ctx()), "ComodoErrado");
		const suiteCheia = R.adicionarMobilia(b, 3, "banheira", ctx());
		erro(() => R.moverMobilia(suiteCheia, 1, 3, "lareira", ctx()), "SemVagaMobilia");
		const x = R.moverMobilia(b, 1, 4, "lareira", ctx(), "Ana");
		assert.deepEqual(x.comodos[1].mobilias, []);
		assert.deepEqual(x.comodos[4].mobilias, ["lareira"]);
		assert.match(x.historico.at(-1).texto, /Lareira levado de Sala de Estar \(vaga 01\) para Sala de Estar \(vaga 04\) por Ana/);
	},
	"criatura empalhada: efeito de uso de +2 no dano para os residentes"() {
		let b = R.definirComodo(base(), 1, "salaEstar", ctx());
		b = R.definirComodo(b, 2, "salaJogos", ctx());
		b = R.adicionarMobilia(b, 1, "criaturaEmpalhada", ctx());
		b = R.adicionarResidente(b, { id: "ana", nome: "Ana" });
		const usos = R.efeitosDeUso(b, "ana");
		assert.equal(usos.length, 1);
		assert.deepEqual(usos[0].tipos, ["attack"]);
		assert.deepEqual(usos[0].mudancas, [{ key: "dano", valor: 2 }]);
		assert.equal(usos[0].chave, "1:criaturaEmpalhada");
		assert.deepEqual(R.efeitosDeUso(b, "bia"), []);
		b.comodos[1].danificado = true;
		assert.deepEqual(R.efeitosDeUso(b, "ana"), []);
	},
	"bigorna: efeito de uso conforme o cômodo; bar só em salas de convívio"() {
		let b = R.definirComodo(base(), 1, "oficinaTrabalho", ctx());
		b = R.definirComodo(b, 2, "forjaria", ctx());
		b = R.definirComodo(b, 3, "cozinha", ctx());
		b = R.definirComodo(b, 4, "salaJogos", ctx());
		b = R.adicionarMobilia(b, 1, "bigorna", ctx());
		b = R.adicionarMobilia(b, 2, "bigorna", ctx());
		b = R.adicionarResidente(b, { id: "ana", nome: "Ana" });
		const usos = R.efeitosDeUso(b, "ana");
		const [oficina, forja] = usos.filter((u) => u.mobilia === "bigorna");
		assert.deepEqual([oficina.tipos, oficina.mudancas, oficina.pericias], [["skill"], [{ key: "roll", valor: 1 }], "oficios"]);
		assert.deepEqual([forja.tipos, forja.mudancas], [["attack"], [{ key: "dano", valor: 1 }]]);
		assert.equal(R.faltasDaMobilia(b, 3, "bar")[0].codigo, "ComodoErrado");
		assert.deepEqual(R.faltasDaMobilia(b, 4, "bar"), []);
	},
	"efeitos de uso de cômodos: oficina, sistema de segurança, laboratório arcano; retratos"() {
		let b = R.definirComodo(base(), 1, "oficinaTrabalho", ctx());
		b = R.definirComodo(b, 2, "sistemaSeguranca", ctx());
		b = R.definirComodo(b, 3, "gabineteMistico", ctx());
		b = R.definirComodo(b, 4, "laboratorioArcano", ctx());
		b = R.definirComodo(b, 5, "salaEstar", ctx());
		b = R.adicionarMobilia(b, 5, "retratos", ctx());
		b = R.adicionarResidente(b, { id: "ana", nome: "Ana" });
		const usos = Object.fromEntries(R.efeitosDeUso(b, "ana").map((u) => [u.chave, u]));
		const of = usos["1:oficinaTrabalho"];
		assert.deepEqual([of.tipos, of.mudancas, of.pericias, of.icone], [["skill"], [{ key: "roll", valor: 1 }], "oficios", "comodos/oficinaTrabalho"]);
		const seg = usos["2:sistemaSeguranca"];
		assert.deepEqual([seg.tipos, seg.mudancas, seg.pericias], [["skill"], [{ key: "roll", valor: 2 }], ["fort", "refl", "vont"]]);
		const lab = usos["4:laboratorioArcano"];
		assert.deepEqual([lab.tipos, lab.mudancas, lab.custo], [["spell"], [], -1]);
		const ret = usos["5:retratos"];
		assert.deepEqual([ret.tipos, ret.mudancas, ret.pericias, ret.icone], [["skill"], [{ key: "roll", valor: 5 }], null, "mobilias/retratos"]);
		b.comodos[4].danificado = true;
		assert.equal(R.efeitosDeUso(b, "ana").some((u) => u.comodo === "laboratorioArcano"), false);
	},
	"chapelaria: +1 item vestido (espelho de corpo, mais um); automáticos saem dos lembretes"() {
		let b = base({ porte: 3 });
		b = R.definirComodo(b, 1, "chapelaria", ctx());
		b = R.adicionarResidente(b, { id: "ana", nome: "Ana" });
		const vestido = () => R.beneficiosDoResidente(b, "ana").mudancas.find((m) => m.alvo === "vestido")?.valor;
		assert.equal(vestido(), 1);
		b = R.adicionarMobilia(b, 1, "espelhoCorpo", ctx());
		assert.equal(vestido(), 2);
		for (const id of ["guarita", "oficinaTrabalho", "sistemaSeguranca", "laboratorioArcano", "chapelaria"]) assert.ok(R.comodoAutomatico(id), id);
		assert.ok(!R.comodoAutomatico("casaGuarda"));
		assert.ok(R.mobiliaAutomatica("bigorna", "forjaria"));
		assert.ok(R.mobiliaAutomatica("criaturaEmpalhada", "salaEstar"));
		assert.ok(R.mobiliaAutomatica("retratos", "salaEstar"));
		assert.ok(!R.mobiliaAutomatica("engenhoAutomatizado", "oficinaTrabalho"));
	},
	"teste: 20 natural sempre passa, 1 natural sempre falha"() {
		assert.deepEqual(R.resultadoDoTeste(15, 20, 30), { sucesso: true, automatico: true });
		assert.deepEqual(R.resultadoDoTeste(40, 1, 26), { sucesso: false, automatico: true });
		assert.deepEqual(R.resultadoDoTeste(26, 12, 26), { sucesso: true, automatico: false });
		assert.deepEqual(R.resultadoDoTeste(25, null, 26), { sucesso: false, automatico: false });
		const abrir = () => {
			const r = R.iniciarObra(base(), { tipo: "comodo", vaga: 1, comodo: "cozinha" }, ctx());
			let x = R.assumirTeste(r.base, r.obra.id, { actorId: "ana", nome: "Ana" });
			return [R.contribuir(x, r.obra.id, { actorId: "ana", nome: "Ana", valor: 1000 }), r.obra.id];
		};
		let [x, id] = abrir();
		const falhou = R.concluirTeste(x, id, 45, ctx(), 1);
		assert.equal(falhou.sucesso, false);
		assert.equal(falhou.base.comodos[1], undefined);
		assert.match(falhou.base.historico.at(-1).texto, /1 natural/);
		[x, id] = abrir();
		const passou = R.concluirTeste(x, id, 8, ctx(), 20);
		assert.equal(passou.sucesso, true);
		assert.equal(passou.base.comodos[1].id, "cozinha");
	},
	"ação entre aventuras: uma por personagem até o mestre liberar"() {
		const obraTeste = R.iniciarObra(base(), { tipo: "comodo", vaga: 1, comodo: "cozinha" }, ctx()).obra;
		const b = R.definirComodo(base(), 1, "salaEstar", ctx());
		const obraMob = R.iniciarObra(b, { tipo: "mobilia", vaga: 1, mobilia: "bar" }, ctx()).obra;
		assert.ok(R.gastaAcao(obraTeste));
		assert.ok(!R.gastaAcao(obraMob));
		let acoes = {};
		assert.ok(!R.jaAgiu(acoes, "ana"));
		acoes = R.gastarAcao(acoes, "ana", { texto: "Construir Cozinha", base: "Bastilha" }, ctx());
		acoes = R.gastarAcao(acoes, "bia", { texto: "Ampliar", base: "Bastilha" }, ctx());
		assert.ok(R.jaAgiu(acoes, "ana"));
		assert.equal(acoes.ana.texto, "Construir Cozinha");
		const umLiberado = R.liberarAcao(acoes, "ana");
		assert.ok(!R.jaAgiu(umLiberado, "ana") && R.jaAgiu(umLiberado, "bia"));
		assert.ok(R.jaAgiu(acoes, "ana"), "não altera o original");
		assert.deepEqual(R.liberarAcao(acoes), {});
		// mudança de mobília: bloqueada por padrão
		assert.equal(R.normalizarBase({}).moverLiberado, false);
	},
	"moedas: pagar com troco"() {
		assert.deepEqual(R.pagar({ to: 1, tp: 5, tc: 0 }, 3), { to: 1, tp: 2, tc: 0 });
		assert.deepEqual(R.pagar({ to: 2, tp: 0, tc: 0 }, 13), { to: 0, tp: 7, tc: 0 });
		assert.deepEqual(R.pagar({ to: 0, tp: 0, tc: 25 }, 2), { to: 0, tp: 0, tc: 5 });
		erro(() => R.pagar({ tp: 1 }, 2, "Ana"), "SaldoInsuficiente");
		assert.equal(R.emTS({ to: 1, tp: 2, tc: 19 }), 13);
	},
	"plantas: uma vaga por cômodo, sem sobreposição"() {
		for (const v of ["L", "patio", "varanda"]) {
			assert.equal(gerarPlanta(v, 0), null);
			for (const porte of PORTES.slice(1)) {
				const p = gerarPlanta(v, porte.comodos);
				assert.deepEqual(p.comodos.map((c) => c.n), Array.from({ length: porte.comodos }, (_, i) => i + 1), `${v} ${porte.comodos}`);
				for (const a of p.comodos) {
					assert.ok(a.x >= -0.01 && a.y >= -0.01 && a.x + a.w <= p.largura + 0.01 && a.y + a.h <= p.altura + 0.01, `${v} ${porte.comodos}: vaga ${a.n} fora`);
					for (const b of p.comodos) {
						if (a === b) continue;
						const cruza = a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
						assert.ok(!cruza, `${v} ${porte.comodos}: ${a.n} cruza ${b.n}`);
					}
				}
			}
		}
	}
};

let falhas = 0;
for (const [nome, fn] of Object.entries(testes)) {
	try {
		fn();
		console.log(`ok   ${nome}`);
	} catch (e) {
		falhas++;
		console.error(`FALHA ${nome}\n     ${e.message}`);
	}
}
console.log(falhas ? `\n${falhas} teste(s) falharam` : `\n${Object.keys(testes).length} testes ok`);
process.exit(falhas ? 1 : 0);
