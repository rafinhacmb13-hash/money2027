// =====================================================================
//  MINHAS FINANÇAS — lógica da tela
// =====================================================================
import { firebaseConfig, emailsPermitidos } from "./firebase-config.js";
import { criarStore, CONFIG_PADRAO, normalizarCodigo } from "./store.js";
import { lerExtrato, detectarParcela } from "./importar.js";

// ---------------------------------------------------------------------
//  Utilitários
// ---------------------------------------------------------------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmt = (v) => (estado.privado ? "R$ •••••" : brl.format(v || 0));
const fmtCurto = (v) => (estado.privado ? "•••" : new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const soma = (lista) => lista.reduce((t, l) => t + (Number(l.valor) || 0), 0);
const media = (lista) => (lista.length ? lista.reduce((a, b) => a + b, 0) / lista.length : 0);
const arred = (v) => Math.round(v * 100) / 100;
const pad = (n) => String(n).padStart(2, "0");
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
const ic = (nome, cls = "") => `<i data-lucide="${nome}"${cls ? ` class="${cls}"` : ""}></i>`;
const icones = () => { if (window.lucide) window.lucide.createIcons(); };

const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hojeISO = () => iso(new Date());
const mesDeHoje = () => hojeISO().slice(0, 7);
const partes = (s) => s.split("-").map(Number);

function somarMes(mes, n) {
  const [y, m] = partes(mes);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
function dataMaisMeses(data, n) {
  const [y, m, d] = partes(data);
  const ultimoDia = new Date(y, m + n, 0).getDate();
  return iso(new Date(y, m - 1 + n, Math.min(d, ultimoDia)));
}
function dataMaisDias(data, n) {
  const [y, m, d] = partes(data);
  return iso(new Date(y, m - 1, d + n));
}
function diasEntre(a, b) {
  const [y1, m1, d1] = partes(a), [y2, m2, d2] = partes(b);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}
function fimDoMes(mes) {
  const [y, m] = partes(mes);
  return `${mes}-${pad(new Date(y, m, 0).getDate())}`;
}
function diaNoMes(mes, dia) {
  const [y, m] = partes(mes);
  return `${mes}-${pad(Math.min(dia, new Date(y, m, 0).getDate()))}`;
}
function nomeMes(mes, curto = false) {
  const [y, m] = partes(mes);
  const dt = new Date(y, m - 1, 1);
  if (curto) return dt.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") + "/" + String(y).slice(2);
  return dt.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).replace(" de ", " ");
}
const soNomeMes = (mes) => nomeMes(mes).split(" ")[0];
function nomeDia(data) {
  const [y, m, d] = partes(data);
  const t = new Date(y, m - 1, d).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const dataBR = (data) => { const [y, m, d] = partes(data); return `${pad(d)}/${pad(m)}/${y}`; };
const diaMes = (data) => { const [, m, d] = partes(data); return `${pad(d)}/${pad(m)}`; };
const diaDaSemana = (data) => { const [y, m, d] = partes(data); return new Date(y, m - 1, d).getDay(); };
const NOMES_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const semParcela = (d) => (d || "").replace(/\s*\(\d+\/\d+\)$/, "").trim();

const CORES = ["#0F172A", "#10B981", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#14B8A6", "#EC4899", "#64748B", "#84CC16", "#CBD5E1"];
const TIPOS_CONTA = { banco: "Conta bancária", poupanca: "Poupança", carteira: "Dinheiro / carteira", investimento: "Investimento" };
const ICONE_CONTA = { banco: "landmark", poupanca: "piggy-bank", carteira: "banknote", investimento: "trending-up", cartao: "credit-card" };

const ICONES_CAT = [
  [/aluguel|condom|morad|casa/i, "house", "azul"],
  [/energia|luz/i, "zap", "amarelo"],
  [/internet|wi-?fi/i, "wifi", "azul"],
  [/água|agua/i, "droplet", "azul"],
  [/mercado|feira/i, "shopping-cart", "verde"],
  [/delivery|ifood/i, "bike", "amarelo"],
  [/restaur|aliment|lanche/i, "utensils", "amarelo"],
  [/combust|uber|transp|carro|ônibus|onibus/i, "car", "azul"],
  [/academia/i, "dumbbell", "vermelho"],
  [/saúde|saude|farm|médic|medic|consult/i, "heart-pulse", "vermelho"],
  [/educa|curso|escola|faculdade|livro/i, "graduation-cap", "roxo"],
  [/streaming|música|musica|assinatura|nuvem/i, "tv", "roxo"],
  [/cinema|lazer|viagem|passeio|show/i, "party-popper", "roxo"],
  [/compra|roupa|loja/i, "shopping-bag", "amarelo"],
  [/imposto|taxa|iptu|ipva/i, "receipt", "cinza"],
  [/fatura|cartão de crédito|cartao de credito/i, "credit-card", "azul"],
  [/emprést|emprest|dívida|divida|financiamento/i, "hand-coins", "amarelo"],
  [/família|familia|pai|mãe|mae/i, "heart-handshake", "roxo"],
  [/salário|salario/i, "briefcase", "verde"],
  [/freela|venda|extra/i, "store", "verde"],
  [/invest|rendimento/i, "trending-up", "verde"],
  [/reembolso|pix recebido/i, "undo-2", "verde"]
];
function iconeLanc(l) {
  if (l.tipo === "transferencia") return ["arrow-left-right", "azul"];
  const texto = [l.subcategoria, l.descricao, l.categoria].filter(Boolean).join(" ");
  for (const [re, nome, cor] of ICONES_CAT) if (re.test(texto)) return [nome, cor];
  return l.tipo === "receita" ? ["arrow-down-left", "verde"] : ["circle-dollar-sign", "cinza"];
}
const icLanc = (l) => { const [n, c] = iconeLanc(l); return `<span class="ic-cat ${c}">${ic(n)}</span>`; };

// Preferências deste aparelho (ficam no navegador)
const pref = {
  ler: (k) => { try { return localStorage.getItem("financas-" + k); } catch { return null; } },
  gravar: (k, v) => { try { localStorage.setItem("financas-" + k, v); } catch {} },
  apagar: (k) => { try { localStorage.removeItem("financas-" + k); } catch {} }
};

// ---------------------------------------------------------------------
//  Estado
// ---------------------------------------------------------------------
const estado = {
  privado: pref.ler("privado") === "1",
  store: null,
  usuario: null,
  mes: mesDeHoje(),
  tudo: [],           // todos os lançamentos ativos, inclusive gastos de outras pessoas nos cartões delas
  todos: [],          // lançamentos ativos que são seus (base dos relatórios)
  lixeira: [],        // lançamentos excluídos (até 30 dias)
  cfg: null,
  aba: "resumo",
  vista: "lista",
  dia: null,
  anoRel: Number(mesDeHoje().slice(0, 4)),
  faturaAberta: null,
  selecionando: false,
  selecionados: new Set(),
  catAberta: null,
  graficos: {},
  pararDeOuvir: null,
  primeiraCarga: true,
  casal: null,
  casalDados: { compras: [], acertos: [], metas: [], revelacoes: [], saude: [] },
  casalCarregando: false,
  casalErro: "",
  pararCasal: null,
  anoMetas: null
};

const TITULOS = {
  resumo: ["Visão geral", "Como está o seu mês"],
  lancamentos: ["Lançamentos", "Receitas, despesas e transferências"],
  contas: ["Contas e cartões", "Saldos, faturas e limites"],
  relatorios: ["Relatórios", "Tendências, projeções e hábitos"],
  metas: ["Metas e caixinhas", "Metas do ano, metas de dinheiro e caixinhas"],
  desejos: ["Lista de desejos", "O que você quer comprar, com calma"],
  emprestimos: ["Dívidas e empréstimos", "Plano para quitar, quem te deve e quem você deve"],
  orcamento: ["Orçamento", "Dê um destino para cada real do mês"],
  casal: ["Nós dois", "Compras juntos, acertos e metas do casal"],
  saude: ["Saúde", "Consultas, hábitos da semana e marcos"],
  ajustes: ["Ajustes", "Categorias, segurança e dados"]
};

// ---------------------------------------------------------------------
//  Contas, cartões e faturas
// ---------------------------------------------------------------------
const contas = () => estado.cfg?.contas || [];
const contaPorId = (id) => contas().find((c) => c.id === id);
const nomeConta = (id) => contaPorId(id)?.nome || "—";
const contasCaixa = () => contas().filter((c) => c.tipo !== "cartao");
const cartoes = () => contas().filter((c) => c.tipo === "cartao");
// "Empréstimo" em Contas e cartões: funciona como um cartão (compra parcelada, parcela do mês, Pagar parcela), sem limite
const cartoesCredito = () => cartoes().filter((c) => !c.emprestimo);
const contasEmprestimo = () => cartoes().filter((c) => c.emprestimo);
const nomeFaturaDe = (c) => (c?.emprestimo ? "Parcela" : "Fatura");
const ehCompraCartao = (l) => l.tipo === "despesa" && !!l.fatura;

function calcFatura(cartao, data) {
  const fech = Number(cartao.fechamento) || 1;
  const venc = Number(cartao.vencimento) || 10;
  const dia = partes(data)[2];
  const mesFechamento = dia < fech ? data.slice(0, 7) : somarMes(data.slice(0, 7), 1);
  return venc > fech ? mesFechamento : somarMes(mesFechamento, 1);
}
const vencimentoFatura = (c, fatura) => diaNoMes(fatura, Number(c.vencimento) || 10);
function fechamentoFatura(c, fatura) {
  const fech = Number(c.fechamento) || 1, venc = Number(c.vencimento) || 10;
  return diaNoMes(venc > fech ? fatura : somarMes(fatura, -1), fech);
}
// "Pagamento com saldo" (antecipação): dinheiro que já saiu da conta para abater a fatura antes do vencimento
const antecipacoesDaFatura = (cartaoId, fatura) => estado.tudo.filter((l) => l.tipo === "transferencia" && l.antecipacao && !l.abatida && l.destinoId === cartaoId && l.fatura === fatura);
// Limite usado do cartão: tudo o que está em aberto (inclusive parcelas futuras, como o banco reserva)
// menos o que já foi pago com saldo e ainda não entrou num pagamento de fatura
const limiteUsado = (cartaoId) => arred(
  soma(estado.tudo.filter((l) => l.contaId === cartaoId && l.fatura && !l.pago && l.tipo === "despesa")) -
  soma(estado.tudo.filter((l) => l.tipo === "transferencia" && l.antecipacao && !l.abatida && l.destinoId === cartaoId)));
const comprasDaFatura = (cartaoId, fatura) => estado.tudo.filter((l) => l.contaId === cartaoId && l.fatura === fatura && l.tipo === "despesa");

function statusFatura(c, fatura, itens) {
  if (!itens.length) return { cod: "cinza", txt: "Sem compras" };
  if (itens.every((l) => l.pago)) return { cod: "verde", txt: "Paga" };
  const hoje = hojeISO();
  if (hoje > vencimentoFatura(c, fatura)) return { cod: "vermelho", txt: "Vencida" };
  if (hoje >= fechamentoFatura(c, fatura)) return { cod: "amarelo", txt: c.emprestimo ? "A pagar" : "Fechada" };
  return { cod: "azul", txt: "Aberta" };
}

function saldoConta(id) {
  const c = contaPorId(id);
  let s = Number(c?.saldoInicial) || 0;
  for (const l of estado.todos) {
    if (!l.pago) continue;
    const v = Number(l.valor) || 0;
    if (l.tipo === "receita" && l.contaId === id) s += v;
    else if (l.tipo === "despesa" && !l.fatura && l.contaId === id) s -= v;
    else if (l.tipo === "despesa" && l.fatura && l.pagoCom === id) s -= v;
    else if (l.tipo === "ajuste" && l.contaId === id) s += l.sentido === "-" ? -v : v;
    else if (l.tipo === "transferencia" && !l.abatida) {
      if (l.contaId === id) s -= v;
      if (l.destinoId === id) s += v;
    }
  }
  return arred(s);
}

function pendenteAte(id, ate, desde = "") {
  let s = 0;
  for (const l of estado.todos) {
    if (l.pago || l.fatura || l.data > ate || (desde && l.data <= desde)) continue;
    const v = Number(l.valor) || 0;
    if (l.tipo === "receita" && l.contaId === id) s += v;
    else if (l.tipo === "despesa" && l.contaId === id) s -= v;
    else if (l.tipo === "transferencia") {
      if (l.contaId === id) s -= v;
      if (l.destinoId === id) s += v;
    }
  }
  return s;
}

function faturasEmAberto() {
  const mapa = {};
  for (const l of estado.todos) {
    if (!ehCompraCartao(l) || l.pago) continue;
    const c = contaPorId(l.contaId);
    if (!c) continue;
    const k = l.contaId + "|" + l.fatura;
    mapa[k] ??= { cartao: c, fatura: l.fatura, total: 0, venc: vencimentoFatura(c, l.fatura) };
    mapa[k].total += Number(l.valor) || 0;
  }
  for (const f of Object.values(mapa)) {
    f.antecipado = arred(soma(antecipacoesDaFatura(f.cartao.id, f.fatura)));
    f.total = arred(Math.max(0, f.total - f.antecipado));
  }
  return Object.values(mapa).filter((f) => f.total > 0.004);   // fatura toda antecipada não aparece como "a pagar"
}

function saldoPrevistoFimDoMes(mes) {
  const caixa = contasDisponiveis();     // o que está separado nas metas do casal não conta como disponível
  const fim = fimDoMes(mes);
  const saldo = caixa.reduce((t, c) => t + saldoConta(c.id), 0);
  const faturas = faturasEmAberto().filter((f) => f.venc <= fim).reduce((t, f) => t + f.total, 0);
  return saldo + caixa.reduce((t, c) => t + pendenteAte(c.id, fim), 0) - faturas;
}

// ---------------------------------------------------------------------
//  Telas, avisos e erros
// ---------------------------------------------------------------------
function mostrar(tela) {
  $("#tela-carregando").hidden = tela !== "carregando";
  $("#tela-login").hidden = tela !== "login";
  $("#app").hidden = tela !== "app";
}

let toastTimer;
function toast(msg, acao = null) {
  const t = $("#toast");
  $("#toast-texto").textContent = msg;
  const b = $("#toast-acao");
  b.hidden = !acao;
  if (acao) {
    b.textContent = acao.txt;
    b.onclick = () => { t.hidden = true; acao.fn(); };
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), acao ? 6000 : 3200);
}

function mensagemErro(e) {
  const c = e?.code || "";
  if (c.includes("unauthorized-domain")) return "Este endereço não está autorizado no Firebase. Vá em Authentication > Configurações > Domínios autorizados e adicione o domínio do site.";
  if (c.includes("popup-blocked")) return "O navegador bloqueou a janela de login. Libere pop-ups para este site e tente de novo.";
  if (c.includes("operation-not-allowed")) return "O login com Google não está ativado no Firebase (Authentication > Método de login).";
  if (c.includes("permission-denied")) return "Sem permissão no Firestore. Confira se publicou as regras do arquivo firestore.rules.";
  if (c.includes("unavailable")) return "Sem conexão com o Firebase no momento.";
  return e?.message || "Algo deu errado.";
}

function mostrarErroLogin(msg) {
  const el = $("#login-erro");
  el.textContent = msg;
  el.hidden = false;
}

// ---------------------------------------------------------------------
//  Início
// ---------------------------------------------------------------------
async function iniciar() {
  icones();
  try {
    estado.store = await criarStore(firebaseConfig);
  } catch (e) {
    console.error(e);
    mostrar("login");
    $("#btn-login").disabled = true;
    mostrarErroLogin("Não foi possível carregar o Firebase. Verifique a internet e os dados em js/firebase-config.js.");
    return;
  }
  $("#aviso-demo").hidden = estado.store.modo !== "demo";

  estado.store.onAuth(async (usuario) => {
    if (estado.pararDeOuvir) { estado.pararDeOuvir(); estado.pararDeOuvir = null; }
    if (estado.pararCasal) { estado.pararCasal(); estado.pararCasal = null; }
    if (estado.pararConfig) { estado.pararConfig(); estado.pararConfig = null; }
    if (!usuario) { mostrar("login"); return; }

    if (emailsPermitidos.length && !emailsPermitidos.includes(usuario.email)) {
      await estado.store.logout();
      mostrar("login");
      mostrarErroLogin(`A conta ${usuario.email} não tem acesso a este site.`);
      return;
    }

    estado.usuario = usuario;
    const foto = $("#usuario-foto");
    foto.hidden = !usuario.foto;
    $("#usuario-avatar").hidden = !!usuario.foto;
    if (usuario.foto) foto.src = usuario.foto;
    $("#usuario-nome").textContent = usuario.nome || "Você";
    $("#usuario-email").textContent = usuario.email || (estado.store.modo === "demo" ? "Modo demonstração" : "");
    $("#btn-sair").title = estado.store.modo === "demo" ? "Recomeçar demonstração" : "Sair";

    try { estado.cfg = await estado.store.lerConfig(); }
    catch (e) { toast(mensagemErro(e)); estado.cfg = structuredClone(CONFIG_PADRAO); }
    for (const [k, v] of Object.entries(CONFIG_PADRAO)) estado.cfg[k] ??= structuredClone(v);

    mostrar("app");
    verificarBloqueio();
    iniciarCasal();
    estado.pararConfig = estado.store.observarConfig((cfg) => receberConfigDeFora(cfg));
    estado.pararDeOuvir = estado.store.observar(
      (lista) => {
        estado.tudo = lista.filter((l) => !l.excluidoEm);
        estado.todos = estado.tudo.filter((l) => !l.deTerceiro);
        estado.lixeira = lista.filter((l) => l.excluidoEm);
        limparLixeiraAntiga();
        renderAtivo();
        if (estado.primeiraCarga) { estado.primeiraCarga = false; talvezMostrarRetrospectiva(); migrarDividas().catch((e) => console.error(e)); }
        agendarSincCasal();
        agendarSincEmp();
      },
      (e) => toast(mensagemErro(e))
    );
  });
}

// Config alterado em outro aparelho: aplica na hora, ou quando a janela aberta fechar
// (assim nada que você está editando agora se perde)
function receberConfigDeFora(cfg) {
  if (!estado.cfg || JSON.stringify(cfg) === JSON.stringify(estado.cfg)) return;
  if (document.querySelector("dialog[open]")) { estado.cfgPendente = cfg; return; }
  aplicarConfigDeFora(cfg);
}
function aplicarConfigDeFora(cfg) {
  estado.cfgPendente = null;
  const casalAntes = estado.cfg.casalId;
  for (const [k, v] of Object.entries(CONFIG_PADRAO)) cfg[k] ??= structuredClone(v);
  estado.cfg = cfg;
  if (cfg.casalId !== casalAntes) iniciarCasal();
  renderAtivo();
}
document.addEventListener("close", (e) => {
  if (e.target.tagName === "DIALOG" && estado.cfgPendente) setTimeout(() => { if (estado.cfgPendente && !document.querySelector("dialog[open]")) aplicarConfigDeFora(estado.cfgPendente); }, 0);
}, true);

async function salvarCfg(msg) {
  try {
    await estado.store.salvarConfig(estado.cfg);
    renderAtivo();
    if (msg) toast(msg);
  } catch (e) { toast(mensagemErro(e)); }
}

// ---------------------------------------------------------------------
//  Navegação
// ---------------------------------------------------------------------
const RENDER = {};

function renderAtivo() {
  if (!estado.cfg) return;
  atualizarSaldosDividas();
  atualizarEmprestimos();
  $("#mes-atual").textContent = nomeMes(estado.mes);
  const [t, s] = TITULOS[estado.aba];
  $("#titulo-pagina").textContent = t;
  $("#subtitulo-pagina").textContent = s;
  RENDER[estado.aba]();
  atualizarBadges();
  icones();
}

function irPara(aba) {
  estado.aba = aba;
  if (aba !== "lancamentos") sairSelecao(false);
  $$(".menu-item").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === aba));
  // na barra de baixo, as abas que não têm botão próprio acendem o "Mais"
  const naBarra = ["resumo", "lancamentos", "casal"].includes(aba);
  $$(".nav-celular [data-aba]").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === aba));
  $("#nav-mais")?.classList.toggle("ativa", !naBarra);
  $$(".painel").forEach((p) => (p.hidden = p.id !== `aba-${aba}`));
  fecharMenu();
  renderAtivo();
  window.scrollTo({ top: 0 });
}

function mudarMes(novo) {
  estado.mes = novo;
  estado.dia = null;
  estado.faturaAberta = estado.faturaAberta ? { ...estado.faturaAberta, fatura: novo } : null;
  renderAtivo();
}

function abrirMenu() { $("#sidebar").classList.add("aberta"); $("#sidebar-fundo").hidden = false; }
function fecharMenu() { $("#sidebar").classList.remove("aberta"); $("#sidebar-fundo").hidden = true; }

function atualizarBadges() {
  const hoje = hojeISO();
  const n = (estado.cfg.emprestimos || []).filter((e) => !e.quitado && e.direcao === "me-deve"
    && (empParcelado(e) ? (situacaoEmp(e).proxima?.data || "9999") < hoje : e.lembrete && e.lembrete <= hoje)).length;
  const b = $("#badge-emprestimos");
  b.hidden = !n;
  b.textContent = n;
  atualizarBadgeCasal();
  const pc = $("#nav-ponto-casal"); if (pc) pc.hidden = $("#badge-casal")?.hidden ?? true;
  const bs = $("#badge-saude");
  if (bs && typeof atrasadasSaude === "function") { const a = atrasadasSaude().length; bs.hidden = !a; bs.textContent = a; }
  // ponto no "Mais" quando alguma aba do menu (fora as da barra) pede atenção
  const pm = $("#nav-ponto-mais");
  if (pm) pm.hidden = ![...document.querySelectorAll(".menu-badge")].some((x) => !x.hidden && x.id !== "badge-casal");
}

function variacaoChip(atual, anterior, maiorEhBom) {
  if (!anterior || estado.privado) return "";
  const v = (atual - anterior) / anterior;
  if (Math.abs(v) < 0.005) return "";
  const bom = maiorEhBom ? v > 0 : v < 0;
  return `<span class="var-chip ${bom ? "bom" : "ruim"}">${ic(v > 0 ? "trending-up" : "trending-down")}${Math.abs(Math.round(v * 100))}%</span>`;
}

// ---------------------------------------------------------------------
//  VISÃO GERAL
// ---------------------------------------------------------------------
// empréstimo que entrou na conta mexe no saldo, mas não é renda: fica fora de receitas, relatórios e regra 50/30/20
const naoEhRenda = (l) => l.tipo === "receita" && l.categoria === "Empréstimo recebido";
const doMesSemTransf = (mes) => estado.todos.filter((l) => l.mes === mes && l.tipo !== "transferencia" && !naoEhRenda(l));
// Pagamento com saldo (antecipação de fatura): o dinheiro saiu no mês em que você pagou, não no mês da fatura.
// mais  = antecipações feitas neste mês para faturas dos meses seguintes (saíram agora)
// menos = parte da fatura deste mês que já foi paga em meses anteriores (não sai de novo)
function ajusteAntecipacoes(mes) {
  let mais = 0, menos = 0;
  for (const l of estado.todos) {
    if (l.tipo !== "transferencia" || !l.antecipacao || !l.fatura) continue;
    const feitaEm = l.data.slice(0, 7), v = Number(l.valor) || 0;
    if (feitaEm === mes && l.fatura > mes) mais += v;
    if (l.fatura === mes && feitaEm < mes) menos += v;
  }
  return { mais: arred(mais), menos: arred(menos), total: arred(mais - menos) };
}
function totaisDoMes(mes) {
  const l = doMesSemTransf(mes);
  return [arred(soma(l.filter((x) => x.tipo === "receita"))), arred(soma(l.filter((x) => x.tipo === "despesa")) + ajusteAntecipacoes(mes).total)];
}

RENDER.resumo = function renderResumo() {
  const doMes = doMesSemTransf(estado.mes);
  const rec = doMes.filter((l) => l.tipo === "receita");
  const des = doMes.filter((l) => l.tipo === "despesa");
  const ajAnt = ajusteAntecipacoes(estado.mes);
  const tRec = soma(rec), tDes = arred(soma(des) + ajAnt.total), res = tRec - tDes;
  const [recAnt, desAnt] = totaisDoMes(somarMes(estado.mes, -1));

  $("#tot-receitas").textContent = fmt(tRec);
  $("#var-receitas").innerHTML = variacaoChip(tRec, recAnt, true);
  const aReceber = soma(rec.filter((l) => !l.pago));
  $("#sub-receitas").textContent = aReceber > 0 ? `${fmt(aReceber)} a receber` : "vs. mês anterior";

  $("#tot-despesas").textContent = fmt(tDes);
  $("#var-despesas").innerHTML = variacaoChip(tDes, desAnt, false);
  const aPagar = soma(des.filter((l) => !l.pago && !l.fatura));
  const notasDes = [];
  if (ajAnt.menos) notasDes.push(`${fmt(ajAnt.menos)} da fatura já pagos antes`);
  if (ajAnt.mais) notasDes.push(`inclui ${fmt(ajAnt.mais)} de fatura antecipada`);
  if (aPagar) notasDes.push(`${fmt(aPagar)} a pagar`);
  $("#sub-despesas").textContent = notasDes.join(" · ") || "vs. mês anterior";
  $("#sub-despesas").title = ajAnt.menos || ajAnt.mais ? "Pagamento com saldo conta no mês em que o dinheiro saiu da conta" : "";

  const elRes = $("#tot-resultado");
  elRes.textContent = fmt(res);
  elRes.className = "kpi-valor " + (res > 0 ? "positivo" : res < 0 ? "negativo" : "");
  $("#sub-resultado").textContent = tRec > 0
    ? (res >= 0 ? `Sobrou ${Math.round((res / tRec) * 100)}% do que entrou` : `Gastou ${Math.round((-res / tRec) * 100)}% a mais do que entrou`)
    : "Receitas menos despesas";

  const saldo = contasDisponiveis().reduce((t, c) => t + saldoConta(c.id), 0);
  const nasMetasCasal = saldoMetasCasalConta();
  const sepObj = resumoSeparado().separado;
  $("#tot-saldo").textContent = fmt(saldo);
  $("#sub-saldo").innerHTML = [
    sepObj >= 0.01 ? `Livre ${fmt(saldo - sepObj)} · ${fmt(sepObj)} separados em metas e caixinhas` : "",
    estado.mes >= mesDeHoje() ? `Previsto no fim de ${soNomeMes(estado.mes)}: ${fmt(saldoPrevistoFimDoMes(estado.mes))}` : "Saldo de hoje, somando as contas",
    nasMetasCasal >= 0.01 ? `Mais ${fmt(nasMetasCasal)} nas metas do casal` : ""
  ].filter(Boolean).join("<br>");

  renderGastoDiario(tRec, tDes);
  renderRegraResumo();
  renderAlertas();
  renderVencimentos();
  renderOrcamentos(des);
  renderCategorias(des, soma(des));      // por categoria: o que foi comprado, pela fatura
  const meses = Array.from({ length: 6 }, (_, i) => somarMes(estado.mes, i - 5));
  const t = meses.map(totaisDoMes);
  graficoBarras("meses", $("#graf-meses"), meses.map((m) => nomeMes(m, true)), t.map((x) => x[0]), t.map((x) => x[1]));
};

// Quanto ainda dá para gastar por dia sem estourar o mês
function renderGastoDiario(tRec, tDes) {
  const box = $("#gasto-diario");
  const atual = mesDeHoje(), mes = estado.mes;
  const guardarPessoal = (Number(estado.cfg.guardarMensal) || 0) + caixinhasDoMes(mes) + metasDoMesPlano(mes);
  const metasCasal = metasCasalDoMes(mes).parte;
  const guardar = guardarPessoal + metasCasal;
  const livre = tRec - tDes - guardar;
  const diasMes = partes(fimDoMes(mes))[2];
  const diasRestantes = mes === atual ? diasMes - partes(hojeISO())[2] + 1 : mes > atual ? diasMes : 0;

  let titulo, grande, texto;
  if (mes < atual) {
    titulo = `Fechamento de ${soNomeMes(mes)}`;
    grande = fmt(tRec - tDes);
    texto = tRec - tDes >= 0 ? "foi o que sobrou no mês" : "foi o que faltou no mês";
  } else if (livre <= 0) {
    titulo = "Quanto posso gastar por dia";
    grande = "Sem folga";
    texto = `As despesas lançadas${guardar ? " e o que quer guardar" : ""} já passam as receitas em ${fmt(-livre)}.`;
  } else {
    titulo = mes === atual ? "Quanto posso gastar por dia" : `Folga prevista para ${soNomeMes(mes)}`;
    grande = fmt(livre / diasRestantes);
    texto = mes === atual ? `por dia, pelos próximos ${plural(diasRestantes, "dia", "dias")}, sem estourar o mês` : "por dia, se nada mais for lançado";
  }
  const usado = tRec - guardar > 0 ? Math.min(100, (tDes / (tRec - guardar)) * 100) : 100;
  box.innerHTML = `<div class="gasto-dia">
    <div class="grid gap-1">
      <span class="rotulo">${ic("wallet-cards")} ${titulo}</span>
      <span class="grande ${livre <= 0 && mes >= atual ? "text-red-300" : ""}">${grande}</span>
      <span class="sub">${texto}</span>
    </div>
    <div class="detalhes">
      <div><span>Receitas do mês</span><b>${fmt(tRec)}</b></div>
      <div><span>Despesas lançadas</span><b>${fmt(tDes)}</b></div>
      <div><span>Guardar, metas e caixinhas</span><b>${guardarPessoal ? fmt(guardarPessoal) : `<button class="btn-link text-white" data-ir="metas">definir</button>`}</b></div>
      ${metasCasal ? `<div><span>Metas do casal (sua parte)</span><b>${fmt(metasCasal)}</b></div>` : ""}
      <div class="barra mt-1"><div style="width:${usado}%"></div></div>
    </div>
  </div>`;
}

// ---------- Regra 50/30/20 ----------
const PADRAO_NECESSIDADE = /morad|mercado|transp|saúde|saude|educa|imposto|taxa|aluguel|energia|água|agua/i;
const grupoDe = (cat) => estado.cfg.grupos?.[cat] || (PADRAO_NECESSIDADE.test(cat || "") ? "necessidade" : "desejo");

function regraDoMes(mes) {
  const doMes = doMesSemTransf(mes);
  const rec = soma(doMes.filter((l) => l.tipo === "receita"));
  let nec = 0, des = 0;
  doMes.filter((l) => l.tipo === "despesa").forEach((l) => (grupoDe(l.categoria) === "necessidade" ? (nec += Number(l.valor)) : (des += Number(l.valor))));
  const pou = Math.max(0, rec - nec - des - ajusteAntecipacoes(mes).total);
  const pct = (v) => (rec ? (v / rec) * 100 : 0);
  return { rec, nec, des, pou, pNec: pct(nec), pDes: pct(des), pPou: pct(pou) };
}

const REGRA = [
  { k: "nec", p: "pNec", nome: "Necessidades", alvo: 50, cor: "#0F172A", dica: "moradia, mercado, transporte, saúde" },
  { k: "des", p: "pDes", nome: "Desejos", alvo: 30, cor: "#F59E0B", dica: "lazer, restaurantes, compras, assinaturas" },
  { k: "pou", p: "pPou", nome: "Poupança", alvo: 20, cor: "#10B981", dica: "o que sobra para guardar e investir" }
];

function renderRegraResumo() {
  const r = regraDoMes(estado.mes);
  const box = $("#regra-resumo");
  if (!r.rec) {
    box.innerHTML = `<div class="card-topo"><h2>${ic("chart-pie")} Regra 50/30/20</h2></div><p class="vazio">Lance as receitas do mês para ver a divisão.</p>`;
    return;
  }
  box.innerHTML = `<div class="card-topo"><h2>${ic("chart-pie")} Regra 50/30/20</h2><button class="btn-link" data-ir="relatorios">Detalhes</button></div>
    <div class="regra-barra">${REGRA.map((g) => `<div style="width:${Math.min(100, r[g.p])}%;background:${g.cor}"></div>`).join("")}</div>
    <div class="regra-legenda">${REGRA.map((g) => {
      const ok = g.k === "pou" ? r[g.p] >= g.alvo : r[g.p] <= g.alvo;
      return `<div class="regra-linha"><span class="bolinha" style="background:${g.cor}"></span>
        <span>${g.nome}<small>ideal ${g.k === "pou" ? "pelo menos" : "até"} ${g.alvo}%</small></span>
        <span class="dir ${ok ? "positivo" : "negativo"}">${Math.round(r[g.p])}%</span></div>`;
    }).join("")}</div>`;
}

// ---------- Avisos inteligentes ----------
function gastoPorCategoria(filtro) {
  const r = {};
  estado.todos.forEach((l) => {
    if (l.tipo === "despesa" && filtro(l)) { const c = l.categoria || "Sem categoria"; r[c] = (r[c] || 0) + Number(l.valor); }
  });
  return r;
}

function renderAlertas() {
  const box = $("#alertas");
  const hoje = hojeISO(), atual = mesDeHoje(), mes = estado.mes;
  const al = [];
  const add = (nivel, html, acao = null) => al.push({ nivel, html, acao });

  if (mes === atual) {
    const venc = estado.todos.filter((l) => !l.pago && !l.fatura && l.tipo === "despesa" && l.data < hoje);
    const fat = faturasEmAberto().filter((f) => f.venc < hoje);
    const n = venc.length + fat.length;
    if (n) add("alto", `Você tem <b>${plural(n, "conta vencida", "contas vencidas")}</b> somando <b>${fmt(soma(venc) + fat.reduce((t, f) => t + f.total, 0))}</b>.`);
  }
  const sepContas = separadoPorConta();
  for (const c of contasDisponiveis()) {
    const sp = sepContas[c.id]?.total || 0, sd = saldoConta(c.id);
    if (sp > 0.004 && sd - sp < -0.004) add("medio", `Em <b>${esc(c.nome)}</b> você separou ${fmt(sp)} para metas e caixinhas, mas o saldo é ${fmt(sd)}. Confira o saldo ou a conta onde cada meta fica.`, { txt: "Ver contas", ir: "contas" });
  }
  const semConferir = contasDisponiveis().filter((c) => !c.conferidoEm && saldoConta(c.id) < 0);
  if (semConferir.length) add("alto", `O saldo de <b>${esc(semConferir.map((c) => c.nome).join(", "))}</b> está negativo no site e nunca foi conferido com o banco. Confira para o saldo e o previsto ficarem certos.`, { txt: "Conferir saldo", ir: "contas" });
  if (mes >= atual && contasCaixa().length) {
    const prev = saldoPrevistoFimDoMes(mes);
    if (prev < 0) add("alto", `Pelas contas lançadas, o saldo fica <b>negativo em ${fmt(-prev)}</b> no fim de ${soNomeMes(mes)}.`);
  }
  const [rec, des] = totaisDoMes(mes);
  if (rec > 0 && des > rec) add("alto", `As despesas de ${soNomeMes(mes)} passam as receitas em <b>${fmt(des - rec)}</b>.`);

  const orc = limitesDoMes(estado.mes);
  const gastoMes = gastoPorCategoria((l) => l.mes === mes);
  const diasRestantes = mes === atual ? partes(fimDoMes(mes))[2] - partes(hoje)[2] : 0;
  for (const [cat, lim] of Object.entries(orc)) {
    const g = gastoMes[cat] || 0;
    if (!(lim > 0)) continue;
    if (g > lim) add("alto", `Passou <b>${fmt(g - lim)}</b> do limite de <b>${esc(cat)}</b>.`, { txt: "Ver gastos", cat });
    else if (g >= lim * 0.8 && diasRestantes >= 5) add("medio", `Já usou <b>${Math.round((g / lim) * 100)}%</b> do limite de <b>${esc(cat)}</b> e ainda faltam ${diasRestantes} dias.`, { txt: "Ver gastos", cat });
  }

  const anteriores = [1, 2, 3].map((i) => gastoPorCategoria((l) => l.mes === somarMes(mes, -i)));
  Object.entries(gastoMes)
    .map(([cat, g]) => {
      const hist = anteriores.map((h) => h[cat] || 0).filter((v) => v > 0);
      if (hist.length < 2) return null;
      const m = media(hist);
      return { cat, g, m, pct: (g - m) / m };
    })
    .filter((x) => x && x.pct >= 0.25 && x.g - x.m >= 50 && !(orc[x.cat] > 0 && x.g > orc[x.cat]))
    .sort((a, b) => b.g - b.m - (a.g - a.m))
    .slice(0, 2)
    .forEach((x) => add("medio", `<b>${esc(x.cat)}</b> está ${Math.round(x.pct * 100)}% acima da sua média dos últimos 3 meses (${fmt(x.g)} contra ${fmt(x.m)}).`, { txt: "Ver gastos", cat: x.cat }));

  const fixos = nomesFixos();
  if (mes === atual) {
    const dia = partes(hoje)[2], diasMes = partes(fimDoMes(mes))[2];
    if (dia >= 5 && dia < diasMes) {
      const proj = (gastoVariavel(mes, dia, fixos) / dia) * diasMes;
      const hist = [1, 2, 3].map((i) => gastoVariavel(somarMes(mes, -i), 0, fixos)).filter((v) => v > 0);
      const m = media(hist);
      if (hist.length >= 2 && proj > m * 1.15 && proj - m > 100)
        add("medio", `No ritmo atual, os gastos do dia a dia devem fechar o mês perto de <b>${fmt(proj)}</b>, acima da sua média de ${fmt(m)}.`);
    }
  }

  cartoes().forEach((c) => {
    const lim = Number(c.limite) || 0;
    if (!lim) return;
    const usado = limiteUsado(c.id);
    if (usado > lim) add("alto", `O cartão <b>${esc(c.nome)}</b> passou do limite em ${fmt(usado - lim)}.`);
    else if (usado / lim >= 0.9) add("medio", `O cartão <b>${esc(c.nome)}</b> está com só ${fmt(lim - usado)} de limite livre.`);
  });

  for (const e of (estado.cfg.emprestimos || []).filter((x) => !x.quitado && empParcelado(x))) {
    const p = situacaoEmp(e).proxima;
    if (!p) continue;
    if (e.direcao === "me-deve" && p.data < hoje) add("info", `A parcela ${p.empParcela}/${e.parcelas} de <b>${esc(e.pessoa)}</b> (${fmt(p.valor)}) venceu em ${dataBR(p.data)}. Hora de cobrar.`, { txt: "Ver", ir: "emprestimos" });
    if (e.direcao === "eu-devo" && p.data <= dataMaisDias(hoje, 3)) add("medio", `Parcela ${p.empParcela}/${e.parcelas} para <b>${esc(e.pessoa)}</b> (${fmt(p.valor)}) ${p.data < hoje ? `venceu em ${dataBR(p.data)}` : `vence em ${dataBR(p.data)}`}.`, { txt: "Ver", ir: "emprestimos" });
  }
  (estado.cfg.emprestimos || []).filter((e) => !e.quitado && !empParcelado(e) && e.direcao === "me-deve" && e.lembrete && e.lembrete <= hoje).slice(0, 2)
    .forEach((e) => add("info", `Hora de cobrar <b>${esc(e.pessoa)}</b>: faltam ${fmt(e.valor - (e.pago || 0))}.`, { txt: "Ver", ir: "emprestimos" }));
  (estado.cfg.emprestimos || []).filter((e) => !e.quitado && !empParcelado(e) && e.direcao === "eu-devo" && e.lembrete && e.lembrete <= dataMaisDias(hoje, 3)).slice(0, 2)
    .forEach((e) => add("medio", `Combinado de pagar <b>${esc(e.pessoa)}</b> ${e.lembrete < hoje ? `desde ${dataBR(e.lembrete)}` : `até ${dataBR(e.lembrete)}`}: faltam ${fmt(e.valor - (e.pago || 0))}.`, { txt: "Ver", ir: "emprestimos" }));

  recorrentes()
    .filter((r) => r.fixo && r.variacao >= 0.03 && r.ultimoMes >= somarMes(atual, -1))
    .slice(0, 2)
    .forEach((r) => add("info", `<b>${esc(r.nome)}</b> ficou ${Math.round(r.variacao * 100)}% mais cara: de ${fmt(r.anterior)} para ${fmt(r.valor)}.`, { txt: "Ver assinaturas", ir: "relatorios" }));

  if (!al.some((a) => a.nivel === "alto") && rec > 0 && rec - des >= rec * 0.2)
    add("bom", `Mandou bem: está sobrando <b>${Math.round(((rec - des) / rec) * 100)}%</b> do que entrou em ${soNomeMes(mes)}. Que tal mandar uma parte para uma meta?`, { txt: "Ver metas", ir: "metas" });

  alertasExtras(add, mes, atual, hoje);
  const ordem = { alto: 0, medio: 1, info: 2, bom: 3 };
  const icone = { alto: "circle-alert", medio: "triangle-alert", info: "info", bom: "circle-check" };
  const lista = al.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]).slice(0, 6);
  box.hidden = !lista.length;
  box.innerHTML = lista.map((a) => `
    <div class="alerta-card ${a.nivel}"><span class="ic">${ic(icone[a.nivel])}</span>
      <div>${a.html}${a.acao ? `<br><button class="btn-link" ${a.acao.cat ? `data-filtrar-cat="${esc(a.acao.cat)}"` : `data-ir="${a.acao.ir}"`}>${a.acao.txt}</button>` : ""}</div>
    </div>`).join("");
}

function gastoVariavel(mes, ateDia, fixos) {
  return soma(estado.todos.filter((l) =>
    l.tipo === "despesa" && !l.grupo && l.data.startsWith(mes) && (!ateDia || partes(l.data)[2] <= ateDia) &&
    !fixos.has(semParcela(l.descricao).toLowerCase())));
}
const nomesFixos = () => new Set(recorrentes().filter((r) => r.fixo || r.meses >= 5).map((r) => r.nome.toLowerCase()));

// ---------- Vencimentos ----------
function renderVencimentos() {
  const hoje = hojeISO();
  // mês atual: atrasados + próximos 14 dias; outro mês: o que vence naquele mês
  const outroMes = estado.mes !== mesDeHoje();
  const inicio = outroMes ? `${estado.mes}-01` : "0000";
  const limite = outroMes ? fimDoMes(estado.mes) : dataMaisDias(hoje, 14);
  const sub = $("#venc-sub");
  if (sub) sub.textContent = outroMes ? `Em ${nomeMes(estado.mes)}` : "Próximos 14 dias";
  const itens = estado.todos
    .filter((l) => !l.pago && !l.fatura && l.data <= limite && l.data >= inicio)
    .map((l) => ({ tipo: l.tipo, desc: l.descricao, valor: l.valor, data: l.data, id: l.id, l,
                   extra: l.tipo === "transferencia" ? `${nomeConta(l.contaId)} → ${nomeConta(l.destinoId)}` : nomeConta(l.contaId) }));
  faturasEmAberto().filter((f) => f.venc <= limite && f.venc >= inicio).forEach((f) => itens.push({
    tipo: "fatura", desc: `${nomeFaturaDe(f.cartao)} ${f.cartao.nome}`, valor: f.total, data: f.venc, cartaoId: f.cartao.id, fatura: f.fatura, extra: nomeMes(f.fatura, true)
  }));
  itens.sort((a, b) => a.data.localeCompare(b.data));

  const grupos = [
    ["Vencidos", itens.filter((i) => i.data < hoje), "vermelho"],
    ["Hoje", itens.filter((i) => i.data === hoje), ""],
    ["Próximos dias", itens.filter((i) => i.data > hoje), ""]
  ].filter((g) => g[1].length);

  const box = $("#lista-vencimentos");
  if (!grupos.length) { box.innerHTML = `<div class="card-vazio">${ic("circle-check")}${outroMes ? `Nada pendente em ${nomeMes(estado.mes)}.` : "Nada vencendo nos próximos 14 dias."}</div>`; return; }
  box.innerHTML = grupos.map(([titulo, lista, cls]) => `
    <div class="venc-grupo ${cls}">${titulo} · ${fmt(soma(lista.filter((i) => i.tipo !== "receita")))}</div>
    ${lista.map((i) => {
      const icone = i.tipo === "fatura" ? `<span class="ic-cat azul">${ic("credit-card")}</span>` : icLanc(i.l);
      const botao = i.tipo === "fatura"
        ? `<button class="badge azul" data-pagar-fatura="${i.cartaoId}|${i.fatura}">${ic("credit-card")}Pagar</button>`
        : `<button class="badge ${i.tipo === "receita" ? "verde" : "cinza"}" data-alternar="${i.id}">${ic("check")}${i.tipo === "receita" ? "Recebi" : i.tipo === "transferencia" ? "Feita" : "Paguei"}</button>`;
      return `<div class="venc-item">${icone}
        <div class="info"><span>${esc(i.desc)}</span><span class="data ${i.data < hoje ? "atrasado" : ""}">${diaMes(i.data)} · ${esc(i.extra)}</span></div>
        <div class="dir"><span class="num ${i.tipo === "receita" ? "positivo" : ""}">${i.tipo === "receita" ? "+ " : ""}${fmt(i.valor)}</span>${botao}</div>
      </div>`;
    }).join("")}`).join("");
}

// ---------- Orçamento ----------
function renderOrcamentos(des) {
  const orc = limitesDoMes(estado.mes);
  const cats = Object.keys(orc).filter((c) => Number(orc[c]) > 0);
  const box = $("#lista-orcamentos");
  if (!cats.length) {
    box.innerHTML = `<div class="card-vazio">${ic("gauge")}Nenhum limite definido ainda.<button class="btn-link" data-ir="orcamento">Planejar o orçamento do mês</button></div>`;
    return;
  }
  box.innerHTML = cats.map((cat) => {
    const limite = Number(orc[cat]);
    const gasto = soma(des.filter((l) => l.categoria === cat));
    const pct = limite ? (gasto / limite) * 100 : 0;
    const cls = pct > 100 ? "estourou" : pct >= 80 ? "alerta" : "verde";
    const resto = limite - gasto;
    return `<div class="orc">
      <div class="orc-topo"><button class="btn-link-sutil" ${attrFiltro({ cat, tipo: "despesa" })}>${esc(cat)}</button><span>${fmt(gasto)} de ${fmt(limite)}</span></div>
      <div class="barra ${cls}"><div style="width:${Math.min(pct, 100)}%"></div></div>
      <span class="sub ${resto < 0 ? "atrasado" : ""}">${resto >= 0 ? `Ainda pode gastar ${fmt(resto)}` : `Passou ${fmt(-resto)} do limite`}</span>
    </div>`;
  }).join("");
}

// ---------- Gráficos ----------
function renderCategorias(des, total) {
  const porCat = {};
  des.forEach((l) => (porCat[l.categoria || "Sem categoria"] = (porCat[l.categoria || "Sem categoria"] || 0) + Number(l.valor)));
  const itens = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const ul = $("#lista-categorias");
  const canvas = $("#graf-categorias");
  if (estado.graficos.cat) { estado.graficos.cat.destroy(); estado.graficos.cat = null; }
  if (!itens.length) {
    ul.innerHTML = `<li class="vazio" style="display:block">Nenhuma despesa neste mês.</li>`;
    canvas.parentElement.hidden = true;
    return;
  }
  canvas.parentElement.hidden = false;
  ul.innerHTML = itens.map(([cat, v], i) => `
    <li class="clicavel" ${attrFiltro({ cat, tipo: "despesa" })} title="Ver os lançamentos de ${esc(cat)}"><span class="bolinha" style="background:${CORES[i % CORES.length]}"></span>
    <span>${esc(cat)}</span><span class="num font-semibold">${fmt(v)}</span>
    <span class="pct">${total ? Math.round((v / total) * 100) : 0}%</span></li>`).join("");
  if (!window.Chart) return;
  estado.graficos.cat = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels: itens.map((i) => i[0]),
      datasets: [{ data: itens.map((i) => arred(i[1])), backgroundColor: itens.map((_, i) => CORES[i % CORES.length]), borderWidth: 3, borderColor: "#fff", hoverOffset: 6 }]
    },
    options: {
      maintainAspectRatio: false, cutout: "68%",
      plugins: { legend: { display: false }, tooltip: { ...TOOLTIP, callbacks: { label: (c) => ` ${c.label}: ${fmt(c.parsed)}` } } }
    }
  });
}

const TOOLTIP = { backgroundColor: "#0F172A", padding: 10, cornerRadius: 10, titleFont: { weight: "700" }, bodyFont: { weight: "500" }, boxPadding: 4 };
const EIXO_Y = { grid: { color: "#F1F5F9" }, border: { display: false }, ticks: { color: "#94A3B8", callback: (v) => "R$ " + fmtCurto(v) } };
const EIXO_X = { grid: { display: false }, border: { display: false }, ticks: { color: "#94A3B8" } };
const LEGENDA = { position: "bottom", labels: { boxWidth: 8, boxHeight: 8, usePointStyle: true, pointStyle: "circle", color: "#475569", padding: 16 } };

function graficoBarras(chave, canvas, rotulos, rec, des, comLinha = false) {
  if (estado.graficos[chave]) { estado.graficos[chave].destroy(); estado.graficos[chave] = null; }
  if (!window.Chart) return;
  const datasets = [
    { label: "Receitas", data: rec, backgroundColor: "#10B981", borderRadius: 7, maxBarThickness: 26, order: 2 },
    { label: "Despesas", data: des, backgroundColor: "#F87171", borderRadius: 7, maxBarThickness: 26, order: 2 }
  ];
  if (comLinha) datasets.push({ type: "line", label: "Resultado", data: rec.map((r, i) => arred(r - des[i])), borderColor: "#0F172A", backgroundColor: "#0F172A", pointRadius: 3, borderWidth: 2, tension: 0.35, order: 1 });
  estado.graficos[chave] = new Chart(canvas, {
    type: "bar",
    data: { labels: rotulos, datasets },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: LEGENDA, tooltip: { ...TOOLTIP, callbacks: { label: (c) => ` ${c.dataset.label}: ${fmt(c.parsed.y)}` } } },
      scales: { x: EIXO_X, y: EIXO_Y }
    }
  });
}

// ---------------------------------------------------------------------
//  LANÇAMENTOS (lista, calendário, seleção em lote)
// ---------------------------------------------------------------------
function preencherFiltros() {
  const selCat = $("#f-categoria"), atualCat = selCat.value;
  const cats = new Set([...estado.cfg.despesa, ...estado.cfg.receita, ...estado.todos.map((l) => l.categoria)].filter(Boolean));
  selCat.innerHTML = `<option value="">Todas as categorias</option>` + [...cats].sort((a, b) => a.localeCompare(b)).map((c) => `<option>${esc(c)}</option>`).join("");
  selCat.value = cats.has(atualCat) ? atualCat : "";

  const selConta = $("#f-conta"), atualConta = selConta.value;
  selConta.innerHTML = `<option value="">Todas as contas</option>` + contas().map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join("");
  selConta.value = contaPorId(atualConta) ? atualConta : "";
}

// Leva para Lançamentos com filtros limpos e só o que foi pedido: { cat, conta, tipo, busca, mes, status }
function filtrarLancamentos({ cat = "", conta = "", tipo = "", busca = "", mes = "", status = "" } = {}) {
  if (mes && mes !== estado.mes) estado.mes = mes;
  estado.dia = null;
  estado.vista = "lista";
  if ($("#modo-vista")) $$("#modo-vista input, #modo-vista option").forEach((el) => { if (el.value === "lista") { el.checked = true; el.selected = true; } });
  irPara("lancamentos");
  $("#f-busca").value = busca;
  $("#f-tipo").value = tipo;
  $("#f-conta").value = conta;
  $("#f-status").value = status;
  if ($("#f-origem")) $("#f-origem").value = "";
  if (cat && ![...$("#f-categoria").options].some((o) => o.value === cat)) $("#f-categoria").insertAdjacentHTML("beforeend", `<option value="${esc(cat)}">${esc(cat)}</option>`);
  $("#f-categoria").value = cat;
  renderAtivo();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
const attrFiltro = (o) => `data-filtrar="${esc(new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString())}"`;

function lancamentosFiltrados() {
  const busca = $("#f-busca").value.trim().toLowerCase();
  const tipo = $("#f-tipo").value, cat = $("#f-categoria").value, conta = $("#f-conta").value, st = $("#f-status").value;
  return estado.tudo.filter((l) =>
    l.mes === estado.mes &&
    (!estado.dia || l.data === estado.dia) &&
    (!tipo || l.tipo === tipo) &&
    (!cat || l.categoria === cat) &&
    (!conta || l.contaId === conta || l.destinoId === conta || l.pagoCom === conta) &&
    (!st || (st === "pago" ? l.pago : !l.pago)) &&
    (!$("#f-origem")?.value || ($("#f-origem").value === "importado") === ehImportado(l)) &&
    (!busca || `${l.descricao} ${l.subcategoria || ""} ${l.obs || ""}`.toLowerCase().includes(busca))
  ).sort((a, b) => b.data.localeCompare(a.data) || (a.descricao || "").localeCompare(b.descricao || ""));
}

function linhaLancamento(l, { acoes = true, lixeira = false } = {}) {
  const transf = l.tipo === "transferencia";
  const rec = l.tipo === "receita";
  const catTexto = [l.categoria, l.subcategoria].filter(Boolean).map(esc).join(" › ");
  let meta, status;
  if (l.tipo === "ajuste") {
    meta = `${esc(nomeConta(l.contaId))} · conferência com o banco`;
    status = `<span class="badge cinza">${ic("scale")}ajuste</span>`;
  } else if (transf && l.antecipacao) {
    meta = `Pagamento com saldo · saiu de ${esc(nomeConta(l.contaId))} · abate a fatura ${l.fatura ? nomeMes(l.fatura, true) : ""} do ${esc(nomeConta(l.destinoId))}`;
    status = `<button class="badge ${l.abatida ? "verde" : "azul"}" data-ver-fatura="${l.destinoId}|${l.fatura}" title="Ver fatura">${ic("credit-card")}${l.abatida ? "Fatura paga" : "Antecipado"}</button>`;
  } else if (transf) {
    meta = `${esc(nomeConta(l.contaId))} → ${esc(nomeConta(l.destinoId))}`;
    status = `<button class="badge ${l.pago ? "azul" : "amarelo"}" data-alternar="${l.id}">${l.pago ? "Feita" : "Agendada"}</button>`;
  } else if (l.fatura) {
    meta = `${catTexto} · ${esc(nomeConta(l.contaId))} · compra em ${diaMes(l.data)}`;
    status = `<button class="badge ${l.pago ? "verde" : "roxo"}" data-ver-fatura="${l.contaId}|${l.fatura}" title="Ver fatura">${ic("credit-card")}${l.pago ? "Fatura paga" : "Na fatura"}</button>`;
  } else {
    meta = `${catTexto} · ${esc(nomeConta(l.contaId))}`;
    status = `<button class="badge ${l.pago ? "verde" : "amarelo"}" data-alternar="${l.id}" title="Clique para mudar">${l.pago ? (rec ? "Recebido" : "Pago") : "Pendente"}</button>`;
  }
  if (l.importId) meta += ` <span class="badge cinza" title="Veio do extrato ou da fatura">${ic("file-check")}conferido</span>`;
  if (l.projetada) meta += ` <span class="badge roxo" title="Parcela futura criada ao importar a fatura">${ic("layers")}parcela futura</span>`;
  if (l.dividaId) meta += ` <button class="badge cinza" data-ir="emprestimos" title="Ver em Dívidas e empréstimos">${ic("landmark")}dívida</button>`;
  if (l.empId) meta += ` <button class="badge cinza" data-ir="emprestimos" title="Ver em Dívidas e empréstimos">${ic("hand-coins")}${l.empParcela ? "parcela" : l.tipo === "receita" ? "recebido" : "empréstimo"}</button>`;
  if (l.metaId) meta += ` <button class="badge cinza" data-ir="metas" title="Ver a meta">${ic("target")}meta</button>`;
  if (l.metaCasalId || l.compraCasalId) meta += ` <button class="badge cinza" data-ir="casal" title="Ver em Nós dois">${ic("heart-handshake")}casal</button>`;
  if (l.deTerceiro) meta += ` <span class="badge roxo">${ic("user")}gasto de ${esc(contaPorId(l.contaId)?.dono || "outra pessoa")}</span>`;
  const sel = estado.selecionando && !lixeira;
  const botoes = lixeira
    ? `<button class="btn btn-secundario btn-pequeno" data-restaurar="${l.id}">${ic("undo-2")}Restaurar</button>
       <button class="acao perigo" data-apagar-de-vez="${l.id}" aria-label="Apagar de vez" title="Apagar de vez">${ic("x")}</button>`
    : acoes ? `${status}
      <button class="acao" data-duplicar="${l.id}" aria-label="Duplicar" title="Duplicar">${ic("copy")}</button>
      <button class="acao" data-editar="${l.id}" aria-label="Editar" title="Editar">${ic("pencil")}</button>
      <button class="acao perigo" data-excluir="${l.id}" aria-label="Excluir" title="Excluir">${ic("trash-2")}</button>` : status;
  return `<div class="lanc ${sel && estado.selecionados.has(l.id) ? "selecionado" : ""}" ${sel ? `data-selecionar="${l.id}"` : ""}>
    <div class="lanc-esq">
      ${sel ? `<input type="checkbox" ${estado.selecionados.has(l.id) ? "checked" : ""} tabindex="-1" aria-label="Selecionar">` : ""}
      ${icLanc(l)}
    </div>
    <div class="lanc-desc"><strong>${esc(l.descricao)}</strong><span class="meta">${lixeira ? `excluído em ${dataBR(l.excluidoEm)} · ` : ""}${meta}</span>${l.obs ? `<span class="nota" title="${esc(l.obs)}">${ic("sticky-note")}${esc(l.obs).replace(/\n+/g, " · ")}</span>` : ""}</div>
    <div class="lanc-valor ${transf || l.deTerceiro ? "neutro" : l.tipo === "ajuste" ? (l.sentido === "-" ? "negativo" : "positivo") : rec ? "positivo" : "negativo"}">${transf || l.deTerceiro ? "" : l.tipo === "ajuste" ? (l.sentido === "-" ? "− " : "+ ") : rec ? "+ " : "− "}${fmt(l.valor)}</div>
    <div class="lanc-acoes">${sel ? "" : botoes}</div>
  </div>`;
}

RENDER.lancamentos = function renderLancamentos() {
  preencherFiltros();
  $("#calendario").hidden = estado.vista !== "calendario";
  if (estado.vista === "calendario") renderCalendario();
  $("#btn-selecionar").classList.toggle("btn-primario", estado.selecionando);
  $("#btn-selecionar").classList.toggle("btn-secundario", !estado.selecionando);

  const chip = $("#filtro-dia");
  chip.hidden = !estado.dia;
  if (estado.dia) chip.innerHTML = `${ic("calendar")} Mostrando só ${nomeDia(estado.dia)} <button class="btn-link" data-limpar-dia>Ver o mês todo</button>`;

  const lista = lancamentosFiltrados();
  const box = $("#lista-lancamentos");
  if (!lista.length) {
    box.innerHTML = `<div class="card-vazio" style="border:0">${ic("inbox")}${estado.todos.some((l) => l.mes === estado.mes) ? "Nada encontrado com esses filtros." : "Nenhum lançamento neste mês. Use o botão Novo lançamento para começar."}</div>`;
    $("#lanc-rodape").textContent = "";
    atualizarBarraSelecao();
    return;
  }
  let html = "", diaAnterior = "";
  for (const l of lista) {
    if (l.data !== diaAnterior) { html += `<div class="dia">${nomeDia(l.data)}</div>`; diaAnterior = l.data; }
    html += linhaLancamento(l);
  }
  box.innerHTML = html;
  // gastos do dono num cartão de outra pessoa aparecem na lista, mas não são seus: ficam fora do total
  const r = soma(lista.filter((l) => l.tipo === "receita")), d = soma(lista.filter((l) => l.tipo === "despesa" && !l.deTerceiro));
  $("#lanc-rodape").textContent = `${plural(lista.length, "lançamento", "lançamentos")} · Receitas ${fmt(r)} · Despesas ${fmt(d)}`;
  atualizarBarraSelecao();
};

function renderCalendario() {
  const [y, m] = partes(estado.mes);
  const primeiro = new Date(y, m - 1, 1).getDay();
  const dias = new Date(y, m, 0).getDate();
  const hoje = hojeISO();
  const doMes = estado.todos.filter((l) => l.data.startsWith(estado.mes) && !l.fatura);
  // no dia do vencimento: o que é seu na fatura, menos o que já foi antecipado
  const faturas = cartoes().map((c) => ({ c, venc: vencimentoFatura(c, estado.mes),
    total: Math.max(0, soma(comprasDaFatura(c.id, estado.mes).filter((l) => !l.deTerceiro)) - soma(antecipacoesDaFatura(c.id, estado.mes))) })).filter((f) => f.total > 0);

  let html = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => `<div class="cal-cab">${d}</div>`).join("");
  for (let i = 0; i < primeiro; i++) html += `<div class="cal-dia fora"></div>`;
  for (let d = 1; d <= dias; d++) {
    const data = `${estado.mes}-${pad(d)}`;
    const itens = doMes.filter((l) => l.data === data);
    const r = soma(itens.filter((l) => l.tipo === "receita"));
    const ds = soma(itens.filter((l) => l.tipo === "despesa")) + faturas.filter((f) => f.venc === data).reduce((t, f) => t + f.total, 0);
    const pend = itens.some((l) => !l.pago) || faturas.some((f) => f.venc === data);
    html += `<button class="cal-dia ${data === hoje ? "hoje" : ""} ${data === estado.dia ? "sel" : ""}" data-dia="${data}">
      <span class="n">${d}${pend ? `<span class="p" title="Tem pendências"></span>` : ""}</span>
      ${r ? `<span class="r">+${fmtCurto(r)}</span>` : ""}${ds ? `<span class="d">−${fmtCurto(ds)}</span>` : ""}
    </button>`;
  }
  $("#calendario").innerHTML = html;
}

async function alternarPago(id) {
  const l = estado.tudo.find((x) => x.id === id);
  if (!l) return;
  if (l.fatura) { toast("Compras no cartão são pagas junto com a fatura."); return; }
  if (l.tipo === "ajuste" || l.antecipacao) return;
  const virouPago = !l.pago;
  try {
    // desmarcar a parte de uma compra juntos já acertada: desfaz o acerto daquela compra para os dois
    if (!virouPago && l.compraCasalId && l.papelCasal !== "total") {
      const c = estado.casalDados.compras.find((x) => x.id === l.compraCasalId);
      if (c?.quitadaEm) {
        if (!confirm(`Desfazer o acerto de ${c.descricao}? A compra volta a ficar em aberto para os dois.`)) return;
        await desfazerQuitacao(c);
        await estado.store.atualizar(id, { pago: false, quitadaRef: null, data: c.data, mes: c.data.slice(0, 7) });
        return;
      }
    }
    // marcar como paga a parte de uma compra juntos: registra o acerto daquela compra para os dois (com a data de hoje)
    if (virouPago && l.compraCasalId && l.papelCasal !== "total" && estado.casal) {
      const c = estado.casalDados.compras.find((x) => x.id === l.compraCasalId);
      if (c && !c.quitadaEm) {
        const hoje = hojeISO();
        await quitarCompraCasal(c, { data: hoje >= c.data ? hoje : c.data, contaId: l.contaId });
        toast(l.tipo === "receita" ? `Recebido · acertado com ${primeiroNome(nomeOutro())}` : `Pago · acertado com ${primeiroNome(nomeOutro())}`);
        return;
      }
    }
    await estado.store.atualizar(id, { pago: !l.pago });
    if (virouPago && ehSalario(l)) pagueSePrimeiro(l);
  }
  catch (e) { toast(mensagemErro(e)); }
}

// ---------- Seleção em lote ----------
function sairSelecao(render = true) {
  estado.selecionando = false;
  estado.selecionados.clear();
  $("#barra-selecao").hidden = true;
  if (render && estado.aba === "lancamentos") renderAtivo();
}

function atualizarBarraSelecao() {
  const n = estado.selecionados.size;
  $("#barra-selecao").hidden = !estado.selecionando;
  $("#sel-contagem").textContent = n ? `${plural(n, "selecionado", "selecionados")}` : "Toque nos lançamentos para selecionar";
  $$("#barra-selecao [data-lote]").forEach((b) => { if (b.dataset.lote !== "fechar") b.disabled = !n; });
}

async function acaoEmLote(acao) {
  if (acao === "fechar") { sairSelecao(); return; }
  const itens = estado.tudo.filter((l) => estado.selecionados.has(l.id));
  if (!itens.length) return;
  const ids = itens.map((l) => l.id);
  try {
    if (acao === "pago" || acao === "pendente") {
      const alvo = itens.filter((l) => !l.fatura).map((l) => l.id);
      if (!alvo.length) { toast("Compras no cartão são pagas pela fatura."); return; }
      await estado.store.atualizarVarios(alvo, { pago: acao === "pago" });
      toast(`${plural(alvo.length, "lançamento atualizado", "lançamentos atualizados")}` + (alvo.length < ids.length ? " (compras no cartão ficaram de fora)" : ""));
      sairSelecao();
    } else if (acao === "excluir") {
      await moverParaLixeira(ids);
      sairSelecao();
    } else if (acao === "categoria") {
      const cats = [...new Set([...estado.cfg.despesa, ...estado.cfg.receita])];
      abrirForm({
        titulo: `Mudar categoria de ${plural(ids.length, "lançamento", "lançamentos")}`,
        ok: "Aplicar",
        campos: [{ name: "categoria", label: "Nova categoria", type: "select", value: cats[0], options: cats.map((c) => ({ value: c, label: c })) }],
        aoSalvar: async (v) => {
          const alvo = itens.filter((l) => l.tipo !== "transferencia").map((l) => l.id);
          await estado.store.atualizarVarios(alvo, { categoria: v.categoria, subcategoria: null });
          toast("Categoria alterada");
          sairSelecao();
        }
      });
    } else if (acao === "conta") {
      const caixa = contasCaixa();
      abrirForm({
        titulo: `Mudar conta de ${plural(ids.length, "lançamento", "lançamentos")}`,
        texto: "Compras no cartão e transferências não mudam por aqui.",
        ok: "Aplicar",
        campos: [{ name: "conta", label: "Nova conta", type: "select", value: caixa[0]?.id, options: caixa.map((c) => ({ value: c.id, label: c.nome })) }],
        aoSalvar: async (v) => {
          const alvo = itens.filter((l) => !l.fatura && l.tipo !== "transferencia").map((l) => l.id);
          await estado.store.atualizarVarios(alvo, { contaId: v.conta });
          toast(`${plural(alvo.length, "lançamento movido", "lançamentos movidos")}`);
          sairSelecao();
        }
      });
    } else if (acao === "data") {
      abrirForm({
        titulo: `Mudar data de ${plural(ids.length, "lançamento", "lançamentos")}`,
        texto: "Compras no cartão ficam de fora, porque a data define a fatura.",
        ok: "Aplicar",
        campos: [{ name: "data", label: "Nova data", type: "date", value: hojeISO(), required: true }],
        aoSalvar: async (v) => {
          const alvo = itens.filter((l) => !l.fatura).map((l) => l.id);
          await estado.store.atualizarVarios(alvo, { data: v.data, mes: v.data.slice(0, 7) });
          toast("Datas alteradas");
          sairSelecao();
        }
      });
    }
  } catch (e) { toast(mensagemErro(e)); }
}

// ---------------------------------------------------------------------
//  DIÁLOGO DE LANÇAMENTO (novo, editar, duplicar, transferir)
// ---------------------------------------------------------------------
const dlg = $("#dlg-lanc");
const form = $("#form-lanc");
let editando = null;
let aoSalvarLanc = null;

function opcoesConta(lista, atual) {
  return lista.map((c) => `<option value="${c.id}" ${c.id === atual ? "selected" : ""}>${esc(c.nome)}</option>`).join("");
}

function preencherSubcategorias(sub) {
  const cat = form.categoria.value;
  const subs = [...(estado.cfg.subcategorias?.[cat] || [])];
  if (sub && !subs.includes(sub)) subs.push(sub);
  $("#campo-subcategoria").hidden = form.tipo.value === "transferencia" || !subs.length;
  form.subcategoria.innerHTML = `<option value="">—</option>` + subs.map((s) => `<option>${esc(s)}</option>`).join("");
  form.subcategoria.value = sub || "";
}

function configurarTipo(tipo, { categoria, subcategoria, contaId, destinoId } = {}) {
  const transf = tipo === "transferencia";
  $("#campo-categoria").hidden = transf;
  $("#campo-destino").hidden = !transf;
  form.categoria.required = !transf;

  if (!transf) {
    const cats = [...(estado.cfg[tipo] || [])];
    if (categoria && !cats.includes(categoria)) cats.push(categoria);
    form.categoria.innerHTML = cats.map((c) => `<option>${esc(c)}</option>`).join("");
    if (categoria) form.categoria.value = categoria;
  }
  preencherSubcategorias(subcategoria);

  const caixa = contasCaixa();
  if (tipo === "despesa") {
    form.conta.innerHTML = `<optgroup label="Contas">${opcoesConta(caixa, contaId)}</optgroup>` +
      (cartoesCredito().length ? `<optgroup label="Cartões de crédito">${opcoesConta(cartoesCredito(), contaId)}</optgroup>` : "") +
      (contasEmprestimo().length ? `<optgroup label="Empréstimos (parcelas)">${opcoesConta(contasEmprestimo(), contaId)}</optgroup>` : "");
  } else {
    form.conta.innerHTML = opcoesConta(caixa, contaId);
  }
  if (contaId && [...form.conta.options].some((o) => o.value === contaId)) form.conta.value = contaId;
  form.destino.innerHTML = opcoesConta(caixa, destinoId);
  if (transf && !destinoId && caixa.length > 1) form.destino.value = caixa.find((c) => c.id !== form.conta.value)?.id;

  $("#lbl-conta").textContent = transf ? "Sai da conta" : tipo === "receita" ? "Entra na conta" : "Conta ou cartão";
  atualizarCartaoInfo();
}

function atualizarCartaoInfo() {
  const tipo = form.tipo.value;
  const conta = contaPorId(form.conta.value);
  const cartao = tipo === "despesa" && conta?.tipo === "cartao";
  $("#campo-pago").hidden = cartao;
  const dono = cartao && conta.dono;
  $("#campo-quem").hidden = !dono;
  if (dono) {
    const atual = form.quem.value;
    form.quem.innerHTML = `<option value="eu">Eu (é gasto meu, vou devolver para ${esc(conta.dono)})</option><option value="dono">${esc(conta.dono)} (gasto dela/dele)</option>`;
    form.quem.value = atual === "dono" ? "dono" : "eu";
  }
  $("#lbl-pago").textContent = tipo === "receita" ? "Já foi recebido" : tipo === "transferencia" ? "Já foi feita" : "Já foi pago";
  $("#lbl-data").textContent = cartao ? "Data da compra" : "Data / vencimento";
  const info = $("#info-fatura");
  info.hidden = !cartao || !form.data.value;
  if (cartao && form.data.value) {
    const f = editando?.fatura && editando.grupo && editando.contaId === conta.id ? editando.fatura : calcFatura(conta, form.data.value);
    info.textContent = `Entra na fatura de ${nomeMes(f)}, que vence em ${dataBR(vencimentoFatura(conta, f))}.`;
  }
  textoRepetir();
}

function textoRepetir() {
  const modo = form.repetir.value;
  $("#campo-vezes").hidden = !modo;
  const el = $("#txt-repetir");
  if (!modo) { el.textContent = ""; return; }
  const n = Math.max(2, Math.min(120, parseInt(form.vezes.value) || 2));
  const v = parseFloat(form.valor.value) || 0;
  const passo = { mensal: "mês", parcelado: "mês", semanal: "semana", anual: "ano" }[modo];
  el.textContent = modo === "parcelado" ? `${n} parcelas de cerca de ${fmt(v / n)} (total ${fmt(v)}), uma por mês.` : `${n} lançamentos de ${fmt(v)}, um por ${passo}.`;
}

function sugestoesDescricao() {
  const vistos = new Map();
  [...estado.todos].sort((a, b) => b.data.localeCompare(a.data)).forEach((l) => {
    const d = semParcela(l.descricao);
    if (d && !vistos.has(d.toLowerCase())) vistos.set(d.toLowerCase(), d);
  });
  $("#sugestoes").innerHTML = [...vistos.values()].slice(0, 300).map((d) => `<option value="${esc(d)}">`).join("");
}

// base: valores para preencher (duplicar, comprar desejo...)
function abrirNovo(tipo = "despesa", base = null, depois = null) {
  editando = null;
  aoSalvarLanc = depois;
  form.reset();
  const t = base?.tipo || tipo;
  $("#dlg-titulo").textContent = base?.titulo || (t === "transferencia" ? "Transferência entre contas" : "Novo lançamento");
  form.querySelector(`input[name="tipo"][value="${t}"]`).checked = true;
  form.data.value = base?.data || (estado.mes === mesDeHoje() ? hojeISO() : `${estado.mes}-01`);
  if (base) {
    form.descricao.value = semParcela(base.descricao || "");
    if (base.valor) form.valor.value = base.valor;
    form.obs.value = base.obs || "";
  }
  configurarTipo(t, { categoria: base?.categoria, subcategoria: base?.subcategoria, contaId: base?.contaId || contasCaixa()[0]?.id, destinoId: base?.destinoId });
  if (base && t !== "transferencia") form.pago.checked = base.pago ?? true;
  $("#bloco-repetir").hidden = false;
  textoRepetir();
  sugestoesDescricao();
  dlg.showModal();
  icones();
  setTimeout(() => (base ? form.valor : form.descricao).focus(), 50);
}

function abrirEditar(id) {
  const l = estado.tudo.find((x) => x.id === id);
  if (!l) return;
  if (l.tipo === "ajuste") { toast("Ajustes de conferência não se editam. Se precisar, exclua e confira o saldo de novo."); return; }
  if (l.antecipacao) { toast("Esta antecipação veio da fatura importada. Se estiver errada, exclua e importe a fatura de novo."); return; }
  editando = l;
  aoSalvarLanc = null;
  form.reset();
  $("#dlg-titulo").textContent = "Editar lançamento";
  form.querySelector(`input[name="tipo"][value="${l.tipo}"]`).checked = true;
  form.descricao.value = l.descricao;
  form.valor.value = l.valor;
  form.data.value = l.data;
  form.pago.checked = !!l.pago;
  form.obs.value = l.obs || "";
  form.quem.value = l.deTerceiro ? "dono" : "eu";
  configurarTipo(l.tipo, { categoria: l.categoria, subcategoria: l.subcategoria, contaId: l.contaId, destinoId: l.destinoId });
  $("#bloco-repetir").hidden = true;
  sugestoesDescricao();
  dlg.showModal();
  icones();
}

function abrirDuplicar(id) {
  const l = estado.tudo.find((x) => x.id === id);
  if (!l || l.tipo === "ajuste" || l.antecipacao) return;
  const data = estado.mes === mesDeHoje() ? hojeISO() : l.data;
  abrirNovo(l.tipo, { ...l, data, pago: l.fatura ? false : l.pago, titulo: "Duplicar lançamento" });
}

form.addEventListener("change", (e) => {
  const n = e.target.name;
  if (n === "tipo") configurarTipo(e.target.value, { contaId: form.conta.value });
  else if (n === "categoria") preencherSubcategorias();
  else if (n === "conta" || n === "data") atualizarCartaoInfo();
  else if (n === "repetir") {
    form.vezes.value = { mensal: 12, parcelado: 3, semanal: 4, anual: 2 }[e.target.value] || 2;
    textoRepetir();
  } else if (n === "descricao" && !editando) {
    const alvo = form.descricao.value.trim().toLowerCase();
    const igual = [...estado.todos].sort((a, b) => b.data.localeCompare(a.data)).find((l) => semParcela(l.descricao).toLowerCase() === alvo);
    if (igual) {
      form.querySelector(`input[name="tipo"][value="${igual.tipo}"]`).checked = true;
      configurarTipo(igual.tipo, { categoria: igual.categoria, subcategoria: igual.subcategoria, contaId: igual.contaId, destinoId: igual.destinoId });
      if (!form.valor.value) form.valor.value = igual.valor;
      textoRepetir();
    } else if (form.tipo.value !== "transferencia" && alvo) {
      const sug = sugerirCategoria(form.descricao.value, form.tipo.value);
      if (sug.fonte !== "padrão") { form.categoria.value = sug.categoria; preencherSubcategorias(sug.subcategoria); }
    }
  }
});
form.addEventListener("input", (e) => { if (["vezes", "valor"].includes(e.target.name)) textoRepetir(); });
$("#dlg-cancelar").addEventListener("click", () => dlg.close());

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const tipo = form.tipo.value;
  const valor = arred(parseFloat(form.valor.value));
  const conta = contaPorId(form.conta.value);
  const ehCartaoDespesa = tipo === "despesa" && conta?.tipo === "cartao";
  if (!valor || (valor < 0 && !ehCartaoDespesa)) { toast(valor < 0 ? "Valor negativo só para estorno em cartão." : "Coloque o valor."); form.valor.focus(); return; }
  if (!conta) { toast("Cadastre uma conta primeiro, em Contas e cartões."); return; }
  if (tipo === "transferencia" && form.destino.value === form.conta.value) { toast("Escolha contas diferentes para a transferência."); return; }

  const cartao = tipo === "despesa" && conta.tipo === "cartao";
  const base = {
    tipo,
    descricao: form.descricao.value.trim(),
    valor,
    data: form.data.value,
    contaId: conta.id,
    categoria: tipo === "transferencia" ? null : form.categoria.value,
    subcategoria: tipo === "transferencia" ? null : form.subcategoria.value || null,
    destinoId: tipo === "transferencia" ? form.destino.value : null,
    pago: cartao ? false : form.pago.checked,
    fatura: null,
    obs: form.obs.value.trim() || null,
    deTerceiro: cartao && !!conta.dono && form.quem.value === "dono",
    mes: form.data.value.slice(0, 7)
  };

  const botao = $("#dlg-salvar");
  botao.disabled = true;
  try {
    if (editando) {
      if (cartao) {
        const mesmaSerie = editando.grupo && editando.fatura && editando.contaId === conta.id;
        base.fatura = mesmaSerie ? editando.fatura : calcFatura(conta, base.data);
        base.mes = base.fatura;
        base.pago = editando.contaId === conta.id && editando.fatura === base.fatura ? !!editando.pago : false;
      } else {
        base.pagoCom = null;
      }
      await estado.store.atualizar(editando.id, base);
      toast("Lançamento atualizado");
      if (!editando.pago && base.pago && ehSalario(base)) pagueSePrimeiro({ ...base, id: editando.id });
    } else {
      const modo = form.repetir.value;
      const n = modo ? Math.max(2, Math.min(120, parseInt(form.vezes.value) || 2)) : 1;
      const grupo = n > 1 ? novoId() : null;
      const parcela = Math.floor((valor / n) * 100) / 100;
      const fatura0 = cartao ? calcFatura(conta, base.data) : null;
      const itens = [];
      for (let i = 0; i < n; i++) {
        const item = { ...base };
        if (modo === "semanal") item.data = dataMaisDias(base.data, 7 * i);
        else if (modo === "anual") item.data = dataMaisMeses(base.data, 12 * i);
        else if (modo === "mensal" || (modo === "parcelado" && !cartao)) item.data = dataMaisMeses(base.data, i);
        if (cartao) {
          item.fatura = modo === "parcelado" ? somarMes(fatura0, i) : calcFatura(conta, item.data);
          item.mes = item.fatura;
        } else {
          item.mes = item.data.slice(0, 7);
          item.pago = i === 0 ? base.pago : false;
        }
        if (n > 1) {
          item.grupo = grupo;
          item.parcela = `${i + 1}/${n}`;
          if (modo === "parcelado") {
            item.valor = i < n - 1 ? parcela : arred(valor - parcela * (n - 1));
            item.descricao = `${base.descricao} (${i + 1}/${n})`;
          }
        }
        itens.push(item);
      }
      await estado.store.adicionarVarios(itens);
      toast(n > 1 ? `${n} lançamentos criados` : "Lançamento salvo");
      if (aoSalvarLanc) await aoSalvarLanc(itens[0]);
      if (itens[0].pago && ehSalario(itens[0])) pagueSePrimeiro(itens[0]);
      if (itens[0].mes !== estado.mes) mudarMes(itens[0].mes);
    }
    dlg.close();
  } catch (err) {
    console.error(err);
    toast(mensagemErro(err));
  } finally {
    botao.disabled = false;
  }
});

// ---------------------------------------------------------------------
//  EXCLUIR (vai para a lixeira, com desfazer)
// ---------------------------------------------------------------------
const dlgEx = $("#dlg-excluir");
let excluindo = null;

async function moverParaLixeira(ids) {
  await estado.store.atualizarVarios(ids, { excluidoEm: hojeISO() });
  toast(ids.length > 1 ? `${ids.length} lançamentos foram para a lixeira` : "Lançamento foi para a lixeira", {
    txt: "Desfazer",
    fn: async () => { await estado.store.atualizarVarios(ids, { excluidoEm: null }); toast("Restaurado"); }
  });
}

function abrirExcluir(id) {
  excluindo = estado.tudo.find((x) => x.id === id);
  if (!excluindo) return;
  $("#excluir-texto").textContent = `${excluindo.descricao} — ${fmt(excluindo.valor)} em ${dataBR(excluindo.data)}`;
  dlgEx.querySelector('[data-acao="proximos"]').hidden = !excluindo.grupo;
  dlgEx.showModal();
  icones();
}

dlgEx.addEventListener("click", async (e) => {
  const acao = e.target.closest("[data-acao]")?.dataset.acao;
  if (!acao) return;
  if (acao === "cancelar") { dlgEx.close(); return; }
  let ids = [excluindo.id];
  if (acao === "proximos") {
    ids = estado.tudo.filter((l) => l.grupo === excluindo.grupo && (l.mes > excluindo.mes || (l.mes === excluindo.mes && l.data >= excluindo.data))).map((l) => l.id);
  }
  try {
    await moverParaLixeira(ids);
    dlgEx.close();
  } catch (err) { toast(mensagemErro(err)); }
});

async function limparLixeiraAntiga() {
  const limite = dataMaisDias(hojeISO(), -30);
  const velhos = estado.lixeira.filter((l) => l.excluidoEm < limite).map((l) => l.id);
  if (velhos.length) { try { await estado.store.removerVarios(velhos); } catch {} }
}

// ---------------------------------------------------------------------
//  DIÁLOGO GENÉRICO
// ---------------------------------------------------------------------
const dlgGen = $("#dlg-form");
const formGen = $("#form-generico");
let genAtual = null;

function abrirForm({ titulo, texto = "", campos, ok = "Salvar", aoExcluir = null, aoSalvar, perigo = false, aoMudar = null, semCancelar = false }) {
  genAtual = { aoSalvar, aoExcluir, campos, aoMudar };
  $("#gen-titulo").textContent = titulo;
  const t = $("#gen-texto");
  t.innerHTML = texto; t.hidden = !texto;
  const okBtn = $("#gen-ok");
  okBtn.innerHTML = `<span>${ok}</span>`;
  okBtn.className = `btn ${perigo ? "btn-perigo" : "btn-primario"}`;
  $("#gen-excluir").hidden = !aoExcluir;
  $("#gen-cancelar").hidden = semCancelar;
  $("#gen-campos").innerHTML = campos.map((c) => {
    const attrs = `name="${c.name}" ${c.required ? "required" : ""} ${c.min != null ? `min="${c.min}"` : ""} ${c.max != null ? `max="${c.max}"` : ""} ${c.step ? `step="${c.step}"` : ""} ${c.placeholder ? `placeholder="${esc(c.placeholder)}"` : ""} ${c.accept ? `accept="${c.accept}"` : ""} ${c.maxlength ? `maxlength="${c.maxlength}"` : ""} ${c.inputmode ? `inputmode="${c.inputmode}"` : ""} ${c.pattern ? `pattern="${c.pattern}"` : ""}`;
    let input;
    if (c.type === "select") input = `<select ${attrs}>${c.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(c.value) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
    else if (c.type === "textarea") input = `<textarea ${attrs} rows="2">${esc(c.value ?? "")}</textarea>`;
    else if (c.type === "checkbox") return `<label class="check" data-campo="${c.name}" ${c.hidden ? "hidden" : ""}><input type="checkbox" name="${c.name}" ${c.value ? "checked" : ""}><span>${esc(c.label)}</span></label>`;
    else input = `<input type="${c.type || "text"}" ${c.type === "number" && !c.inputmode ? 'inputmode="decimal"' : ""} ${attrs} value="${c.type === "file" ? "" : esc(c.value ?? "")}">`;
    return `<label class="campo" data-campo="${c.name}" ${c.hidden ? "hidden" : ""}>${esc(c.label)}${input}${c.ajuda ? `<span class="ajuda">${c.ajuda}</span>` : ""}</label>`;
  }).join("");
  if (aoMudar) aoMudar(formGen);
  dlgGen.showModal();
  icones();
  setTimeout(() => formGen.querySelector("input:not([type=file]):not([type=hidden]), select, textarea")?.focus(), 50);
}
formGen.addEventListener("change", () => genAtual?.aoMudar?.(formGen));

function valoresForm() {
  const v = {};
  genAtual.campos.forEach((c) => {
    const el = formGen.elements[c.name];
    v[c.name] = c.type === "file" ? el.files[0] : c.type === "checkbox" ? el.checked : c.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value.trim();
  });
  return v;
}

formGen.addEventListener("submit", async (e) => {
  e.preventDefault();
  const botao = $("#gen-ok");
  botao.disabled = true;
  try {
    const fechar = await genAtual.aoSalvar(valoresForm());
    if (fechar !== false) dlgGen.close();
  } catch (err) { console.error(err); toast(mensagemErro(err)); }
  finally { botao.disabled = false; }
});
$("#gen-cancelar").addEventListener("click", () => dlgGen.close());
$("#gen-excluir").addEventListener("click", async () => {
  try { if (await genAtual.aoExcluir() !== false) dlgGen.close(); } catch (err) { toast(mensagemErro(err)); }
});

// ---------------------------------------------------------------------
//  CONTAS E CARTÕES
// ---------------------------------------------------------------------
RENDER.contas = function renderContas() {
  const fim = fimDoMes(estado.mes);
  const separados = separadoPorConta();
  const doMesPago = estado.todos.filter((l) => l.mes === estado.mes && l.pago);
  $("#lista-contas").innerHTML = contasCaixa().map((c) => {
    const saldo = saldoConta(c.id);
    const entradas = soma(doMesPago.filter((l) => (l.tipo === "receita" && l.contaId === c.id) || (l.tipo === "transferencia" && l.destinoId === c.id)));
    const saidas = soma(doMesPago.filter((l) => (l.tipo === "despesa" && !l.fatura && l.contaId === c.id) || (l.fatura && l.pagoCom === c.id) || (l.tipo === "transferencia" && l.contaId === c.id)));
    const previsto = saldo + pendenteAte(c.id, fim);
    const sep = c.casal ? { total: Math.max(0, saldo), itens: [] } : separados[c.id];
    const blocoSep = sep && sep.total > 0.004 ? `<div class="conta-separado">
        <div class="linha"><span>${ic("piggy-bank")}${c.casal ? "Separado para as metas do casal" : "Separado para metas e caixinhas"}</span><b>${fmt(sep.total)}</b></div>
        ${sep.itens.length ? `<div class="conta-sep-itens">${sep.itens.map((i) => `<span>${esc(i.nome)} <b>${fmt(i.valor)}</b></span>`).join("")}</div>` : ""}
        ${c.casal ? "" : `<div class="linha livre"><span>Livre para usar</span><b class="${saldo - sep.total < 0 ? "negativo" : "positivo"}">${fmt(saldo - sep.total)}</b></div>`}
      </div>` : "";
    return `<div class="card-conta">
      <div class="topo-card"><span class="ic-cat cinza">${ic(ICONE_CONTA[c.tipo] || "landmark")}</span>
        <div class="ident"><span class="nome">${esc(c.nome)}</span><span class="tipo">${TIPOS_CONTA[c.tipo] || ""}</span></div></div>
      <span class="grande ${saldo < 0 ? "negativo" : ""}">${fmt(saldo)}</span>
      ${blocoSep}
      <div class="linha"><span>Entrou em ${nomeMes(estado.mes, true)}</span><b class="positivo">${fmt(entradas)}</b></div>
      <div class="linha"><span>Saiu em ${nomeMes(estado.mes, true)}</span><b class="negativo">${fmt(saidas)}</b></div>
      <div class="linha"><span>Previsto no fim do mês</span><b>${fmt(previsto)}</b></div>
      ${c.conferidoEm ? `<span class="sub">${ic("circle-check")} conferido com o banco em ${dataBR(c.conferidoEm)}</span>` : ""}
      <div class="botoes">
        <button class="btn btn-secundario btn-pequeno" data-conferir="${c.id}">${ic("scale")}Conferir saldo</button>
        <button class="btn btn-secundario btn-pequeno" data-extrato="${c.id}">${ic("list")}Extrato</button>
        <button class="btn btn-secundario btn-pequeno" data-editar-conta="${c.id}">${ic("pencil")}Editar</button>
      </div>
    </div>`;
  }).join("") || `<div class="card-vazio">${ic("landmark")}Nenhuma conta. Cadastre sua conta do banco ou carteira.</div>`;

  $("#lista-cartoes").innerHTML = cartoes().map((c) => {
    if (c.emprestimo) return cardContaEmprestimo(c);
    const itens = comprasDaFatura(c.id, estado.mes);
    const total = soma(itens);
    const st = statusFatura(c, estado.mes, itens);
    const emAberto = limiteUsado(c.id);
    const limite = Number(c.limite) || 0;
    const pendente = itens.some((l) => !l.pago);
    return `<div class="card-conta card-cartao">
      <div class="topo-card"><span class="ic-cat">${ic("credit-card")}</span>
        <div class="ident"><span class="nome">${esc(c.nome)}</span><span class="tipo">${c.dono ? `de ${esc(c.dono)} · ` : ""}Fatura de ${nomeMes(estado.mes)}</span></div>
        <span class="badge ${st.cod}">${st.txt}</span></div>
      ${(() => {
        const ant = soma(antecipacoesDaFatura(c.id, estado.mes));
        if (!(ant > 0)) return `<span class="grande">${fmt(total)}</span>`;
        const falta = Math.max(0, soma(itens.filter((l) => !l.pago)) - ant);
        return `<span class="rotulo-cartao">Falta pagar</span><span class="grande">${fmt(falta)}</span>
          <div class="linha"><span>Compras da fatura</span><b>${fmt(total)}</b></div>
          <div class="linha"><span>Pagamento com saldo</span><b>− ${fmt(ant)}</b></div>`;
      })()}
      <div class="linha"><span>Fecha em</span><b>${dataBR(fechamentoFatura(c, estado.mes))}</b></div>
      <div class="linha"><span>Vence em</span><b>${dataBR(vencimentoFatura(c, estado.mes))}</b></div>
      ${limite ? `<div class="linha"><span>Limite livre</span><b class="${limite - emAberto < 0 ? "text-red-300" : ""}">${fmt(limite - emAberto)} de ${fmt(limite)}</b></div>
      <div class="barra ${emAberto > limite ? "estourou" : emAberto / limite > 0.8 ? "alerta" : ""}"><div style="width:${Math.min(100, (emAberto / limite) * 100)}%"></div></div>` : ""}
      <div class="botoes">
        <button class="btn btn-claro btn-pequeno" data-ver-fatura="${c.id}|${estado.mes}">${ic("receipt")}Ver compras</button>
        <button class="btn btn-claro btn-pequeno" data-importar-conta="${c.id}">${ic("upload")}Importar fatura</button>
        ${pendente ? `<button class="btn btn-verde btn-pequeno" data-pagar-fatura="${c.id}|${estado.mes}">${ic("check")}Pagar fatura</button>` : ""}
        <button class="btn-icone btn-icone-claro" data-editar-conta="${c.id}" aria-label="Editar cartão" style="width:34px;height:34px">${ic("pencil")}</button>
      </div>
    </div>`;
  }).join("") || `<div class="card-vazio">${ic("credit-card")}Nenhum cartão cadastrado.</div>`;

  const det = $("#fatura-detalhe");
  const fa = estado.faturaAberta;
  const c = fa && contaPorId(fa.cartaoId);
  det.hidden = !c;
  if (c) {
    const itens = comprasDaFatura(c.id, fa.fatura);
    // antecipações desta fatura (inclusive as que já entraram no pagamento final)
    const antecip = estado.tudo.filter((l) => l.tipo === "transferencia" && l.antecipacao && l.destinoId === c.id && l.fatura === fa.fatura);
    const lista = [...itens, ...antecip].sort((a, b) => b.data.localeCompare(a.data) || (a.tipo === "transferencia") - (b.tipo === "transferencia"));
    const tCompras = soma(itens), tAnt = soma(antecip);
    const aberto = itens.some((l) => !l.pago);
    det.innerHTML = `<div class="card-topo"><h2>${ic("receipt")} <span>${c.emprestimo ? "Parcelas" : "Fatura"} de ${nomeMes(fa.fatura)} · ${esc(c.nome)}</span></h2>
      <button class="btn btn-secundario btn-pequeno" data-fechar-fatura>${ic("x")}Fechar</button></div>
      <div class="tabela-lanc sem-sombra">${lista.map((l) => linhaLancamento(l)).join("") || `<p class="vazio">${c.emprestimo ? "Nenhuma parcela neste mês." : "Nenhuma compra nesta fatura."}</p>`}</div>
      <div class="fatura-resumo mt-3">
        <div><span>Compras</span><b>${fmt(tCompras)}</b></div>
        ${tAnt ? `<div><span>Pagamento com saldo (antecipado)</span><b class="positivo">− ${fmt(tAnt)}</b></div>` : ""}
        <div class="total"><span>${aberto ? "Falta pagar" : c.emprestimo ? "Parcela paga" : "Fatura paga"}</span><b>${fmt(aberto ? Math.max(0, tCompras - soma(antecip.filter((l) => !l.abatida))) : tCompras)}</b></div>
      </div>`;
  }
};

function abrirConta(id, tipoNovo) {
  const c = id ? contaPorId(id) : null;
  const cartao = c ? c.tipo === "cartao" : tipoNovo === "cartao" || tipoNovo === "emprestimo";
  const emp = c ? !!c.emprestimo : tipoNovo === "emprestimo";
  const temLanc = c && [...estado.todos, ...estado.lixeira].some((l) => l.contaId === c.id || l.destinoId === c.id || l.pagoCom === c.id);
  const campos = cartao ? [
    { name: "eh", label: "O que é", type: "select", value: emp ? "emprestimo" : "cartao",
      options: [{ value: "cartao", label: "Cartão de crédito" }, { value: "emprestimo", label: "Empréstimo ou dívida com alguém (em parcelas)" }] },
    { name: "nome", label: emp ? "Nome" : "Nome do cartão", value: c?.nome, required: true, placeholder: emp ? "Ex.: Empréstimo da Mãe" : "Ex.: Nubank, Inter" },
    { name: "pessoa", label: "Com quem", value: c?.pessoa || "", placeholder: "Ex.: Mãe, João", maxlength: 40, hidden: !emp },
    { name: "limite", label: "Limite total (R$)", type: "number", step: "0.01", min: 0, value: c?.limite, hidden: emp,
      ajuda: c ? `Hoje o site calcula ${fmt(limiteUsado(c.id))} usados (faturas em aberto e parcelas futuras, menos o que você já antecipou). Para achar o limite total, some isso ao "limite disponível" do app do banco.` : "O limite total do cartão, como aparece no app do banco." },
    { name: "fechamento", label: "Dia do fechamento da fatura", type: "number", min: 1, max: 31, value: c?.fechamento ?? 1, required: !emp, inputmode: "numeric", hidden: emp,
      ajuda: "Compras feitas a partir deste dia vão para a fatura seguinte." },
    { name: "vencimento", label: emp ? "Dia em que a parcela vence" : "Dia do vencimento", type: "number", min: 1, max: 31, value: c?.vencimento ?? 10, required: true, inputmode: "numeric" },
    { name: "dono", label: "De quem é o cartão", value: c?.dono || "", placeholder: "Deixe em branco se é seu. Ex.: Ana, Mãe", maxlength: 30, hidden: emp,
      ajuda: "Se o cartão é de outra pessoa, o site separa o que você gastou (e precisa devolver) do que é gasto dela." }
  ] : [
    { name: "nome", label: "Nome da conta", value: c?.nome, required: true, placeholder: "Ex.: Itaú, Caixa, Carteira" },
    { name: "tipo", label: "Tipo", type: "select", value: c?.tipo || "banco", options: Object.entries(TIPOS_CONTA).map(([value, label]) => ({ value, label })) },
    { name: "saldoInicial", label: "Saldo inicial (R$)", type: "number", step: "0.01", value: c?.saldoInicial ?? 0,
      ajuda: "Quanto tinha na conta quando começou a usar o site. Depois o saldo é calculado sozinho." }
  ];
  abrirForm({
    titulo: c ? `Editar ${emp ? "empréstimo" : cartao ? "cartão" : "conta"}` : emp ? "Novo empréstimo" : cartao ? "Novo cartão de crédito" : "Nova conta",
    campos,
    aoMudar: cartao ? (f) => {
      const e = f.elements.eh.value === "emprestimo";
      for (const n of ["limite", "fechamento", "dono"]) f.querySelector(`[data-campo="${n}"]`).hidden = e;
      f.querySelector('[data-campo="pessoa"]').hidden = !e;
      f.elements.fechamento.required = !e;
      f.querySelector('[data-campo="nome"]').firstChild.textContent = e ? "Nome" : "Nome do cartão";
      f.elements.nome.placeholder = e ? "Ex.: Empréstimo da Mãe" : "Ex.: Nubank, Inter";
      f.querySelector('[data-campo="vencimento"]').firstChild.textContent = e ? "Dia em que a parcela vence" : "Dia do vencimento";
      $("#gen-titulo").textContent = c ? `Editar ${e ? "empréstimo" : "cartão"}` : e ? "Novo empréstimo" : "Novo cartão de crédito";
    } : null,
    aoExcluir: c ? async () => {
      if (temLanc) { toast("Essa conta tem lançamentos. Exclua ou mude a conta deles antes."); return false; }
      if (!confirm(`Excluir ${c.nome}?`)) return false;
      estado.cfg.contas = contas().filter((x) => x.id !== c.id);
      await salvarCfg("Excluída");
    } : null,
    aoSalvar: async (v) => {
      const ehEmp = cartao && v.eh === "emprestimo";
      // empréstimo: a 1ª parcela cai no mês seguinte ao da compra/empréstimo, no dia do vencimento
      const dados = ehEmp
        ? { nome: v.nome, tipo: "cartao", emprestimo: true, pessoa: v.pessoa || "", limite: 0, vencimento: v.vencimento, fechamento: Number(v.vencimento) > 1 ? 1 : 31, dono: "" }
        : cartao
        ? { nome: v.nome, tipo: "cartao", emprestimo: false, limite: v.limite || 0, fechamento: v.fechamento, vencimento: v.vencimento, dono: v.dono || "" }
        : { nome: v.nome, tipo: v.tipo, saldoInicial: v.saldoInicial || 0 };
      if (ehEmp) garantirCategoria(CAT_DIVIDA);
      let novo = null;
      if (c) Object.assign(c, dados);
      else { novo = { id: novoId(), ...dados }; estado.cfg.contas.push(novo); }
      await salvarCfg(c ? "Atualizado" : "Cadastrado");
      if (novo && ehEmp) setTimeout(() => abrirParcelasContaEmp(novo.id), 300);   // já pede o valor e as parcelas
    }
  });
}

function abrirPagarFatura(cartaoId, fatura) {
  if (contaPorId(cartaoId)?.dono) return pagarFaturaTerceiro(cartaoId, fatura);
  const c = contaPorId(cartaoId);
  const itens = comprasDaFatura(cartaoId, fatura).filter((l) => !l.pago);
  if (!c || !itens.length) { toast("Essa fatura não tem nada em aberto."); return; }
  const caixa = contasDisponiveis();
  if (!caixa.length) { toast("Cadastre uma conta para pagar a fatura."); return; }
  const antecip = antecipacoesDaFatura(cartaoId, fatura);
  const jaAntecipado = soma(antecip);
  abrirForm({
    titulo: c.emprestimo ? `Pagar parcela · ${c.nome}` : `Pagar fatura ${c.nome}`,
    texto: `<p>${c.emprestimo ? "Parcela" : "Fatura"} de <b>${nomeMes(fatura)}</b> · ${c.emprestimo ? plural(itens.length, "lançamento", "lançamentos") : plural(itens.length, "compra", "compras")} · <b>${fmt(soma(itens))}</b>.${jaAntecipado > 0
      ? ` Você já antecipou <b>${fmt(jaAntecipado)}</b>, então falta pagar <b>${fmt(Math.max(0, soma(itens) - jaAntecipado))}</b>.` : ""} O valor sai do saldo da conta escolhida.</p>`,
    ok: "Confirmar pagamento",
    campos: [
      { name: "conta", label: "Pagar com", type: "select", value: caixa[0].id, options: caixa.map((x) => ({ value: x.id, label: `${x.nome} (${fmt(saldoConta(x.id))})` })) },
      { name: "data", label: "Data do pagamento", type: "date", value: hojeISO(), required: true }
    ],
    aoSalvar: async (v) => {
      await estado.store.atualizarVarios(itens.map((l) => l.id), { pago: true, pagoCom: v.conta, pagoEm: v.data });
      // as antecipações passam a fazer parte do pagamento (não conta duas vezes no saldo)
      if (antecip.length) await estado.store.atualizarVarios(antecip.map((l) => l.id), { abatida: true });
      toast(c.emprestimo ? "Parcela paga" : "Fatura paga");
    }
  });
}

// ---------------------------------------------------------------------
//  METAS, RESERVA DE EMERGÊNCIA E DESAFIOS
// ---------------------------------------------------------------------
function gastosEssenciaisMedios() {
  const meses = [1, 2, 3].map((i) => somarMes(mesDeHoje(), -i));
  const vals = meses.map((m) => soma(doMesSemTransf(m).filter((l) => l.tipo === "despesa" && grupoDe(l.categoria) === "necessidade"))).filter((v) => v > 0);
  return media(vals);
}

function renderReserva() {
  const box = $("#reserva-card");
  const meses = Number(estado.cfg.reservaMeses) || 6;
  const essenciais = gastosEssenciaisMedios();
  if (!essenciais) {
    box.innerHTML = `<div class="gasto-dia"><div class="grid gap-1"><span class="rotulo">${ic("shield")} Reserva de emergência</span>
      <span class="sub">Depois de um mês de lançamentos, o site calcula a sua reserva ideal.</span></div></div>`;
    return;
  }
  const ideal = Math.ceil((essenciais * meses) / 100) * 100;
  const meta = estado.cfg.metas.find((m) => m.reserva);
  const guardado = Number(meta?.guardado) || 0;
  const pct = Math.min(100, (guardado / ideal) * 100);
  const precisaAtualizar = meta && Math.abs(Number(meta.alvo) - ideal) / ideal > 0.02;
  box.innerHTML = `<div class="gasto-dia">
    <div class="grid gap-1">
      <span class="rotulo">${ic("shield")} Reserva de emergência ideal</span>
      <span class="grande">${fmt(ideal)}</span>
      <span class="sub">${meses} meses dos seus gastos essenciais (cerca de ${fmt(essenciais)} por mês)</span>
    </div>
    <div class="detalhes">
      ${meta ? `<div><span>Já guardado</span><b>${fmt(guardado)}</b></div><div><span>Falta</span><b>${fmt(Math.max(0, ideal - guardado))}</b></div>
        <div class="barra mt-1"><div style="width:${pct}%"></div></div>` : ""}
      ${!meta ? `<button class="btn btn-verde mt-1" data-reserva="criar">${ic("plus")}Criar meta de reserva</button>`
        : precisaAtualizar ? `<button class="btn btn-claro btn-pequeno mt-1" data-reserva="atualizar">${ic("refresh-cw")}Atualizar meta para ${fmt(ideal)}</button>` : ""}
    </div>
  </div>`;
  box.dataset.ideal = ideal;
}

async function acaoReserva(tipo) {
  const ideal = Number($("#reserva-card").dataset.ideal);
  if (tipo === "criar") estado.cfg.metas.unshift({ id: novoId(), nome: "Reserva de emergência", alvo: ideal, guardado: 0, prazo: "", reserva: true });
  else { const m = estado.cfg.metas.find((x) => x.reserva); if (m) m.alvo = ideal; }
  await salvarCfg(tipo === "criar" ? "Meta de reserva criada" : "Meta atualizada");
}

RENDER.metas = function renderMetas() {
  renderReserva();
  const metas = estado.cfg.metas || [];
  $("#lista-metas").innerHTML = metas.map((m) => {
    const alvo = Number(m.alvo) || 0, guardado = Number(m.guardado) || 0;
    const pct = alvo ? Math.min(100, (guardado / alvo) * 100) : 0;
    const falta = Math.max(0, alvo - guardado);
    const p = planoMeta(m, estado.mes);
    const mesTxt = soNomeMes(estado.mes).toLowerCase();
    let ritmo = "";
    if (p.modo === "prazo") ritmo = `Em ${mesTxt}: guardar ${fmt(p.parte)}${p.noMes ? ` (guardou ${fmt(p.noMes)})` : ""}. Assim chega lá em ${nomeMes(m.prazo, true)}.`;
    else if (p.modo === "porMes") ritmo = `Em ${mesTxt}: guardar ${fmt(p.parte)}${p.noMes ? ` (guardou ${fmt(p.noMes)})` : ""}. Nesse ritmo chega lá em ${nomeMes(p.chegaEm, true)}.`;
    else if (p.modo === "vencido") ritmo = `O prazo (${nomeMes(m.prazo, true)}) já passou.`;
    else if (p.modo === "livre") ritmo = "Sem prazo: em Editar, coloque um prazo ou quanto guardar por mês, e o site calcula o resto.";
    const contaM = contaDoObjetivo(m) ? contaPorId(m.contaId).nome : "";
    return `<div class="card-conta">
      <div class="topo-card"><span class="ic-cat ${m.reserva ? "azul" : "verde"}">${ic(m.reserva ? "shield" : "target")}</span>
        <div class="ident"><span class="nome">${esc(m.nome)}</span><span class="tipo">${m.prazo ? "até " + nomeMes(m.prazo, true) : "sem prazo"}</span></div>
        <span class="badge ${falta > 0 ? "cinza" : "verde"}">${Math.round(pct)}%</span></div>
      <span class="grande">${fmt(guardado)}</span>
      <div class="barra verde"><div style="width:${pct}%"></div></div>
      <div class="linha"><span>Meta ${fmt(alvo)}</span><b>${falta > 0 ? `faltam ${fmt(falta)}` : "Meta atingida"}</b></div>
      <div class="linha"><span>Fica em</span><b>${contaM ? esc(contaM) : "sem conta escolhida"}</b></div>
      ${ritmo ? `<span class="sub">${ritmo}</span>` : ""}
      <div class="botoes">
        <button class="btn btn-primario btn-pequeno" data-meta-mov="${m.id}|+" data-mes="${estado.mes}">${ic("plus")}Guardar</button>
        <button class="btn btn-secundario btn-pequeno" data-meta-mov="${m.id}|-">${ic("minus")}Retirar</button>
        <button class="btn btn-secundario btn-pequeno" data-editar-meta="${m.id}">${ic("pencil")}Editar</button>
      </div>
    </div>`;
  }).join("") || `<div class="card-vazio">${ic("target")}Crie uma meta, como viagem ou carro, e acompanhe quanto já juntou.</div>`;
  renderDesafios();
};

function abrirMeta(id) {
  const m = id ? estado.cfg.metas.find((x) => x.id === id) : null;
  abrirForm({
    titulo: m ? "Editar meta" : "Nova meta",
    campos: [
      { name: "nome", label: "Nome", value: m?.nome, required: true, placeholder: "Ex.: Viagem de férias" },
      { name: "alvo", label: "Quanto quer juntar (R$)", type: "number", step: "0.01", min: 1, value: m?.alvo, required: true },
      { name: "guardado", label: "Quanto já tem guardado (R$)", type: "number", step: "0.01", min: 0, value: m?.guardado ?? 0 },
      { name: "prazo", label: "Até quando (opcional)", type: "month", value: m?.prazo || "",
        ajuda: "Com prazo, o site divide o que falta pelos meses e mostra quanto guardar em cada mês." },
      { name: "porMes", label: "Ou quanto guardar por mês (R$, se não tiver prazo)", type: "number", step: "0.01", min: 0, value: m?.porMes || "",
        ajuda: "O site calcula quando você chega lá." },
      { name: "contaId", label: "Onde o dinheiro fica guardado", type: "select", value: m ? m.contaId || "" : contaPrincipal(),
        options: [{ value: "", label: "Fora das minhas contas (não separar)" }, ...opcoesContas(contasDisponiveis())],
        ajuda: "O valor guardado aparece separado nessa conta, e o \"livre\" dela já desconta esse dinheiro." }
    ],
    aoExcluir: m ? async () => {
      if (!confirm(`Excluir a meta ${m.nome}?`)) return false;
      estado.cfg.metas = estado.cfg.metas.filter((x) => x.id !== m.id);
      await salvarCfg("Meta excluída");
    } : null,
    aoSalvar: async (v) => {
      const dados = { nome: v.nome, alvo: v.alvo, guardado: v.guardado || 0, prazo: v.prazo, porMes: v.prazo ? 0 : Number(v.porMes) || 0, contaId: v.contaId || "" };
      if (m) Object.assign(m, dados); else estado.cfg.metas.push({ id: novoId(), ...dados });
      await salvarCfg("Meta salva");
    }
  });
}

function opcoesMesPlano(ate) {
  const out = [];
  const fim = ate && ate >= mesDeHoje() ? ate : somarMes(mesDeHoje(), 12);
  for (let k = somarMes(mesDeHoje(), -1), i = 0; k <= fim && i < 36; k = somarMes(k, 1), i++) out.push({ value: k, label: nomeMes(k) });
  return out;
}
function abrirMovMeta(id, sinal, mesPedido = null) {
  const m = estado.cfg.metas.find((x) => x.id === id);
  if (!m) return;
  const opMes = opcoesMesPlano(m.prazo);
  let mes = mesPedido || estado.mes;
  if (!opMes.some((o) => o.value === mes)) mes = mesDeHoje();
  const p = planoMeta(m, mes);
  abrirForm({
    titulo: sinal === "+" ? `Guardar em ${m.nome}` : `Retirar de ${m.nome}`,
    texto: sinal === "+" && p.parte ? `<p>Parte de ${nomeMes(mes)}: <b>${fmt(p.parte)}</b>${p.noMes ? ` · já guardou ${fmt(p.noMes)}` : ""}.</p>` : "",
    ok: sinal === "+" ? "Guardei" : "Retirar",
    campos: [
      { name: "valor", label: "Valor (R$)", type: "number", step: "0.01", min: 0.01, value: sinal === "+" ? p.falta || "" : "", required: true },
      ...(sinal === "+" ? [{ name: "mes", label: "Conta como a parte de", type: "select", value: mes, options: opMes }] : []),
      { name: "outra", label: sinal === "+" ? "Sai da conta" : "Volta para a conta", type: "select",
        value: contasDisponiveis().find((c) => c.id !== m.contaId && c.tipo === "banco")?.id || "",
        options: [...opcoesContas(contasDisponiveis().filter((c) => c.id !== m.contaId)), { value: "", label: m.contaId ? `Não mexer (o dinheiro já está em ${contaPorId(m.contaId)?.nome || "na conta"})` : "Não mexer nas contas" }] },
      ...(m.contaId ? [] : [{ name: "guardada", label: sinal === "+" ? "Vai para a conta" : "Sai da conta", type: "select",
        value: contasDisponiveis().find((c) => ["poupanca", "investimento"].includes(c.tipo))?.id || "",
        options: [{ value: "", label: "Nenhuma (só anotar na meta)" }, ...opcoesContas(contasDisponiveis())] }])
    ],
    aoSalvar: async (v) => {
      const antes = Number(m.guardado) || 0;
      m.guardado = arred(Math.max(0, antes + (sinal === "+" ? v.valor : -v.valor)));
      registrarMov(m, m.guardado - antes, sinal === "+" ? v.mes || mes : mesDeHoje());
      const guardada = m.contaId || v.guardada;
      if (v.guardada && !m.contaId) m.contaId = v.guardada;
      if (v.outra && guardada && v.outra !== guardada) {
        await estado.store.adicionarVarios([{ tipo: "transferencia", descricao: `${sinal === "+" ? "Guardar" : "Retirar"}: ${m.nome}`, valor: v.valor, data: hojeISO(), mes: mesDeHoje(),
          contaId: sinal === "+" ? v.outra : guardada, destinoId: sinal === "+" ? guardada : v.outra, categoria: null, subcategoria: null, pago: true, fatura: null, metaId: m.id, obs: null }]);
      }
      await salvarCfg(sinal === "+" ? "Valor guardado" : "Valor retirado");
    }
  });
}

// ---------- Desafios ----------
const TIPOS_DESAFIO = {
  semanas52: "Desafio das 52 semanas",
  dias: "Dias sem um gasto (ex.: sem delivery)",
  categoria: "Gastar menos com uma categoria"
};

function renderDesafios() {
  const hoje = hojeISO();
  const lista = estado.cfg.desafios || [];
  $("#lista-desafios").innerHTML = lista.map((d) => {
    let corpo = "", progresso = 0, resumo = "";
    if (d.tipo === "semanas52") {
      const base = Number(d.base) || 1;
      const feitas = new Set(d.feitas || []);
      const guardado = [...feitas].reduce((t, n) => t + n * base, 0);
      const total = base * 1378;
      const semanaAtual = Math.min(52, Math.floor(diasEntre(d.inicio, hoje) / 7) + 1);
      progresso = (guardado / total) * 100;
      resumo = `<span class="grande">${fmt(guardado)}</span><div class="linha"><span>de ${fmt(total)} em 52 semanas</span><b>semana ${semanaAtual}: ${fmt(semanaAtual * base)}</b></div>`;
      corpo = `<div class="semanas">${Array.from({ length: 52 }, (_, i) => i + 1).map((n) =>
        `<button class="${feitas.has(n) ? "feita" : ""}" data-semana="${d.id}|${n}" title="Semana ${n}: ${fmt(n * base)}">${n}</button>`).join("")}</div>`;
    } else if (d.tipo === "dias") {
      const total = Number(d.dias) || 30;
      const marcados = d.marcados || {};
      const diaAtual = Math.min(total, diasEntre(d.inicio, hoje) + 1);
      const ok = Object.values(marcados).filter((v) => v === "ok").length;
      let seq = 0;
      for (let i = diaAtual; i >= 1; i--) { if (marcados[i] === "ok") seq++; else if (i < diaAtual || marcados[i] === "falhou") break; }
      progresso = (ok / total) * 100;
      resumo = `<span class="grande">${ok} de ${total} dias</span><div class="linha"><span>Sequência atual</span><b class="inline-flex items-center gap-1">${ic("flame")}${plural(seq, "dia", "dias")}</b></div>`;
      corpo = `<div class="dias-desafio">${Array.from({ length: total }, (_, i) => i + 1).map((n) =>
        `<button class="${marcados[n] === "ok" ? "feita" : marcados[n] === "falhou" ? "falhou" : ""}" data-dia-desafio="${d.id}|${n}" ${n > diaAtual ? "disabled style='opacity:.35'" : ""} title="Dia ${n} · ${dataBR(dataMaisDias(d.inicio, n - 1))}">${n}</button>`).join("")}</div>
        <span class="sub">Toque no dia: uma vez para "consegui", de novo para "não consegui".</span>`;
    } else if (d.tipo === "categoria") {
      const hist = [1, 2, 3].map((i) => soma(estado.todos.filter((l) => l.tipo === "despesa" && l.categoria === d.categoria && l.mes === somarMes(estado.mes, -i)))).filter((v) => v > 0);
      const m = media(hist);
      const alvo = m * (1 - (Number(d.reducao) || 0) / 100);
      const gasto = soma(estado.todos.filter((l) => l.tipo === "despesa" && l.categoria === d.categoria && l.mes === estado.mes));
      progresso = alvo ? Math.min(100, (gasto / alvo) * 100) : 0;
      resumo = m ? `<span class="grande ${gasto > alvo ? "negativo" : ""}">${fmt(gasto)}</span>
        <div class="linha"><span>Alvo em ${soNomeMes(estado.mes)}: ${fmt(alvo)}</span><b>${gasto <= alvo ? `sobra ${fmt(alvo - gasto)}` : `passou ${fmt(gasto - alvo)}`}</b></div>
        <span class="sub">Sua média era ${fmt(m)}; a meta é gastar ${d.reducao}% menos.</span>`
        : `<span class="sub">Ainda sem histórico de ${esc(d.categoria)} para comparar.</span>`;
      corpo = `<div class="barra ${gasto > alvo ? "estourou" : progresso > 80 ? "alerta" : "verde"}"><div style="width:${progresso}%"></div></div>`;
    }
    return `<div class="card-conta">
      <div class="topo-card"><span class="ic-cat amarelo">${ic(d.tipo === "semanas52" ? "calendar-check" : d.tipo === "dias" ? "flame" : "trending-down")}</span>
        <div class="ident"><span class="nome">${esc(d.nome)}</span><span class="tipo">${d.tipo === "categoria" ? TIPOS_DESAFIO[d.tipo] : `começou em ${dataBR(d.inicio)}`}</span></div>
        <button class="acao" style="opacity:1" data-excluir-desafio="${d.id}" aria-label="Excluir desafio">${ic("trash-2")}</button></div>
      ${resumo}
      ${d.tipo !== "categoria" ? `<div class="barra verde"><div style="width:${progresso}%"></div></div>` : ""}
      ${corpo}
    </div>`;
  }).join("") || `<div class="card-vazio">${ic("trophy")}Que tal um desafio? 52 semanas, 30 dias sem delivery ou gastar menos numa categoria.</div>`;
}

function abrirDesafio() {
  const cats = estado.cfg.despesa;
  abrirForm({
    titulo: "Novo desafio",
    ok: "Começar",
    campos: [
      { name: "tipo", label: "Tipo de desafio", type: "select", value: "semanas52", options: Object.entries(TIPOS_DESAFIO).map(([value, label]) => ({ value, label })) },
      { name: "nome", label: "Nome", placeholder: "Ex.: 30 dias sem delivery", maxlength: 60 },
      { name: "base", label: "Valor da semana 1 (R$)", type: "number", step: "0.01", min: 0.01, value: 5, ajuda: "Na semana 2 guarda o dobro, na 3 o triplo, e assim por diante." },
      { name: "dias", label: "Quantos dias", type: "number", min: 3, max: 100, value: 30, inputmode: "numeric", hidden: true },
      { name: "categoria", label: "Categoria", type: "select", value: cats[0], options: cats.map((c) => ({ value: c, label: c })), hidden: true },
      { name: "reducao", label: "Gastar quantos % a menos que a média", type: "number", min: 5, max: 90, value: 20, inputmode: "numeric", hidden: true }
    ],
    aoMudar: (f) => {
      const t = f.elements.tipo.value;
      const mostrar = { base: t === "semanas52", dias: t === "dias", categoria: t === "categoria", reducao: t === "categoria" };
      Object.entries(mostrar).forEach(([k, v]) => (f.querySelector(`[data-campo="${k}"]`).hidden = !v));
      f.elements.nome.placeholder = { semanas52: "Desafio das 52 semanas", dias: "Ex.: 30 dias sem delivery", categoria: "Ex.: Menos restaurante" }[t];
    },
    aoSalvar: async (v) => {
      const d = { id: novoId(), tipo: v.tipo, inicio: hojeISO() };
      if (v.tipo === "semanas52") Object.assign(d, { nome: v.nome || "Desafio das 52 semanas", base: v.base || 1, feitas: [] });
      else if (v.tipo === "dias") Object.assign(d, { nome: v.nome || `${v.dias} dias de desafio`, dias: v.dias || 30, marcados: {} });
      else Object.assign(d, { nome: v.nome || `Gastar menos com ${v.categoria}`, categoria: v.categoria, reducao: v.reducao || 20 });
      estado.cfg.desafios.push(d);
      await salvarCfg("Desafio criado. Boa sorte!");
    }
  });
}

async function marcarSemana(id, n) {
  const d = estado.cfg.desafios.find((x) => x.id === id);
  if (!d) return;
  const s = new Set(d.feitas || []);
  s.has(n) ? s.delete(n) : s.add(n);
  d.feitas = [...s].sort((a, b) => a - b);
  await salvarCfg();
}

async function marcarDiaDesafio(id, n) {
  const d = estado.cfg.desafios.find((x) => x.id === id);
  if (!d) return;
  d.marcados ??= {};
  const atual = d.marcados[n];
  if (!atual) d.marcados[n] = "ok";
  else if (atual === "ok") d.marcados[n] = "falhou";
  else delete d.marcados[n];
  await salvarCfg();
}

// ---------------------------------------------------------------------
//  LISTA DE DESEJOS
// ---------------------------------------------------------------------
const PRIORIDADES = { alta: ["Alta", "vermelho", 0], media: ["Média", "amarelo", 1], baixa: ["Baixa", "cinza", 2] };

function folgaDoMes() {
  const [rec, des] = totaisDoMes(mesDeHoje());
  return rec - des - (Number(estado.cfg.guardarMensal) || 0);
}

RENDER.desejos = function renderDesejos() {
  const lista = [...(estado.cfg.desejos || [])].sort((a, b) => PRIORIDADES[a.prioridade][2] - PRIORIDADES[b.prioridade][2] || a.preco - b.preco);
  const folga = folgaDoMes();
  const total = lista.reduce((t, d) => t + Number(d.preco || 0), 0);
  $("#desejos-resumo").textContent = lista.length
    ? `${plural(lista.length, "item", "itens")} · ${fmt(total)} no total · folga deste mês: ${fmt(Math.max(0, folga))}`
    : "";
  const hoje = hojeISO();
  $("#lista-desejos").innerHTML = lista.map((d) => {
    const [pNome, pCor] = PRIORIDADES[d.prioridade] || PRIORIDADES.media;
    const dias = d.criadoEm ? diasEntre(d.criadoEm, hoje) : 0;
    const cabe = folga >= Number(d.preco);
    const pensado = dias >= 30;
    return `<div class="card-conta">
      <div class="topo-card"><span class="ic-cat roxo">${ic("gift")}</span>
        <div class="ident"><span class="nome">${esc(d.nome)}</span><span class="tipo">na lista há ${plural(dias, "dia", "dias")}</span></div>
        <span class="badge ${pCor}">${pNome}</span></div>
      <span class="grande">${fmt(d.preco)}</span>
      <div class="flex flex-wrap gap-2">
        <span class="badge ${cabe ? "verde" : "cinza"}">${ic(cabe ? "circle-check" : "clock")}${cabe ? "Cabe na folga do mês" : "Ainda não cabe no mês"}</span>
        <span class="badge ${pensado ? "verde" : "amarelo"}" title="Regra dos 30 dias: espere antes de comprar por impulso">${ic("hourglass")}${pensado ? "Já pensou 30 dias" : `Espere mais ${30 - dias} dias`}</span>
      </div>
      ${d.obs ? `<span class="sub">${esc(d.obs)}</span>` : ""}
      <div class="botoes">
        <button class="btn btn-primario btn-pequeno" data-comprar-desejo="${d.id}">${ic("shopping-bag")}Comprei</button>
        ${d.link ? `<a class="btn btn-secundario btn-pequeno" href="${esc(d.link)}" target="_blank" rel="noopener">${ic("external-link")}Ver loja</a>` : ""}
        <button class="btn btn-secundario btn-pequeno" data-editar-desejo="${d.id}">${ic("pencil")}Editar</button>
      </div>
    </div>`;
  }).join("") || `<div class="card-vazio">${ic("gift")}Anote aqui o que você quer comprar. O site mostra quando cabe no mês e lembra da regra dos 30 dias.</div>`;
};

function abrirDesejo(id) {
  const d = id ? estado.cfg.desejos.find((x) => x.id === id) : null;
  abrirForm({
    titulo: d ? "Editar desejo" : "Novo desejo",
    campos: [
      { name: "nome", label: "O que é", value: d?.nome, required: true, placeholder: "Ex.: Fone de ouvido", maxlength: 80 },
      { name: "preco", label: "Preço (R$)", type: "number", step: "0.01", min: 0.01, value: d?.preco, required: true },
      { name: "prioridade", label: "Prioridade", type: "select", value: d?.prioridade || "media", options: Object.entries(PRIORIDADES).map(([value, [label]]) => ({ value, label })) },
      { name: "link", label: "Link da loja (opcional)", type: "url", value: d?.link, placeholder: "https://" },
      { name: "obs", label: "Observação (opcional)", type: "textarea", value: d?.obs, maxlength: 200 }
    ],
    aoExcluir: d ? async () => {
      estado.cfg.desejos = estado.cfg.desejos.filter((x) => x.id !== d.id);
      await salvarCfg("Removido da lista");
    } : null,
    aoSalvar: async (v) => {
      const dados = { nome: v.nome, preco: v.preco, prioridade: v.prioridade, link: v.link, obs: v.obs };
      if (d) Object.assign(d, dados); else estado.cfg.desejos.push({ id: novoId(), criadoEm: hojeISO(), ...dados });
      await salvarCfg(d ? "Desejo atualizado" : "Adicionado à lista");
    }
  });
}

function comprarDesejo(id) {
  const d = estado.cfg.desejos.find((x) => x.id === id);
  if (!d) return;
  const cat = estado.cfg.despesa.includes("Compras") ? "Compras" : estado.cfg.despesa[0];
  abrirNovo("despesa", { tipo: "despesa", descricao: d.nome, valor: d.preco, categoria: cat, data: hojeISO(), titulo: "Registrar a compra" }, async () => {
    estado.cfg.desejos = estado.cfg.desejos.filter((x) => x.id !== id);
    await salvarCfg();
  });
}

// ---------------------------------------------------------------------
//  QUEM ME DEVE / QUEM EU DEVO
// ---------------------------------------------------------------------
RENDER.emprestimos = function renderEmprestimos() {
  const lista = estado.cfg.emprestimos || [];
  const abertos = lista.filter((e) => !e.quitado);
  const restante = (e) => Math.max(0, Number(e.valor) - (Number(e.pago) || 0));
  const meDevem = abertos.filter((e) => e.direcao === "me-deve").reduce((t, e) => t + restante(e), 0);
  const empContas = contasEmprestimo().filter((c) => resumoContaEmp(c).falta > 0.004);
  const euDevo = abertos.filter((e) => e.direcao === "eu-devo").reduce((t, e) => t + restante(e), 0) + empContas.reduce((t, c) => t + resumoContaEmp(c).falta, 0);
  $("#emp-cards").innerHTML = lista.length || empContas.length ? `
    <div class="mini-card"><span class="rotulo">Te devem</span><strong class="positivo">${fmt(meDevem)}</strong></div>
    <div class="mini-card"><span class="rotulo">Você deve</span><strong class="negativo">${fmt(euDevo)}</strong></div>
    <div class="mini-card"><span class="rotulo">Saldo</span><strong>${fmt(meDevem - euDevo)}</strong></div>` : "";
  const hoje = hojeISO();
  const card = (e) => {
    const meDeve = e.direcao === "me-deve";
    const dias = diasEntre(e.data, hoje);
    const cobrar = meDeve && !e.quitado && e.lembrete && e.lembrete <= hoje;
    return `<div class="card-conta" style="${e.quitado ? "opacity:.6" : ""}">
      <div class="topo-card"><span class="ic-cat ${meDeve ? "verde" : "vermelho"}">${ic(meDeve ? "hand-coins" : "handshake")}</span>
        <div class="ident"><span class="nome">${esc(e.pessoa)}</span><span class="tipo">${dataBR(e.data)} · há ${plural(dias, "dia", "dias")}</span></div>
        <span class="badge ${e.quitado ? "cinza" : meDeve ? "verde" : "vermelho"}">${e.quitado ? "Quitado" : meDeve ? "Me deve" : "Eu devo"}</span></div>
      <span class="grande ${e.quitado ? "" : meDeve ? "positivo" : "negativo"}">${fmt(e.quitado ? e.valor : restante(e))}</span>
      ${empParcelado(e) ? blocoParcelasEmp(e) : Number(e.pago) > 0 && !e.quitado ? `<div class="linha"><span>Total ${fmt(e.valor)}</span><b>já ${meDeve ? "recebeu" : "pagou"} ${fmt(e.pago)}</b></div>
        <div class="barra verde"><div style="width:${Math.min(100, (e.pago / e.valor) * 100)}%"></div></div>` : ""}
      ${e.obs ? `<span class="sub">${esc(e.obs)}</span>` : ""}
      ${empParcelado(e) ? "" : cobrar ? `<span class="badge amarelo">${ic("bell")}Lembrete: hora de cobrar</span>` : e.lembrete && !e.quitado ? `<span class="sub">${ic("bell")} lembrete em ${dataBR(e.lembrete)}</span>` : ""}
      <div class="botoes">
        ${e.quitado ? "" : `<button class="btn btn-primario btn-pequeno" data-emp-pagar="${e.id}">${ic("check")}${empParcelado(e) && situacaoEmp(e).proxima ? `${meDeve ? "Recebi" : "Paguei"} a parcela ${situacaoEmp(e).proxima.empParcela}/${e.parcelas}` : meDeve ? "Recebi" : "Paguei"}</button>`}
        ${empParcelado(e) ? `<button class="btn btn-secundario btn-pequeno" data-emp-parcelas="${e.id}">${ic("list")}Ver parcelas</button>` : ""}
        ${meDeve && !e.quitado ? `<a class="btn btn-verde btn-pequeno" target="_blank" rel="noopener" href="${linkCobranca(e)}">${ic("message-circle")}Cobrar no WhatsApp</a>` : ""}
        <button class="btn btn-secundario btn-pequeno" data-emp-editar="${e.id}">${ic("pencil")}Editar</button>
      </div>
    </div>`;
  };
  const ordenar = (a, b) => (a.lembrete || "9999").localeCompare(b.lembrete || "9999") || b.data.localeCompare(a.data);
  const quitados = lista.filter((e) => e.quitado);
  // empréstimos cadastrados em Contas e cartões também aparecem aqui
  const cardConta = (c) => {
    const r = resumoContaEmp(c);
    return `<div class="card-conta">
      <div class="topo-card"><span class="ic-cat vermelho">${ic("handshake")}</span>
        <div class="ident"><span class="nome">${esc(c.nome)}</span><span class="tipo">Em Contas e cartões${c.pessoa ? ` · com ${esc(c.pessoa)}` : ""}</span></div>
        <span class="badge vermelho">Eu devo</span></div>
      <span class="grande negativo">${fmt(r.falta)}</span>
      ${r.proxima ? `<div class="linha"><span>Próxima parcela</span><b>${fmt(r.proxima.valor)} em ${dataBR(r.proxima.venc)}</b></div>
        <span class="sub">${plural(r.meses.length, "parcela", "parcelas")}, até ${nomeMes(r.ultima, true)}</span>` : ""}
      <div class="botoes"><button class="btn btn-secundario btn-pequeno" data-ir="contas">${ic("credit-card")}Abrir em Contas e cartões</button></div>
    </div>`;
  };
  $("#lista-emprestimos").innerHTML = ((abertos.sort(ordenar).map(card).join("") + empContas.map(cardConta).join("")) ||
    `<div class="card-vazio">${ic("hand-coins")}Ninguém te deve nada, e você não deve a ninguém.</div>`) +
    (quitados.length ? quitados.map(card).join("") : "");
};

function blocoParcelasEmp(e) {
  const s = situacaoEmp(e), meDeve = e.direcao === "me-deve";
  const p = s.proxima, hoje = hojeISO();
  const atrasada = p && p.data < hoje;
  const parcela = p ? p.valor : arred((Number(e.valor) || 0) / (s.n || 1));
  return `<div class="linha"><span>Parcelado em ${s.n}×${p ? ` de ${fmt(parcela)}` : ""}</span><b>${s.pagas.length} de ${s.n} ${meDeve ? "recebidas" : "pagas"}</b></div>
    <div class="barra verde"><div style="width:${Math.min(100, (s.pago / (Number(e.valor) || 1)) * 100)}%"></div></div>
    ${p ? `<div class="linha"><span>Próxima: ${p.empParcela}/${s.n} em ${dataBR(p.data)}</span><b class="${atrasada ? "negativo" : ""}">${fmt(p.valor)}</b></div>
      ${atrasada ? `<span class="badge vermelho">${ic("clock")}${meDeve ? "Parcela atrasada: hora de cobrar" : "Parcela atrasada"}</span>` : ""}
      <span class="sub">Total ${fmt(e.valor)} · ${meDeve ? "recebeu" : "pagou"} ${fmt(s.pago)} · última em ${nomeMes(s.ultima?.mes || dataParcelaEmp(e, s.n).slice(0, 7), true)}</span>` : ""}`;
}
function linkCobranca(e) {
  const restante = Math.max(0, Number(e.valor) - (Number(e.pago) || 0));
  const p = empParcelado(e) ? situacaoEmp(e).proxima : null;
  const msg = p
    ? `Oi, ${e.pessoa}! Tudo bem? Passando para lembrar da parcela ${p.empParcela}/${e.parcelas} de ${brl.format(p.valor)}${e.obs ? ` (${e.obs})` : ""}, que ${p.data < hojeISO() ? "venceu" : "vence"} em ${dataBR(p.data)}. Quando puder, me manda por Pix. Obrigado!`
    : `Oi, ${e.pessoa}! Tudo bem? Passando para lembrar daquele valor de ${brl.format(restante)}${e.obs ? ` (${e.obs})` : ""}. Quando puder, me manda por Pix. Obrigado!`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

let formEmpAoMudar = null;
function abrirEmprestimo(id) {
  const e = id ? estado.cfg.emprestimos.find((x) => x.id === id) : null;
  setTimeout(() => { formEmpAoMudar = genAtual?.aoMudar; }, 0);
  abrirForm({
    titulo: e ? "Editar registro" : "Novo registro",
    campos: [
      { name: "direcao", label: "Tipo", type: "select", value: e?.direcao || "me-deve", options: [{ value: "me-deve", label: "Alguém me deve" }, { value: "eu-devo", label: "Eu devo para alguém" }] },
      { name: "pessoa", label: "Pessoa", value: e?.pessoa, required: true, maxlength: 60, placeholder: "Nome" },
      { name: "valor", label: "Valor total (R$)", type: "number", step: "0.01", min: 0.01, value: e?.valor, required: true },
      { name: "data", label: "Data do empréstimo", type: "date", value: e?.data || hojeISO(), required: true },
      { name: "forma", label: "Como vai ser pago", type: "select", value: empParcelado(e) ? "parcelado" : "unica",
        options: [{ value: "unica", label: "De uma vez (ou quando der)" }, { value: "parcelado", label: "Parcelado" }] },
      { name: "parcelas", label: "Número de parcelas", type: "number", step: "1", min: 1, max: 120, inputmode: "numeric", value: e?.parcelas || "", hidden: !empParcelado(e), ajuda: " " },
      { name: "primeira", label: "Vencimento da 1ª parcela", type: "date", value: e?.primeira || dataMaisDias(e?.data || hojeISO(), 30), hidden: !empParcelado(e),
        ajuda: "As outras vencem no mesmo dia dos meses seguintes." },
      { name: "contaParcelas", label: "As parcelas saem da / entram na conta", type: "select", value: e?.contaParcelas || contaPrincipal(), hidden: !empParcelado(e),
        options: opcoesContas(contasDisponiveis()), ajuda: "Cada parcela aparece no mês dela, em Lançamentos e em Vencimentos." },
      { name: "lembrete", label: "Lembrar de cobrar em (opcional)", type: "date", value: e?.lembrete || "", hidden: empParcelado(e) },
      { name: "obs", label: "Do que se trata (opcional)", value: e?.obs, maxlength: 100, placeholder: "Ex.: ingresso do show" },
      ...(e ? [] : [{ name: "conta", label: "O dinheiro saiu de / entrou em", type: "select", value: "",
        options: [{ value: "", label: "Não lançar (já está lançado, ou foi em dinheiro de outra forma)" }, ...opcoesContas(contasCaixa())],
        ajuda: "Se escolher uma conta, o valor entra nos lançamentos e no saldo dela." }])
    ],
    aoMudar: (f) => {
      const parc = f.elements.forma.value === "parcelado";
      for (const n of ["parcelas", "primeira", "contaParcelas"]) f.querySelector(`[data-campo="${n}"]`).hidden = !parc;
      f.querySelector('[data-campo="lembrete"]').hidden = parc;
      f.elements.parcelas.required = parc;
      f.elements.primeira.required = parc;
      const meDeve = f.elements.direcao.value === "me-deve";
      f.querySelector('[data-campo="contaParcelas"]').firstChild.textContent = meDeve ? "As parcelas entram na conta" : "As parcelas saem da conta";
      const dica = () => {
        const n = parseInt(f.elements.parcelas.value) || 0, total = Number(f.elements.valor.value) || 0;
        const ultima = f.elements.primeira.value && n ? nomeMes(somarMes(f.elements.primeira.value.slice(0, 7), n - 1)) : "";
        f.querySelector('[data-campo="parcelas"] .ajuda').textContent = n && total ? `${n}× de ${brl.format(arred(total / n))}${ultima ? ` · última em ${ultima}` : ""}` : "O site divide o valor total pelas parcelas.";
      };
      if (!f.dataset.empDica) { f.dataset.empDica = "1"; f.addEventListener("input", () => { if (genAtual?.aoMudar === formEmpAoMudar) dica(); }); }
      dica();
    },
    aoExcluir: e ? async () => {
      const pend = estado.tudo.filter((l) => l.empId === e.id && l.empParcela && !l.pago).map((l) => l.id);
      if (pend.length && !confirm(`Excluir o empréstimo de ${e.pessoa}? As ${pend.length} parcelas que faltam saem do seu controle (as pagas ficam).`)) return false;
      estado.cfg.emprestimos = estado.cfg.emprestimos.filter((x) => x.id !== e.id);
      if (pend.length) await estado.store.removerVarios(pend);
      await salvarCfg("Registro excluído");
    } : null,
    aoSalvar: async (v) => {
      const parc = v.forma === "parcelado";
      if (parc && (!(v.parcelas >= 1) || v.parcelas > 120 || !v.primeira)) { toast("Coloque o número de parcelas (1 a 120) e o vencimento da 1ª."); return false; }
      const dados = { direcao: v.direcao, pessoa: v.pessoa, valor: v.valor, data: v.data, lembrete: parc ? "" : v.lembrete, obs: v.obs,
        parcelado: parc, parcelas: parc ? Math.round(v.parcelas) : 0, primeira: parc ? v.primeira : "", contaParcelas: parc ? v.contaParcelas : "" };
      let alvoEmp = e;
      if (e) {
        if (parc && !empParcelado(e)) dados.pagoAntes = Number(e.pago) || 0;           // o que já foi pago antes de parcelar
        if (!parc && empParcelado(e)) dados.pago = situacaoEmp(e).pago;                 // deixou de ser parcelado: guarda o que foi pago
        Object.assign(e, dados);
        if (!parc) { e.quitado = (Number(e.pago) || 0) >= Number(e.valor) - 0.009; }
      } else {
        alvoEmp = { id: novoId(), pago: 0, pagoAntes: 0, quitado: false, ...dados };
        estado.cfg.emprestimos.push(alvoEmp);
        if (v.conta) await lancarEmprestimo(alvoEmp, v.direcao === "me-deve" ? "saida" : "entrada", v.valor, v.data, v.conta, true);
      }
      await salvarCfg(parc ? `Salvo · ${plural(dados.parcelas, "parcela", "parcelas")} no seu controle` : "Salvo");
      await gerarParcelasEmp(alvoEmp);
    }
  });
}

// lança o dinheiro de "quem me deve / quem eu devo" na conta
async function lancarEmprestimo(e, sentido, valor, data, contaId, inicio = false) {
  const meDeve = e.direcao === "me-deve";
  let tipo, categoria, descricao;
  if (sentido === "saida") {        // emprestei, ou paguei o que devia
    tipo = "despesa"; garantirCategoria(CAT_DIVIDA); categoria = CAT_DIVIDA;
    descricao = inicio ? `Emprestado para ${e.pessoa}` : `Pagamento para ${e.pessoa}`;
  } else {                          // peguei emprestado, ou recebi de volta
    tipo = "receita";
    if (inicio && !meDeve) { garantirCategoria("Empréstimo recebido", "receita"); categoria = "Empréstimo recebido"; }
    else categoria = categoriaOuOutros("Reembolso", "receita");
    descricao = inicio ? `Empréstimo de ${e.pessoa}` : `${e.pessoa} devolveu`;
  }
  await estado.store.adicionarVarios([{ tipo, descricao, valor, data, mes: data.slice(0, 7), contaId, categoria, subcategoria: null, destinoId: null,
    pago: true, fatura: null, empId: e.id, obs: e.obs || null }]);
}
function abrirPagamentoEmprestimo(id) {
  const e = estado.cfg.emprestimos.find((x) => x.id === id);
  if (!e) return;
  if (empParcelado(e) && abrirPagarParcelaEmp(e)) return;
  const restante = arred(Number(e.valor) - (Number(e.pago) || 0));
  const meDeve = e.direcao === "me-deve";
  abrirForm({
    titulo: meDeve ? `${e.pessoa} te pagou` : `Você pagou ${e.pessoa}`,
    texto: `<p>Faltam <b>${fmt(restante)}</b>. Pode registrar só uma parte.</p>`,
    ok: "Registrar",
    campos: [
      { name: "valor", label: "Valor (R$)", type: "number", step: "0.01", min: 0.01, value: restante, required: true },
      { name: "data", label: "Data", type: "date", value: hojeISO(), required: true },
      { name: "conta", label: meDeve ? "Entrou na conta" : "Saiu da conta", type: "select", value: contasCaixa()[0]?.id || "",
        options: [...opcoesContas(contasCaixa()), { value: "", label: "Não lançar (já lancei)" }] }
    ],
    aoSalvar: async (v) => {
      e.pago = arred((Number(e.pago) || 0) + v.valor);
      if (e.pago >= Number(e.valor) - 0.009) { e.quitado = true; e.quitadoEm = hojeISO(); }
      if (v.conta) await lancarEmprestimo(e, meDeve ? "entrada" : "saida", v.valor, v.data, v.conta);
      await salvarCfg(e.quitado ? "Quitado!" : "Pagamento registrado");
    }
  });
}

// ---------------------------------------------------------------------
//  RELATÓRIOS
// ---------------------------------------------------------------------
RENDER.relatorios = function renderRelatorio() {
  const ano = estado.anoRel;
  const anoAtual = Number(mesDeHoje().slice(0, 4));
  $("#rel-ano").textContent = ano;
  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${pad(i + 1)}`);
  const t = meses.map(totaisDoMes);
  graficoBarras("ano", $("#graf-ano"), meses.map((m) => nomeMes(m, true).split("/")[0]), t.map((x) => x[0]), t.map((x) => x[1]), true);

  let acum = 0;
  const linhas = meses.map((m, i) => {
    const [r, d] = t[i];
    const res = r - d;
    acum += res;
    return `<tr class="${m === mesDeHoje() ? "atual" : ""}"><td class="capitalize">${soNomeMes(m)}</td><td class="positivo">${fmt(r)}</td><td class="negativo">${fmt(d)}</td>
      <td class="${res < 0 ? "negativo" : ""}">${fmt(res)}</td><td class="${acum < 0 ? "negativo" : ""}">${fmt(acum)}</td></tr>`;
  }).join("");
  const tr = t.reduce((s, x) => s + x[0], 0), td = t.reduce((s, x) => s + x[1], 0);
  $("#tab-fluxo").innerHTML = `<thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Resultado</th><th>Acumulado</th></tr></thead>
    <tbody>${linhas}</tbody>
    <tfoot><tr><td>Total</td><td class="positivo">${fmt(tr)}</td><td class="negativo">${fmt(td)}</td><td>${fmt(tr - td)}</td><td></td></tr></tfoot>`;

  renderProjecao();
  renderRegraDetalhe();
  renderPatrimonio();
  renderAssinaturas();
  renderHeatmap();

  const des = estado.todos.filter((l) => l.tipo === "despesa" && l.mes.startsWith(String(ano)));
  const porCat = {};
  des.forEach((l) => {
    const c = l.categoria || "Sem categoria";
    porCat[c] ??= { total: 0, subs: {} };
    porCat[c].total += Number(l.valor);
    if (l.subcategoria) porCat[c].subs[l.subcategoria] = (porCat[c].subs[l.subcategoria] || 0) + Number(l.valor);
  });
  const itens = Object.entries(porCat).sort((a, b) => b[1].total - a[1].total);
  const mesesCorridos = ano === anoAtual ? Number(mesDeHoje().slice(5, 7)) : 12;
  const maior = itens[0]?.[1].total || 1;
  $("#rel-categorias").innerHTML = itens.length ? itens.map(([cat, { total: v, subs }], i) => {
    const subsOrd = Object.entries(subs).sort((a, b) => b[1] - a[1]);
    return `<div class="orc">
      <div class="orc-topo"><button class="btn-link-sutil" ${attrFiltro({ cat, tipo: "despesa" })} title="Ver os lançamentos deste mês">${esc(cat)}</button><span>${fmt(v)} · média ${fmt(v / mesesCorridos)}/mês · ${Math.round((v / td) * 100)}%</span></div>
      <div class="barra"><div style="width:${(v / maior) * 100}%;background:${CORES[i % CORES.length]}"></div></div>
      ${subsOrd.length ? `<div class="sub-cats">${subsOrd.map(([s, sv]) => `<div><span>${esc(s)}</span><span>${fmt(sv)}</span></div>`).join("")}</div>` : ""}
    </div>`;
  }).join("") : `<p class="vazio">Nenhuma despesa em ${ano}.</p>`;
};

// ---------- Projeção dos próximos 12 meses ----------
function renderProjecao() {
  const atual = mesDeHoje();
  let saldo = contasCaixa().reduce((t, c) => t + saldoConta(c.id), 0);
  const saldoHoje = saldo;
  const faturas = faturasEmAberto();
  const meses = Array.from({ length: 12 }, (_, i) => somarMes(atual, i));
  const dados = meses.map((m, i) => {
    const fim = fimDoMes(m);
    const ini = i === 0 ? "" : fimDoMes(somarMes(m, -1));
    const noPeriodo = (data) => data <= fim && (!ini || data > ini);
    const pend = estado.todos.filter((l) => !l.pago && !l.fatura && l.tipo !== "transferencia" && noPeriodo(l.data) && contaPorId(l.contaId)?.tipo !== "cartao");
    const entradas = soma(pend.filter((l) => l.tipo === "receita"));
    const saidas = soma(pend.filter((l) => l.tipo === "despesa")) + faturas.filter((f) => noPeriodo(f.venc)).reduce((t, f) => t + f.total, 0);
    saldo += entradas - saidas;
    return { m, entradas: arred(entradas), saidas: arred(saidas), saldo: arred(saldo) };
  });
  const menor = dados.reduce((a, b) => (b.saldo < a.saldo ? b : a), dados[0]);
  const negativos = dados.filter((d) => d.saldo < 0).length;
  const semReceita = dados.slice(1).filter((d) => !d.entradas).length;
  $("#proj-cards").innerHTML = `
    <div class="mini-card"><span class="rotulo">Saldo hoje</span><strong>${fmt(saldoHoje)}</strong></div>
    <div class="mini-card"><span class="rotulo">Em ${nomeMes(dados[11].m, true)}</span><strong class="${dados[11].saldo < 0 ? "negativo" : ""}">${fmt(dados[11].saldo)}</strong></div>
    <div class="mini-card"><span class="rotulo">Mês mais apertado</span><strong class="${menor.saldo < 0 ? "negativo" : ""}">${fmt(menor.saldo)}</strong><span class="sub capitalize">${nomeMes(menor.m)}</span></div>
    <div class="mini-card"><span class="rotulo">Meses no vermelho</span><strong class="${negativos ? "negativo" : "positivo"}">${negativos}</strong></div>`;
  $("#tab-projecao").innerHTML = `<thead><tr><th>Mês</th><th>Entra</th><th>Sai</th><th>Saldo no fim</th></tr></thead><tbody>${dados.map((d) =>
    `<tr class="${d.saldo < 0 ? "ruim" : ""}"><td class="capitalize">${nomeMes(d.m)}</td><td class="positivo">${fmt(d.entradas)}</td><td class="negativo">${fmt(d.saidas)}</td><td>${fmt(d.saldo)}</td></tr>`).join("")}</tbody>
    ${semReceita >= 6 ? `<caption class="sub" style="caption-side:bottom;text-align:left;padding-top:12px">Dica: lance o salário com "Repetir: todo mês" para a projeção ficar completa.</caption>` : ""}`;

  if (estado.graficos.proj) { estado.graficos.proj.destroy(); estado.graficos.proj = null; }
  if (!window.Chart) return;
  estado.graficos.proj = new Chart($("#graf-projecao"), {
    data: {
      labels: dados.map((d) => nomeMes(d.m, true)),
      datasets: [
        { type: "line", label: "Saldo previsto", data: dados.map((d) => d.saldo), borderColor: "#0F172A", backgroundColor: "rgba(15,23,42,.06)", fill: true, tension: 0.35, pointRadius: 3, borderWidth: 2, order: 1,
          segment: { borderColor: (c) => (c.p1.parsed.y < 0 ? "#EF4444" : "#0F172A") } },
        { type: "bar", label: "Entra", data: dados.map((d) => d.entradas), backgroundColor: "#A7F3D0", borderRadius: 6, maxBarThickness: 18, order: 2 },
        { type: "bar", label: "Sai", data: dados.map((d) => d.saidas), backgroundColor: "#FECACA", borderRadius: 6, maxBarThickness: 18, order: 2 }
      ]
    },
    options: {
      maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
      plugins: { legend: LEGENDA, tooltip: { ...TOOLTIP, callbacks: { label: (c) => ` ${c.dataset.label}: ${fmt(c.parsed.y)}` } } },
      scales: { x: EIXO_X, y: EIXO_Y }
    }
  });
}

// ---------- Regra 50/30/20 (detalhe) ----------
function renderRegraDetalhe() {
  const r = regraDoMes(estado.mes);
  const box = $("#regra-detalhe");
  if (!r.rec) { box.innerHTML = `<p class="vazio">Sem receitas em ${soNomeMes(estado.mes)} para comparar.</p>`; return; }
  const doMes = doMesSemTransf(estado.mes).filter((l) => l.tipo === "despesa");
  const porGrupo = { nec: {}, des: {} };
  doMes.forEach((l) => {
    const g = grupoDe(l.categoria) === "necessidade" ? "nec" : "des";
    porGrupo[g][l.categoria] = (porGrupo[g][l.categoria] || 0) + Number(l.valor);
  });
  box.innerHTML = `<div class="regra-grande">${REGRA.map((g) => {
    const pct = r[g.p], valor = r[g.k], ideal = (r.rec * g.alvo) / 100;
    const ok = g.k === "pou" ? pct >= g.alvo : pct <= g.alvo;
    const cats = g.k === "pou" ? [] : Object.entries(porGrupo[g.k]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return `<div class="regra-col">
      <span class="titulo"><span class="bolinha" style="width:10px;height:10px;border-radius:3px;background:${g.cor}"></span>${g.nome}<span class="badge ${ok ? "verde" : "vermelho"}" style="margin-left:auto">${Math.round(pct)}% · ideal ${g.alvo}%</span></span>
      <span class="valor">${fmt(valor)}</span>
      <div class="barra ${ok ? "verde" : "estourou"}"><div style="width:${Math.min(100, (pct / (g.alvo * 2)) * 100)}%"></div></div>
      <span class="sub">${ok ? "Dentro do ideal" : g.k === "pou" ? `Faltam ${fmt(ideal - valor)} para os ${g.alvo}%` : `${fmt(valor - ideal)} acima do ideal`} · ${g.dica}</span>
      ${cats.map(([c, v]) => `<div class="linha" style="display:flex;justify-content:space-between;font-size:13px"><span>${esc(c)}</span><b>${fmt(v)}</b></div>`).join("")}
    </div>`;
  }).join("")}</div>`;
}

// ---------- Assinaturas ----------
function maisRepetido(valores) {
  const cont = {};
  valores.forEach((v) => (cont[v.toFixed(2)] = (cont[v.toFixed(2)] || 0) + 1));
  return Math.max(...Object.values(cont));
}

function recorrentes() {
  const atual = mesDeHoje();
  const meses = Array.from({ length: 6 }, (_, i) => somarMes(atual, i - 5));
  const grupos = {};
  for (const l of estado.todos) {
    if (l.tipo !== "despesa" || !meses.includes(l.data.slice(0, 7)) || /\(\d+\/\d+\)$/.test(l.descricao || "")) continue;
    const k = semParcela(l.descricao).toLowerCase();
    if (k) (grupos[k] ??= []).push(l);
  }
  const lista = [];
  for (const itens of Object.values(grupos)) {
    const porMes = {};
    itens.forEach((l) => { const m = l.data.slice(0, 7); porMes[m] = (porMes[m] || 0) + Number(l.valor); });
    const ms = Object.keys(porMes).sort();
    const assinatura = itens.some((l) => /assinatura/i.test(l.categoria || ""));
    if (ms.length < 3 && !(assinatura && ms.length >= 2)) continue;
    const valores = ms.map((m) => porMes[m]);
    const ultimo = [...itens].sort((a, b) => b.data.localeCompare(a.data))[0];
    const valor = valores[valores.length - 1];
    const anterior = valores.length > 1 ? valores[valores.length - 2] : valor;
    lista.push({
      nome: semParcela(ultimo.descricao), categoria: ultimo.categoria, conta: nomeConta(ultimo.contaId), l: ultimo,
      valor, anterior, media: media(valores), meses: ms.length, ultimoMes: ms[ms.length - 1], ultimaData: ultimo.data,
      fixo: assinatura || maisRepetido(valores) >= Math.max(2, Math.ceil(valores.length * 0.6)),
      variacao: anterior ? (valor - anterior) / anterior : 0
    });
  }
  return lista.sort((a, b) => b.media - a.media);
}

function renderAssinaturas() {
  const lista = recorrentes();
  const fixos = lista.filter((r) => r.fixo), variam = lista.filter((r) => !r.fixo);
  const totFixo = fixos.reduce((t, r) => t + r.valor, 0), totVar = variam.reduce((t, r) => t + r.media, 0);
  $("#ass-cards").innerHTML = lista.length ? `
    <div class="mini-card"><span class="rotulo">Valor fixo por mês</span><strong>${fmt(totFixo)}</strong><span class="sub">${fmt(totFixo * 12)} por ano</span></div>
    <div class="mini-card"><span class="rotulo">Gastos que variam (média)</span><strong>${fmt(totVar)}</strong><span class="sub">${fmt(totVar * 12)} por ano</span></div>
    <div class="mini-card"><span class="rotulo">Juntos</span><strong>${fmt(totFixo + totVar)}</strong><span class="sub">por mês</span></div>` : "";
  const linha = (r) => {
    const v = r.fixo ? r.valor : r.media;
    const selo = r.fixo && Math.abs(r.variacao) >= 0.03
      ? `<span class="badge ${r.variacao > 0 ? "vermelho" : "verde"}">${ic(r.variacao > 0 ? "trending-up" : "trending-down")}${r.variacao > 0 ? "subiu" : "caiu"} ${Math.round(Math.abs(r.variacao) * 100)}%</span>` : "";
    return `<div class="ass">${icLanc(r.l)}
      <div class="info"><span class="nome">${esc(r.nome)}</span> ${selo}
        <div class="meta">${[r.categoria, r.conta].filter(Boolean).map(esc).join(" · ")} · em ${r.meses} dos últimos 6 meses · último em ${diaMes(r.ultimaData)}</div></div>
      <div class="dir"><b>${fmt(v)}</b><span>${r.fixo ? "por mês" : "média/mês"} · ${fmt(v * 12)}/ano</span></div>
    </div>`;
  };
  $("#lista-assinaturas").innerHTML = lista.length
    ? (fixos.length ? `<div class="ass-titulo">Valor fixo · assinaturas e mensalidades</div>${fixos.map(linha).join("")}` : "") +
      (variam.length ? `<div class="ass-titulo">Todo mês, mas o valor muda</div>${variam.map(linha).join("")}` : "")
    : `<p class="vazio">Ainda não há gastos repetidos suficientes. Eles aparecem aqui depois de 3 meses de lançamentos.</p>`;
}

// ---------- Patrimônio ----------
function patrimonioEm(corte) {
  const porConta = {}, porCartao = {};
  contasCaixa().forEach((c) => (porConta[c.id] = Number(c.saldoInicial) || 0));
  for (const l of estado.todos) {
    const v = Number(l.valor) || 0;
    if (l.tipo === "despesa" && l.fatura) {
      if (l.data > corte) continue;
      const c = contaPorId(l.contaId);
      const pagoEm = l.pagoEm || (c ? vencimentoFatura(c, l.fatura) : l.data);
      if (l.pago && pagoEm <= corte) { if (l.pagoCom in porConta) porConta[l.pagoCom] -= v; }
      else porCartao[l.contaId] = (porCartao[l.contaId] || 0) + v;
      continue;
    }
    if (!l.pago || l.data > corte) continue;
    if (l.tipo === "ajuste" && l.contaId in porConta) porConta[l.contaId] += l.sentido === "-" ? -v : v;
    else if (l.tipo === "receita" && l.contaId in porConta) porConta[l.contaId] += v;
    else if (l.tipo === "despesa" && l.contaId in porConta) porConta[l.contaId] -= v;
    else if (l.tipo === "transferencia" && !l.abatida) {
      if (l.contaId in porConta) porConta[l.contaId] -= v;
      if (l.destinoId in porConta) porConta[l.destinoId] += v;
      else if (l.antecipacao) porCartao[l.destinoId] = (porCartao[l.destinoId] || 0) - v;
    }
  }
  const ativos = Object.values(porConta).reduce((a, b) => a + b, 0);
  const divida = Object.values(porCartao).reduce((a, b) => a + b, 0);
  return { porConta, porCartao, ativos, divida, liquido: ativos - divida };
}

function renderPatrimonio() {
  const atual = mesDeHoje(), hoje = hojeISO();
  const primeiro = estado.todos.reduce((m, l) => (l.data < m ? l.data : m), hoje).slice(0, 7);
  let meses = Array.from({ length: 12 }, (_, i) => somarMes(atual, i - 11)).filter((m) => m >= primeiro);
  if (!meses.length) meses = [atual];
  const pontos = meses.map((m) => patrimonioEm(m === atual ? hoje : fimDoMes(m)));
  const agora = pontos[pontos.length - 1], inicio = pontos[0];
  const varia = agora.liquido - inicio.liquido;

  $("#pat-cards").innerHTML = `
    <div class="mini-card"><span class="rotulo">Patrimônio líquido hoje</span><strong class="${agora.liquido < 0 ? "negativo" : ""}">${fmt(agora.liquido)}</strong></div>
    <div class="mini-card"><span class="rotulo">Dinheiro nas contas</span><strong>${fmt(agora.ativos)}</strong></div>
    <div class="mini-card"><span class="rotulo">Devendo no cartão</span><strong class="${agora.divida ? "negativo" : ""}">${fmt(agora.divida)}</strong></div>
    <div class="mini-card"><span class="rotulo">Variação desde ${nomeMes(meses[0], true)}</span><strong class="${varia >= 0 ? "positivo" : "negativo"}">${varia >= 0 ? "+" : "−"} ${fmt(Math.abs(varia))}</strong></div>`;

  $("#pat-composicao").innerHTML =
    contasCaixa().map((c) => `<div><span>${esc(c.nome)}</span><b>${fmt(agora.porConta[c.id])}</b></div>`).join("") +
    cartoes().filter((c) => agora.porCartao[c.id]).map((c) => `<div><span>${esc(c.nome)} (a pagar)</span><b class="negativo">− ${fmt(agora.porCartao[c.id])}</b></div>`).join("");

  if (estado.graficos.pat) { estado.graficos.pat.destroy(); estado.graficos.pat = null; }
  if (!window.Chart) return;
  estado.graficos.pat = new Chart($("#graf-patrimonio"), {
    type: "line",
    data: {
      labels: meses.map((m) => nomeMes(m, true)),
      datasets: [
        { label: "Patrimônio líquido", data: pontos.map((p) => arred(p.liquido)), borderColor: "#10B981", backgroundColor: "rgba(16,185,129,.1)", fill: true, tension: 0.35, pointRadius: 3, borderWidth: 2.5 },
        { label: "Dinheiro nas contas", data: pontos.map((p) => arred(p.ativos)), borderColor: "#94A3B8", borderDash: [5, 4], pointRadius: 0, tension: 0.35, fill: false, borderWidth: 2 }
      ]
    },
    options: {
      maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
      plugins: { legend: LEGENDA, tooltip: { ...TOOLTIP, callbacks: { label: (c) => ` ${c.dataset.label}: ${fmt(c.parsed.y)}` } } },
      scales: { x: EIXO_X, y: EIXO_Y }
    }
  });
}

// ---------- Mapa de calor e dias da semana ----------
function renderHeatmap() {
  const hoje = hojeISO();
  const fimSemana = dataMaisDias(hoje, 6 - diaDaSemana(hoje));
  const inicio = dataMaisDias(fimSemana, -(16 * 7) + 1);
  const porDia = {};
  estado.todos.forEach((l) => {
    if (l.tipo !== "despesa" || l.grupo || l.data < inicio || l.data > hoje) return;
    porDia[l.data] = (porDia[l.data] || 0) + Number(l.valor);
  });
  const valores = Object.values(porDia).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => valores[Math.floor(p * (valores.length - 1))] || 0;
  const nivel = (v) => (!v ? 0 : v <= q(0.25) ? 1 : v <= q(0.5) ? 2 : v <= q(0.8) ? 3 : 4);
  let cels = "";
  for (let i = 0; i < 16 * 7; i++) {
    const d = dataMaisDias(inicio, i);
    const v = porDia[d] || 0;
    cels += `<div class="heat-cel ${d > hoje ? "futuro" : "n" + nivel(v)}" title="${nomeDia(d)}: ${fmt(v)}"></div>`;
  }
  $("#heatmap").innerHTML = `<div class="heatmap">
      <div class="heat-dias">${["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => `<span>${i % 2 ? d : ""}</span>`).join("")}</div>
      <div class="heat-grade">${cels}</div>
    </div>
    <div class="heat-legenda">menos ${[0, 1, 2, 3, 4].map((n) => `<span class="heat-cel n${n}"></span>`).join("")} mais</div>`;

  const somaDia = [0, 0, 0, 0, 0, 0, 0];
  Object.entries(porDia).forEach(([d, v]) => (somaDia[diaDaSemana(d)] += v));
  const mediaDia = somaDia.map((v) => v / 16);
  const max = Math.max(...mediaDia, 1);
  const iMaior = mediaDia.indexOf(Math.max(...mediaDia));
  const outros = media(mediaDia.filter((_, i) => i !== iMaior));
  $("#dias-semana").innerHTML = mediaDia.map((v, i) => `<div class="dia-sem ${i === iMaior && v > 0 ? "maior" : ""}">
      <b>${fmtCurto(v)}</b><div class="col"><div style="height:${(v / max) * 100}%"></div></div><span>${NOMES_SEMANA[i].slice(0, 3)}</span></div>`).join("") +
    (mediaDia[iMaior] > 0 ? `<p class="destaque-texto" style="grid-column:1/-1">${ic("lightbulb")} Você gasta mais às <b>${NOMES_SEMANA[iMaior].toLowerCase()}s</b>: em média ${fmt(mediaDia[iMaior])}, contra ${fmt(outros)} nos outros dias.</p>` : "");
}

// ---------------------------------------------------------------------
//  RETROSPECTIVA DO MÊS
// ---------------------------------------------------------------------
function abrirRetrospectiva(mes = estado.mes) {
  const ant = somarMes(mes, -1);
  const [rec, des] = totaisDoMes(mes);
  const [recA, desA] = totaisDoMes(ant);
  const res = rec - des;
  const despesas = doMesSemTransf(mes).filter((l) => l.tipo === "despesa");
  const maior = despesas.reduce((a, b) => (Number(b.valor) > Number(a?.valor || 0) ? b : a), null);
  const catAtual = gastoPorCategoria((l) => l.mes === mes), catAnt = gastoPorCategoria((l) => l.mes === ant);
  const difs = [...new Set([...Object.keys(catAtual), ...Object.keys(catAnt)])].map((c) => ({ c, d: (catAtual[c] || 0) - (catAnt[c] || 0) }));
  const subiu = difs.filter((x) => x.d > 0).sort((a, b) => b.d - a.d)[0];
  const caiu = difs.filter((x) => x.d < 0).sort((a, b) => a.d - b.d)[0];
  const porDia = {};
  despesas.filter((l) => l.data.startsWith(mes)).forEach((l) => (porDia[l.data] = (porDia[l.data] || 0) + Number(l.valor)));
  const diaTop = Object.entries(porDia).sort((a, b) => b[1] - a[1])[0];
  const regra = regraDoMes(mes);
  const qtd = estado.todos.filter((l) => l.mes === mes).length;

  $("#retro-titulo").innerHTML = `Seu mês de <span class="capitalize">${nomeMes(mes)}</span>`;
  $("#retro-conteudo").innerHTML = !qtd ? `<p class="vazio">Nenhum lançamento em ${soNomeMes(mes)}.</p>` : `<div class="retro-grid">
    <div class="retro-item largo">
      <span class="rotulo">${ic(res >= 0 ? "piggy-bank" : "triangle-alert")} ${res >= 0 ? "Sobrou no mês" : "Faltou no mês"}</span>
      <strong>${fmt(Math.abs(res))}</strong>
      <span class="sub" style="color:#CBD5E1">${rec ? `${Math.round((Math.abs(res) / rec) * 100)}% do que entrou` : ""}${recA || desA ? ` · no mês anterior ${recA - desA >= 0 ? "sobrou" : "faltou"} ${fmt(Math.abs(recA - desA))}` : ""}</span>
    </div>
    <div class="retro-item"><span class="rotulo">${ic("arrow-down-left")} Entrou</span><strong>${fmt(rec)}</strong>${variacaoChip(rec, recA, true)}</div>
    <div class="retro-item"><span class="rotulo">${ic("arrow-up-right")} Saiu</span><strong>${fmt(des)}</strong>${variacaoChip(des, desA, false)}</div>
    <div class="retro-item"><span class="rotulo">${ic("list")} Lançamentos</span><strong>${qtd}</strong></div>
    ${maior ? `<div class="retro-item"><span class="rotulo">${ic("crown")} Maior gasto</span><strong>${fmt(maior.valor)}</strong><span class="sub">${esc(maior.descricao)}</span></div>` : ""}
    ${subiu ? `<div class="retro-item"><span class="rotulo">${ic("trending-up")} Mais subiu</span><strong class="negativo">+ ${fmt(subiu.d)}</strong><span class="sub">${esc(subiu.c)}</span></div>` : ""}
    ${caiu ? `<div class="retro-item"><span class="rotulo">${ic("trending-down")} Mais caiu</span><strong class="positivo">− ${fmt(-caiu.d)}</strong><span class="sub">${esc(caiu.c)}</span></div>` : ""}
    ${diaTop ? `<div class="retro-item"><span class="rotulo">${ic("calendar")} Dia mais caro</span><strong>${fmt(diaTop[1])}</strong><span class="sub">${nomeDia(diaTop[0])}</span></div>` : ""}
    ${regra.rec ? `<div class="retro-item"><span class="rotulo">${ic("chart-pie")} Regra 50/30/20</span><strong>${Math.round(regra.pNec)} / ${Math.round(regra.pDes)} / ${Math.round(regra.pPou)}</strong><span class="sub">necessidades / desejos / poupança</span></div>` : ""}
  </div>`;
  $("#dlg-retro").showModal();
  icones();
}

function talvezMostrarRetrospectiva() {
  const hoje = hojeISO(), ant = somarMes(mesDeHoje(), -1);
  if (partes(hoje)[2] > 7 || pref.ler("retro-visto") === ant) return;
  if (!estado.todos.some((l) => l.mes === ant)) return;
  pref.gravar("retro-visto", ant);
  setTimeout(() => abrirRetrospectiva(ant), 600);
}

// ---------------------------------------------------------------------
//  AJUSTES
// ---------------------------------------------------------------------
RENDER.ajustes = function renderAjustes() {
  const cfg = estado.cfg;
  const subs = cfg.subcategorias || {};
  $("#lista-cat-despesa").innerHTML = cfg.despesa.map((c, i) => {
    const lista = subs[c] || [];
    const aberta = estado.catAberta === c;
    return `<div class="cat-linha">
      <button class="cat-cab" data-abrir-cat="${esc(c)}">${icLanc({ tipo: "despesa", categoria: c })}<span>${esc(c)}</span>
        <span class="qtd">${lista.length ? plural(lista.length, "subcategoria", "subcategorias") : "sem subcategorias"}</span>${ic(aberta ? "chevron-up" : "chevron-down")}</button>
      ${aberta ? `<div class="cat-corpo">
        <div class="chips">${lista.map((s, j) => `<span class="chip">${esc(s)}<button data-remover-sub="${esc(c)}" data-i="${j}" aria-label="Remover ${esc(s)}">${ic("x")}</button></span>`).join("") || `<span class="sub">Nenhuma subcategoria ainda.</span>`}</div>
        <form class="add-chip" data-add-sub="${esc(c)}"><input placeholder="Nova subcategoria de ${esc(c)}" required maxlength="40"><button class="btn btn-secundario btn-pequeno">${ic("plus")}Adicionar</button></form>
        <button class="btn btn-perigo-leve btn-pequeno justify-self-start" data-remover="despesa" data-i="${i}">${ic("trash-2")}Remover a categoria ${esc(c)}</button>
      </div>` : ""}
    </div>`;
  }).join("");

  $("#chips-receita").innerHTML = cfg.receita.map((c, i) =>
    `<span class="chip">${esc(c)}<button data-remover="receita" data-i="${i}" aria-label="Remover ${esc(c)}">${ic("x")}</button></span>`).join("");

  const orc = cfg.orcamentos || {};
  $("#form-orcamentos").innerHTML = cfg.despesa.map((c) => `
    <label><span>${esc(c)}</span>
    <input type="number" min="0" step="0.01" inputmode="decimal" name="${esc(c)}" value="${orc[c] ?? ""}" placeholder="sem limite"></label>`).join("") +
    `<button class="btn btn-primario">${ic("check")}Salvar limites</button>`;

  $("#form-grupos").innerHTML = cfg.despesa.map((c) => `
    <label><span>${esc(c)}</span>
    <select name="${esc(c)}"><option value="necessidade" ${grupoDe(c) === "necessidade" ? "selected" : ""}>Necessidade</option><option value="desejo" ${grupoDe(c) === "desejo" ? "selected" : ""}>Desejo</option></select></label>`).join("") +
    `<button class="btn btn-primario">${ic("check")}Salvar grupos</button>`;

  const fp = $("#form-planejamento");
  fp.guardar.value = cfg.guardarMensal || "";
  fp.reservaMeses.value = String(cfg.reservaMeses || 6);

  $("#info-modo").innerHTML = estado.store.modo === "firebase"
    ? `Conectado ao Firebase como <strong>${esc(estado.usuario?.email)}</strong>. ${plural(estado.todos.length, "lançamento salvo", "lançamentos salvos")}, só acessíveis pela sua conta.`
    : `Modo demonstração: os dados ficam só neste navegador. Para usar de verdade, configure o Firebase (veja o README).`;

  const lixo = [...estado.lixeira].sort((a, b) => b.excluidoEm.localeCompare(a.excluidoEm));
  $("#btn-esvaziar").hidden = !lixo.length;
  $("#lista-lixeira").innerHTML = lixo.map((l) => linhaLancamento(l, { lixeira: true })).join("") ||
    `<div class="card-vazio" style="border:0">${ic("trash-2")}A lixeira está vazia.</div>`;

  renderSeguranca();
  renderInstalar();
};

$("#aba-ajustes").addEventListener("submit", async (e) => {
  const f = e.target;
  if (f.matches(".add-chip[data-lista]")) {
    e.preventDefault();
    const input = f.querySelector("input");
    const nome = input.value.trim();
    const lista = estado.cfg[f.dataset.lista];
    if (!nome) return;
    if (lista.some((c) => c.toLowerCase() === nome.toLowerCase())) { toast("Já existe"); return; }
    lista.push(nome);
    input.value = "";
    salvarCfg("Categoria adicionada");
  } else if (f.matches("[data-add-sub]")) {
    e.preventDefault();
    const cat = f.dataset.addSub;
    const nome = f.querySelector("input").value.trim();
    estado.cfg.subcategorias ??= {};
    const lista = (estado.cfg.subcategorias[cat] ??= []);
    if (!nome) return;
    if (lista.some((c) => c.toLowerCase() === nome.toLowerCase())) { toast("Já existe"); return; }
    lista.push(nome);
    salvarCfg("Subcategoria adicionada");
  } else if (f.id === "form-orcamentos") {
    e.preventDefault();
    const orc = {};
    $$("#form-orcamentos input").forEach((i) => { const v = parseFloat(i.value); if (v > 0) orc[i.name] = arred(v); });
    estado.cfg.orcamentos = orc;
    salvarCfg("Limites salvos");
  } else if (f.id === "form-grupos") {
    e.preventDefault();
    const g = {};
    $$("#form-grupos select").forEach((s) => (g[s.name] = s.value));
    estado.cfg.grupos = g;
    salvarCfg("Grupos salvos");
  } else if (f.id === "form-planejamento") {
    e.preventDefault();
    estado.cfg.guardarMensal = arred(parseFloat(f.guardar.value) || 0);
    estado.cfg.reservaMeses = Number(f.reservaMeses.value) || 6;
    salvarCfg("Planejamento salvo");
  }
});

$("#aba-ajustes").addEventListener("click", (e) => {
  const abrir = e.target.closest("[data-abrir-cat]");
  if (abrir) { estado.catAberta = estado.catAberta === abrir.dataset.abrirCat ? null : abrir.dataset.abrirCat; renderAtivo(); return; }
  const sub = e.target.closest("[data-remover-sub]");
  if (sub) {
    const lista = estado.cfg.subcategorias[sub.dataset.removerSub];
    const [r] = lista.splice(Number(sub.dataset.i), 1);
    salvarCfg(`"${r}" removida`);
    return;
  }
  const b = e.target.closest("[data-remover]");
  if (!b) return;
  const lista = estado.cfg[b.dataset.remover];
  if (lista.length <= 1) { toast("Mantenha pelo menos uma categoria"); return; }
  const nome = lista[Number(b.dataset.i)];
  if (!confirm(`Remover a categoria "${nome}"? Os lançamentos antigos continuam com ela.`)) return;
  lista.splice(Number(b.dataset.i), 1);
  if (b.dataset.remover === "despesa") { delete estado.cfg.orcamentos[nome]; delete estado.cfg.subcategorias?.[nome]; estado.catAberta = null; }
  salvarCfg(`"${nome}" removida`);
});

function baixar(nome, conteudo, tipo) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- Desfazer importações: volta a ficar só o que foi lançado à mão ----------
function contarDesfazer(contaId) {
  const daConta = (l) => !contaId || l.contaId === contaId || l.destinoId === contaId;
  const apagar = estado.tudo.filter((l) => daConta(l) && ehImportado(l));
  const voltar = estado.tudo.filter((l) => daConta(l) && l.conferidoImport);
  // o que a importação mandou para a lixeira (ex.: o valor único "Fatura ITAU" do app antigo) volta
  const devolver = estado.lixeira.filter((l) => daConta(l) && !l.resetImport &&
    (l.lixoImport || (/^fatura\b/i.test(l.descricao || "") && /valor total/i.test(l.obs || ""))));
  return { apagar, voltar, devolver };
}
$("#btn-desfazer-import").addEventListener("click", () => {
  const contasCom = contas().filter((c) => estado.tudo.some((l) => (l.contaId === c.id || l.destinoId === c.id) && ehImportado(l)));
  const resumo = (id) => {
    const r = contarDesfazer(id);
    return `<ul class="lista-desfazer">
      <li><b>${plural(r.apagar.length, "lançamento importado", "lançamentos importados")}</b> (compras, parcelas futuras, pagamentos com saldo, PIX e ajustes de saldo) vão para a lixeira.</li>
      <li><b>${plural(r.voltar.length, "lançamento seu", "lançamentos seus")}</b> que a importação só conferiu continuam, como lançados à mão.</li>
      ${r.devolver.length ? `<li><b>${plural(r.devolver.length, "lançamento", "lançamentos")}</b> que a importação tinha mandado para a lixeira voltam (ex.: ${esc(r.devolver[0].descricao)}).</li>` : ""}
    </ul>`;
  };
  if (!contasCom.length && !contarDesfazer("").devolver.length) { toast("Não tem nada importado para desfazer."); return; }
  abrirForm({
    titulo: "Desfazer importações",
    texto: `<div id="desfazer-resumo">${resumo("")}</div>
      <p class="sub">Fica tudo na lixeira por 30 dias, então dá para voltar atrás. Depois você pode importar os arquivos de novo do zero.
      Se quiser garantia extra, baixe antes a cópia de segurança em Ajustes.</p>`,
    ok: "Desfazer importações",
    perigo: true,
    campos: [{ name: "conta", label: "De qual conta ou cartão", type: "select", value: "",
      options: [{ value: "", label: "Todas as contas e cartões" }, ...contasCom.map((c) => ({ value: c.id, label: c.nome }))] }],
    aoMudar: (f) => { const box = $("#desfazer-resumo"); if (box) box.innerHTML = resumo(f.conta.value); },
    aoSalvar: async (v) => {
      const r = contarDesfazer(v.conta);
      if (!r.apagar.length && !r.voltar.length && !r.devolver.length) { toast("Nada para desfazer nessa conta."); return; }
      if (!confirm(`Confirmar? ${r.apagar.length} lançamentos importados vão para a lixeira.`)) return false;
      if (r.apagar.length) await estado.store.atualizarVarios(r.apagar.map((l) => l.id), { excluidoEm: hojeISO(), resetImport: true });
      // o que era seu volta como estava (uma parcela pendente que a importação deu como paga volta a ficar pendente)
      for (const l of r.voltar) await estado.store.atualizar(l.id, { importId: null, conferidoImport: null, ...(l.pagoAntesImport === false ? { pago: false } : {}), pagoAntesImport: null });
      if (r.devolver.length) await estado.store.atualizarVarios(r.devolver.map((l) => l.id), { excluidoEm: null, lixoImport: null });
      toast(`Pronto: ${r.apagar.length} importados na lixeira${r.devolver.length ? `, ${r.devolver.length} devolvidos` : ""}`, {
        txt: "Desfazer", fn: async () => {
          if (r.apagar.length) await estado.store.atualizarVarios(r.apagar.map((l) => l.id), { excluidoEm: null, resetImport: null });
          if (r.voltar.length) for (const l of r.voltar) await estado.store.atualizar(l.id, { importId: l.importId, conferidoImport: true });
          if (r.devolver.length) await estado.store.atualizarVarios(r.devolver.map((l) => l.id), { excluidoEm: hojeISO(), lixoImport: true });
          toast("Importações de volta");
        } });
    }
  });
});

$("#btn-exportar").addEventListener("click", () => {
  const todos = [...estado.todos].sort((a, b) => a.data.localeCompare(b.data));
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const tipos = { receita: "Receita", despesa: "Despesa", transferencia: "Transferência", ajuste: "Ajuste de saldo" };
  const linhas = [["Data", "Tipo", "Descrição", "Categoria", "Subcategoria", "Conta", "Para a conta", "Fatura", "Valor", "Situação", "Observação"].join(";")];
  todos.forEach((l) => linhas.push([
    dataBR(l.data), tipos[l.tipo], q(l.descricao), q(l.categoria), q(l.subcategoria), q(nomeConta(l.contaId)), q(l.destinoId ? nomeConta(l.destinoId) : ""),
    l.fatura ? nomeMes(l.fatura, true) : "", (l.tipo === "despesa" || (l.tipo === "ajuste" && l.sentido === "-") ? -l.valor : Number(l.valor)).toFixed(2).replace(".", ","), l.pago ? "Pago" : "Pendente", q(l.obs)
  ].join(";")));
  baixar(`financas-${hojeISO()}.csv`, "\ufeff" + linhas.join("\r\n"), "text/csv;charset=utf-8");
  toast(`${todos.length} lançamentos exportados`);
});

const limparLanc = ({ criadoEm, alteradoEm, ...resto }) => resto;
$("#btn-backup").addEventListener("click", () => {
  baixar(`financas-backup-${hojeISO()}.json`, JSON.stringify({ versao: 3, criadoEm: new Date().toISOString(), config: estado.cfg, lancamentos: estado.todos.map(limparLanc) }, null, 2), "application/json");
  toast("Cópia de segurança baixada");
});

// ---------- Restaurar cópia de segurança ----------
$("#btn-restaurar").addEventListener("click", () => { $("#arquivo-backup").value = ""; $("#arquivo-backup").click(); });
$("#arquivo-backup").addEventListener("change", async (e) => {
  const arq = e.target.files[0];
  if (!arq) return;
  let dados;
  try {
    dados = JSON.parse(await arq.text());
    if (!dados || !Array.isArray(dados.lancamentos) || typeof dados.config !== "object") throw new Error();
  } catch { toast("Esse arquivo não é uma cópia de segurança válida."); return; }

  const assinatura = (l) => [l.tipo, l.data, Number(l.valor).toFixed(2), (l.descricao || "").toLowerCase(), l.contaId].join("|");
  const existentes = new Set(estado.todos.map(assinatura));
  const faltam = dados.lancamentos.filter((l) => !existentes.has(assinatura(l)));
  abrirForm({
    titulo: "Restaurar cópia de segurança",
    texto: `<p>Arquivo de <b>${dados.criadoEm ? dataBR(dados.criadoEm.slice(0, 10)) : "data desconhecida"}</b> com <b>${plural(dados.lancamentos.length, "lançamento", "lançamentos")}</b>
      e ${plural((dados.config.contas || []).length, "conta", "contas")}. Hoje você tem ${plural(estado.todos.length, "lançamento", "lançamentos")}.</p>`,
    ok: "Restaurar",
    campos: [{
      name: "modo", label: "Como restaurar", type: "select", value: "juntar",
      options: [
        { value: "juntar", label: `Juntar: adicionar só o que falta (${faltam.length} lançamentos)` },
        { value: "substituir", label: "Substituir tudo pelo que está no arquivo" }
      ],
      ajuda: "Substituir apaga os lançamentos atuais e não dá para desfazer. Na dúvida, baixe uma cópia antes."
    }],
    aoSalvar: async (v) => {
      const novos = (v.modo === "substituir" ? dados.lancamentos : faltam).map(({ id, excluidoEm, ...resto }) => resto);
      if (v.modo === "substituir") {
        if (!confirm("Apagar todos os lançamentos atuais e colocar os do arquivo no lugar?")) return false;
        await estado.store.removerVarios([...estado.todos, ...estado.lixeira].map((l) => l.id));
        estado.cfg = { ...structuredClone(CONFIG_PADRAO), ...dados.config };
      } else {
        juntarConfig(dados.config);
      }
      await estado.store.salvarConfig(estado.cfg);
      if (novos.length) await estado.store.adicionarVarios(novos);
      toast(`Restaurado: ${plural(novos.length, "lançamento", "lançamentos")}`);
      renderAtivo();
    }
  });
});

function juntarConfig(outra) {
  const cfg = estado.cfg;
  const unirPorId = (k) => { const ids = new Set((cfg[k] || []).map((x) => x.id)); (outra[k] || []).forEach((x) => !ids.has(x.id) && cfg[k].push(x)); };
  ["contas", "metas", "desejos", "emprestimos", "desafios"].forEach(unirPorId);
  ["despesa", "receita"].forEach((k) => (outra[k] || []).forEach((c) => !cfg[k].includes(c) && cfg[k].push(c)));
  Object.entries(outra.subcategorias || {}).forEach(([c, lista]) => {
    cfg.subcategorias[c] ??= [];
    lista.forEach((s) => !cfg.subcategorias[c].includes(s) && cfg.subcategorias[c].push(s));
  });
  cfg.orcamentos = { ...(outra.orcamentos || {}), ...cfg.orcamentos };
  cfg.grupos = { ...(outra.grupos || {}), ...cfg.grupos };
}

// ---------- Lixeira ----------
$("#btn-esvaziar").addEventListener("click", async () => {
  if (!confirm(`Apagar de vez ${plural(estado.lixeira.length, "lançamento", "lançamentos")} da lixeira? Não dá para desfazer.`)) return;
  try { await estado.store.removerVarios(estado.lixeira.map((l) => l.id)); toast("Lixeira esvaziada"); }
  catch (e) { toast(mensagemErro(e)); }
});

// ---------------------------------------------------------------------
//  BLOQUEIO COM PIN OU DIGITAL (vale para este aparelho)
// ---------------------------------------------------------------------
let pinDigitado = "";
let tentativas = 0;
let travadoAte = 0;
let desbloqueado = false;
let escondidoEm = 0;

const temPin = () => !!pref.ler("pin-hash");
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hashPin(pin, sal) {
  const dados = new TextEncoder().encode(sal + ":" + pin);
  return b64(await crypto.subtle.digest("SHA-256", dados));
}

async function bioDisponivel() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
  catch { return false; }
}

function verificarBloqueio() {
  if (!temPin() || desbloqueado) { $("#tela-bloqueio").hidden = true; return; }
  pinDigitado = "";
  desenharPin();
  $("#pin-erro").hidden = true;
  $("#btn-bio").style.visibility = pref.ler("bio-id") ? "visible" : "hidden";
  $("#tela-bloqueio").hidden = false;
  icones();
}

function desenharPin() {
  const tam = Number(pref.ler("pin-tam")) || 4;
  $("#pin-pontos").innerHTML = Array.from({ length: tam }, (_, i) => `<span class="${i < pinDigitado.length ? "cheio" : ""}"></span>`).join("");
}

function liberar() {
  desbloqueado = true;
  tentativas = 0;
  $("#tela-bloqueio").hidden = true;
}

async function teclaPin(d) {
  if (Date.now() < travadoAte) { erroPin(`Muitas tentativas. Espere ${Math.ceil((travadoAte - Date.now()) / 1000)} segundos.`); return; }
  const tam = Number(pref.ler("pin-tam")) || 4;
  if (pinDigitado.length >= tam) return;
  pinDigitado += d;
  desenharPin();
  if (pinDigitado.length < tam) return;
  const ok = (await hashPin(pinDigitado, pref.ler("pin-sal"))) === pref.ler("pin-hash");
  if (ok) { liberar(); return; }
  tentativas++;
  if (tentativas >= 5) { travadoAte = Date.now() + 30000; tentativas = 0; }
  erroPin("PIN errado. Tente de novo.");
}

function erroPin(msg) {
  const p = $("#pin-pontos");
  p.classList.remove("tremer"); void p.offsetWidth; p.classList.add("tremer");
  const e = $("#pin-erro");
  e.textContent = msg; e.hidden = false;
  pinDigitado = "";
  setTimeout(desenharPin, 300);
}

async function desbloquearComBio() {
  const id = pref.ler("bio-id");
  if (!id) return;
  try {
    await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: "public-key", id: deB64(id) }],
      userVerification: "required", timeout: 60000
    } });
    liberar();
  } catch { erroPin("Não deu para confirmar. Use o PIN."); }
}

async function renderSeguranca() {
  const pin = temPin(), bio = !!pref.ler("bio-id");
  $("#seg-status").textContent = pin
    ? `O app pede o PIN${bio ? " ou a digital" : ""} ao abrir neste aparelho e depois de 2 minutos fora dele.`
    : "Sem bloqueio. Crie um PIN para o app pedir senha ao abrir neste aparelho.";
  $("#btn-pin").innerHTML = `${ic("lock")}<span>${pin ? "Trocar PIN" : "Criar PIN"}</span>`;
  $("#btn-tirar-bloqueio").hidden = !pin;
  $("#btn-bio-ativar").hidden = !pin || bio || !(await bioDisponivel());
  icones();
}

$("#btn-pin").addEventListener("click", () => {
  abrirForm({
    titulo: temPin() ? "Trocar PIN" : "Criar PIN",
    texto: `<p>Use de 4 a 6 números. O PIN fica guardado só neste aparelho; se esquecer, é só sair e entrar de novo com o Google.</p>`,
    campos: [
      { name: "pin", label: "Novo PIN", type: "password", inputmode: "numeric", pattern: "\\d{4,6}", required: true, maxlength: 6 },
      { name: "confirma", label: "Repita o PIN", type: "password", inputmode: "numeric", pattern: "\\d{4,6}", required: true, maxlength: 6 }
    ],
    aoSalvar: async (v) => {
      if (!/^\d{4,6}$/.test(v.pin)) { toast("O PIN precisa ter de 4 a 6 números."); return false; }
      if (v.pin !== v.confirma) { toast("Os dois PINs não são iguais."); return false; }
      const sal = b64(crypto.getRandomValues(new Uint8Array(16)));
      pref.gravar("pin-sal", sal);
      pref.gravar("pin-hash", await hashPin(v.pin, sal));
      pref.gravar("pin-tam", String(v.pin.length));
      desbloqueado = true;
      toast("PIN salvo neste aparelho");
      renderSeguranca();
    }
  });
});

$("#btn-tirar-bloqueio").addEventListener("click", () => {
  abrirForm({
    titulo: "Tirar bloqueio",
    campos: [{ name: "pin", label: "Digite o PIN atual", type: "password", inputmode: "numeric", required: true, maxlength: 6 }],
    ok: "Tirar bloqueio",
    perigo: true,
    aoSalvar: async (v) => {
      if ((await hashPin(v.pin, pref.ler("pin-sal"))) !== pref.ler("pin-hash")) { toast("PIN errado."); return false; }
      ["pin-hash", "pin-sal", "pin-tam", "bio-id"].forEach(pref.apagar);
      toast("Bloqueio desligado");
      renderSeguranca();
    }
  });
});

$("#btn-bio-ativar").addEventListener("click", async () => {
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: "Minhas Finanças" },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: estado.usuario?.email || "usuario", displayName: estado.usuario?.nome || "Você" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60000
    } });
    pref.gravar("bio-id", b64(cred.rawId));
    toast("Digital ou rosto ativado");
    renderSeguranca();
  } catch { toast("Não foi possível ativar a digital neste aparelho."); }
});

$("#tela-bloqueio").addEventListener("click", (e) => {
  const t = e.target.closest("[data-pin], [data-pin-apagar], [data-pin-bio]");
  if (!t) return;
  if (t.dataset.pin) teclaPin(t.dataset.pin);
  else if ("pinApagar" in t.dataset) { pinDigitado = pinDigitado.slice(0, -1); desenharPin(); }
  else desbloquearComBio();
});
document.addEventListener("keydown", (e) => {
  if ($("#tela-bloqueio").hidden) return;
  if (/^\d$/.test(e.key)) teclaPin(e.key);
  else if (e.key === "Backspace") { pinDigitado = pinDigitado.slice(0, -1); desenharPin(); }
});
$("#btn-esqueci-pin").addEventListener("click", async () => {
  if (!confirm("Para criar outro PIN você vai sair da conta e entrar de novo com o Google. Continuar?")) return;
  ["pin-hash", "pin-sal", "pin-tam", "bio-id"].forEach(pref.apagar);
  $("#tela-bloqueio").hidden = true;
  await estado.store.logout();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) escondidoEm = Date.now();
  else if (temPin() && escondidoEm && Date.now() - escondidoEm > 120000) { desbloqueado = false; verificarBloqueio(); }
});

// ---------------------------------------------------------------------
//  MODO PRIVACIDADE
// ---------------------------------------------------------------------
function aplicarPrivacidade() {
  const b = $("#btn-privado");
  b.innerHTML = ic(estado.privado ? "eye-off" : "eye");
  const t = estado.privado ? "Mostrar valores" : "Esconder valores";
  b.title = t;
  b.setAttribute("aria-label", t);
  icones();
}

// ---------------------------------------------------------------------
//  APLICATIVO (PWA)
// ---------------------------------------------------------------------
let pedidoInstalar = null;
const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function renderInstalar() {
  const btn = $("#btn-instalar"), dica = $("#dica-instalar");
  btn.hidden = !pedidoInstalar || instalado();
  let txt = "";
  if (instalado()) txt = "Você já está usando o aplicativo instalado.";
  else if (!pedidoInstalar) {
    txt = /iphone|ipad|ipod/i.test(navigator.userAgent)
      ? 'No iPhone ou iPad: abra o site no Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início".'
      : 'Se o botão não aparecer, abra o menu do navegador (⋮) e escolha "Instalar app" ou "Adicionar à tela inicial".';
  }
  dica.textContent = txt;
  dica.hidden = !txt;
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  pedidoInstalar = e;
  if (estado.aba === "ajustes") renderInstalar();
});
window.addEventListener("appinstalled", () => {
  pedidoInstalar = null;
  toast("Aplicativo instalado");
  if (estado.aba === "ajustes") renderInstalar();
});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch((e) => console.warn("Service worker não registrado:", e));
}

// ---------------------------------------------------------------------
//  Eventos gerais
// ---------------------------------------------------------------------
$$(".menu-item").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.aba)));
$$(".nav-celular [data-aba]").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.aba)));
$("#nav-novo").addEventListener("click", () => abrirNovo());
$("#nav-mais").addEventListener("click", abrirMenu);

document.addEventListener("click", async (e) => {
  const alvo = (sel) => e.target.closest(sel);
  let el;
  if ((el = alvo("[data-selecionar]"))) {
    const id = el.dataset.selecionar;
    estado.selecionados.has(id) ? estado.selecionados.delete(id) : estado.selecionados.add(id);
    RENDER.lancamentos(); icones();
  }
  else if ((el = alvo("[data-lote]"))) acaoEmLote(el.dataset.lote);
  else if ((el = alvo("[data-fechar-dlg]"))) el.closest("dialog").close();
  else if ((el = alvo("[data-ir]"))) irPara(el.dataset.ir);
  else if ((el = alvo("[data-alternar]"))) alternarPago(el.dataset.alternar);
  else if ((el = alvo("[data-duplicar]"))) abrirDuplicar(el.dataset.duplicar);
  else if ((el = alvo("[data-editar]"))) abrirEditar(el.dataset.editar);
  else if ((el = alvo("[data-excluir]"))) abrirExcluir(el.dataset.excluir);
  else if ((el = alvo("[data-restaurar]"))) { await estado.store.atualizarVarios([el.dataset.restaurar], { excluidoEm: null }); toast("Lançamento restaurado"); }
  else if ((el = alvo("[data-apagar-de-vez]"))) { if (confirm("Apagar de vez? Não dá para desfazer.")) await estado.store.removerVarios([el.dataset.apagarDeVez]); }
  else if ((el = alvo("[data-pagar-fatura]"))) abrirPagarFatura(...el.dataset.pagarFatura.split("|"));
  else if ((el = alvo("[data-emp-conta-add]"))) abrirParcelasContaEmp(el.dataset.empContaAdd);
  else if ((el = alvo("[data-ver-fatura]"))) {
    const [cartaoId, fatura] = el.dataset.verFatura.split("|");
    estado.faturaAberta = { cartaoId, fatura };
    estado.mes = fatura;
    if (estado.aba !== "contas") irPara("contas"); else renderAtivo();
    setTimeout(() => $("#fatura-detalhe").scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }
  else if (alvo("[data-fechar-fatura]")) { estado.faturaAberta = null; renderAtivo(); }
  else if ((el = alvo("[data-editar-conta]"))) abrirConta(el.dataset.editarConta);
  else if ((el = alvo("[data-extrato]"))) filtrarLancamentos({ conta: el.dataset.extrato });
  else if ((el = alvo("[data-filtrar]"))) { e.preventDefault(); filtrarLancamentos(Object.fromEntries(new URLSearchParams(el.dataset.filtrar))); }
  else if ((el = alvo("[data-editar-meta]"))) abrirMeta(el.dataset.editarMeta);
  else if ((el = alvo("[data-meta-mov]"))) { const [mid, sn] = el.dataset.metaMov.split("|"); abrirMovMeta(mid, sn, el.dataset.mes || null); }
  else if ((el = alvo("[data-reserva]"))) acaoReserva(el.dataset.reserva);
  else if ((el = alvo("[data-semana]"))) { const [id, n] = el.dataset.semana.split("|"); marcarSemana(id, Number(n)); }
  else if ((el = alvo("[data-dia-desafio]"))) { const [id, n] = el.dataset.diaDesafio.split("|"); marcarDiaDesafio(id, Number(n)); }
  else if ((el = alvo("[data-excluir-desafio]"))) {
    if (!confirm("Excluir este desafio?")) return;
    estado.cfg.desafios = estado.cfg.desafios.filter((d) => d.id !== el.dataset.excluirDesafio);
    salvarCfg("Desafio excluído");
  }
  else if ((el = alvo("[data-comprar-desejo]"))) comprarDesejo(el.dataset.comprarDesejo);
  else if ((el = alvo("[data-editar-desejo]"))) abrirDesejo(el.dataset.editarDesejo);
  else if ((el = alvo("[data-emp-pagar]"))) abrirPagamentoEmprestimo(el.dataset.empPagar);
  else if ((el = alvo("[data-emp-editar]"))) abrirEmprestimo(el.dataset.empEditar);
  else if ((el = alvo("[data-emp-parcelas]"))) abrirListaParcelasEmp(el.dataset.empParcelas);
  else if ((el = alvo("[data-dia]"))) { estado.dia = estado.dia === el.dataset.dia ? null : el.dataset.dia; renderAtivo(); }
  else if (alvo("[data-limpar-dia]")) { estado.dia = null; renderAtivo(); }
  else if ((el = alvo("[data-filtrar-cat]"))) filtrarLancamentos({ cat: el.dataset.filtrarCat });
  else if ((el = alvo("[data-acao-global]"))) {
    const a = el.dataset.acaoGlobal;
    if (a === "transferir") abrirNovo("transferencia");
    else if (a === "importar") abrirImportar();
    else if (a === "nova-conta") abrirConta(null, "banco");
    else if (a === "novo-cartao") abrirConta(null, "cartao");
    else if (a === "novo-emprestimo-conta") abrirConta(null, "emprestimo");
    else if (a === "nova-meta") abrirMeta(null);
    else if (a === "novo-desafio") abrirDesafio();
    else if (a === "novo-desejo") abrirDesejo(null);
    else if (a === "novo-emprestimo") abrirEmprestimo(null);
  }
});

$("#modo-vista").addEventListener("change", (e) => { estado.vista = e.target.value; estado.dia = null; renderAtivo(); });
$("#btn-selecionar").addEventListener("click", () => {
  if (estado.selecionando) sairSelecao();
  else { estado.selecionando = true; estado.selecionados.clear(); renderAtivo(); }
});
$("#mes-anterior").addEventListener("click", () => mudarMes(somarMes(estado.mes, -1)));
$("#mes-proximo").addEventListener("click", () => mudarMes(somarMes(estado.mes, 1)));
$("#mes-atual").addEventListener("click", () => mudarMes(mesDeHoje()));
$("#ano-anterior").addEventListener("click", () => { estado.anoRel--; renderAtivo(); });
$("#ano-proximo").addEventListener("click", () => { estado.anoRel++; renderAtivo(); });
$("#btn-retro").addEventListener("click", () => abrirRetrospectiva(estado.mes));
["#f-busca", "#f-tipo", "#f-categoria", "#f-conta", "#f-status", "#f-origem"].forEach((s) => $(s).addEventListener("input", () => { RENDER.lancamentos(); icones(); }));
$("#btn-menu").addEventListener("click", abrirMenu);
$("#sidebar-fundo").addEventListener("click", fecharMenu);

$("#btn-novo").addEventListener("click", () => abrirNovo());
$("#btn-novo-fab").addEventListener("click", () => abrirNovo());
$("#btn-privado").addEventListener("click", () => {
  estado.privado = !estado.privado;
  pref.gravar("privado", estado.privado ? "1" : "0");
  aplicarPrivacidade();
  renderAtivo();
  toast(estado.privado ? "Valores escondidos" : "Valores à mostra");
});
$("#btn-instalar").addEventListener("click", async () => {
  if (!pedidoInstalar) return;
  pedidoInstalar.prompt();
  await pedidoInstalar.userChoice;
  pedidoInstalar = null;
  renderInstalar();
});
$("#btn-sair").addEventListener("click", () => estado.store.logout());
$("#btn-login").addEventListener("click", async () => {
  $("#login-erro").hidden = true;
  try { await estado.store.login(); }
  catch (e) { if (!String(e?.code).includes("popup-closed")) mostrarErroLogin(mensagemErro(e)); }
});


// =====================================================================
//  NOVIDADES: categorias automáticas, lançamento rápido, importador,
//  pague-se primeiro, cartões de outras pessoas, dívidas, caixinhas,
//  orçamento, nota de saúde, liberdade financeira, conferência de saldo,
//  metas do ano (secretas) e espaço do casal.
// =====================================================================

const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const normDesc = (s) => semAcento(semParcela(s))
  .replace(/parc(ela)?\.?\s*\d+\s*(\/|de)\s*\d+/g, " ")
  .replace(/\s\d{1,2}\s*\/\s*\d{1,2}\s*$/, " ")
  .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const ehSalario = (l) => l.tipo === "receita" && (/sal[aá]rio/i.test(l.categoria || "") || /sal[aá]rio/i.test(l.descricao || ""));
const meuUid = () => estado.usuario?.uid;
const categoriaOuOutros = (cat, tipo = "despesa") => (estado.cfg[tipo].includes(cat) ? cat : estado.cfg[tipo].includes("Outros") ? "Outros" : estado.cfg[tipo][0]);
function garantirCategoria(nome, tipo = "despesa") {
  if (!estado.cfg[tipo].includes(nome)) { estado.cfg[tipo].push(nome); return true; }
  return false;
}
function mesesEntre(a, b) { const [ya, ma] = partes(a), [yb, mb] = partes(b); return (yb - ya) * 12 + (mb - ma); }
const opcoesContas = (lista) => lista.map((c) => ({ value: c.id, label: c.nome }));

// ---------------------------------------------------------------------
//  CATEGORIAS AUTOMÁTICAS (regras > histórico > dicionário)
// ---------------------------------------------------------------------
const DICIONARIO = [
  [/salario|holerite|folha de pag|adiantamento salar|13o|decimo terceiro|ferias/, "Salário", null],
  [/freela|freelance|venda|vendi|servico prestado|bico|comissao/, "Freelance / Vendas", null],
  [/rendimento|dividendo|juros sobre|resgate|cdb|tesouro|fii /, "Investimentos", null],
  [/reembolso|estorno|devolucao|cashback/, "Reembolso", null],
  [/ifood|ifd\*|rappi|uber ?eats|ze delivery|aiqfome|james delivery|delivery/, "Alimentação", "Delivery"],
  [/mercado ?livre|mercadolivre|mercadolibre|mercadopago\*?ml/, "Compras", null],
  [/shopping park|estapar|estacion|zona azul|parking|\bpark\b|indigo/, "Transporte", null],
  [/airbnb|booking|hotel|pousada|hostel|decolar|latam|azul linhas|\bgol\b|smiles|buser|rodoviaria/, "Lazer", "Viagem"],
  [/norton|kaspersky|mcafee|hostgator|hostinger|locaweb|registro\.br|godaddy|notion|google workspace|anthropic/, "Assinaturas", null],
  [/kfc|popeyes|burger king|mc ?donald/, "Alimentação", "Restaurante"],
  [/pandora|vivara|life by vivara|swarovski|chilli beans|o boticario|eudora/, "Compras", null],
  [/uber|99 ?(app|pop|taxi)|cabify|indriver|taxi/, "Transporte", "App de transporte"],
  [/posto|shell|ipiranga|petrobras|br mania|combust|abastec|gasolina|auto ?posto|raizen/, "Transporte", "Combustível"],
  [/estacion|sem parar|conectcar|veloe|pedagio|zul digital|onibus|metro|bilhete unico/, "Transporte", null],
  [/supermerc|mercado|atacad|assai|carrefour|hiper|pao de acucar|hortifruti|sams club|makro|giassi|angeloni|bistek|komprao|condor|muffato|zaffari|savegnago|dia brasil|oba hortifruti|sacolao|acougue/, "Mercado", null],
  [/farmacia|drogaria|drogasil|droga ?raia|pague menos|panvel|drogao|ultrafarma|sao joao farm|farmais/, "Saúde", "Farmácia"],
  [/smart ?fit|academia|bluefit|bodytech|selfit|gympass|wellhub|totalpass|crossfit/, "Saúde", "Academia"],
  [/hospital|clinica|laborat|medic|dentist|unimed|hapvida|amil|odonto|psicolog|exame/, "Saúde", "Consultas"],
  [/netflix|spotify|disney|hbo|max ?com|prime video|amazon prime|globoplay|youtube|deezer|apple ?com|icloud|google (one|storage|play)|paramount|crunchyroll|star ?plus|chatgpt|openai|microsoft|game ?pass|playstation plus|psn plus|canva|adobe|dropbox|claude/, "Assinaturas", null],
  [/steam|playstation|psn|xbox|nintendo|epic games|riot|cinema|cinemark|kinoplex|ingresso|sympla|eventim|teatro|parque|show /, "Lazer", null],
  [/restaurante|lanchonete|burger|burguer|pizza|sushi|churrasc|\bbar\b|boteco|padaria|cafe|cafeteria|starbucks|mc ?donald|\bbk\b|subway|outback|coco bambu|madero|habib|giraffas|spoleto|acai|sorvet|doceria|lanche|pastel|espetinho|shawarma|hamburg/, "Alimentação", "Restaurante"],
  [/amazon|mercado ?livre|mercadolivre|shopee|aliexpress|shein|magalu|magazine|americanas|casas bahia|ponto frio|kabum|submarino|renner|riachuelo|\bc ?a\b|zara|centauro|netshoes|decathlon|nike|adidas|havan|leroy|tok ?stok|sephora|boticario|natura|perfum/, "Compras", null],
  [/escola|faculdade|universidade|curso|udemy|alura|coursera|livraria|saraiva|kindle|material escolar/, "Educação", null],
  [/vivo|claro|\btim\b|\boi\b|internet|net virtua|telefon|celular/, "Moradia", "Internet"],
  [/energia|celesc|cemig|copel|enel|light|cpfl|coelba|equatorial|neoenergia|eletropaulo/, "Moradia", "Energia"],
  [/\bagua\b|saneamento|sabesp|casan|copasa|sanepar|embasa|semasa/, "Moradia", "Água"],
  [/aluguel|condominio|imobiliaria|quinto ?andar/, "Moradia", null],
  [/iof|anuidade|juros|encargo|multa|tarifa|seguro (fatura|cartao)|imposto|ipva|iptu|darf|licenciamento/, "Impostos e taxas", null],
  [/salario|folha de pagamento|proventos|pro labore/, "Salário", null],
  [/rendimento|dividendo|juros sobre capital|resgate/, "Investimentos", null],
  [/reembolso|estorno|devolucao/, "Reembolso", null]
];

function sugerirCategoria(desc, tipo = "despesa") {
  const cats = estado.cfg[tipo] || [];
  const ok = (c) => c && cats.includes(c);
  const subOk = (c, s) => (s && (estado.cfg.subcategorias?.[c] || []).includes(s) ? s : null);
  const bruto = " " + semAcento(desc) + " ";
  for (const r of estado.cfg.regras || []) {
    if (r.contem && bruto.includes(semAcento(r.contem)) && ok(r.categoria)) return { categoria: r.categoria, subcategoria: subOk(r.categoria, r.subcategoria), fonte: "regra" };
  }
  const n = normDesc(desc);
  if (n) {
    const igual = estado.tudo.filter((l) => l.tipo === tipo && ok(l.categoria) && normDesc(l.descricao) === n).sort((a, b) => b.data.localeCompare(a.data))[0];
    if (igual) return { categoria: igual.categoria, subcategoria: subOk(igual.categoria, igual.subcategoria), fonte: "histórico" };
  }
  for (const [re, c, s] of DICIONARIO) if (re.test(bruto) && ok(c)) return { categoria: c, subcategoria: subOk(c, s), fonte: "dicionário" };
  return { categoria: categoriaOuOutros("Outros", tipo), subcategoria: null, fonte: "padrão" };
}

// Gera os lançamentos de uma compra (com repetição/parcelas e fatura certa)
function gerarItens(base, conta, modo = "", n = 1) {
  const cartao = base.tipo === "despesa" && conta.tipo === "cartao";
  const grupo = n > 1 ? novoId() : null;
  const parcela = Math.floor((base.valor / n) * 100) / 100;
  const fatura0 = cartao ? calcFatura(conta, base.data) : null;
  const itens = [];
  for (let i = 0; i < n; i++) {
    const item = { ...base, contaId: conta.id };
    if (modo === "semanal") item.data = dataMaisDias(base.data, 7 * i);
    else if (modo === "anual") item.data = dataMaisMeses(base.data, 12 * i);
    else if (modo === "mensal" || (modo === "parcelado" && !cartao)) item.data = dataMaisMeses(base.data, i);
    if (cartao) { item.fatura = modo === "parcelado" ? somarMes(fatura0, i) : calcFatura(conta, item.data); item.mes = item.fatura; item.pago = false; }
    else { item.fatura = null; item.mes = item.data.slice(0, 7); item.pago = i === 0 ? !!base.pago : false; }
    if (n > 1) {
      item.grupo = grupo;
      item.parcela = `${i + 1}/${n}`;
      if (modo === "parcelado") { item.valor = i < n - 1 ? parcela : arred(base.valor - parcela * (n - 1)); item.descricao = `${base.descricao} (${i + 1}/${n})`; }
    }
    itens.push(item);
  }
  return itens;
}

// ---------------------------------------------------------------------
//  LANÇAMENTO RÁPIDO  ("ifood 45 itau", "salário 3500 recebi", "tv 2400 itau 10x")
// ---------------------------------------------------------------------
const PALAVRAS_SOLTAS = new Set(["no", "na", "nos", "nas", "em", "com", "de", "do", "da", "pelo", "pela", "cartao", "credito", "debito", "r", "reais", "real", "paguei", "gastei", "comprei", "recebi", "via", "pix", "conta", "hoje"]);

function parseRapido(texto) {
  const original = String(texto || "").trim();
  if (!original) return null;
  let t = " " + semAcento(original).replace(/r\$/g, " ") + " ";
  const tirar = (s) => { t = t.replace(s, " "); };
  let tipo = /^\s*\+/.test(original) || /\b(recebi|salario|ganhei|recebido|entrada|reembolso|rendimento)\b/.test(t) ? "receita" : "despesa";
  t = t.replace(/^\s*\+/, " ");

  let data = hojeISO();
  if (/\banteontem\b/.test(t)) { data = dataMaisDias(hojeISO(), -2); tirar(/\banteontem\b/); }
  else if (/\bontem\b/.test(t)) { data = dataMaisDias(hojeISO(), -1); tirar(/\bontem\b/); }
  const md = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (md && Number(md[2]) <= 12 && Number(md[1]) <= 31) {
    const ano = md[3] ? (md[3].length === 2 ? "20" + md[3] : md[3]) : hojeISO().slice(0, 4);
    data = `${ano}-${pad(md[2])}-${pad(md[1])}`;
    tirar(md[0]);
  }

  let modo = "", n = 1;
  const mx = t.match(/\b(?:em\s+)?(\d{1,2})\s*x\b/);
  if (mx && Number(mx[1]) >= 2) { modo = "parcelado"; n = Number(mx[1]); tirar(mx[0]); }
  if (/\b(todo mes|mensal|todos os meses)\b/.test(t)) { modo = "mensal"; n = 12; tirar(/\b(todo mes|mensal|todos os meses)\b/); }

  const mv = t.match(/\b(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{1,2}|\d+\.\d{1,2}|\d+)\b/);
  if (!mv) return { incompleto: true };
  let vs = mv[1];
  const valor = vs.includes(",") ? Number(vs.replace(/\./g, "").replace(",", ".")) : /^\d{1,3}(\.\d{3})+$/.test(vs) ? Number(vs.replace(/\./g, "")) : Number(vs);
  tirar(mv[0]);
  if (!(valor > 0)) return { incompleto: true };

  // conta ou cartão pelo nome
  let conta = null;
  const porNome = [...contas()].sort((a, b) => b.nome.length - a.nome.length);
  for (const c of porNome) {
    const nome = semAcento(c.nome).replace(/[^a-z0-9 ]/g, " ").trim();
    if (nome && t.includes(" " + nome + " ")) { conta = c; tirar(" " + nome + " "); break; }
  }
  if (!conta) for (const c of porNome) {
    const palavras = semAcento(c.nome).split(/\s+/).filter((p) => p.length >= 3 && !PALAVRAS_SOLTAS.has(p));
    const achou = palavras.find((p) => t.includes(" " + p + " "));
    if (achou) { conta = c; tirar(" " + achou + " "); break; }
  }
  if (!conta && /\bdinheiro\b/.test(t)) conta = contasCaixa().find((c) => c.tipo === "carteira");
  if (!conta && /\b(cartao|credito)\b/.test(t)) conta = contas().find((c) => c.tipo === "cartao" && !c.dono) || contas().find((c) => c.tipo === "cartao");
  if (!conta || (tipo === "receita" && conta.tipo === "cartao")) conta = contasCaixa()[0];
  if (!conta) return { incompleto: true };

  const palavras = t.split(/\s+/).filter((p) => p && !PALAVRAS_SOLTAS.has(p) && p !== "dinheiro");
  let descricao = palavras.join(" ").trim();
  // usa o jeito que a pessoa escreveu (com maiúsculas e acentos)
  const orig = original.replace(/^\+/, "").split(/\s+/).filter((w) => palavras.includes(semAcento(w).replace(/r\$/g, "")));
  if (orig.length) descricao = orig.join(" ");
  descricao = descricao ? descricao.charAt(0).toUpperCase() + descricao.slice(1) : tipo === "receita" ? "Entrada" : "Gasto";
  const sug = sugerirCategoria(descricao, tipo);
  return { tipo, valor: arred(valor), data, conta, descricao, categoria: sug.categoria, subcategoria: sug.subcategoria, modo, n, pago: true };
}

function previaRapido() {
  const box = $("#rapido-preview");
  const r = parseRapido($("#rapido-input").value);
  if (!r) { box.innerHTML = `<span class="sub">Escreva o que gastou, o valor e onde. Ex.: <b>mercado 230 itau</b>, <b>uber 18 ontem</b>, <b>+ freela 800</b>, <b>tv 2400 itau 10x</b>.</span>`; return null; }
  if (r.incompleto) { box.innerHTML = `<span class="sub">Falta o valor. Ex.: <b>ifood 45</b></span>`; return null; }
  const cat = [r.categoria, r.subcategoria].filter(Boolean).join(" › ");
  box.innerHTML = `<span class="badge ${r.tipo === "receita" ? "verde" : "vermelho"}">${r.tipo === "receita" ? "Receita" : "Despesa"}</span>
    <span class="badge cinza">${esc(r.descricao)}</span><span class="badge cinza">${fmt(r.valor)}${r.n > 1 ? ` · ${r.modo === "parcelado" ? `${r.n}x` : "todo mês"}` : ""}</span>
    <span class="badge azul">${esc(cat)}</span><span class="badge cinza">${ic(r.conta.tipo === "cartao" ? "credit-card" : "landmark")}${esc(r.conta.nome)}</span>
    <span class="badge cinza">${ic("calendar")}${r.data === hojeISO() ? "hoje" : diaMes(r.data)}</span>
    <span class="sub">Enter para lançar</span>`;
  icones();
  return r;
}

async function salvarRapido() {
  const r = parseRapido($("#rapido-input").value);
  if (!r || r.incompleto) { previaRapido(); $("#rapido-input").focus(); return; }
  const base = { tipo: r.tipo, descricao: r.descricao, valor: r.valor, data: r.data, contaId: r.conta.id, categoria: r.categoria, subcategoria: r.subcategoria,
                 destinoId: null, pago: r.pago, fatura: null, obs: null, mes: r.data.slice(0, 7) };
  const itens = gerarItens(base, r.conta, r.modo, r.n);
  try {
    const ids = await estado.store.adicionarVarios(itens);
    $("#rapido-input").value = "";
    previaRapido();
    toast(`Lançado: ${r.descricao} · ${fmt(r.valor)}`, { txt: "Desfazer", fn: async () => { await estado.store.removerVarios(ids); toast("Desfeito"); } });
    if (ehSalario(itens[0]) && itens[0].pago) pagueSePrimeiro(itens[0]);
  } catch (e) { toast(mensagemErro(e)); }
}

// ---------------------------------------------------------------------
//  PAGUE-SE PRIMEIRO
// ---------------------------------------------------------------------
function pagueSePrimeiro(lanc) {
  const psp = estado.cfg.pagueSePrimeiro || {};
  if (!psp.ativo) return;
  const valor = arred(psp.tipo === "pct" ? (Number(lanc.valor) * (Number(psp.valor) || 0)) / 100 : Number(psp.valor) || 0);
  if (!(valor > 0)) return;
  const meta = estado.cfg.metas.find((m) => m.id === psp.metaId);
  const opcoes = contasCaixa().filter((c) => c.id !== lanc.contaId);
  const destino = opcoes.find((c) => c.id === psp.destinoId) || opcoes.find((c) => c.tipo === "poupanca" || c.tipo === "investimento");
  setTimeout(() => abrirForm({
    titulo: "Pague-se primeiro",
    texto: `<p>Entrou <b>${fmt(lanc.valor)}</b> de salário. Antes de começar a gastar, separe <b>${fmt(valor)}</b>${meta ? ` para <b>${esc(meta.nome)}</b>` : ""}.</p>`,
    ok: "Separar agora",
    campos: [
      { name: "valor", label: "Quanto separar (R$)", type: "number", step: "0.01", min: 0.01, value: valor, required: true },
      { name: "destino", label: "Guardar na conta", type: "select", value: destino?.id || "__nova",
        options: [...opcoesContas(opcoes), { value: "__nova", label: "Criar uma conta Poupança" }] }
    ],
    aoSalvar: async (v) => {
      let destId = v.destino;
      if (destId === "__nova") {
        destId = novoId();
        estado.cfg.contas.push({ id: destId, nome: "Poupança", tipo: "poupanca", saldoInicial: 0 });
        estado.cfg.pagueSePrimeiro.destinoId = destId;
      }
      const data = lanc.data > hojeISO() ? lanc.data : hojeISO();
      await estado.store.adicionarVarios([{ tipo: "transferencia", descricao: "Pague-se primeiro", valor: v.valor, data, mes: data.slice(0, 7), contaId: lanc.contaId,
        destinoId: destId, categoria: null, subcategoria: null, pago: true, fatura: null, obs: meta ? `Para a meta ${meta.nome}` : null }]);
      if (meta) {
        meta.guardado = arred((Number(meta.guardado) || 0) + v.valor);
        registrarMov(meta, v.valor, data.slice(0, 7), "Pague-se primeiro");
        if (!contaDoObjetivo(meta)) meta.contaId = destId;
      }
      await salvarCfg("Feito! Você se pagou primeiro.");
    }
  }), 350);
}

// ---------------------------------------------------------------------
//  CARTÕES DE OUTRAS PESSOAS (ex.: cartão da Ana, da mãe, do pai)
// ---------------------------------------------------------------------
const cartoesDeOutros = () => cartoes().filter((c) => c.dono);

function pagarFaturaTerceiro(cartaoId, fatura) {
  const c = contaPorId(cartaoId);
  const itens = comprasDaFatura(cartaoId, fatura).filter((l) => !l.pago);
  const meus = itens.filter((l) => !l.deTerceiro), dele = itens.filter((l) => l.deTerceiro);
  if (!itens.length) { toast("Essa fatura não tem nada em aberto."); return; }
  const caixa = contasCaixa();
  abrirForm({
    titulo: `Fatura do ${c.nome}`,
    texto: `<p>Fatura de <b>${nomeMes(fatura)}</b>: seus gastos <b>${fmt(soma(meus))}</b> · gastos de ${esc(c.dono)} <b>${fmt(soma(dele))}</b>.</p>`,
    ok: "Confirmar",
    campos: [
      { name: "modo", label: "O que aconteceu", type: "select", value: "minha", options: [
        { value: "minha", label: `Paguei a minha parte (${brl.format(soma(meus))}) para ${c.dono}` },
        { value: "dono", label: `${c.dono} pagou a fatura (eu ainda devo a minha parte)` },
        { value: "tudo", label: `Eu paguei a fatura toda (${brl.format(soma(itens))})` }
      ] },
      { name: "conta", label: "Saiu da conta", type: "select", value: caixa[0]?.id, options: opcoesContas(caixa) },
      { name: "data", label: "Data", type: "date", value: hojeISO(), required: true }
    ],
    aoSalvar: async (v) => {
      if (v.modo === "minha" || v.modo === "tudo") {
        if (meus.length) await estado.store.atualizarVarios(meus.map((l) => l.id), { pago: true, pagoCom: v.conta, pagoEm: v.data });
      }
      if (v.modo === "dono" && dele.length) await estado.store.atualizarVarios(dele.map((l) => l.id), { pago: true, pagoCom: null, pagoEm: v.data });
      if (v.modo === "tudo" && dele.length) {
        await estado.store.atualizarVarios(dele.map((l) => l.id), { pago: true, pagoCom: null, pagoEm: v.data });
        // a parte do dono saiu do meu bolso: vira "me deve"
        estado.cfg.emprestimos.push({ id: novoId(), direcao: "me-deve", pessoa: c.dono, valor: arred(soma(dele)), pago: 0, data: v.data, lembrete: "",
          obs: `Parte dele(a) na fatura ${nomeMes(fatura, true)} do ${c.nome}`, quitado: false });
        await estado.store.adicionarVarios([{ tipo: "despesa", descricao: `Fatura ${c.nome} (parte de ${c.dono})`, valor: arred(soma(dele)), data: v.data, mes: v.data.slice(0, 7),
          contaId: v.conta, categoria: categoriaOuOutros("Empréstimos e dívidas"), subcategoria: null, destinoId: null, pago: true, fatura: null,
          obs: `Paguei a parte de ${c.dono}; ela/ele vai me devolver`, emprestimo: true }]);
        await salvarCfg();
      }
      toast("Fatura atualizada");
    }
  });
}

function renderTerceiros() {
  const box = $("#terceiros-sec");
  const lista = cartoesDeOutros();
  if (!lista.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="secao-topo"><div><h2>Cartões de outras pessoas</h2><p class="sub">O que você gastou no cartão de alguém e ainda precisa devolver</p></div></div>
    <div class="grade-cards">${lista.map((c) => {
      const meus = estado.tudo.filter((l) => l.contaId === c.id && l.fatura && !l.deTerceiro && !l.pago);
      const dele = estado.tudo.filter((l) => l.contaId === c.id && l.fatura && l.deTerceiro && !l.pago);
      const porFatura = {};
      meus.forEach((l) => (porFatura[l.fatura] = (porFatura[l.fatura] || 0) + Number(l.valor)));
      return `<div class="card-conta">
        <div class="topo-card"><span class="ic-cat roxo">${ic("credit-card")}</span>
          <div class="ident"><span class="nome">${esc(c.nome)}</span><span class="tipo">de ${esc(c.dono)}</span></div></div>
        <span class="grande ${soma(meus) ? "negativo" : ""}">${fmt(soma(meus))}</span>
        <span class="sub">${soma(meus) ? `você deve para ${esc(c.dono)}` : "nada a devolver"}</span>
        ${Object.entries(porFatura).sort().map(([f, v]) => `<div class="linha"><span>Fatura ${nomeMes(f, true)}</span><b>${fmt(v)}</b></div>`).join("")}
        ${dele.length ? `<div class="linha"><span>Gastos de ${esc(c.dono)} em aberto</span><b>${fmt(soma(dele))}</b></div>` : ""}
        <div class="botoes">${Object.keys(porFatura).sort().slice(0, 1).map((f) => `<button class="btn btn-primario btn-pequeno" data-pagar-fatura="${c.id}|${f}">${ic("check")}Acertar fatura ${nomeMes(f, true)}</button>`).join("")}</div>
      </div>`;
    }).join("")}</div>`;
}

// ---------------------------------------------------------------------
//  DÍVIDAS: plano para quitar
// ---------------------------------------------------------------------
// ---------- dívidas ligadas aos lançamentos ----------
const CAT_DIVIDA = "Empréstimos e dívidas";
const dataPagamentoLanc = (l) => l.pagoEm || l.data;
const parcelasDaDivida = (d) => estado.tudo.filter((l) => l.dividaId === d.id && l.tipo === "despesa");
// saldo de hoje = saldo informado − parcelas pagas depois disso (+ juros de cada mês que virou)
function saldoAtualDivida(d) {
  let s = Number(d.saldoInicial ?? d.saldo) || 0;
  const j = (Number(d.juros) || 0) / 100;
  const ini = d.inicio || hojeISO();
  const jaContados = new Set(d.jaContados || []);
  const porMes = {};
  for (const l of parcelasDaDivida(d)) {
    if (!l.pago || jaContados.has(l.id) || dataPagamentoLanc(l) < ini) continue;
    const m = dataPagamentoLanc(l).slice(0, 7);
    porMes[m] = (porMes[m] || 0) + Number(l.valor);
  }
  let m = ini.slice(0, 7);
  const fim = mesDeHoje();
  s -= porMes[m] || 0;
  while (m < fim) { m = somarMes(m, 1); s = s * (1 + j) - (porMes[m] || 0); }
  for (const [mm, v] of Object.entries(porMes)) if (mm > fim) s -= v;      // pagamento adiantado
  return Math.max(0, arred(s));
}
function atualizarSaldosDividas() {
  for (const d of estado.cfg?.dividas || []) d.saldo = saldoAtualDivida(d);
}
function proximoVencimento(dia) {
  const hoje = hojeISO(), mes = mesDeHoje();
  const neste = diaNoMes(mes, Number(dia) || partes(hoje)[2]);
  return neste >= hoje ? neste : diaNoMes(somarMes(mes, 1), Number(dia) || partes(hoje)[2]);
}
function contaPadraoDivida(d) {
  const alvo = semAcento(`${d.nome} ${d.credor || ""}`);
  return contas().find((c) => c.tipo !== "cartao" && alvo.includes(semAcento(c.nome).split(" ")[0]) && semAcento(c.nome).length >= 3)?.id
    || contasCaixa().find((c) => c.tipo === "banco")?.id || contasCaixa()[0]?.id || "";
}
// (re)cria as parcelas pendentes da dívida como lançamentos; as pagas ficam como estão
async function gerarParcelasDivida(d) {
  const conta = contaPorId(d.contaId);
  const todas = parcelasDaDivida(d);
  const pendentesAntigas = todas.filter((l) => !l.pago && l.parcelaDivida);
  const novas = [];
  let s = saldoAtualDivida(d);
  const p = Number(d.parcela) || 0;
  const j = (Number(d.juros) || 0) / 100;
  if (conta && s > 0.004 && p > 0) {
    garantirCategoria(CAT_DIVIDA);
    const pagas = todas.filter((l) => l.pago).length;
    const mesesPagos = new Set(todas.filter((l) => l.pago).map((l) => dataPagamentoLanc(l).slice(0, 7)));
    let mes = (d.proxima || proximoVencimento(d.dia)).slice(0, 7);
    while (mesesPagos.has(mes)) mes = somarMes(mes, 1);
    const dia = Number(d.dia) || partes(d.proxima || hojeISO())[2];
    const valores = [];
    let primeira = true;
    while (s > 0.004 && valores.length < 480) {
      if (!primeira) s = s * (1 + j);
      primeira = false;
      const v = arred(Math.min(p, s));
      if (v <= 0 || (j > 0 && s * j >= p)) break;          // parcela menor que os juros: não acaba
      valores.push(v);
      s = arred(s - v);
    }
    const total = pagas + valores.length;
    const idsPagos = new Set(todas.filter((l) => l.pago).map((l) => l.id));
    valores.forEach((v, i) => {
      const m = somarMes(mes, i);
      const data = diaNoMes(m, dia);
      let idParcela = `div-${d.id}-${m}`;
      while (idsPagos.has(idParcela)) idParcela += "b";
      const base = { id: idParcela, tipo: "despesa", descricao: `${d.nome} (${pagas + i + 1}/${total})`, valor: v, data, mes: data.slice(0, 7),
        categoria: CAT_DIVIDA, subcategoria: null, destinoId: null, pago: false, fatura: null, dividaId: d.id, parcelaDivida: true,
        parcela: `${pagas + i + 1}/${total}`, grupo: `div-${d.id}`, obs: d.credor ? `Parcela da dívida com ${d.credor}` : "Parcela da dívida" };
      novas.push(...gerarItens(base, conta).map((x) => ({ ...x, id: base.id })));
    });
  }
  const idsNovas = new Set(novas.map((x) => x.id));
  const tirar = pendentesAntigas.filter((l) => !idsNovas.has(l.id)).map((l) => l.id);
  if (tirar.length) await estado.store.removerVarios(tirar);
  if (novas.length) await estado.store.adicionarVarios(novas);
  d.geradoEm = hojeISO();
}
// dívidas cadastradas antes desta versão: passam a gerar parcelas (uma vez)
async function migrarDividas() {
  const velhas = (estado.cfg.dividas || []).filter((d) => !d.inicio);
  if (!velhas.length) return;
  for (const d of velhas) {
    d.saldoInicial = Number(d.saldo) || 0;
    d.inicio = hojeISO();
    d.jaContados = parcelasDaDivida(d).filter((l) => l.pago).map((l) => l.id);
    d.contaId ||= contaPadraoDivida(d);
    d.proxima ||= proximoVencimento(d.dia);
    await gerarParcelasDivida(d);
  }
  await estado.store.salvarConfig(estado.cfg);
  renderAtivo();
}

function simularDividas(lista, extra, estrategia) {
  const ds = lista.filter((d) => Number(d.saldo) > 0).map((d) => ({ ...d, s: Number(d.saldo), j: (Number(d.juros) || 0) / 100, p: Number(d.parcela) || 0, quitada: 0, jurosPagos: 0 }));
  if (!ds.length) return { meses: 0, juros: 0, dividas: [], travou: false };
  const ordem = () => ds.filter((d) => d.s > 0.005).sort((a, b) => (estrategia === "bola" ? a.s - b.s : b.j - a.j || a.s - b.s));
  let mes = 0, juros = 0;
  while (ds.some((d) => d.s > 0.005) && mes < 480) {
    mes++;
    let livre = Number(extra) || 0;
    for (const d of ds) if (d.s > 0.005) { const jm = d.s * d.j; d.s += jm; d.jurosPagos += jm; juros += jm; }
    for (const d of ds) {
      if (d.quitada) { livre += d.p; continue; }   // parcela de dívida quitada ajuda a próxima
      const pg = Math.min(d.p, d.s);
      d.s -= pg; livre += d.p - pg;
      if (d.s <= 0.005) { d.s = 0; d.quitada = mes; }
    }
    for (const d of ordem()) { if (livre <= 0.005) break; const pg = Math.min(livre, d.s); d.s -= pg; livre -= pg; if (d.s <= 0.005) { d.s = 0; d.quitada = mes; } }
  }
  return { meses: mes, juros, dividas: ds, travou: ds.some((d) => d.s > 0.005) };
}

function renderDividas() {
  const lista = estado.cfg.dividas || [];
  const plano = $("#dividas-plano"), box = $("#lista-dividas");
  if (!lista.length) {
    plano.hidden = true;
    box.innerHTML = `<div class="card-vazio">${ic("landmark")}Cadastre empréstimos, financiamentos e parcelamentos para ver quando você fica livre das dívidas.</div>`;
    return;
  }
  plano.hidden = false;
  const extra = Number(estado.cfg.dividaExtra) || 0, est = estado.cfg.dividaEstrategia || "avalanche";
  const com = simularDividas(lista, extra, est), sem = simularDividas(lista, 0, est);
  const total = lista.reduce((t, d) => t + Number(d.saldo || 0), 0);
  const parcelas = lista.filter((d) => d.saldo > 0).reduce((t, d) => t + Number(d.parcela || 0), 0);
  const [rec] = totaisDoMes(mesDeHoje());
  const livreEm = somarMes(mesDeHoje(), com.meses);
  plano.innerHTML = `<div class="gasto-dia">
    <div class="grid gap-1">
      <span class="rotulo" style="color:var(--muted)">${ic("flag")} ${com.travou ? "Do jeito que está, a dívida não acaba" : "Livre das dívidas em"}</span>
      <span class="grande" style="color:var(--tinta)">${com.travou ? "Atenção" : `<span class="capitalize">${nomeMes(livreEm)}</span>`}</span>
      <span class="sub">${com.travou ? "Alguma parcela não cobre os juros do mês. Aumente a parcela ou o valor extra." :
        `${plural(com.meses, "mês", "meses")} · juros que ainda vai pagar: ${fmt(com.juros)}`}</span>
      ${extra > 0 && !sem.travou && !com.travou ? `<span class="badge verde" style="justify-self:start">${ic("sparkles")}Com ${fmt(extra)} extra por mês você termina ${plural(Math.max(0, sem.meses - com.meses), "mês", "meses")} antes e economiza ${fmt(Math.max(0, sem.juros - com.juros))} de juros</span>` : ""}
    </div>
    <form id="form-dividas" class="detalhes" style="color:var(--tinta-2)">
      <div><span>Total devido</span><b style="color:var(--tinta)">${fmt(total)}</b></div>
      <div><span>Parcelas por mês</span><b style="color:var(--tinta)">${fmt(parcelas)}${rec ? ` · ${Math.round((parcelas / rec) * 100)}% da renda` : ""}</b></div>
      <label class="campo">Estratégia
        <select name="estrategia"><option value="avalanche" ${est === "avalanche" ? "selected" : ""}>Avalanche: maior juros primeiro (economiza mais)</option>
        <option value="bola" ${est === "bola" ? "selected" : ""}>Bola de neve: menor dívida primeiro (motiva mais)</option></select></label>
      <label class="campo">Valor extra por mês para as dívidas (R$)<input name="extra" type="number" min="0" step="0.01" inputmode="decimal" value="${extra || ""}" placeholder="0,00"></label>
      <button class="btn btn-primario btn-pequeno" style="justify-self:start">${ic("refresh-cw")}Recalcular</button>
    </form>
  </div>`;
  // fila = para onde vai o dinheiro extra agora, seguindo a estratégia escolhida
  const ordemPrioridade = lista.filter((d) => Number(d.saldo) > 0).sort((a, b) => est === "bola"
    ? Number(a.saldo) - Number(b.saldo)
    : (Number(b.juros) || 0) - (Number(a.juros) || 0) || Number(a.saldo) - Number(b.saldo));
  box.innerHTML = lista.map((d) => {
    const sim = com.dividas.find((x) => x.id === d.id);
    const pos = ordemPrioridade.findIndex((x) => x.id === d.id) + 1;
    const quitada = !(Number(d.saldo) > 0);
    return `<div class="card-conta" style="${quitada ? "opacity:.6" : ""}">
      <div class="topo-card"><span class="ic-cat amarelo">${ic("landmark")}</span>
        <div class="ident"><span class="nome">${esc(d.nome)}</span><span class="tipo">${esc(d.credor || "")}${d.dia ? ` · vence dia ${d.dia}` : ""}</span></div>
        <span class="badge ${quitada ? "verde" : pos === 1 ? "vermelho" : "cinza"}">${quitada ? "Quitada" : pos === 1 ? "Foco agora" : `${pos}ª da fila`}</span></div>
      <span class="grande">${fmt(d.saldo)}</span>
      <div class="linha"><span>Parcela</span><b>${fmt(d.parcela)}</b></div>
      <div class="linha"><span>Juros</span><b>${Number(d.juros) ? `${String(d.juros).replace(".", ",")}% ao mês` : "sem juros"}</b></div>
      ${(() => {
        const pend = parcelasDaDivida(d).filter((l) => !l.pago).sort((a, b) => a.data.localeCompare(b.data));
        if (quitada) return "";
        if (pend.length) return `<div class="linha"><span>Próxima parcela</span><b>${dataBR(pend[0].data)}${pend[0].data < hojeISO() ? " (atrasada)" : ""}</b></div>
          <div class="linha"><span>Quitação prevista</span><b class="capitalize">${nomeMes(pend[pend.length - 1].mes, true)} · ${plural(pend.length, "parcela", "parcelas")}</b></div>`;
        return sim ? `<div class="linha"><span>Quitação prevista</span><b class="capitalize">${sim.quitada ? nomeMes(somarMes(mesDeHoje(), sim.quitada), true) : "não termina"}</b></div>` : "";
      })()}
      <div class="botoes">
        ${quitada ? "" : `<button class="btn btn-primario btn-pequeno" data-divida-pagar="${d.id}">${ic("check")}Paguei a parcela</button>`}
        <button class="btn btn-secundario btn-pequeno" data-divida-editar="${d.id}">${ic("pencil")}Editar</button>
        ${parcelasDaDivida(d).length ? `<button class="btn btn-secundario btn-pequeno" ${attrFiltro({ busca: d.nome, tipo: "despesa", mes: (parcelasDaDivida(d).filter((l) => !l.pago).sort((a, b) => a.data.localeCompare(b.data))[0] || {}).mes || "" })}>${ic("list")}Ver parcelas</button>` : ""}
      </div>
    </div>`;
  }).join("");
}

function abrirDivida(id) {
  const d = id ? estado.cfg.dividas.find((x) => x.id === id) : null;
  abrirForm({
    titulo: d ? "Editar dívida" : "Nova dívida",
    campos: [
      { name: "nome", label: "Nome", value: d?.nome, required: true, placeholder: "Ex.: Empréstimo Bradesco", maxlength: 60 },
      { name: "credor", label: "Com quem (opcional)", value: d?.credor, placeholder: "Banco, loja, pessoa", maxlength: 60 },
      { name: "saldo", label: "Quanto falta pagar hoje (R$)", type: "number", step: "0.01", min: 0, value: d?.saldo, required: true },
      { name: "parcela", label: "Valor da parcela (R$)", type: "number", step: "0.01", min: 0.01, value: d?.parcela, required: true },
      { name: "juros", label: "Juros ao mês (%)", type: "number", step: "0.01", min: 0, value: d?.juros ?? 0, ajuda: "Está no contrato ou no app do banco. Use 0 se não tem juros." },
      { name: "dia", label: "Dia do vencimento", type: "number", min: 1, max: 31, value: d?.dia ?? "", inputmode: "numeric", required: true },
      { name: "proxima", label: "Próxima parcela a pagar", type: "date", value: (() => {
          const pend = d && parcelasDaDivida(d).filter((l) => !l.pago).sort((a, b) => a.data.localeCompare(b.data))[0];
          return pend?.data || d?.proxima || proximoVencimento(d?.dia);
        })(), required: true, ajuda: "As parcelas entram em Lançamentos a partir daqui, uma por mês, até a dívida acabar." },
      { name: "contaId", label: "Sai de qual conta ou cartão", type: "select", value: d?.contaId || (d ? contaPadraoDivida(d) : contasCaixa().find((c) => c.tipo === "banco")?.id || contas()[0]?.id),
        options: opcoesContas(contas()) }
    ],
    aoMudar: (f) => { if (f.dia.value && !d) f.proxima.value = proximoVencimento(f.dia.value); },
    aoExcluir: d ? async () => {
      const pend = parcelasDaDivida(d).filter((l) => !l.pago && l.parcelaDivida);
      if (!confirm(`Excluir a dívida ${d.nome}?${pend.length ? ` As ${pend.length} parcelas que ainda não foram pagas saem de Lançamentos. As pagas ficam.` : ""}`)) return false;
      if (pend.length) await estado.store.removerVarios(pend.map((l) => l.id));
      estado.cfg.dividas = estado.cfg.dividas.filter((x) => x.id !== d.id);
      await salvarCfg("Dívida excluída");
    } : null,
    aoSalvar: async (v) => {
      // o saldo informado vale a partir de hoje; parcelas já pagas não descontam de novo
      const dados = { nome: v.nome, credor: v.credor, saldo: v.saldo || 0, saldoInicial: v.saldo || 0, inicio: hojeISO(), parcela: v.parcela,
        juros: v.juros || 0, dia: v.dia || null, proxima: v.proxima, contaId: v.contaId };
      let alvo = d;
      if (d) Object.assign(d, dados);
      else estado.cfg.dividas.push((alvo = { id: novoId(), ...dados }));
      alvo.jaContados = parcelasDaDivida(alvo).filter((l) => l.pago).map((l) => l.id);
      await gerarParcelasDivida(alvo);
      await salvarCfg(d ? "Dívida atualizada: parcelas refeitas em Lançamentos" : "Dívida salva: as parcelas já aparecem em Lançamentos e na Visão geral");
    }
  });
}

function abrirPagarDivida(id) {
  const d = estado.cfg.dividas.find((x) => x.id === id);
  if (!d) return;
  const caixa = contasCaixa();
  const pendente = parcelasDaDivida(d).filter((l) => !l.pago).sort((a, b) => a.data.localeCompare(b.data))[0];
  const contaDiv = contaPorId(d.contaId);
  if (pendente && contaDiv?.tipo === "cartao") {
    toast(`Esta dívida está no ${contaDiv.nome}: a parcela é paga junto com a fatura, em Contas e cartões.`);
    return;
  }
  // a parcela já está lançada neste mês (ex.: "Empréstimo Bradesco (1/12)")? então não lança de novo
  const nomeN = normDesc(d.nome);
  // uma parcela já lançada à mão ou vinda do extrato, ainda sem ligação com a dívida
  const jaLancada = estado.tudo.find((l) => l.tipo === "despesa" && !l.dividaId && l.pago && l.mes === mesDeHoje() &&
    ((nomeN && normDesc(l.descricao).includes(nomeN)) || (nomeN && nomeN.includes(normDesc(l.descricao)) && normDesc(l.descricao).length > 4)) &&
    Math.abs(Number(l.valor) - Number(d.parcela)) <= Math.max(1, Number(d.parcela) * 0.02));
  abrirForm({
    titulo: `Pagar ${d.nome}`,
    texto: `<p>Faltam <b>${fmt(d.saldo)}</b>.${pendente ? ` Parcela <b>${esc(pendente.parcela || "")}</b> de ${dataBR(pendente.data)}.` : ""}</p>${jaLancada
      ? `<p class="aviso" style="margin:8px 0 0">Já existe <b>${esc(jaLancada.descricao)}</b> (${fmt(jaLancada.valor)}) pago neste mês. Para não duplicar, vou ligar esse lançamento à dívida.</p>` : ""}`,
    ok: "Registrar pagamento",
    campos: [
      { name: "valor", label: "Valor pago (R$)", type: "number", step: "0.01", min: 0.01, value: jaLancada?.valor ?? pendente?.valor ?? d.parcela, required: true },
      { name: "conta", label: "Pago com", type: "select", value: pendente?.contaId && contaPorId(pendente.contaId)?.tipo !== "cartao" ? pendente.contaId : caixa[0]?.id || "",
        options: opcoesContas(caixa) },
      { name: "data", label: "Data", type: "date", value: hojeISO(), required: true }
    ],
    aoSalvar: async (v) => {
      garantirCategoria(CAT_DIVIDA);
      if (jaLancada) {
        await estado.store.atualizar(jaLancada.id, { dividaId: d.id, categoria: CAT_DIVIDA });
        const domes = parcelasDaDivida(d).find((l) => !l.pago && l.mes === jaLancada.mes);
        if (domes) await estado.store.removerVarios([domes.id]);
      } else if (pendente) {
        await estado.store.atualizar(pendente.id, { pago: true, valor: v.valor, data: v.data, mes: v.data.slice(0, 7), contaId: v.conta, pagoEm: v.data });
      } else {
        await estado.store.adicionarVarios([{ tipo: "despesa", descricao: d.nome, valor: v.valor, data: v.data, mes: v.data.slice(0, 7), contaId: v.conta, dividaId: d.id,
          categoria: CAT_DIVIDA, subcategoria: null, destinoId: null, pago: true, fatura: null, obs: `Parcela da dívida ${d.nome}` }]);
      }
      // espera a lista atualizar e refaz as próximas (o valor pago pode ter sido diferente)
      setTimeout(async () => { await gerarParcelasDivida(d); atualizarSaldosDividas(); await salvarCfg(d.saldo > 0 ? `Pagamento registrado. Faltam ${fmt(d.saldo)}` : "Dívida quitada! Parabéns."); }, 400);
    }
  });
}

// ---------------------------------------------------------------------
//  CAIXINHAS PARA GASTOS DO ANO
// ---------------------------------------------------------------------
const caixinhasDoMes = (mes = estado.mes) => objetivosDoMes(mes).caixinhas.parte;

function renderCaixinhas() {
  const lista = [...(estado.cfg.caixinhas || [])].sort((a, b) => a.mes.localeCompare(b.mes));
  $("#caixinhas-resumo").textContent = lista.length ? `Separe ${fmt(caixinhasDoMes(estado.mes))} em ${soNomeMes(estado.mes).toLowerCase()} para não ser pego de surpresa` : "";
  $("#lista-caixinhas").innerHTML = lista.map((c) => {
    const pct = Math.min(100, ((Number(c.guardado) || 0) / Number(c.valor)) * 100);
    const meses = mesesEntre(mesDeHoje(), c.mes);
    const falta = Math.max(0, Number(c.valor) - (Number(c.guardado) || 0));
    const pc = planoCaixinha(c, estado.mes);
    const contaC = contaDoObjetivo(c) ? contaPorId(c.contaId).nome : "";
    return `<div class="card-conta">
      <div class="topo-card"><span class="ic-cat azul">${ic("archive")}</span>
        <div class="ident"><span class="nome">${esc(c.nome)}</span><span class="tipo"><span class="capitalize">${nomeMes(c.mes)}</span>${c.anual ? " · todo ano" : ""}</span></div>
        <span class="badge ${falta <= 0 ? "verde" : meses <= 0 ? "vermelho" : meses <= 1 ? "amarelo" : "cinza"}">${falta <= 0 ? "Pronta" : meses <= 0 ? "É agora" : `em ${plural(meses, "mês", "meses")}`}</span></div>
      <span class="grande">${fmt(c.guardado || 0)} <span class="sub">de ${fmt(c.valor)}</span></span>
      <div class="barra verde"><div style="width:${pct}%"></div></div>
      <div class="linha"><span>Guardar em ${soNomeMes(estado.mes).toLowerCase()}</span><b>${pc.ok ? "pronta" : `${fmt(pc.parte)}${pc.noMes ? ` · guardou ${fmt(pc.noMes)}` : ""}`}</b></div>
      <div class="linha"><span>Fica em</span><b>${contaC ? esc(contaC) : "sem conta escolhida"}</b></div>
      <div class="botoes">
        <button class="btn btn-primario btn-pequeno" data-caixinha-guardar="${c.id}" data-mes="${estado.mes}">${ic("plus")}Guardar</button>
        <button class="btn btn-secundario btn-pequeno" data-caixinha-usar="${c.id}">${ic("check")}Já paguei</button>
        <button class="btn btn-secundario btn-pequeno" data-caixinha-editar="${c.id}">${ic("pencil")}Editar</button>
      </div>
    </div>`;
  }).join("") || `<div class="card-vazio">${ic("archive")}IPVA, IPTU, presentes, matrícula, viagem: crie uma caixinha e o site diz quanto separar por mês.</div>`;
}

function abrirCaixinha(id) {
  const c = id ? estado.cfg.caixinhas.find((x) => x.id === id) : null;
  abrirForm({
    titulo: c ? "Editar caixinha" : "Nova caixinha",
    campos: [
      { name: "nome", label: "Para quê", value: c?.nome, required: true, placeholder: "Ex.: IPVA, Presentes de Natal", maxlength: 50 },
      { name: "valor", label: "Quanto vai custar (R$)", type: "number", step: "0.01", min: 1, value: c?.valor, required: true },
      { name: "mes", label: "Em que mês vence", type: "month", value: c?.mes || somarMes(mesDeHoje(), 3), required: true },
      { name: "guardado", label: "Já tem guardado (R$)", type: "number", step: "0.01", min: 0, value: c?.guardado ?? 0 },
      { name: "contaId", label: "Onde o dinheiro fica guardado", type: "select", value: c ? c.contaId || "" : contaPrincipal(),
        options: [{ value: "", label: "Fora das minhas contas (não separar)" }, ...opcoesContas(contasDisponiveis())],
        ajuda: "O valor guardado aparece separado nessa conta." },
      { name: "anual", label: "Repete todo ano", type: "checkbox", value: c ? c.anual : true }
    ],
    aoExcluir: c ? async () => { estado.cfg.caixinhas = estado.cfg.caixinhas.filter((x) => x.id !== c.id); await salvarCfg("Caixinha excluída"); } : null,
    aoSalvar: async (v) => {
      const dados = { nome: v.nome, valor: v.valor, mes: v.mes, guardado: v.guardado || 0, contaId: v.contaId || "", anual: v.anual };
      if (c) Object.assign(c, dados); else estado.cfg.caixinhas.push({ id: novoId(), ...dados });
      await salvarCfg("Caixinha salva");
    }
  });
}

function guardarCaixinha(id, mesPedido = null) {
  const c = estado.cfg.caixinhas.find((x) => x.id === id);
  if (!c) return;
  const opMes = opcoesMesPlano(somarMes(c.mes, -1));
  let mes = mesPedido || estado.mes;
  if (!opMes.some((o) => o.value === mes)) mes = mesDeHoje();
  const p = planoCaixinha(c, mes);
  const fica = contaDoObjetivo(c);
  const outras = contasDisponiveis().filter((x) => x.id !== fica);
  abrirForm({
    titulo: `Guardar em ${c.nome}`, ok: "Guardei",
    texto: p.parte ? `<p>Parte de ${nomeMes(mes)}: <b>${fmt(p.parte)}</b>${p.noMes ? ` · já guardou ${fmt(p.noMes)}` : ""}.</p>` : "",
    campos: [
      { name: "valor", label: "Valor (R$)", type: "number", step: "0.01", min: 0.01, value: p.falta || "", required: true },
      { name: "mes", label: "Conta como a parte de", type: "select", value: mes, options: opMes },
      ...(fica && outras.length ? [{ name: "outra", label: `Transferir de outra conta para ${contaPorId(fica).nome}?`, type: "select", value: "",
        options: [{ value: "", label: `Não, o dinheiro já está em ${contaPorId(fica).nome} (só separar)` }, ...opcoesContas(outras).map((o) => ({ ...o, label: `Sim, sai de ${o.label}` }))] }] : [])
    ],
    aoSalvar: async (v) => {
      c.guardado = arred((Number(c.guardado) || 0) + v.valor);
      registrarMov(c, v.valor, v.mes || mes);
      if (v.outra && fica) {
        await estado.store.adicionarVarios([{ tipo: "transferencia", descricao: `Guardar: ${c.nome}`, valor: v.valor, data: hojeISO(), mes: mesDeHoje(),
          contaId: v.outra, destinoId: fica, categoria: null, subcategoria: null, pago: true, fatura: null, obs: "Caixinha" }]);
      }
      await salvarCfg(`Guardado em ${c.nome}`);
    }
  });
}

function usarCaixinha(id) {
  const c = estado.cfg.caixinhas.find((x) => x.id === id);
  if (!c) return;
  // a despesa já foi lançada (à mão ou pela importação)? então não lança de novo
  const ja = estado.tudo.find((l) => l.tipo === "despesa" && Math.abs(Number(l.valor) - Number(c.valor)) <= Math.max(1, Number(c.valor) * 0.05) &&
    l.data >= dataMaisDias(hojeISO(), -45) && normDesc(l.descricao).includes(normDesc(c.nome).split(" ")[0]));
  const sug = sugerirCategoria(c.nome, "despesa");
  abrirForm({
    titulo: `Paguei: ${c.nome}`,
    texto: `<p>${c.anual ? "A caixinha recomeça para o ano que vem." : "A caixinha é removida."}${ja ? ` Já existe <b>${esc(ja.descricao)}</b> (${fmt(ja.valor)}) lançado, então não precisa lançar de novo.` : ""}</p>`,
    ok: "Confirmar",
    campos: [
      { name: "valor", label: "Valor pago (R$)", type: "number", step: "0.01", min: 0.01, value: c.valor, required: true },
      { name: "conta", label: "Lançar a despesa", type: "select", value: ja ? "" : contasCaixa()[0]?.id || "",
        options: [...opcoesContas(contas()).map((o) => ({ ...o, label: `Sim, pago com ${o.label}` })), { value: "", label: "Não lançar (já lancei)" }] },
      { name: "categoria", label: "Categoria", type: "select", value: sug.categoria, options: estado.cfg.despesa.map((x) => ({ value: x, label: x })) }
    ],
    aoSalvar: async (v) => {
      if (v.conta) {
        const conta = contaPorId(v.conta);
        await estado.store.adicionarVarios(gerarItens({ tipo: "despesa", descricao: c.nome, valor: v.valor, data: hojeISO(), mes: mesDeHoje(), categoria: v.categoria,
          subcategoria: null, destinoId: null, pago: conta.tipo !== "cartao", fatura: null, obs: "Pago com a caixinha" }, conta));
      }
      if (c.anual) { c.guardado = 0; c.movs = []; c.mes = somarMes(c.mes, 12); }
      else estado.cfg.caixinhas = estado.cfg.caixinhas.filter((x) => x.id !== id);
      await salvarCfg(v.conta ? "Despesa lançada e caixinha atualizada" : "Pronto!");
    }
  });
}

// ---------------------------------------------------------------------
//  ORÇAMENTO PLANEJADO DO MÊS
// ---------------------------------------------------------------------
const limitesDoMes = (mes) => estado.cfg.planos?.[mes] || estado.cfg.orcamentos || {};
const gastoCat = (mes, cat) => soma(estado.todos.filter((l) => l.tipo === "despesa" && l.mes === mes && l.categoria === cat));

RENDER.orcamento = function renderOrcamento() {
  const mes = estado.mes, ant = somarMes(mes, -1);
  const [renda] = totaisDoMes(mes);
  const plano = limitesDoMes(mes);
  const guardar = (Number(estado.cfg.guardarMensal) || 0) + metasDoMesPlano(mes), caixas = caixinhasDoMes(mes);
  const planejado = Object.values(plano).reduce((t, v) => t + Number(v || 0), 0);
  const falta = renda - planejado - guardar - caixas;
  const temPlanoProprio = !!estado.cfg.planos?.[mes];
  $("#orc-resumo").innerHTML = `
    <div class="kpi"><div class="kpi-topo"><span class="kpi-icone verde">${ic("arrow-down-left")}</span><span class="kpi-rotulo">Renda prevista</span></div><strong class="kpi-valor">${fmt(renda)}</strong><span class="sub">receitas lançadas no mês</span></div>
    <div class="kpi"><div class="kpi-topo"><span class="kpi-icone azul">${ic("list-checks")}</span><span class="kpi-rotulo">Planejado em gastos</span></div><strong class="kpi-valor">${fmt(planejado)}</strong><span class="sub">${temPlanoProprio ? "plano deste mês" : "usando os limites padrão"}</span></div>
    <div class="kpi"><div class="kpi-topo"><span class="kpi-icone verde">${ic("piggy-bank")}</span><span class="kpi-rotulo">Guardar, metas e caixinhas</span></div><strong class="kpi-valor">${fmt(guardar + caixas)}</strong><span class="sub">${fmt(guardar)} de guardar e metas + ${fmt(caixas)} de caixinhas</span></div>
    <div class="kpi ${falta < 0 ? "" : "kpi-escuro"}"><div class="kpi-topo"><span class="kpi-icone ${falta < 0 ? "vermelho" : "escuro"}">${ic(falta < 0 ? "triangle-alert" : "scale")}</span><span class="kpi-rotulo">${falta < 0 ? "Passou da renda" : "Falta distribuir"}</span></div><strong class="kpi-valor ${falta < 0 ? "negativo" : ""}">${fmt(Math.abs(falta))}</strong><span class="sub">${falta === 0 ? "cada real tem um destino" : falta > 0 ? "dê um destino para esse dinheiro" : "o plano gasta mais do que entra"}</span></div>`;
  const media3 = (cat) => media([1, 2, 3].map((i) => gastoCat(somarMes(mes, -i), cat)).filter((v) => v > 0));
  const planoAnt = estado.cfg.planos?.[ant];
  $("#orc-sobra").checked = !!estado.cfg.sobraPassa;
  $("#orc-tabela").innerHTML = `<div class="orc-cab"><span>Categoria</span><span>Planejado</span><span>Gasto</span><span>Disponível</span></div>` + estado.cfg.despesa.map((cat) => {
    const p = Number(plano[cat]) || 0;
    const sobra = estado.cfg.sobraPassa && planoAnt?.[cat] ? Math.max(0, Number(planoAnt[cat]) - gastoCat(ant, cat)) : 0;
    const g = gastoCat(mes, cat);
    const disp = p + sobra - g;
    const pct = p + sobra > 0 ? (g / (p + sobra)) * 100 : g > 0 ? 100 : 0;
    const m = media3(cat);
    return `<div class="orc-linha">
      <span class="flex items-center gap-2">${icLanc({ tipo: "despesa", categoria: cat })}<span><button class="btn-link-sutil" ${attrFiltro({ cat, tipo: "despesa", mes })} title="Ver os lançamentos"><b>${esc(cat)}</b></button>${m ? `<span class="sub" style="display:block">média ${fmt(m)}</span>` : ""}</span></span>
      <input type="number" min="0" step="0.01" inputmode="decimal" data-plano="${esc(cat)}" value="${plano[cat] ?? ""}" placeholder="${m ? Math.ceil(m) : "0,00"}">
      <span class="num">${fmt(g)}</span>
      <span><span class="num ${disp < 0 ? "negativo" : "positivo"}">${p || sobra ? fmt(disp) : "—"}</span>${sobra ? `<span class="sub" style="display:block">+${fmt(sobra)} do mês passado</span>` : ""}
        ${p || sobra ? `<div class="barra ${pct > 100 ? "estourou" : pct >= 80 ? "alerta" : "verde"}" style="margin-top:6px"><div style="width:${Math.min(100, pct)}%"></div></div>` : ""}</span>
    </div>`;
  }).join("");
};

function lerPlanoTela() {
  const p = {};
  $$("#orc-tabela [data-plano]").forEach((i) => { const v = parseFloat(i.value); if (v > 0) p[i.dataset.plano] = arred(v); });
  return p;
}
async function salvarPlano(p = lerPlanoTela()) {
  estado.cfg.planos ??= {};
  if (Object.keys(p).length) estado.cfg.planos[estado.mes] = p; else delete estado.cfg.planos[estado.mes];
  await salvarCfg("Plano do mês salvo");
}

// ---------------------------------------------------------------------
//  NOTA DE SAÚDE FINANCEIRA (0 a 100)
// ---------------------------------------------------------------------
function notaSaude(mes = estado.mes) {
  const hoje = hojeISO();
  const [rec, des] = totaisDoMes(mes);
  const itens = [];
  const add = (nome, pontos, max, dica, icone) => itens.push({ nome, pontos: Math.round(pontos), max, dica, icone });

  const taxa = rec > 0 ? (rec - des) / rec : 0;
  add("Quanto sobra da renda", Math.max(0, Math.min(1, taxa / 0.2)) * 25, 25,
    taxa >= 0.2 ? `Sobrou ${Math.round(taxa * 100)}% do que entrou. Ótimo.` : rec ? `Sobrou ${Math.round(taxa * 100)}%. O ideal é pelo menos 20% (${fmt(rec * 0.2)}).` : "Lance as receitas do mês.", "piggy-bank");

  const essenciais = gastosEssenciaisMedios();
  const guardado = contasDisponiveis().reduce((t, c) => t + Math.max(0, saldoConta(c.id)), 0);
  const mesesReserva = essenciais ? guardado / essenciais : 0;
  add("Reserva de emergência", Math.max(0, Math.min(1, mesesReserva / 6)) * 20, 20,
    essenciais ? `Seu dinheiro guardado cobre ${mesesReserva.toFixed(1).replace(".", ",")} meses de gastos essenciais. A meta é 6.` : "Ainda sem histórico de gastos essenciais.", "shield");

  const vencidos = estado.todos.filter((l) => !l.pago && !l.fatura && l.tipo === "despesa" && l.data < hoje).length + faturasEmAberto().filter((f) => f.venc < hoje).length;
  add("Contas em dia", Math.max(0, 15 - vencidos * 5), 15, vencidos ? `${plural(vencidos, "conta vencida", "contas vencidas")}. Pague primeiro o que tem juros.` : "Nenhuma conta atrasada.", "calendar-check");

  const lim = limitesDoMes(mes);
  const cats = Object.keys(lim).filter((c) => lim[c] > 0);
  const dentro = cats.filter((c) => gastoCat(mes, c) <= lim[c]).length;
  add("Orçamento", cats.length ? (dentro / cats.length) * 15 : 7, 15,
    cats.length ? `${dentro} de ${cats.length} categorias dentro do planejado.` : "Planeje o mês na tela Orçamento para ganhar esses pontos.", "gauge");

  const parcelas = (estado.cfg.dividas || []).filter((d) => d.saldo > 0).reduce((t, d) => t + Number(d.parcela || 0), 0);
  const peso = rec ? parcelas / rec : parcelas ? 1 : 0;
  add("Peso das dívidas", peso === 0 ? 15 : peso <= 0.1 ? 12 : peso <= 0.2 ? 9 : peso <= 0.3 ? 5 : 0, 15,
    peso === 0 ? "Sem parcelas de dívida cadastradas." : `As parcelas levam ${Math.round(peso * 100)}% da renda. Abaixo de 10% é tranquilo.`, "landmark");

  const meus = cartoes().filter((c) => !c.dono && Number(c.limite) > 0);
  const limTot = meus.reduce((t, c) => t + Number(c.limite), 0);
  const usado = meus.reduce((t, c) => t + soma(estado.tudo.filter((l) => l.contaId === c.id && l.fatura && !l.pago && !l.deTerceiro)), 0);
  const uso = limTot ? usado / limTot : 0;
  add("Uso do cartão", !limTot ? 10 : uso <= 0.3 ? 10 : uso <= 0.5 ? 7 : uso <= 0.8 ? 4 : 0, 10,
    limTot ? `Você usa ${Math.round(uso * 100)}% do limite dos seus cartões. Até 30% é saudável.` : "Sem cartões próprios com limite.", "credit-card");

  const nota = Math.max(0, Math.min(100, itens.reduce((t, i) => t + i.pontos, 0)));
  const faixa = nota >= 80 ? ["Ótima", "#10B981", "verde"] : nota >= 60 ? ["Boa", "#3B82F6", "azul"] : nota >= 40 ? ["Atenção", "#F59E0B", "amarelo"] : ["Crítica", "#EF4444", "vermelho"];
  return { nota, faixa, itens };
}

function anelNota(n, cor, tam = 92) {
  const r = tam * 0.39, c = 2 * Math.PI * r, m = tam / 2;
  return `<svg width="${tam}" height="${tam}" viewBox="0 0 ${tam} ${tam}" aria-hidden="true">
    <circle cx="${m}" cy="${m}" r="${r}" fill="none" stroke="#F1F5F9" stroke-width="${tam * 0.1}"/>
    <circle cx="${m}" cy="${m}" r="${r}" fill="none" stroke="${cor}" stroke-width="${tam * 0.1}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - n / 100)}" transform="rotate(-90 ${m} ${m})"/>
    <text x="${m}" y="${m + tam * 0.08}" text-anchor="middle" font-size="${tam * 0.26}" font-weight="800" fill="#0F172A" font-family="Plus Jakarta Sans, sans-serif">${n}</text></svg>`;
}

function renderSaude() {
  const s = notaSaude();
  const piores = [...s.itens].sort((a, b) => a.pontos / a.max - b.pontos / b.max).slice(0, 2);
  $("#saude-card").innerHTML = `<div class="card-topo"><h2>${ic("heart-pulse")} Saúde financeira</h2><button class="btn-link" data-saude-detalhe>Detalhes</button></div>
    <div class="saude"><div class="anel">${anelNota(s.nota, s.faixa[1])}</div>
      <div class="grid gap-2"><span class="badge ${s.faixa[2]}" style="justify-self:start">${s.faixa[0]}</span>
      ${piores.map((i) => `<span class="sub">${ic(i.icone)} ${i.dica}</span>`).join("")}</div></div>`;
}

function abrirSaudeDetalhe() {
  const s = notaSaude();
  $("#retro-titulo").textContent = `Saúde financeira: ${s.nota} de 100`;
  $("#retro-conteudo").innerHTML = `<div class="grid gap-4">${s.itens.map((i) => `<div class="orc">
      <div class="orc-topo"><span class="flex items-center gap-2">${ic(i.icone)} ${i.nome}</span><span>${i.pontos} de ${i.max}</span></div>
      <div class="barra ${i.pontos / i.max >= 0.8 ? "verde" : i.pontos / i.max >= 0.5 ? "alerta" : "estourou"}"><div style="width:${(i.pontos / i.max) * 100}%"></div></div>
      <span class="sub">${i.dica}</span></div>`).join("")}</div>`;
  $("#dlg-retro").showModal();
  icones();
}

// ---------------------------------------------------------------------
//  LIBERDADE FINANCEIRA
// ---------------------------------------------------------------------
function renderLiberdade() {
  const box = $("#liberdade-card");
  const custo = media([1, 2, 3].map((i) => totaisDoMes(somarMes(mesDeHoje(), -i))[1]).filter((v) => v > 0));
  if (!custo) { box.innerHTML = `<p class="vazio">Depois de um mês de lançamentos, aparece aqui quanto tempo você aguentaria sem salário.</p>`; return; }
  const pl = patrimonioEm(hojeISO()).liquido;
  const meses = Math.max(0, pl / custo);
  const numero = custo * 300; // regra dos 4%: 25 anos do custo anual
  const pct = Math.max(0, Math.min(100, (pl / numero) * 100));
  const aporte = Number(estado.cfg.guardarMensal) || Math.max(0, media([1, 2, 3].map((i) => { const [r, d] = totaisDoMes(somarMes(mesDeHoje(), -i)); return r - d; })));
  const r = 0.005; // ~6% ao ano acima da inflação
  let anos = null;
  if (pl >= numero) anos = 0;
  else if (aporte > 0) anos = Math.log((numero * r + aporte) / (Math.max(0, pl) * r + aporte)) / Math.log(1 + r) / 12;
  const marcos = [[1, "1 mês"], [6, "6 meses (reserva)"], [12, "1 ano"], [60, "5 anos"]];
  box.innerHTML = `<div class="card-topo"><h2>${ic("sunrise")} Liberdade financeira</h2><span class="sub">Custo de vida médio: ${fmt(custo)} por mês</span></div>
    <div class="liberdade">
      <div class="grid gap-1"><span class="sub">Sem salário, você aguentaria</span>
        <strong class="liberdade-num">${meses >= 1 ? plural(Math.floor(meses), "mês", "meses") : `${Math.round(meses * 30)} dias`}</strong>
        <div class="flex flex-wrap gap-2 mt-2">${marcos.map(([m, t]) => `<span class="badge ${meses >= m ? "verde" : "cinza"}">${ic(meses >= m ? "circle-check" : "circle")}${t}</span>`).join("")}</div></div>
      <div class="grid gap-2"><span class="sub">Número da independência (o dinheiro investido que pagaria seu custo de vida para sempre)</span>
        <strong style="font-size:22px;font-weight:800">${fmt(numero)}</strong>
        <div class="barra verde"><div style="width:${pct}%"></div></div>
        <span class="sub">${pct.toFixed(1).replace(".", ",")}% do caminho${anos === null ? "" : anos === 0 ? " · você chegou lá!" : ` · guardando ${fmt(aporte)} por mês (rendendo uns 6% ao ano acima da inflação), chega lá em uns ${Math.ceil(anos)} anos`}</span></div>
    </div>`;
}

// ---------------------------------------------------------------------
//  CONFERIR SALDO COM O BANCO
// ---------------------------------------------------------------------
function abrirConferir(id) {
  const c = contaPorId(id);
  if (!c) return;
  const atual = saldoConta(id);
  abrirForm({
    titulo: `Conferir saldo de ${c.nome}`,
    texto: `<p>No site, o saldo está em <b>${brl.format(atual)}</b>. Abra o app do banco e digite o saldo de agora.${c.conferidoEm ? ` Última conferência: ${dataBR(c.conferidoEm)}.` : ""}</p>`,
    ok: "Conferir",
    campos: [{ name: "real", label: "Saldo real no banco hoje (R$)", type: "number", step: "0.01", value: "", required: true }],
    aoSalvar: async (v) => {
      const dif = arred(v.real - atual);
      c.conferidoEm = hojeISO();
      if (Math.abs(dif) >= 0.01) {
        await estado.store.adicionarVarios([{ tipo: "ajuste", sentido: dif > 0 ? "+" : "-", descricao: "Ajuste de saldo (conferência)", valor: Math.abs(dif), data: hojeISO(),
          mes: mesDeHoje(), contaId: id, categoria: null, subcategoria: null, destinoId: null, pago: true, fatura: null,
          obs: `Site mostrava ${brl.format(atual)}; banco mostrava ${brl.format(v.real)}` }]);
        await salvarCfg(`Diferença de ${fmt(Math.abs(dif))} ajustada. Agora bate com o banco.`);
      } else await salvarCfg("Saldo confere com o banco");
    }
  });
}

// ---------------------------------------------------------------------
//  METAS DO ANO (secretas: só você vê até a revelação)
// ---------------------------------------------------------------------
const anoPadraoMetas = () => { const [y, m] = partes(mesDeHoje()); return m === 12 ? y + 1 : y; };
const qtdMetasCasal = (uid, ano) => Number(estado.casal?.metasAnoQtd?.[`${uid}_${ano}`]) || 0;
// Em dezembro a tela do casal mostra o ano que está sendo revelado; no resto do ano, o ano corrente
function anoRevelacao() {
  const [y, m] = partes(mesDeHoje());
  if (m !== 12) return y;
  const temAlgo = qtdSecretas(y) > 0 ||
    (estado.casal?.membros || []).some((u) => qtdMetasCasal(u, y) > 0) ||
    (estado.casalDados?.revelacoes || []).some((r) => Number(r.ano) === y);
  return temAlgo ? y : y + 1;
}
const dataRevelacao = (ano) => (estado.casal?.revelacaoEm && estado.casal.revelacaoEm.startsWith(String(ano)) ? estado.casal.revelacaoEm : `${ano}-12-27`);
function progressoMetaAno(a) {
  if (a.tipo === "concluir") return a.feito ? 100 : 0;
  let atual = Number(a.atual) || 0;
  if (a.tipo === "dinheiro" && a.metaId) atual = Number(estado.cfg.metas.find((m) => m.id === a.metaId)?.guardado) || 0;
  return Number(a.alvo) ? Math.min(100, (atual / Number(a.alvo)) * 100) : 0;
}
const valorAtualMetaAno = (a) => (a.tipo === "dinheiro" && a.metaId ? Number(estado.cfg.metas.find((m) => m.id === a.metaId)?.guardado) || 0 : Number(a.atual) || 0);

function renderMetasAno() {
  estado.anoMetas ??= anoPadraoMetas();
  const ano = estado.anoMetas;
  $("#ano-metas").textContent = ano;
  const rev = dataRevelacao(ano);
  const dias = diasEntre(hojeISO(), rev);
  $("#metas-ano-sub").innerHTML = `${ic("lock")} Só você vê. ${dias > 0 ? `Revelação em ${dataBR(rev)} (faltam ${plural(dias, "dia", "dias")}).` : "Já pode revelar em Nós dois."}`;
  const lista = (estado.cfg.metasAno || []).filter((a) => Number(a.ano) === ano);
  $("#lista-metas-ano").innerHTML = lista.map((a) => {
    const pct = progressoMetaAno(a);
    const atual = valorAtualMetaAno(a);
    const tipoTxt = { dinheiro: "Dinheiro", numero: "Número", concluir: "Fazer" }[a.tipo];
    return `<div class="card-conta meta-ano">
      <div class="topo-card"><span class="ic-cat ${pct >= 100 ? "verde" : "roxo"}">${ic(pct >= 100 ? "trophy" : a.tipo === "dinheiro" ? "piggy-bank" : a.tipo === "numero" ? "hash" : "flag")}</span>
        <div class="ident"><span class="nome">${esc(a.titulo)}</span><span class="tipo">${tipoTxt}${a.metaId ? " · ligada a uma meta" : ""}</span></div>
        <span class="badge ${pct >= 100 ? "verde" : "cinza"}">${a.tipo === "concluir" ? (a.feito ? "Feito" : "A fazer") : `${Math.round(pct)}%`}</span></div>
      ${a.tipo === "concluir" ? "" : `<span class="grande">${a.tipo === "dinheiro" ? fmt(atual) : `${atual} <span class="sub">${esc(a.unidade || "")}</span>`} <span class="sub">de ${a.tipo === "dinheiro" ? fmt(a.alvo) : a.alvo}</span></span>
      <div class="barra verde"><div style="width:${pct}%"></div></div>`}
      ${a.obs ? `<span class="sub">${esc(a.obs)}</span>` : ""}
      <div class="botoes">
        ${a.tipo === "concluir" ? `<button class="btn ${a.feito ? "btn-secundario" : "btn-primario"} btn-pequeno" data-ano-feito="${a.id}">${ic(a.feito ? "rotate-ccw" : "check")}${a.feito ? "Desmarcar" : "Consegui!"}</button>`
          : a.metaId ? "" : `<button class="btn btn-primario btn-pequeno" data-ano-progresso="${a.id}">${ic("plus")}Registrar progresso</button>`}
        <button class="btn btn-secundario btn-pequeno" data-ano-editar="${a.id}">${ic("pencil")}Editar</button>
      </div>
    </div>`;
  }).join("") || `<div class="card-vazio">${ic("sparkles")}Crie suas metas para ${ano}: juntar um valor, ler livros, tirar a carteira... Ninguém vê até o dia da revelação.</div>`;
}

function abrirMetaAno(id) {
  const a = id ? estado.cfg.metasAno.find((x) => x.id === id) : null;
  const ano = a?.ano || estado.anoMetas || anoPadraoMetas();
  abrirForm({
    titulo: a ? "Editar meta do ano" : `Nova meta para ${ano}`,
    texto: `<p>${ic("lock")} Só você vê esta meta. No dia da revelação você escolhe mostrar para a pessoa do seu espaço do casal.</p>`,
    campos: [
      { name: "titulo", label: "Meta", value: a?.titulo, required: true, placeholder: "Ex.: Juntar R$ 10 mil, ler 12 livros", maxlength: 80 },
      { name: "tipo", label: "Tipo", type: "select", value: a?.tipo || "dinheiro", options: [
        { value: "dinheiro", label: "Juntar dinheiro" }, { value: "numero", label: "Chegar num número (livros, km, dias...)" }, { value: "concluir", label: "Fazer uma coisa (sim ou não)" }] },
      { name: "alvo", label: "Alvo", type: "number", step: "0.01", min: 0, value: a?.alvo },
      { name: "unidade", label: "Unidade (opcional)", value: a?.unidade, placeholder: "livros, km, dias", maxlength: 20 },
      { name: "metaId", label: "Acompanhar automaticamente pela meta", type: "select", value: a?.metaId || "",
        options: [{ value: "", label: "Não, eu atualizo à mão" }, ...estado.cfg.metas.map((m) => ({ value: m.id, label: m.nome }))] },
      { name: "obs", label: "Por que essa meta importa (opcional)", type: "textarea", value: a?.obs, maxlength: 200 }
    ],
    aoMudar: (f) => {
      const t = f.elements.tipo.value;
      f.querySelector('[data-campo="alvo"]').hidden = t === "concluir";
      f.querySelector('[data-campo="unidade"]').hidden = t !== "numero";
      f.querySelector('[data-campo="metaId"]').hidden = t !== "dinheiro";
    },
    aoExcluir: a ? async () => { estado.cfg.metasAno = estado.cfg.metasAno.filter((x) => x.id !== a.id); await salvarCfg("Meta excluída"); contarMetasNoCasal(); } : null,
    aoSalvar: async (v) => {
      if (v.tipo !== "concluir" && !(v.alvo > 0)) { toast("Coloque o alvo da meta."); return false; }
      const dados = { titulo: v.titulo, tipo: v.tipo, alvo: v.alvo || 0, unidade: v.tipo === "numero" ? v.unidade : "", metaId: v.tipo === "dinheiro" ? v.metaId : "", obs: v.obs };
      if (a) Object.assign(a, dados); else estado.cfg.metasAno.push({ id: novoId(), ano, atual: 0, feito: false, ...dados });
      await salvarCfg("Meta salva (só você vê)");
      contarMetasNoCasal();
    }
  });
}

function progressoManualMetaAno(id) {
  const a = estado.cfg.metasAno.find((x) => x.id === id);
  if (!a) return;
  abrirForm({
    titulo: a.titulo, ok: "Salvar",
    campos: [{ name: "atual", label: a.tipo === "dinheiro" ? "Quanto já juntou (R$)" : `Quanto já tem${a.unidade ? ` (${a.unidade})` : ""}`, type: "number", step: "0.01", min: 0, value: a.atual || 0, required: true }],
    aoSalvar: async (v) => { a.atual = v.atual; await salvarCfg(progressoMetaAno(a) >= 100 ? "Meta atingida!" : "Progresso salvo"); }
  });
}

// Conta quantas metas cada um tem (só o número vai para o espaço do casal)
const saudeSecretas = (ano) => (estado.cfg.saude || []).filter((m) => m.visibilidade === "secreta" && Number(m.ano) === ano);
const qtdSecretas = (ano) => (estado.cfg.metasAno || []).filter((a) => Number(a.ano) === ano).length + saudeSecretas(ano).length;
function contarMetasNoCasal() {
  if (!estado.casal || !estado.cfg.casalId) return;
  // só a QUANTIDADE de metas vai para o espaço do casal; o conteúdo fica só com você até a revelação
  const mudou = {};
  const anos = new Set([partes(mesDeHoje())[0], anoPadraoMetas(), ...(estado.cfg.metasAno || []).map((a) => Number(a.ano)), ...(estado.cfg.saude || []).filter((m) => m.ano).map((m) => Number(m.ano))]);
  for (const ano of anos) {
    const qtd = qtdSecretas(ano);
    if (qtdMetasCasal(meuUid(), ano) !== qtd) mudou[`metasAnoQtd.${meuUid()}_${ano}`] = qtd;
  }
  if (Object.keys(mudou).length) estado.store.casal.atualizarEspaco(estado.cfg.casalId, mudou).catch(() => {});
}

// ---------------------------------------------------------------------
//  IMPORTAR FATURA OU EXTRATO (PDF, OFX, CSV) — com parcelas e categorias
// ---------------------------------------------------------------------
const dlgImp = $("#dlg-importar");
let imp = null;
const RE_TAXA = /iof|anuidade|juros|encargo|multa|tarifa|seguro (fatura|cartao)|rotativo/;
const RE_PAGAMENTO = /pagamento|pgto|pagto|pag fatura|credito de pagamento|pagamento recebido/;
const RE_ANTECIPACAO = /pagamento com saldo|pagto com saldo|antecipa(cao|do)|pagamento antecipado|pagamento parcial/;

function faturaSugerida(c) {
  const aberta = calcFatura(c, hojeISO());
  const fechada = somarMes(aberta, -1);
  return hojeISO() <= vencimentoFatura(c, fechada) ? fechada : aberta;
}

function abrirImportar(contaId = null) {
  if (!contas().length) { toast("Cadastre uma conta ou cartão primeiro."); return; }
  const conta = contaPorId(contaId) || cartoes().find((c) => !c.dono) || contas()[0];
  imp = { contaId: conta.id, fatura: conta.tipo === "cartao" ? faturaSugerida(conta) : "", linhas: [], arquivo: null };
  passoImportar1();
  dlgImp.showModal();
  icones();
}

function passoImportar1() {
  $("#imp-titulo").textContent = "Importar fatura ou extrato";
  const conta = contaPorId(imp.contaId);
  const cartao = conta?.tipo === "cartao";
  const opcFatura = cartao ? Array.from({ length: 6 }, (_, i) => somarMes(faturaSugerida(conta), i - 3))
    .map((f) => `<option value="${f}" ${f === imp.fatura ? "selected" : ""}>${nomeMes(f)} · vence ${dataBR(vencimentoFatura(conta, f))}</option>`).join("") : "";
  $("#imp-conteudo").innerHTML = `
    <p class="sub">Funciona com o <b>PDF da fatura</b>, com a <b>planilha Excel</b> da fatura aberta (Itaú e outros) e com os arquivos <b>OFX</b> e <b>CSV</b> que o banco deixa baixar. O site lê tudo, sugere as categorias, pega as parcelas e mostra uma prévia antes de salvar.</p>
    <div class="gen-campos">
      <label class="campo">Conta ou cartão
        <select id="imp-conta">${contas().map((c) => `<option value="${c.id}" ${c.id === imp.contaId ? "selected" : ""}>${esc(c.nome)}${c.tipo === "cartao" ? " (cartão)" : ""}</option>`).join("")}</select></label>
      ${cartao ? `<label class="campo">Esta é a fatura de
        <select id="imp-fatura">${opcFatura}</select><span class="ajuda">Tudo o que estiver no arquivo entra nesta fatura, do jeito que o banco cobrou.</span></label>` : ""}
      <label class="campo">Arquivo
        <input type="file" id="imp-arquivo" accept=".pdf,.xlsx,.xls,.ofx,.csv,.txt,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"></label>
      <label class="campo">Senha do PDF (só se tiver)
        <input type="password" id="imp-senha" autocomplete="off" placeholder="Ex.: primeiros números do CPF"><span class="ajuda">A senha só é usada para abrir o arquivo aqui no seu navegador. Ela não é salva.</span></label>
      ${cartao ? `<label class="campo">Total da fatura no banco (opcional)
        <input type="number" id="imp-total" step="0.01" inputmode="decimal" placeholder="Para conferir se o site leu tudo"></label>` : ""}
    </div>
    <p id="imp-erro" class="erro" hidden></p>
    <div class="dlg-acoes"><button class="btn btn-secundario" data-fechar-dlg>Cancelar</button>
      <button class="btn btn-primario" id="imp-ler">${ic("scan-text")}<span>Ler arquivo</span></button></div>`;
  icones();
  $("#imp-conta").onchange = (e) => {
    imp.contaId = e.target.value;
    const c = contaPorId(imp.contaId);
    imp.fatura = c.tipo === "cartao" ? faturaSugerida(c) : "";
    passoImportar1();
  };
  if ($("#imp-fatura")) $("#imp-fatura").onchange = (e) => (imp.fatura = e.target.value);
  $("#imp-ler").onclick = async () => {
    const arq = $("#imp-arquivo").files[0];
    const erro = $("#imp-erro");
    erro.hidden = true;
    if (!arq) { erro.textContent = "Escolha o arquivo da fatura ou do extrato."; erro.hidden = false; return; }
    imp.totalBanco = parseFloat($("#imp-total")?.value) || 0;
    const botao = $("#imp-ler");
    botao.disabled = true;
    botao.innerHTML = `<span class="spinner" style="width:16px;height:16px;border-width:2px"></span><span>Lendo...</span>`;
    try {
      await analisarImportacao(arq, $("#imp-senha").value);
      passoImportar2();
    } catch (e) {
      console.error(e);
      erro.textContent = e.message || "Não consegui ler esse arquivo.";
      erro.hidden = false;
      if (e.code === "pdf-senha") $("#imp-senha").focus();
      botao.disabled = false;
      botao.innerHTML = `${ic("scan-text")}<span>Ler arquivo</span>`;
      icones();
    }
  };
}

// O que veio de importação (e não foi lançado à mão)
const ehImportado = (l) => !!(l.importado || l.projetada || l.antecipacao || (l.importId && !l.conferidoImport));
// "PIX ENVIADO DES: RAFAEL RAIMUNDO WENZE" — dinheiro entre contas da mesma pessoa
const RE_EMPRESTIMO_PARC = /parcela credito pessoal|parc(ela)? (de )?emprest|financiamento|consorcio|amortiz|bx\.?ant\.?financ|liquidacao (antecipada|contrato)/;
const RE_EMPRESTIMO_ENTRADA = /^(emprestimo pessoal|credito pessoal|liberacao (de )?credito|credito consignado|emprestimo consignado)/;
function nomesDono() {
  const limpa = (t) => semAcento(t).split(/\s+/).filter((p) => p.length >= 3 && !["dos", "das", "de", "da", "do"].includes(p));
  return [limpa(imp.metaArquivo?.nome || ""), limpa(estado.usuario?.nome || "")].filter((n) => n.length >= 2);
}
function ehEntreContas(descricao) {
  const m = semAcento(descricao).match(/\b(rem|des|de|para):\s*(.+)$/);
  if (!m) return false;
  const outro = m[2].split(/\s+/).filter((p) => p.length >= 3);
  if (outro.length < 2) return false;
  return nomesDono().some((dono) => outro[0] === dono[0] &&
    outro.slice(1).some((p) => dono.slice(1).some((q) => p.slice(0, 4) === q.slice(0, 4))));
}
function mesesDepois(data, n) {
  const [y, m, d] = partes(data);
  return diaNoMes(somarMes(`${y}-${String(m).padStart(2, "0")}`, n), d);
}

async function analisarImportacao(arquivo, senha) {
  const conta = contaPorId(imp.contaId);
  const cartao = conta.tipo === "cartao";
  let lista = await lerExtrato(arquivo, { faturaMes: cartao ? imp.fatura : "", senha });
  imp.metaArquivo = lista.meta || {};
  if (cartao && imp.metaArquivo.tipo === "extrato")
    throw new Error(`Este arquivo é o extrato de uma conta (tem a coluna Saldo), não fatura de cartão. Escolha uma conta bancária em vez do cartão ${conta.nome}. Se ainda não tiver essa conta no site, crie em Contas e cartões > Nova conta.`);
  if (cartao && !imp.totalBanco && imp.metaArquivo.total) imp.totalBanco = imp.metaArquivo.total;
  // a planilha diz de qual fatura ela é: usa essa, mesmo que outra estivesse escolhida
  imp.faturaTrocada = null;
  if (cartao && imp.metaArquivo.faturaMes && imp.metaArquivo.faturaMes !== imp.fatura) {
    imp.faturaTrocada = imp.fatura;
    imp.fatura = imp.metaArquivo.faturaMes;
    lista = await lerExtrato(arquivo, { faturaMes: imp.fatura, senha });
    lista.meta = imp.metaArquivo;
  }
  if (!cartao && lista.some((b) => RE_EMPRESTIMO_PARC.test(semAcento(b.descricao)))) garantirCategoria("Empréstimos e dívidas");
  if (!cartao && lista.some((b) => b.valor > 0 && RE_EMPRESTIMO_ENTRADA.test(semAcento(b.descricao)))) garantirCategoria("Empréstimo recebido", "receita");
  // em alguns arquivos de cartão as compras vêm positivas: a maioria das linhas é compra
  if (cartao && lista.filter((b) => b.valor > 0).length > lista.filter((b) => b.valor < 0).length) lista = lista.map((b) => ({ ...b, valor: -b.valor }));

  const existentes = new Set([...estado.tudo, ...estado.lixeira.filter((l) => !l.resetImport)].map((l) => l.importId).filter(Boolean));
  const idsDoArquivo = new Set(lista.map((b) => b.importId));
  const usados = new Set();
  const linhas = [];
  for (const b of lista) {
    const L = { b, incluir: true, estado: "novo", futuras: [], par: null };
    const bruto = semAcento(b.descricao);
    if (cartao) {
      L.tipo = "despesa";
      L.valor = arred(-b.valor);                  // compra positiva, estorno negativo
      if (b.valor > 0) {
        if (RE_ANTECIPACAO.test(bruto)) { L.estado = "antecipacao"; L.tipo = "transferencia"; L.valor = arred(Math.abs(b.valor)); }
        else if (RE_PAGAMENTO.test(bruto)) { L.estado = "pagamento"; L.incluir = false; }
        else L.estorno = true;
      }
    } else {
      L.tipo = b.valor < 0 ? "despesa" : "receita";
      L.valor = arred(Math.abs(b.valor));
      if (ehEntreContas(b.descricao)) { L.tipo = "transferencia"; L.entreContas = b.valor < 0 ? "saida" : "entrada"; }
    }
    if (existentes.has(b.importId)) { L.estado = "importado"; L.incluir = false; }
    if (L.entreContas) {
      // transferência entre contas suas: já existe (lançada à mão ou vinda do extrato da outra conta)?
      const par = L.estado === "novo" && estado.tudo.find((l) => l.tipo === "transferencia" && !usados.has(l.id) && (l.contaId === conta.id || l.destinoId === conta.id) &&
        (!l.importId || !idsDoArquivo.has(l.importId)) && Math.abs(Number(l.valor) - L.valor) < 0.01 && Math.abs(diasEntre(l.data, b.data)) <= 3);
      if (par) { usados.add(par.id); L.par = par; L.estado = "conferir"; }
      Object.assign(L, { categoria: null, subcategoria: null, catOriginal: "|", parcela: null, base: b.descricao, futuras: [] });
      linhas.push(L);
      continue;
    }
    if (L.estado === "antecipacao" || (L.tipo === "transferencia" && L.estado === "importado")) {
      // já registrada (por outro arquivo da mesma fatura)? mesmo dia e mesmo valor
      const ja = L.estado === "antecipacao" && estado.tudo.find((l) => l.tipo === "transferencia" && l.antecipacao && l.destinoId === conta.id && l.fatura === imp.fatura &&
        !usados.has(l.id) && Math.abs(Number(l.valor) - L.valor) < 0.01 && l.data === b.data);
      if (ja) { usados.add(ja.id); L.estado = "importado"; L.incluir = false; }
      Object.assign(L, { categoria: null, subcategoria: null, catOriginal: "|", parcela: null, base: b.descricao, futuras: [] });
      linhas.push(L);
      continue;
    }
    // na conta corrente só é parcela o que diz "PARC" (o "04/11" no fim de um PIX é a data)
    L.parcela = !L.estorno && (cartao || /\bparc/i.test(b.descricao)) ? detectarParcela(b.descricao) : null;
    L.base = L.parcela ? L.parcela.base : b.descricao;
    const sug = !cartao && L.tipo === "despesa" && RE_EMPRESTIMO_PARC.test(bruto) && estado.cfg.despesa.includes("Empréstimos e dívidas")
      ? { categoria: "Empréstimos e dívidas", subcategoria: null, fonte: "empréstimo" }
      : !cartao && L.tipo === "receita" && RE_EMPRESTIMO_ENTRADA.test(bruto) && estado.cfg.receita.includes("Empréstimo recebido")
      ? { categoria: "Empréstimo recebido", subcategoria: null, fonte: "empréstimo" }
      : RE_TAXA.test(bruto) && estado.cfg.despesa.includes("Impostos e taxas") && L.tipo === "despesa"
      ? { categoria: "Impostos e taxas", subcategoria: null, fonte: "taxa" } : sugerirCategoria(L.base, L.tipo);
    L.emprestimoEntrada = !cartao && L.tipo === "receita" && RE_EMPRESTIMO_ENTRADA.test(bruto);
    Object.assign(L, { categoria: sug.categoria, subcategoria: sug.subcategoria, fonte: sug.fonte, catOriginal: sug.categoria + "|" + (sug.subcategoria || "") });
    L.taxa = RE_TAXA.test(bruto);

    if (L.estado === "novo") {
      const P = L.parcela;
      // parcela projetada: casa pelo número da parcela e pela loja, mesmo com centavos de diferença (o banco ajusta a última, por exemplo)
      const parcelaProjetada = P && cartao && estado.tudo.find((l) => !l.importId && !usados.has(l.id) && l.contaId === conta.id && l.tipo === L.tipo &&
        l.fatura === imp.fatura && l.projetada && l.parcela === `${P.k}/${P.n}` && normDesc(l.descricao).slice(0, 10) === normDesc(P.base).slice(0, 10) &&
        Math.abs(Number(l.valor) - L.valor) <= Math.max(1, L.valor * 0.03));
      const par = parcelaProjetada || estado.tudo.find((l) => !l.importId && !usados.has(l.id) && l.contaId === conta.id && l.tipo === L.tipo &&
        Math.abs(Math.abs(Number(l.valor)) - Math.abs(L.valor)) < 0.05 &&
        (cartao
          ? l.fatura === imp.fatura && (P ? l.parcela === `${P.k}/${P.n}` || normDesc(l.descricao) === normDesc(P.base) : Math.abs(diasEntre(l.data, b.data)) <= 5 || normDesc(l.descricao) === normDesc(L.base))
          : Math.abs(diasEntre(l.data, b.data)) <= 3));
      // veio antes por outro arquivo (ex.: planilha da fatura aberta e depois o PDF da fatura fechada)
      const doutroArquivo = !par && cartao && estado.tudo.find((l) => l.importId && !idsDoArquivo.has(l.importId) && !usados.has(l.id) &&
        l.contaId === conta.id && l.tipo === L.tipo && l.fatura === imp.fatura && Math.abs(Number(l.valor) - L.valor) < 0.01 &&
        (P ? l.parcela === `${P.k}/${P.n}` : Math.abs(diasEntre(l.data, b.data)) <= 2));
      if (par) { usados.add(par.id); L.par = par; L.estado = "conferir"; }
      else if (doutroArquivo) { usados.add(doutroArquivo.id); L.par = doutroArquivo; L.estado = "conferir"; }
    }
    if (cartao && L.parcela && L.parcela.k < L.parcela.n && L.estado !== "pagamento") {
      const { k, n, base } = L.parcela;
      for (let j = k + 1; j <= n; j++) {
        const fat = somarMes(imp.fatura, j - k);
        const ja = estado.tudo.some((l) => l.contaId === conta.id && l.fatura === fat && Math.abs(Number(l.valor) - L.valor) <= Math.max(0.05, L.valor * 0.03) &&
          (l.parcela === `${j}/${n}` || normDesc(l.descricao) === normDesc(base)));
        if (!ja) L.futuras.push({ j, fat });
      }
    }
    linhas.push(L);
  }
  // conta corrente: parcelas de empréstimo projetadas a partir da ÚLTIMA parcela de cada contrato,
  // e só se o contrato não foi quitado (BX.ANT / AMORTIZ. SALDO / LIQUIDAÇÃO no mesmo extrato)
  if (!cartao) {
    const quitados = new Set(lista.filter((b) => /amortiz|bx\.?ant|liquidacao|quitacao/.test(semAcento(b.descricao)))
      .map((b) => (semAcento(b.descricao).match(/contr\.?\s*(\d{5,})/) || [])[1]).filter(Boolean));
    const ultimaData = lista.reduce((m, b) => (b.data > m ? b.data : m), "");
    const ultimas = {};
    for (const L of linhas) {
      if (!L.parcela || L.tipo !== "despesa") continue;
      const chave = normDesc(L.parcela.base);
      if (!ultimas[chave] || L.parcela.k > ultimas[chave].parcela.k) ultimas[chave] = L;
    }
    for (const L of Object.values(ultimas)) {
      const { k, n, base } = L.parcela;
      const contrato = (semAcento(base).match(/contr\.?\s*(\d{5,})/) || [])[1];
      if (contrato && quitados.has(contrato)) { L.quitado = true; continue; }
      if (k >= n || diasEntre(L.b.data, ultimaData) > 40) continue;      // já acabou, ou parou de aparecer no extrato
      for (let j = k + 1; j <= n; j++) {
        const data = mesesDepois(L.b.data, j - k);
        const ja = estado.tudo.some((l) => l.contaId === conta.id && l.tipo === "despesa" && Math.abs(Number(l.valor) - L.valor) <= Math.max(0.05, L.valor * 0.03) &&
          (l.parcela === `${j}/${n}` || (normDesc(l.descricao) === normDesc(base) && l.data.slice(0, 7) === data.slice(0, 7))));
        if (!ja) L.futuras.push({ j, data });
      }
    }
  }
  const vistos = {};
  linhas.forEach((L) => { L.chave = `${L.b.data}|${L.valor}|${normDesc(L.b.descricao)}`; vistos[L.chave] = (vistos[L.chave] || 0) + 1; });
  linhas.forEach((L) => (L.duplicada = vistos[L.chave] > 1));
  imp.linhas = linhas;
  imp.cartao = cartao;
  imp.totalArquivo = cartao ? arred(linhas.filter((x) => x.tipo === "despesa" && x.estado !== "pagamento").reduce((t, x) => t + x.valor, 0)) : 0;
  imp.antecipado = cartao ? arred(linhas.filter((x) => x.tipo === "transferencia").reduce((t, x) => t + x.valor, 0)) : 0;
  imp.contaAntecipacao ??= contasCaixa().find((c) => c.tipo === "banco")?.id || contasCaixa()[0]?.id;
  // conta do outro lado das transferências entre contas suas
  imp.contaOutra ??= (contasCaixa().find((c) => c.id !== conta.id && c.tipo === "banco") || contasCaixa().find((c) => c.id !== conta.id))?.id || "__nao";
  imp.desde = linhas.reduce((m, x) => (!m || x.b.data < m ? x.b.data : m), "");
  // lançados no site nesta fatura que não vieram no arquivo do banco
  // (o valor único "Fatura ITAU" que veio do app antigo já vem marcado: as compras de verdade entram no lugar dele)
  const ehValorUnico = (l) => /^fatura\b/i.test(l.descricao || "") || /valor total/i.test(l.obs || "");
  imp.sobrando = cartao && linhas.length
    ? estado.tudo.filter((l) => l.contaId === conta.id && l.fatura === imp.fatura && l.tipo === "despesa" && !usados.has(l.id) && (!l.importId || !idsDoArquivo.has(l.importId)))
        .map((l) => ({ l, lixeira: ehValorUnico(l), valorUnico: ehValorUnico(l) }))
    : [];
}

function opcoesCategoriaImp(tipo, atual) {
  const subs = estado.cfg.subcategorias || {};
  return (estado.cfg[tipo] || []).map((c) =>
    `<option value="${esc(c)}|" ${atual === c + "|" ? "selected" : ""}>${esc(c)}</option>` +
    (subs[c] || []).map((s) => `<option value="${esc(c)}|${esc(s)}" ${atual === `${c}|${s}` ? "selected" : ""}>&nbsp;&nbsp;${esc(c)} › ${esc(s)}</option>`).join("")).join("");
}

function passoImportar2() {
  const conta = contaPorId(imp.contaId);
  const L = imp.linhas;
  const contaveis = L.filter((x) => x.estado !== "pagamento");
  const totalLido = arred(soma(contaveis.filter((x) => x.tipo === "despesa").map((x) => ({ valor: x.valor }))));
  const liquido = arred(totalLido - (imp.antecipado || 0));
  const parcelados = L.filter((x) => x.parcela && x.incluir);
  const futuras = parcelados.filter((x) => x.estado === "novo").reduce((t, x) => t + x.futuras.length, 0);
  const jaNoSite = L.filter((x) => x.estado === "conferir" || x.estado === "importado").length;
  // o banco pode mostrar o total das compras ou o que falta pagar (compras menos antecipações): vale qualquer um
  const dif = imp.totalBanco ? (Math.abs(imp.totalBanco - liquido) < 0.05 ? 0 : arred(imp.totalBanco - totalLido)) : null;
  $("#imp-titulo").textContent = imp.cartao ? `Fatura ${conta.nome} · ${nomeMes(imp.fatura)}` : `Extrato ${conta.nome}`;
  const badge = (x) => [
    x.estado === "conferir" ? `<span class="badge verde">${ic("check")}já lançado, vou só conferir</span>` : "",
    x.estado === "importado" ? `<span class="badge cinza">já importado antes</span>` : "",
    x.estado === "pagamento" ? `<span class="badge cinza">pagamento da fatura anterior (fica de fora)</span>` : "",
    x.estado === "antecipacao" ? `<span class="badge azul">${ic("arrow-left-right")}pagamento com saldo: já saiu da conta e abate a fatura</span>` : "",
    x.entreContas ? `<span class="badge azul">${ic("arrow-left-right")}entre suas contas (${x.entreContas === "saida" ? "saiu" : "entrou"})</span>` : "",
    x.quitado ? `<span class="badge verde">${ic("circle-check")}contrato quitado: sem parcelas futuras</span>` : "",
    x.emprestimoEntrada ? `<span class="badge amarelo">${ic("landmark")}empréstimo recebido: cadastre em Dívidas</span>` : "",
    x.parcela ? `<span class="badge roxo">${ic("layers")}parcela ${x.parcela.k}/${x.parcela.n}${x.futuras.length ? ` · cria mais ${x.futuras.length}${imp.cartao ? "" : `, até ${dataBR(x.futuras[x.futuras.length - 1].data)}`}` : ""}</span>` : "",
    x.estorno ? `<span class="badge verde">estorno</span>` : "",
    x.taxa ? `<span class="badge amarelo">${ic("triangle-alert")}taxa ou juros</span>` : "",
    x.duplicada ? `<span class="badge amarelo">aparece repetida</span>` : ""
  ].join("");
  $("#imp-conteudo").innerHTML = `
    <div class="mini-cards">
      <div class="mini-card"><span class="rotulo">Lançamentos lidos</span><strong>${L.length}</strong><span class="sub">${L.filter((x) => x.incluir).length} marcados para entrar</span></div>
      <div class="mini-card"><span class="rotulo">${imp.cartao ? "Total da fatura lido" : "Saídas (sem transferências)"}</span><strong>${fmt(totalLido)}</strong>
        <span class="sub ${dif === null ? "" : Math.abs(dif) < 0.05 ? "positivo" : "negativo"}">${dif === null ? "confira com o banco" : Math.abs(dif) < 0.05 ? "bate com o total do banco" : `diferença de ${fmt(Math.abs(dif))} para o banco`}</span></div>
      <div class="mini-card"><span class="rotulo">${imp.cartao ? "Compras parceladas" : "Parcelas de empréstimo"}</span><strong>${parcelados.length}</strong><span class="sub">${futuras ? `+${futuras} parcelas futuras` : imp.cartao ? "nenhuma parcela nova" : L.some((x) => x.quitado) ? "contratos quitados, nada a projetar" : "nenhuma parcela futura"}</span></div>
      <div class="mini-card"><span class="rotulo">Já estavam no site</span><strong>${jaNoSite}</strong><span class="sub">sem duplicar</span></div>
      ${imp.antecipado > 0 ? `<div class="mini-card"><span class="rotulo">Já antecipado</span><strong>${fmt(imp.antecipado)}</strong><span class="sub">falta pagar ${fmt(Math.max(0, liquido))}</span></div>` : ""}
    </div>
    ${!imp.cartao ? `<div class="imp-opcoes">
      <label class="campo">Importar a partir de<input type="date" id="imp-desde" value="${imp.desde}"></label>
      ${L.some((x) => x.entreContas) ? `<label class="campo">PIX entre suas contas: a outra conta é
        <select id="imp-conta-outra">${contasCaixa().filter((c) => c.id !== conta.id).map((c) => `<option value="${c.id}" ${c.id === imp.contaOutra ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}
          <option value="__nao" ${imp.contaOutra === "__nao" ? "selected" : ""}>Não são minhas: lançar como receita e despesa</option></select></label>` : ""}
    </div>
    ${imp.metaArquivo?.saldoFinal != null ? `<label class="check" style="margin-bottom:12px"><input type="checkbox" id="imp-saldo" checked> <span>Acertar o saldo de ${esc(conta.nome)} para <b>${fmt(imp.metaArquivo.saldoFinal)}</b>, que é o saldo do extrato em ${dataBR(imp.metaArquivo.dataSaldo)}</span></label>` : ""}` : ""}
    ${L.some((x) => x.estado === "antecipacao") ? `<label class="campo" style="max-width:420px;margin-bottom:12px">As antecipações ("pagamento com saldo") saíram da conta
      <select id="imp-conta-antecipacao">${contasCaixa().map((c) => `<option value="${c.id}" ${c.id === imp.contaAntecipacao ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>` : ""}
    ${imp.faturaTrocada ? `<p class="aviso" style="margin:0 0 12px">${ic("info")}<span>A planilha é da fatura de <b>${nomeMes(imp.fatura)}</b> (estava escolhida ${nomeMes(imp.faturaTrocada)}). Vou importar na fatura certa.</span></p>` : ""}
    ${dif !== null && Math.abs(dif) >= 0.05 ? `<p class="aviso" style="margin:0 0 12px">${ic("triangle-alert")}<span>O total lido não bate com o banco. Pode ser uma linha que o PDF quebrou ou um encargo. Confira a lista antes de importar.</span></p>` : ""}
    <div class="imp-tabela">${L.map((x, i) => `
      <div class="imp-linha ${x.incluir ? "" : "desligada"}">
        <input type="checkbox" data-imp-incluir="${i}" ${x.incluir ? "checked" : ""} ${x.estado === "importado" ? "disabled" : ""} aria-label="Incluir">
        <div class="info"><strong>${esc(x.parcela ? `${x.parcela.base} (${x.parcela.k}/${x.parcela.n})` : x.b.descricao)}</strong>
          <span class="meta">${dataBR(x.b.data)} ${badge(x)}</span></div>
        ${x.tipo === "transferencia" ? `<span class="sub">transferência</span>` : `<select data-imp-cat="${i}" ${x.estado === "pagamento" || x.estado === "importado" ? "disabled" : ""}>${opcoesCategoriaImp(x.tipo, `${x.categoria}|${x.subcategoria || ""}`)}</select>`}
        <b class="num ${x.tipo === "receita" || x.valor < 0 || x.tipo === "transferencia" ? "positivo" : ""}">${x.tipo === "receita" || x.tipo === "transferencia" ? "+ " : ""}${fmt(x.valor)}</b>
      </div>`).join("")}</div>
    ${imp.sobrando.length ? `<div class="imp-sobra">
      <p class="aviso" style="margin:0">${ic("search-check")}<span><b>${plural(imp.sobrando.length, "lançamento", "lançamentos")} desta fatura no site não ${imp.sobrando.length > 1 ? "aparecem" : "aparece"} no arquivo do banco</b> (${fmt(soma(imp.sobrando.map((x) => x.l)))}). Se foram lançados na fatura errada ou não foram cobrados, marque para mandar para a lixeira. Se a fatura do arquivo estiver incompleta, deixe como está.</span></p>
      <div class="imp-tabela">${imp.sobrando.map((x, i) => `<div class="imp-linha ${x.lixeira ? "" : "desligada"}" data-sobra-linha="${i}">
        <input type="checkbox" data-imp-sobra="${i}" ${x.lixeira ? "checked" : ""} aria-label="Mandar para a lixeira">
        <div class="info"><strong>${esc(x.l.descricao)}</strong><span class="meta">${dataBR(x.l.data)} · ${esc(x.l.categoria || "")}${x.l.projetada ? ` <span class="badge roxo">parcela futura</span>` : ""}${x.valorUnico ? ` <span class="badge amarelo">valor único da fatura: as compras do arquivo entram no lugar</span>` : ""}</span></div>
        <span class="sub">mandar para a lixeira</span><b class="num">${fmt(x.l.valor)}</b></div>`).join("")}</div></div>` : ""}
    ${(() => {
      const m = imp.metaArquivo || {};
      if (!imp.cartao || (!m.vencimento && !m.fechamento)) return "";
      const dv = m.vencimento ? partes(m.vencimento)[2] : null, df = m.fechamento ? partes(m.fechamento)[2] : null;
      const muda = (dv && dv !== Number(conta.vencimento)) || (df && df !== Number(conta.fechamento));
      return muda ? `<label class="check mt-3"><input type="checkbox" id="imp-dias" checked> Acertar o cartão ${esc(conta.nome)} como diz a fatura: ${df ? `fecha dia ${df}` : ""}${df && dv ? " e " : ""}${dv ? `vence dia ${dv}` : ""} (no site está fecha dia ${conta.fechamento} e vence dia ${conta.vencimento})</label>` : "";
    })()}
    <label class="check mt-3"><input type="checkbox" id="imp-regras" checked> Lembrar as categorias que eu trocar (o site cria uma regra para as próximas faturas)</label>
    <div class="dlg-acoes"><button class="btn btn-secundario" id="imp-voltar">Voltar</button>
      <button class="btn btn-primario" id="imp-confirmar">${ic("check")}<span>Importar</span></button></div>`;
  icones();
  $("#imp-voltar").onclick = passoImportar1;
  $$("[data-imp-incluir]").forEach((el) => (el.onchange = () => { imp.linhas[el.dataset.impIncluir].incluir = el.checked; el.closest(".imp-linha").classList.toggle("desligada", !el.checked); }));
  $$("[data-imp-cat]").forEach((el) => (el.onchange = () => {
    const x = imp.linhas[el.dataset.impCat];
    const [c, s] = el.value.split("|");
    x.categoria = c; x.subcategoria = s || null; x.mudou = el.value !== x.catOriginal;
  }));
  const selOutra = $("#imp-conta-outra");
  if (selOutra) selOutra.onchange = () => (imp.contaOutra = selOutra.value);
  const desde = $("#imp-desde");
  if (desde) desde.onchange = () => {
    imp.desde = desde.value;
    imp.linhas.forEach((x) => { if (["novo", "conferir", "antecipacao"].includes(x.estado)) x.incluir = !imp.desde || x.b.data >= imp.desde; });
    passoImportar2();
  };
  const selAnt = $("#imp-conta-antecipacao");
  if (selAnt) selAnt.onchange = () => (imp.contaAntecipacao = selAnt.value);
  $$("[data-imp-sobra]").forEach((el) => (el.onchange = () => { imp.sobrando[el.dataset.impSobra].lixeira = el.checked; el.closest(".imp-linha").classList.toggle("desligada", !el.checked); }));
  $("#imp-confirmar").onclick = confirmarImportacao;
}

async function confirmarImportacao() {
  const conta = contaPorId(imp.contaId);
  const botao = $("#imp-confirmar");
  botao.disabled = true;
  const novos = [], conferir = [];
  let novasRegras = 0;
  const saldoAntes = !imp.cartao ? saldoConta(conta.id) : 0;
  let efeito = 0;     // quanto a importação muda o saldo da conta (para o acerto final)
  for (const x of imp.linhas) {
    if (!x.incluir || x.estado === "pagamento" || x.estado === "importado") continue;
    if (x.estado === "antecipacao") {
      novos.push({ tipo: "transferencia", descricao: `Pagamento com saldo · fatura ${conta.nome}`, valor: x.valor, data: x.b.data, mes: x.b.data.slice(0, 7),
        contaId: imp.contaAntecipacao, destinoId: conta.id, categoria: null, subcategoria: null, pago: true, fatura: imp.fatura,
        antecipacao: true, importId: x.b.importId, obs: "Pagamento com saldo (antecipação da fatura)" });
      continue;
    }
    if (x.entreContas && x.estado === "novo") {
      if (imp.contaOutra === "__nao") {
        novos.push({ tipo: x.entreContas === "saida" ? "despesa" : "receita", descricao: x.b.descricao, valor: x.valor, data: x.b.data, mes: x.b.data.slice(0, 7),
          contaId: conta.id, categoria: categoriaOuOutros("Outros", x.entreContas === "saida" ? "despesa" : "receita"), subcategoria: null, destinoId: null,
          pago: true, fatura: null, importId: x.b.importId, importado: true, obs: null });
      } else {
        novos.push({ tipo: "transferencia", descricao: x.b.descricao, valor: x.valor, data: x.b.data, mes: x.b.data.slice(0, 7),
          contaId: x.entreContas === "saida" ? conta.id : imp.contaOutra, destinoId: x.entreContas === "saida" ? imp.contaOutra : conta.id,
          categoria: null, subcategoria: null, pago: true, fatura: null, importId: x.b.importId, importado: true, obs: "Entre suas contas" });
      }
      efeito += x.entreContas === "saida" ? -x.valor : x.valor;
      continue;
    }
    if (x.estado === "conferir") {
      // mantém a categoria que você já tinha escolhido no lançamento; só troca se você mudou aqui
      const manter = x.par.categoria && !x.mudou;
      if (!imp.cartao && !x.par.pago) efeito += (x.par.tipo === "receita" || (x.par.tipo === "transferencia" && x.par.destinoId === conta.id)) ? Number(x.par.valor) : -Number(x.par.valor);
      conferir.push({ id: x.par.id, dados: { importId: x.b.importId, conferidoImport: true, pagoAntesImport: !!x.par.pago, ...(x.par.tipo === "transferencia" ? {} : manter ? {} : { categoria: x.categoria, subcategoria: x.subcategoria }),
        ...(imp.cartao ? {} : { pago: true }), ...(x.par.projetada ? { projetada: false, data: x.b.data, valor: x.valor } : {}) } });
    } else {
      const P = x.parcela;
      const item = {
        tipo: x.tipo, descricao: P ? `${P.base} (${P.k}/${P.n})` : x.b.descricao, valor: x.valor, data: x.b.data, contaId: conta.id,
        categoria: x.categoria, subcategoria: x.subcategoria, destinoId: null, importId: x.b.importId, obs: x.estorno ? "Estorno na fatura" : null,
        fatura: imp.cartao ? imp.fatura : null, mes: imp.cartao ? imp.fatura : x.b.data.slice(0, 7), pago: !imp.cartao, importado: true
      };
      if (!imp.cartao) efeito += x.tipo === "receita" ? x.valor : -x.valor;
      if (P) {
        const grupo = estado.tudo.find((l) => l.contaId === conta.id && l.grupo && normDesc(l.descricao) === normDesc(P.base) && l.parcela?.endsWith(`/${P.n}`))?.grupo || novoId();
        Object.assign(item, { grupo, parcela: `${P.k}/${P.n}` });
        x.futuras.forEach((f) => novos.push({ ...item, descricao: `${P.base} (${f.j}/${P.n})`, parcela: `${f.j}/${P.n}`, importId: null, obs: "Parcela futura criada pela importação", projetada: true,
          ...(imp.cartao ? { fatura: f.fat, mes: f.fat } : { data: f.data, mes: f.data.slice(0, 7), pago: false }) }));
      }
      novos.push(item);
    }
    if (x.mudou && $("#imp-regras").checked && x.tipo === "despesa") {
      const chave = normDesc(x.base).split(" ").filter((p) => p.length > 2).slice(0, 2).join(" ");
      if (chave && !(estado.cfg.regras || []).some((r) => semAcento(r.contem) === chave)) {
        estado.cfg.regras.push({ id: novoId(), contem: chave, categoria: x.categoria, subcategoria: x.subcategoria });
        novasRegras++;
      }
    }
  }
  try {
    if (novos.length) await estado.store.adicionarVarios(novos);
    for (const c of conferir) await estado.store.atualizar(c.id, c.dados);
    if (novasRegras) await estado.store.salvarConfig(estado.cfg);
    if ($("#imp-dias")?.checked) {
      const m = imp.metaArquivo;
      if (m.vencimento) conta.vencimento = partes(m.vencimento)[2];
      if (m.fechamento) conta.fechamento = partes(m.fechamento)[2];
      await estado.store.salvarConfig(estado.cfg);
    }
    const lixo = (imp.sobrando || []).filter((x) => x.lixeira).map((x) => x.l.id);
    if (lixo.length) await estado.store.atualizarVarios(lixo, { excluidoEm: hojeISO(), lixoImport: true });
    // saldo da conta igual ao do extrato: a diferença vira um ajuste de conferência
    if (!imp.cartao && $("#imp-saldo")?.checked && imp.metaArquivo?.saldoFinal != null) {
      const dif = arred(imp.metaArquivo.saldoFinal - (saldoAntes + efeito));
      if (Math.abs(dif) >= 0.01) await estado.store.adicionarVarios([{ tipo: "ajuste", sentido: dif > 0 ? "+" : "-", valor: Math.abs(dif), descricao: `Saldo conferido com o extrato`,
        data: imp.metaArquivo.dataSaldo, mes: imp.metaArquivo.dataSaldo.slice(0, 7), contaId: conta.id, categoria: null, subcategoria: null, destinoId: null, pago: true, fatura: null,
        importado: true, obs: `Saldo do extrato: ${brl.format(imp.metaArquivo.saldoFinal)}` }]);
      conta.conferidoEm = imp.metaArquivo.dataSaldo;
    }
    await estado.store.salvarConfig(estado.cfg);
    toast(`${novos.length} lançamentos criados, ${conferir.length} conferidos${lixo.length ? `, ${lixo.length} na lixeira` : ""}${novasRegras ? `, ${novasRegras} regras novas` : ""}`);
    setTimeout(passoImportar3, 350);
  } catch (e) { botao.disabled = false; toast(mensagemErro(e)); }
}

// Resumo do que ficar de olho depois de importar
function passoImportar3() {
  const conta = contaPorId(imp.contaId);
  if (!imp.cartao) {
    $("#imp-conteudo").innerHTML = `<div class="card-vazio" style="border:0">${ic("circle-check")}Extrato importado. Os lançamentos já aparecem em Lançamentos e nos relatórios.</div>
      <div class="dlg-acoes"><button class="btn btn-primario" data-fechar-dlg>Fechar</button></div>`;
    icones();
    return;
  }
  const F = imp.fatura;
  const itens = comprasDaFatura(conta.id, F);
  const total = soma(itens);
  const anterior = soma(comprasDaFatura(conta.id, somarMes(F, -1)));
  const porCat = {};
  itens.forEach((l) => (porCat[l.categoria || "Outros"] = (porCat[l.categoria || "Outros"] || 0) + Number(l.valor)));
  const hist = (cat) => media([1, 2, 3].map((i) => soma(comprasDaFatura(conta.id, somarMes(F, -i)).filter((l) => l.categoria === cat))).filter((v) => v > 0));
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const maiores = [...itens].sort((a, b) => b.valor - a.valor).slice(0, 5);
  const taxas = itens.filter((l) => RE_TAXA.test(semAcento(l.descricao)));
  const parcelas = itens.filter((l) => l.parcela);
  const proximas = Array.from({ length: 6 }, (_, i) => somarMes(F, i + 1)).map((f) => [f, soma(comprasDaFatura(conta.id, f))]).filter(([, v]) => v > 0);
  const anteriores = new Set([1, 2, 3].flatMap((i) => comprasDaFatura(conta.id, somarMes(F, -i)).map((l) => normDesc(l.descricao))));
  const assinaturasNovas = itens.filter((l) => /assinatura/i.test(l.categoria || "") && !anteriores.has(normDesc(l.descricao)));
  const olho = [];
  if (anterior && total > anterior * 1.15) olho.push(["triangle-alert", "amarelo", `A fatura subiu ${Math.round(((total - anterior) / anterior) * 100)}% em relação ao mês anterior (${fmt(anterior)}).`]);
  cats.forEach(([c, v]) => { const m = hist(c); if (m && v > m * 1.3 && v - m > 50) olho.push(["trending-up", "vermelho", `<b>${esc(c)}</b> está ${Math.round(((v - m) / m) * 100)}% acima da sua média nesse cartão (${fmt(v)} contra ${fmt(m)}).`]); });
  if (taxas.length) olho.push(["receipt", "vermelho", `Tem <b>${fmt(soma(taxas))}</b> em juros, IOF ou tarifas: ${taxas.map((l) => esc(l.descricao)).slice(0, 3).join(", ")}.`]);
  if (assinaturasNovas.length) olho.push(["tv", "amarelo", `Assinatura nova na fatura: ${assinaturasNovas.map((l) => esc(l.descricao)).join(", ")}. Era para ter?`]);
  if (imp.linhas.some((x) => x.duplicada)) olho.push(["copy", "amarelo", "Alguma compra aparece repetida no mesmo dia. Confira se não foi cobrada duas vezes."]);
  const lim = Number(conta.limite) || 0;
  const emAberto = limiteUsado(conta.id);
  if (lim && emAberto / lim > 0.8) olho.push(["credit-card", "vermelho", `O cartão está com ${Math.round((emAberto / lim) * 100)}% do limite comprometido, contando as parcelas futuras.`]);
  const difArquivo = arred(total - (imp.totalArquivo || 0));
  if (imp.linhas.length && Math.abs(difArquivo) >= 0.05) olho.unshift(["scale", "amarelo", `No site esta fatura ficou em <b>${fmt(total)}</b> e no arquivo do banco em <b>${fmt(imp.totalArquivo)}</b>. A diferença de ${fmt(Math.abs(difArquivo))} vem de lançamentos ${difArquivo > 0 ? "que estão no site e não estão no arquivo" : "que você desmarcou"}.`]);
  if (!olho.length) olho.push(["circle-check", "verde", "Nada fora do normal nesta fatura."]);

  $("#imp-titulo").textContent = `Resumo da fatura ${conta.nome} · ${nomeMes(F)}`;
  $("#imp-conteudo").innerHTML = `
    <div class="mini-cards">
      <div class="mini-card"><span class="rotulo">Total da fatura</span><strong>${fmt(total)}</strong>${variacaoChip(total, anterior, false)}</div>
      <div class="mini-card"><span class="rotulo">Vence em</span><strong>${dataBR(vencimentoFatura(conta, F))}</strong></div>
      ${(() => { const ant = soma(antecipacoesDaFatura(conta.id, F)); return ant > 0 ? `<div class="mini-card"><span class="rotulo">Falta pagar</span><strong>${fmt(Math.max(0, total - ant))}</strong><span class="sub">já antecipou ${fmt(ant)}</span></div>` : ""; })()}
      <div class="mini-card"><span class="rotulo">Em parcelas</span><strong>${fmt(soma(parcelas))}</strong><span class="sub">${plural(parcelas.length, "compra parcelada", "compras parceladas")}</span></div>
    </div>
    <div class="grid gap-2 mb-4">${olho.map(([i, c, t]) => `<div class="alerta-card ${c === "verde" ? "bom" : c === "amarelo" ? "medio" : "alto"}"><span class="ic">${ic(i)}</span><div>${t}</div></div>`).join("")}</div>
    <div class="grade-2">
      <div><h3 class="font-bold mb-2">Para onde foi</h3>${cats.slice(0, 6).map(([c, v]) => `<div class="orc"><div class="orc-topo"><span>${esc(c)}</span><span>${fmt(v)} · ${Math.round((v / total) * 100)}%</span></div><div class="barra"><div style="width:${(v / cats[0][1]) * 100}%"></div></div></div>`).join("")}</div>
      <div><h3 class="font-bold mb-2">Maiores compras</h3>${maiores.map((l) => `<div class="composicao" style="margin:0;display:block"><div><span>${esc(l.descricao)}</span><b>${fmt(l.valor)}</b></div></div>`).join("")}
        ${proximas.length ? `<h3 class="font-bold mt-4 mb-2">Já comprometido nas próximas faturas</h3>${proximas.map(([f, v]) => `<div class="composicao" style="margin:0;display:block"><div><span class="capitalize">${nomeMes(f)}</span><b>${fmt(v)}</b></div></div>`).join("")}` : ""}</div>
    </div>
    <div class="dlg-acoes"><button class="btn btn-secundario" data-fechar-dlg>Fechar</button>
      <button class="btn btn-primario" data-ver-fatura="${conta.id}|${F}" data-fechar-imp>${ic("receipt")}<span>Ver a fatura</span></button></div>`;
  icones();
}

// ---------------------------------------------------------------------
//  NÓS DOIS: espaço compartilhado do casal
// ---------------------------------------------------------------------
const outroUid = () => (estado.casal?.membros || []).find((u) => u !== meuUid());
const capitalizar = (s) => (s ? s.charAt(0).toLocaleUpperCase("pt-BR") + s.slice(1) : s);
const nomeDe = (uid) => (uid === meuUid() ? "Você" : capitalizar(estado.casal?.nomes?.[uid]) || "Parceiro(a)");
const nomeOutro = () => capitalizar(estado.casal?.nomes?.[outroUid()]) || "a outra pessoa";
const primeiroNome = (s) => String(s || "").trim().split(/\s+/)[0] || "Eu";

function iniciarCasal() {
  if (estado.pararCasal) { estado.pararCasal(); estado.pararCasal = null; }
  estado.casal = null;
  estado.casalDados = { compras: [], acertos: [], metas: [], revelacoes: [], saude: [] };
  estado.casalRecebido = new Set();
  const id = estado.cfg?.casalId;
  if (!id || !estado.store.casal) { agendarSincCasal(); return; }
  estado.casalCarregando = true;
  estado.pararCasal = estado.store.casal.observar(id, (tipo, dados) => {
    if (tipo === "doc") {
      estado.casalCarregando = false;
      estado.casal = dados && (dados.membros || []).includes(meuUid()) ? dados : null;
      if (!estado.casal) estado.casalErro = "Este espaço não existe mais ou você saiu dele.";
      else { estado.casalErro = ""; contarMetasNoCasal(); sincronizarSaudeCasal(); }
    } else estado.casalDados[tipo] = dados || [];
    estado.casalRecebido.add(tipo);
    if (["casal", "resumo", "saude"].includes(estado.aba)) renderAtivo(); else atualizarBadges();
    agendarSincCasal();
  }, (e) => {
    estado.casalCarregando = false;
    estado.casalErro = e?.code?.includes("permission") ? "Você não tem acesso a este espaço (pode ter saído ou o código mudou)." : mensagemErro(e);
    estado.casal = null;
    if (estado.aba === "casal") renderAtivo();
  });
}

function saldoCasal() {
  const eu = meuUid(), ele = outroUid();
  if (!ele) return 0;
  let s = 0; // positivo: a outra pessoa me deve
  for (const c of estado.casalDados.compras) {
    if (c.pagoPor === eu) s += Number(c.partes?.[ele]) || 0;
    else if (c.pagoPor === ele) s -= Number(c.partes?.[eu]) || 0;
  }
  for (const a of estado.casalDados.acertos) {
    if (a.de === ele && a.para === eu) s -= Number(a.valor) || 0;
    else if (a.de === eu && a.para === ele) s += Number(a.valor) || 0;
  }
  return arred(s);
}

RENDER.casal = function renderCasal() {
  const box = $("#casal-conteudo");
  if (!estado.cfg.casalId) { box.innerHTML = telaSemCasal(); icones(); return; }
  if (estado.casalCarregando) { box.innerHTML = `<div class="card-vazio">${ic("loader")}Carregando o espaço do casal...</div>`; return; }
  if (!estado.casal) {
    box.innerHTML = `<div class="card-vazio">${ic("triangle-alert")}${esc(estado.casalErro || "Não consegui abrir o espaço do casal.")}
      <button class="btn btn-secundario" data-casal-desligar>Desligar este espaço</button></div>`;
    return;
  }
  const eu = meuUid(), ele = outroUid();
  const codigo = estado.cfg.casalId;
  if (!ele) {
    box.innerHTML = `<div class="card casal-convite">
      <span class="ic-cat roxo" style="width:52px;height:52px">${ic("heart-handshake")}</span>
      <h2 class="text-xl font-extrabold">Espaço criado! Agora chame a outra pessoa</h2>
      <p class="sub">Ela abre este mesmo site no celular dela, entra com a conta Google dela, vai em <b>Nós dois → Tenho um código</b> e digita:</p>
      <div class="codigo">${codigo}</div>
      <div class="flex flex-wrap gap-2 justify-center">
        <button class="btn btn-secundario" data-copiar="${codigo}">${ic("copy")}Copiar código</button>
        <a class="btn btn-verde" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Oi! Criei o nosso espaço no Minhas Finanças para a gente lançar as compras juntos e as nossas metas. Entra em ${location.origin + location.pathname}, faz login com o seu Google, vai em "Nós dois" > "Tenho um código" e digita: ${codigo}`)}">${ic("message-circle")}Mandar pelo WhatsApp</a>
      </div>
      <p class="sub">${ic("lock")} Ela não vai ver as suas contas pessoais, só o que estiver aqui em Nós dois.</p>
    </div>`;
    icones();
    return;
  }
  const comprasMes = estado.casalDados.compras.filter((c) => (c.data || "").startsWith(estado.mes)).sort((a, b) => b.data.localeCompare(a.data));
  const total = soma(comprasMes.map((c) => ({ valor: c.total })));
  const euPaguei = soma(comprasMes.filter((c) => c.pagoPor === eu).map((c) => ({ valor: c.total })));
  const elePagou = soma(comprasMes.filter((c) => c.pagoPor === ele).map((c) => ({ valor: c.total })));
  const saldo = saldoCasal();
  const outro = nomeOutro();
  const saldoTxt = Math.abs(saldo) < 0.01 ? "Vocês estão quites" : saldo > 0 ? `${esc(outro)} te deve` : `Você deve para ${esc(outro)}`;
  const porCat = {};
  comprasMes.forEach((c) => (porCat[c.categoria || "Outros"] = (porCat[c.categoria || "Outros"] || 0) + Number(c.total)));
  const stCompras = statusComprasCasal();

  box.innerHTML = `
    <div class="casal-cabeca">
      <div class="casal-pessoas"><span class="avatar-letra">${esc(primeiroNome(estado.casal.nomes[eu]).charAt(0))}</span><span class="avatar-letra outro">${esc(primeiroNome(outro).charAt(0))}</span>
        <div><b>${esc(primeiroNome(estado.casal.nomes[eu]))} e ${esc(primeiroNome(outro))}</b><span class="sub" style="display:block">${ic("lock")} Só o que está aqui é compartilhado. As contas pessoais continuam só de cada um.</span></div></div>
      <div class="acoes-dir">
        <button class="btn btn-secundario" data-casal-acao="meta">${ic("target")}<span>Meta do casal</span></button>
        <button class="btn btn-primario" data-casal-acao="compra">${ic("plus")}<span>Compra juntos</span></button>
      </div>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="kpi-topo"><span class="kpi-icone azul">${ic("shopping-bag")}</span><span class="kpi-rotulo">Juntos em ${soNomeMes(estado.mes)}</span></div><strong class="kpi-valor">${fmt(total)}</strong><span class="sub">${plural(comprasMes.length, "compra", "compras")}</span></div>
      <div class="kpi"><div class="kpi-topo"><span class="kpi-icone escuro" style="background:var(--hover);color:var(--tinta)">${ic("user")}</span><span class="kpi-rotulo">Você pagou</span></div><strong class="kpi-valor">${fmt(euPaguei)}</strong></div>
      <div class="kpi"><div class="kpi-topo"><span class="kpi-icone verde">${ic("user")}</span><span class="kpi-rotulo">${esc(outro)} pagou</span></div><strong class="kpi-valor">${fmt(elePagou)}</strong></div>
      <div class="kpi kpi-escuro"><div class="kpi-topo"><span class="kpi-icone escuro">${ic("scale")}</span><span class="kpi-rotulo">${saldoTxt}</span></div><strong class="kpi-valor">${fmt(Math.abs(saldo))}</strong>
        <div class="kpi-rodape">${Math.abs(saldo) >= 0.01 ? `<button class="btn btn-claro btn-pequeno" data-casal-acao="acertar">${ic("handshake")}Acertar contas</button>` : `<span class="sub">somando todas as compras e acertos</span>`}</div></div>
    </div>

    <div class="grade-2">
      <div class="card">
        <div class="card-topo"><h2>${ic("shopping-bag")} <span>Compras juntos em ${soNomeMes(estado.mes).toLowerCase()}</span></h2></div>
        <div class="tabela-lanc sem-sombra" style="border:0">${comprasMes.map((c) => linhaCompraCasal(c, stCompras)).join("") || `<div class="card-vazio" style="border:0">${ic("shopping-bag")}Nenhuma compra juntos neste mês.</div>`}</div>
      </div>
      <div class="coluna-blocos">
        <div class="card"><div class="card-topo"><h2>${ic("chart-pie")} Por categoria</h2></div>
          ${Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="orc"><div class="orc-topo"><span>${esc(c)}</span><span>${fmt(v)}</span></div><div class="barra"><div style="width:${total ? (v / total) * 100 : 0}%"></div></div></div>`).join("") || `<p class="vazio">Sem compras no mês.</p>`}</div>
        <div class="card"><div class="card-topo"><h2>${ic("handshake")} Acertos</h2></div>
          ${[...estado.casalDados.acertos].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 8).map((a) => `<div class="venc-item">
            <span class="ic-cat verde">${ic("arrow-left-right")}</span>
            <div class="info"><span>${esc(nomeDe(a.de))} pagou ${esc(a.para === eu ? "você" : nomeDe(a.para))}</span><span class="data">${dataBR(a.data)}${a.obs ? ` · ${esc(a.obs)}` : ""}${Array.isArray(a.compras) && a.compras.length ? ` · ${plural(a.compras.length, "compra", "compras")}` : ""}</span></div>
            <div class="dir"><span class="num">${fmt(a.valor)}</span>
              ${a.lancadoPor?.[eu] ? `<button class="badge verde" ${attrFiltro({ busca: "Acerto com", mes: a.data.slice(0, 7) })} title="Ver no meu controle">${ic("check")}lançado</button>`
                : valorAvulsoAcerto(a) >= 0.01 ? `<button class="badge cinza" data-casal-lancar-acerto="${a.id}">${ic("plus")}No meu controle</button>`
                : `<button class="badge verde" ${attrFiltro({ busca: a.de === eu ? "Minha parte" : "Parte de", mes: a.data.slice(0, 7) })} title="Ver no meu controle">${ic("check")}no controle</button>`}
              <button class="acao perigo" style="opacity:1" data-casal-excluir-acerto="${a.id}" aria-label="Excluir acerto">${ic("trash-2")}</button></div>
          </div>`).join("") || `<p class="vazio">Nenhum acerto ainda.</p>`}</div>
      </div>
    </div>

    <div class="secao-topo"><div><h2>Metas do casal</h2><p class="sub">Os dois veem e os dois guardam</p></div></div>
    <div class="grade-cards">${estado.casalDados.metas.map(cardMetaCasal).join("") || `<div class="card-vazio">${ic("house")}Crie uma meta juntos, como a casa própria, o casamento ou uma viagem.</div>`}</div>

    ${blocoRevelacao()}`;
  icones();
};

function telaSemCasal() {
  return `<div class="grade-2">
    <div class="card casal-convite">
      <span class="ic-cat roxo" style="width:52px;height:52px">${ic("heart-handshake")}</span>
      <h2 class="text-xl font-extrabold">Criar o nosso espaço</h2>
      <p class="sub">Um lugar só dos dois para lançar as compras que vocês fazem juntos (quem pagou, quanto é de cada um, os itens) e as metas do casal. Cada um continua com as próprias contas, sem que o outro veja.</p>
      <button class="btn btn-primario" data-casal-acao="criar">${ic("plus")}Criar espaço do casal</button>
    </div>
    <div class="card casal-convite">
      <span class="ic-cat azul" style="width:52px;height:52px">${ic("key-round")}</span>
      <h2 class="text-xl font-extrabold">Tenho um código</h2>
      <p class="sub">Se a outra pessoa já criou o espaço, peça o código para ela e digite aqui.</p>
      <button class="btn btn-secundario" data-casal-acao="entrar">${ic("log-in")}Entrar com código</button>
    </div>
  </div>`;
}

function linhaCompraCasal(c, st = statusComprasCasal()) {
  const eu = meuUid(), ele = outroUid();
  const minha = Number(c.partes?.[eu]) || 0, dele = Number(c.partes?.[ele]) || 0;
  const s = st[c.id], vAc = valorAcertarCompra(c);
  const acerto = vAc < 0.01 ? "" : s
    ? `<span class="badge verde" title="${s.data ? `Acertado em ${dataBR(s.data)}` : "Acertado"}">${ic("check")}acertado</span>`
    : `<button class="badge ${c.pagoPor === eu ? "verde" : "amarelo"}" data-casal-quitar="${c.id}">${ic(c.pagoPor === eu ? "hand-coins" : "check")}${c.pagoPor === eu ? `${esc(primeiroNome(nomeOutro()))} me pagou` : "Paguei minha parte"}</button>`;
  const [icone, cor] = iconeLanc({ tipo: "despesa", categoria: c.categoria, descricao: c.descricao });
  return `<details class="compra-casal">
    <summary class="lanc">
      <div class="lanc-esq"><span class="ic-cat ${cor}">${ic(icone)}</span></div>
      <div class="lanc-desc"><strong>${esc(c.descricao)}</strong>
        <span class="meta">${diaMes(c.data)} · ${esc(c.categoria || "")} · pago por ${esc(nomeDe(c.pagoPor))}</span>
        <span class="meta">Sua parte ${fmt(minha)} · ${esc(nomeOutro())} ${fmt(dele)}</span></div>
      <div class="lanc-valor">${fmt(c.total)}</div>
      <div class="lanc-acoes">
        ${acerto}
        ${c.pagoPor === eu && !c.lancadoPor?.[eu] ? `<button class="badge cinza" data-casal-lancar-compra="${c.id}">${ic("plus")}No meu controle</button>` : c.lancadoPor?.[eu] ? `<button class="badge verde" ${attrFiltro({ busca: c.descricao, mes: c.data.slice(0, 7) })} title="Ver no meu controle">${ic("check")}lançado</button>` : ""}
        <button class="acao" data-casal-editar-compra="${c.id}" aria-label="Editar">${ic("pencil")}</button>
        <button class="acao perigo" data-casal-excluir-compra="${c.id}" aria-label="Excluir">${ic("trash-2")}</button>
      </div>
    </summary>
    <div class="compra-detalhe">
      ${(c.itens || []).length ? c.itens.map((i) => `<div><span>${esc(i.descricao)}</span><span class="sub">${i.para === "ambos" ? "dos dois" : i.para === eu ? "seu" : `de ${esc(nomeOutro())}`}</span><b>${fmt(i.valor)}</b></div>`).join("")
        : `<div><span>Dividido ${c.divisao === "igual" ? "meio a meio" : "por valores combinados"}</span><span></span><b></b></div>`}
      ${c.obs ? `<p class="sub mt-2">${ic("sticky-note")} ${esc(c.obs)}</p>` : ""}
      <p class="sub mt-1">Lançado por ${esc(nomeDe(c.criadoPor))}</p>
    </div>
  </details>`;
}

function cardMetaCasal(m) {
  const eu = meuUid(), ele = outroUid();
  const aportes = m.aportes || [];
  const total = soma(aportes);
  const meu = soma(aportes.filter((a) => a.uid === eu)), dele = soma(aportes.filter((a) => a.uid === ele));
  const alvo = Number(m.alvo) || 0;
  const falta = Math.max(0, alvo - total);
  const pctMeu = alvo ? Math.min(100, (meu / alvo) * 100) : 0, pctDele = alvo ? Math.min(100 - pctMeu, (dele / alvo) * 100) : 0;
  const M = estado.mes, ini = inicioMetaCasal(m);
  const pe = planoMetaCasal(m, eu, M), po = ele ? planoMetaCasal(m, ele, M) : null;
  const okP = (p) => p.parte > 0 && p.falta < 0.01;
  let porMes = "";
  if (m.prazo && falta > 0) {
    if (M < ini) porMes = `<span class="sub">Vocês começam a guardar em ${nomeMes(ini)} (até ${nomeMes(m.prazo, true)}).</span>`;
    else if (M > m.prazo) porMes = `<span class="sub">O prazo (${nomeMes(m.prazo, true)}) passou e faltam ${fmt(falta)}. Edite a meta para um prazo novo.</span>`;
    else porMes = `<div class="linha"><span>Em ${soNomeMes(M).toLowerCase()} os dois guardam</span><b>${fmt(pe.parte + (po?.parte || 0))}</b></div>
      <div class="linha"><span>Você (${pctMetaCasal(m, eu)}%)</span><b>${okP(pe) ? ic("circle-check") : ""}${fmt(pe.guardado)} de ${fmt(pe.parte)}</b></div>
      ${po ? `<div class="linha"><span>${esc(nomeOutro())} (${pctMetaCasal(m, ele)}%)</span><b>${okP(po) ? ic("circle-check") : ""}${fmt(po.guardado)} de ${fmt(po.parte)}</b></div>` : ""}
      <span class="sub">De ${nomeMes(ini, true)} a ${nomeMes(m.prazo, true)}. Se alguém guardar menos num mês, o que faltou é dividido nos meses seguintes.</span>`;
  }
  return `<div class="card-conta">
    <div class="topo-card"><span class="ic-cat verde">${ic("house")}</span>
      <div class="ident"><span class="nome">${esc(m.nome)}</span><span class="tipo">${m.conta ? `${ic("landmark")} ${esc(m.conta)}` : "defina onde o dinheiro fica"}</span></div>
      <span class="badge ${falta ? "cinza" : "verde"}">${alvo ? Math.round((total / alvo) * 100) : 0}%</span></div>
    <span class="grande">${fmt(total)} <span class="sub">de ${fmt(alvo)}</span></span>
    <div class="barra-dupla"><div style="width:${pctMeu}%"></div><div class="outro" style="width:${pctDele}%"></div></div>
    <div class="flex flex-wrap gap-3 sub"><span class="flex items-center gap-1"><span class="ponto"></span>Você ${fmt(meu)}</span><span class="flex items-center gap-1"><span class="ponto outro"></span>${esc(nomeOutro())} ${fmt(dele)}</span></div>
    ${porMes || (falta ? `<span class="sub">Defina um prazo para ver quanto cada um guarda por mês.</span>` : `<span class="badge verde">${ic("party-popper")}Meta batida!</span>`)}
    ${aportes.length ? `<details class="aportes"><summary class="sub">Ver depósitos (${aportes.length})</summary>${[...aportes].sort((a, b) => b.data.localeCompare(a.data)).map((a) => `<div>
      <span>${dataBR(a.data)} · ${esc(nomeDe(a.uid))}${a.mes && a.mes !== a.data.slice(0, 7) ? ` · parte de ${nomeMes(a.mes, true)}` : ""}${a.obs ? ` · ${esc(a.obs)}` : ""}</span><b>${fmt(a.valor)}</b>
      ${a.uid === eu ? `<button class="acao perigo" style="opacity:1" data-casal-tirar-aporte="${m.id}|${a.id}" aria-label="Apagar depósito">${ic("x")}</button>` : ""}</div>`).join("")}</details>` : ""}
    <div class="botoes">
      ${okP(pe) ? `<span class="badge verde">${ic("check")}Sua parte de ${soNomeMes(M).toLowerCase()} guardada</span>` : ""}
      <button class="btn ${okP(pe) ? "btn-secundario" : "btn-primario"} btn-pequeno" data-casal-aporte="${m.id}" data-mes="${M}">${ic("piggy-bank")}Guardei</button>
      <button class="btn btn-secundario btn-pequeno" data-casal-editar-meta="${m.id}">${ic("pencil")}Editar</button>
    </div>
  </div>`;
}

function blocoRevelacao() {
  const ano = anoRevelacao(), rev = dataRevelacao(ano);
  const eu = meuUid(), ele = outroUid();
  const dias = diasEntre(hojeISO(), rev);
  const qtdEu = qtdSecretas(ano);
  const qtdEle = qtdMetasCasal(ele, ano);
  const minhaRev = estado.casalDados.revelacoes.find((r) => r.uid === eu && Number(r.ano) === ano);
  const delaRev = estado.casalDados.revelacoes.find((r) => r.uid === ele && Number(r.ano) === ano);
  const lista = (r) => r.metas.map((m) => `<div class="orc"><div class="orc-topo"><span>${m.pct >= 100 ? ic("trophy") : ""} ${esc(m.titulo)}</span><span>${m.tipo === "concluir" ? (m.pct >= 100 ? "Feito" : "Não deu") : `${Math.round(m.pct)}%`}</span></div><div class="barra ${m.pct >= 100 ? "verde" : ""}"><div style="width:${m.pct}%"></div></div></div>`).join("") || `<p class="vazio">Sem metas.</p>`;
  return `<div class="card card-retro" style="display:block">
    <div class="card-topo"><h2 class="text-white">${ic("gift")} Metas secretas de ${ano}</h2>
      <span class="badge ${dias > 0 ? "cinza" : "verde"}">${dias > 0 ? `revelação em ${dataBR(rev)} · faltam ${plural(dias, "dia", "dias")}` : "dia da revelação chegou"}</span></div>
    <div class="grade-2">
      <div class="retro-item" style="background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.12);color:#fff">
        <span class="rotulo" style="color:#94A3B8">Você</span><strong>${plural(qtdEu, "meta secreta", "metas secretas")}</strong>
        ${minhaRev ? lista(minhaRev) : dias > 0 ? `<button class="btn btn-claro btn-pequeno" data-ir="metas" style="justify-self:start">${ic("pencil")}Ver e editar as minhas</button>`
          : `<button class="btn btn-verde btn-pequeno" data-casal-revelar style="justify-self:start">${ic("sparkles")}Revelar as minhas metas</button>`}
      </div>
      <div class="retro-item" style="background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.12);color:#fff">
        <span class="rotulo" style="color:#94A3B8">${esc(nomeOutro())}</span><strong>${plural(qtdEle, "meta secreta", "metas secretas")}</strong>
        ${delaRev ? lista(delaRev) : `<span class="sub" style="color:#CBD5E1">${ic("lock")} ${dias > 0 ? "Guardado a sete chaves até a revelação." : "Ainda não revelou."}</span>`}
      </div>
    </div>
  </div>`;
}

async function revelarMetas() {
  const ano = anoRevelacao();
  if (diasEntre(hojeISO(), dataRevelacao(ano)) > 0) { toast("Ainda não chegou o dia da revelação."); return; }
  const metas = (estado.cfg.metasAno || []).filter((a) => Number(a.ano) === ano)
    .map((a) => ({ titulo: a.titulo, tipo: a.tipo, alvo: Number(a.alvo) || 0, atual: valorAtualMetaAno(a), pct: progressoMetaAno(a) }));
  for (const m of saudeSecretas(ano)) {
    let pct = m.status === "concluida" ? 100 : 0, tipo = "concluir";
    if (m.tipo === "habito") {   // hábito: semanas cumpridas sobre as semanas do ano
      const semanas = Math.max(1, Math.min(52, Math.ceil((diasEntre(`${ano}-01-01`, hojeISO()) + 1) / 7)));
      pct = Math.min(100, (semanasCumpridas(m, ano) / semanas) * 100); tipo = "habito";
    }
    metas.push({ titulo: `Saúde: ${m.titulo}`, tipo, alvo: 0, atual: 0, pct });
  }
  if (!confirm(`Mostrar suas ${metas.length} metas de ${ano} para ${nomeOutro()}?`)) return;
  await estado.store.casal.definir(estado.cfg.casalId, "revelacoes", `${ano}-${meuUid()}`, { uid: meuUid(), ano, metas, reveladoEm: hojeISO() });
  toast("Metas reveladas!");
}

// ---------- criar / entrar / sair ----------
function abrirCriarCasal() {
  abrirForm({
    titulo: "Criar espaço do casal",
    texto: `<p>Você recebe um código para mandar para a outra pessoa. Só quem tiver o código entra, e cabem só duas pessoas.</p>`,
    ok: "Criar espaço",
    campos: [{ name: "nome", label: "Como você quer aparecer", value: primeiroNome(estado.usuario?.nome), required: true, maxlength: 30 }],
    aoSalvar: async (v) => {
      const id = await estado.store.casal.criar(v.nome);
      estado.cfg.casalId = id;
      garantirCategoria("Casal");
      await estado.store.salvarConfig(estado.cfg);
      iniciarCasal();
      renderAtivo();
      toast("Espaço do casal criado");
    }
  });
}

function abrirEntrarCasal() {
  abrirForm({
    titulo: "Entrar no espaço do casal",
    ok: "Entrar",
    campos: [
      { name: "codigo", label: "Código", required: true, placeholder: "xxxx-xxxx-xxxx-xxxx", maxlength: 24 },
      { name: "nome", label: "Como você quer aparecer", value: primeiroNome(estado.usuario?.nome), required: true, maxlength: 30 }
    ],
    aoSalvar: async (v) => {
      const id = normalizarCodigo(v.codigo);
      if (!id) { toast("O código tem 16 letras e números. Confira e tente de novo."); return false; }
      try { await estado.store.casal.entrar(id, v.nome); }
      catch (e) { toast(e?.code?.includes("permission") || e?.code?.includes("not-found") ? "Código não encontrado, ou o espaço já tem duas pessoas." : mensagemErro(e)); return false; }
      estado.cfg.casalId = id;
      garantirCategoria("Casal");
      await estado.store.salvarConfig(estado.cfg);
      iniciarCasal();
      renderAtivo();
      toast("Pronto! Vocês estão no mesmo espaço");
    }
  });
}

async function sairCasal(apenasDesligar = false) {
  if (!confirm(apenasDesligar ? "Desligar este espaço do seu aplicativo?" : "Sair do espaço do casal? As compras e metas continuam lá para a outra pessoa, mas você deixa de ver.")) return;
  try { if (!apenasDesligar && estado.casal) await estado.store.casal.sair(estado.cfg.casalId); } catch {}
  if (estado.pararCasal) { estado.pararCasal(); estado.pararCasal = null; }
  estado.cfg.casalId = "";
  estado.casal = null;
  await salvarCfg("Você saiu do espaço do casal");
  agendarSincCasal(300);     // tira do seu controle o que estava só previsto para o casal
}

// ---------- compra juntos (janela própria) ----------
const dlgCompra = $("#dlg-compra");
let compraEdit = null;

function abrirCompra(id = null) {
  const eu = meuUid(), ele = outroUid();
  if (!ele) { toast(`Espere ${nomeOutro()} entrar no espaço para lançar compras juntos.`); return; }
  const c = id ? estado.casalDados.compras.find((x) => x.id === id) : null;
  compraEdit = c;
  const cats = [...new Set([...estado.cfg.despesa, c?.categoria].filter(Boolean))];
  const itens = c?.itens?.length ? c.itens : [{ descricao: "", valor: "", para: "ambos" }];
  $("#compra-corpo").innerHTML = `
    <div class="dlg-cabecalho"><h2>${c ? "Editar compra juntos" : "Compra juntos"}</h2><button type="button" class="btn-icone" data-fechar-dlg aria-label="Fechar">${ic("x")}</button></div>
    <label class="campo">O que foi<input name="descricao" required maxlength="80" value="${esc(c?.descricao || "")}" placeholder="Ex.: Mercado do mês, jantar, móveis"></label>
    <div class="linha-2">
      <label class="campo">Data<input name="data" type="date" required value="${c?.data || hojeISO()}"></label>
      <label class="campo">Categoria<select name="categoria">${cats.map((x) => `<option ${x === (c?.categoria || "Mercado") ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
    </div>
    <label class="campo">Quem pagou
      <div class="segmentado" style="display:grid">
        <label><input type="radio" name="pagoPor" value="${eu}" ${!c || c.pagoPor === eu ? "checked" : ""}><span>Eu</span></label>
        <label><input type="radio" name="pagoPor" value="${ele}" ${c?.pagoPor === ele ? "checked" : ""}><span>${esc(nomeOutro())}</span></label>
      </div></label>
    <label class="campo">Como dividir
      <div class="segmentado tres">
        <label><input type="radio" name="divisao" value="igual" ${!c || c.divisao === "igual" ? "checked" : ""}><span>Meio a meio</span></label>
        <label><input type="radio" name="divisao" value="itens" ${c?.divisao === "itens" ? "checked" : ""}><span>Por item</span></label>
        <label><input type="radio" name="divisao" value="valores" ${c?.divisao === "valores" ? "checked" : ""}><span>Valores</span></label>
      </div></label>
    <div data-bloco="igual"><label class="campo">Valor total (R$)<input name="total" type="number" step="0.01" min="0.01" inputmode="decimal" value="${c?.divisao === "igual" ? c.total : ""}"></label></div>
    <div data-bloco="itens" class="grid gap-2">
      <div id="compra-itens" class="grid gap-2">${itens.map(linhaItemCompra).join("")}</div>
      <button type="button" class="btn btn-secundario btn-pequeno" id="compra-add-item" style="justify-self:start">${ic("plus")}Adicionar item</button>
    </div>
    <div data-bloco="valores" class="linha-2">
      <label class="campo">Parte de quem? Você (R$)<input name="vMeu" type="number" step="0.01" min="0" inputmode="decimal" value="${c?.divisao === "valores" ? c.partes?.[eu] ?? "" : ""}"></label>
      <label class="campo">${esc(nomeOutro())} (R$)<input name="vDele" type="number" step="0.01" min="0" inputmode="decimal" value="${c?.divisao === "valores" ? c.partes?.[ele] ?? "" : ""}"></label>
    </div>
    <p class="info-fatura" id="compra-resumo"></p>
    <label class="campo">Observação (opcional)<textarea name="obs" rows="2" maxlength="300">${esc(c?.obs || "")}</textarea></label>
    ${c ? "" : `<div id="compra-lancar" class="repetir"><label class="check"><input type="checkbox" name="lancar" checked> Lançar o valor total no meu controle</label>
      <label class="campo">Paguei com<select name="conta">${contas().map((x) => `<option value="${x.id}">${esc(x.nome)}</option>`).join("")}</select></label>
      <p class="sub">Assim a compra aparece no seu saldo ou na fatura do seu cartão. Quando ${esc(nomeOutro())} te pagar a parte dela, use "Acertar contas".</p></div>`}
    <div class="dlg-acoes"><button type="button" class="btn btn-secundario" data-fechar-dlg>Cancelar</button><button class="btn btn-primario">${ic("check")}<span>Salvar</span></button></div>`;
  const f = $("#form-compra");
  const atualizar = () => {
    const div = f.divisao.value;
    $$("[data-bloco]", f).forEach((b) => (b.hidden = b.dataset.bloco !== div));
    const lanc = $("#compra-lancar");
    if (lanc) lanc.hidden = f.pagoPor.value !== eu;
    const p = calcularPartes(f);
    $("#compra-resumo").innerHTML = p.total > 0 ? `Total ${fmt(p.total)} · sua parte <b>${fmt(p.partes[eu])}</b> · ${esc(nomeOutro())} <b>${fmt(p.partes[ele])}</b>` : "Preencha os valores para ver quanto fica para cada um.";
  };
  f.oninput = atualizar;
  f.onchange = atualizar;
  $("#compra-add-item").onclick = () => { $("#compra-itens").insertAdjacentHTML("beforeend", linhaItemCompra({ descricao: "", valor: "", para: "ambos" })); icones(); };
  $("#compra-itens").onclick = (e) => { const b = e.target.closest("[data-tirar-item]"); if (b) { b.closest(".item-compra").remove(); atualizar(); } };
  atualizar();
  dlgCompra.showModal();
  icones();
}

function linhaItemCompra(i) {
  const eu = meuUid(), ele = outroUid();
  return `<div class="item-compra">
    <input data-item="descricao" placeholder="Item" value="${esc(i.descricao || "")}" maxlength="60">
    <input data-item="valor" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0,00" value="${i.valor ?? ""}">
    <select data-item="para"><option value="ambos" ${i.para === "ambos" ? "selected" : ""}>Dos dois</option><option value="${eu}" ${i.para === eu ? "selected" : ""}>Meu</option><option value="${ele}" ${i.para === ele ? "selected" : ""}>${esc(primeiroNome(nomeOutro()))}</option></select>
    <button type="button" class="acao perigo" style="opacity:1" data-tirar-item aria-label="Tirar item">${ic("x")}</button>
  </div>`;
}

function calcularPartes(f) {
  const eu = meuUid(), ele = outroUid();
  const div = f.divisao.value;
  let a = 0, b = 0, itens = [];
  if (div === "igual") {
    const t = arred(parseFloat(f.total.value) || 0);
    a = arred(Math.floor((t / 2) * 100) / 100); b = arred(t - a);
  } else if (div === "itens") {
    itens = $$(".item-compra", f).map((row) => ({ descricao: $('[data-item="descricao"]', row).value.trim(), valor: arred(parseFloat($('[data-item="valor"]', row).value) || 0), para: $('[data-item="para"]', row).value }))
      .filter((i) => i.valor > 0);
    for (const i of itens) {
      if (i.para === eu) a += i.valor;
      else if (i.para === ele) b += i.valor;
      else { const meio = Math.floor((i.valor / 2) * 100) / 100; a += meio; b += i.valor - meio; }
    }
    a = arred(a); b = arred(b);
  } else {
    a = arred(parseFloat(f.vMeu.value) || 0); b = arred(parseFloat(f.vDele.value) || 0);
  }
  return { total: arred(a + b), partes: { [eu]: a, [ele]: b }, itens };
}

$("#form-compra").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const p = calcularPartes(f);
  if (!(p.total > 0)) { toast("Coloque o valor da compra."); return; }
  const dados = {
    descricao: f.descricao.value.trim(), data: f.data.value, categoria: f.categoria.value, total: p.total, pagoPor: f.pagoPor.value,
    divisao: f.divisao.value, partes: p.partes, itens: p.itens, obs: f.obs.value.trim()
  };
  const botao = $("button.btn-primario", f);
  botao.disabled = true;
  try {
    if (compraEdit) {
      await estado.store.casal.atualizar(estado.cfg.casalId, "compras", compraEdit.id, dados);
      if (compraEdit.quitadaEm) {
        const a = estado.casalDados.acertos.find((x) => x.id === compraEdit.acertoId);
        const novaParte = valorAcertarCompra({ ...compraEdit, ...dados });
        if (dados.pagoPor !== compraEdit.pagoPor || novaParte < 0.01) await desfazerQuitacao(compraEdit);
        else if (a && (a.compras || []).length === 1 && !igualNum(a.valor, novaParte)) await estado.store.casal.atualizar(estado.cfg.casalId, "acertos", a.id, { valor: novaParte });
      }
      agendarSincCasal(500);
      toast("Compra atualizada");
    } else {
      const id = await estado.store.casal.adicionar(estado.cfg.casalId, "compras", { ...dados, criadoPor: meuUid(), lancadoPor: {} });
      if (f.lancar?.checked && dados.pagoPor === meuUid()) await lancarCompraNoControle({ id, ...dados }, f.conta.value);
      toast("Compra lançada para os dois");
    }
    dlgCompra.close();
  } catch (err) { toast(mensagemErro(err)); }
  finally { botao.disabled = false; }
});

async function lancarCompraNoControle(c, contaId) {
  const conta = contaPorId(contaId);
  if (!conta) return;
  const base = { tipo: "despesa", descricao: c.descricao, valor: c.total, data: c.data, contaId, categoria: categoriaOuOutros(c.categoria),
    subcategoria: null, destinoId: null, pago: conta.tipo !== "cartao", fatura: null, mes: c.data.slice(0, 7), compraCasalId: c.id, papelCasal: "total",
    obs: `Compra junto com ${nomeOutro()}: sua parte ${brl.format(c.partes[meuUid()] || 0)}, parte de ${nomeOutro()} ${brl.format(c.partes[outroUid()] || 0)}` };
  const ids = await estado.store.adicionarVarios(gerarItens(base, conta));
  await estado.store.casal.atualizar(estado.cfg.casalId, "compras", c.id, { [`lancadoPor.${meuUid()}`]: ids[0] || true });
}

function abrirLancarCompra(id) {
  const c = estado.casalDados.compras.find((x) => x.id === id);
  if (!c) return;
  abrirForm({
    titulo: "Lançar no meu controle",
    texto: `<p>Lança <b>${fmt(c.total)}</b> (${esc(c.descricao)}) na conta ou cartão que você usou. A parte de ${esc(nomeOutro())} volta para você no acerto de contas.</p>`,
    ok: "Lançar",
    campos: [{ name: "conta", label: "Paguei com", type: "select", value: contas()[0]?.id, options: opcoesContas(contas()) }],
    aoSalvar: async (v) => { await lancarCompraNoControle(c, v.conta); toast("Lançado no seu controle"); }
  });
}

// ---------- acertar contas ----------
function abrirAcerto() {
  const eu = meuUid(), ele = outroUid();
  const saldo = saldoCasal();
  abrirForm({
    titulo: "Acertar contas",
    texto: `<p>${Math.abs(saldo) < 0.01 ? "Vocês estão quites." : saldo > 0 ? `${esc(nomeOutro())} te deve <b>${fmt(saldo)}</b>.` : `Você deve <b>${fmt(-saldo)}</b> para ${esc(nomeOutro())}.`}</p>`,
    ok: "Registrar acerto",
    campos: [
      { name: "direcao", label: "Quem pagou quem", type: "select", value: saldo > 0 ? "ele" : "eu", options: [
        { value: "ele", label: `${nomeOutro()} me pagou` }, { value: "eu", label: `Eu paguei ${nomeOutro()}` }] },
      { name: "valor", label: "Valor (R$)", type: "number", step: "0.01", min: 0.01, value: Math.abs(saldo) || "", required: true },
      { name: "data", label: "Data", type: "date", value: hojeISO(), required: true },
      { name: "obs", label: "Observação (opcional)", maxlength: 80, placeholder: "Ex.: Pix" },
      { name: "conta", label: "Conta no meu controle", type: "select", value: contaDoCasal(),
        options: [...opcoesContas(contasDisponiveis()), { value: "", label: "Não lançar o que sobrar" }],
        ajuda: "As compras que este valor cobre ficam acertadas para os dois. Se sobrar algum valor, ele vira um lançamento nesta conta." }
    ],
    aoSalvar: async (v) => {
      const de = v.direcao === "ele" ? ele : eu, para = v.direcao === "ele" ? eu : ele;
      const cid = estado.cfg.casalId;
      // quita as compras em aberto, das mais antigas para as mais novas, enquanto o valor der
      const st = statusComprasCasal();
      const abertas = estado.casalDados.compras.filter((c) => !st[c.id] && c.pagoPor === para && (Number(c.partes?.[de]) || 0) > 0)
        .sort((a, b) => (a.data || "").localeCompare(b.data || ""));
      let resto = arred(Number(v.valor) || 0);
      const quitadas = [];
      for (const c of abertas) { const p = Number(c.partes[de]) || 0; if (resto + 0.01 < p) break; resto = arred(resto - p); quitadas.push(c); }
      const id = await estado.store.casal.adicionar(cid, "acertos", { de, para, valor: v.valor, data: v.data, obs: v.obs, compras: quitadas.map((c) => c.id), lancadoPor: {} });
      for (const c of quitadas) {
        await estado.store.casal.atualizar(cid, "compras", c.id, { quitadaEm: v.data, acertoId: id });
        const alvo = entradaCompraCasal(c);
        if (alvo) await estado.store.adicionarVarios([montarEntradaCompra(c, alvo, { pago: true, data: v.data, contaId: v.conta || contaDoCasal(), quitadaRef: id })]);
      }
      if (v.conta && resto >= 0.01) await lancarAcertoNoControle({ id, de, para, valor: resto, data: v.data }, v.conta);
      toast(quitadas.length ? `Acerto registrado · ${plural(quitadas.length, "compra acertada", "compras acertadas")}` : "Acerto registrado");
    }
  });
}

async function lancarAcertoNoControle(a, contaId) {
  const recebi = a.para === meuUid();
  if (!recebi) garantirCategoria("Casal");
  const ids = await estado.store.adicionarVarios([{ tipo: recebi ? "receita" : "despesa", descricao: `Acerto com ${nomeOutro()}`, valor: a.valor, data: a.data, mes: a.data.slice(0, 7),
    contaId, categoria: recebi ? categoriaOuOutros("Reembolso", "receita") : "Casal", subcategoria: null, destinoId: null, pago: true, fatura: null,
    obs: recebi ? "Parte das compras juntos que voltou para você" : "Sua parte das compras juntos" }]);
  if (!recebi) await estado.store.salvarConfig(estado.cfg);
  await estado.store.casal.atualizar(estado.cfg.casalId, "acertos", a.id, { [`lancadoPor.${meuUid()}`]: ids[0] || true });
}

function abrirLancarAcerto(id) {
  const a = estado.casalDados.acertos.find((x) => x.id === id);
  if (!a) return;
  const recebi = a.para === meuUid();
  const valor = valorAvulsoAcerto(a);
  abrirForm({
    titulo: "Lançar acerto no meu controle",
    texto: `<p>${recebi ? `Você recebeu <b>${fmt(valor)}</b> de ${esc(nomeOutro())}.` : `Você pagou <b>${fmt(valor)}</b> para ${esc(nomeOutro())}.`}</p>${valor < Number(a.valor) - 0.004 ? `<p class="sub">O resto do acerto já está nas compras que ele cobre.</p>` : ""}`,
    ok: "Lançar",
    campos: [{ name: "conta", label: recebi ? "Entrou na conta" : "Saiu da conta", type: "select", value: contaDoCasal(), options: opcoesContas(contasDisponiveis()) }],
    aoSalvar: async (v) => { await lancarAcertoNoControle({ ...a, valor }, v.conta); toast("Lançado"); }
  });
}

// ---------- metas do casal ----------
function abrirMetaCasal(id = null) {
  const m = id ? estado.casalDados.metas.find((x) => x.id === id) : null;
  const eu = meuUid(), ele = outroUid();
  abrirForm({
    titulo: m ? "Editar meta do casal" : "Nova meta do casal",
    campos: [
      { name: "nome", label: "Meta", value: m?.nome, required: true, placeholder: "Ex.: Nossa casa, casamento, viagem", maxlength: 60 },
      { name: "alvo", label: "Quanto querem juntar (R$)", type: "number", step: "0.01", min: 1, value: m?.alvo, required: true },
      { name: "inicio", label: "Começar a guardar em", type: "month", value: m ? inicioMetaCasal(m) : inicioPadraoMetaCasal(), required: true },
      { name: "prazo", label: "Até quando", type: "month", value: m?.prazo || "", ajuda: "Com prazo, o site divide o que falta pelos meses e mostra a parte de cada um todo mês." },
      { name: "conta", label: "Onde o dinheiro fica guardado", value: m?.conta, placeholder: "Ex.: Caixinha do Nubank da Ana, CDB Inter", maxlength: 80 },
      { name: "minha", label: "Quanto da meta é sua (%)", type: "number", min: 0, max: 100, value: m?.divisao?.[eu] ?? 50, inputmode: "numeric",
        ajuda: `O resto fica para ${nomeOutro()}. Ex.: 50 = meio a meio; 60 = você guarda 60% e ${nomeOutro()} 40%.` }
    ],
    aoExcluir: m ? async () => {
      if (!confirm(`Excluir a meta ${m.nome} para os dois? O que você já guardou continua na conta "Metas do casal" do seu controle.`)) return false;
      await estado.store.casal.remover(estado.cfg.casalId, "metas", m.id);
      toast("Meta excluída");
    } : null,
    aoSalvar: async (v) => {
      if (v.prazo && v.inicio && v.inicio > v.prazo) { toast("O mês de começar precisa ser antes do prazo."); return false; }
      const minha = Math.max(0, Math.min(100, Number(v.minha ?? 50)));
      const dados = { nome: v.nome, alvo: v.alvo, inicio: v.inicio, prazo: v.prazo, conta: v.conta, divisao: { [eu]: minha, ...(ele ? { [ele]: 100 - minha } : {}) } };
      if (m) await estado.store.casal.atualizar(estado.cfg.casalId, "metas", m.id, dados);
      else await estado.store.casal.adicionar(estado.cfg.casalId, "metas", { ...dados, aportes: [], criadoPor: eu });
      toast("Meta do casal salva");
    }
  });
}

// ---------------------------------------------------------------------
//  AJUSTES EXTRAS: regras, pague-se primeiro, casal
// ---------------------------------------------------------------------
function renderAjustesExtras() {
  const cfg = estado.cfg;
  const opcoesCat = (atual) => opcoesCategoriaImp("despesa", atual);
  $("#lista-regras").innerHTML = (cfg.regras || []).map((r) => `<div class="regra">
      <span class="sub">Se tiver</span><b>"${esc(r.contem)}"</b><span class="sub">vai para</span><span class="badge azul">${esc([r.categoria, r.subcategoria].filter(Boolean).join(" › "))}</span>
      <button class="acao perigo" style="opacity:1;margin-left:auto" data-regra-tirar="${r.id}" aria-label="Apagar regra">${ic("x")}</button></div>`).join("")
    || `<p class="sub">Nenhuma regra ainda. As categorias também são sugeridas pelo histórico e por uma lista de lojas conhecidas.</p>`;
  $("#regra-cat").innerHTML = opcoesCat("");

  const psp = cfg.pagueSePrimeiro || {};
  const f = $("#form-psp");
  f.ativo.checked = !!psp.ativo;
  f.tipo.value = psp.tipo || "pct";
  f.valor.value = psp.valor ?? 10;
  f.destino.innerHTML = `<option value="">Perguntar na hora</option>` + contasCaixa().map((c) => `<option value="${c.id}" ${c.id === psp.destinoId ? "selected" : ""}>${esc(c.nome)}</option>`).join("");
  f.meta.innerHTML = `<option value="">Nenhuma</option>` + cfg.metas.map((m) => `<option value="${m.id}" ${m.id === psp.metaId ? "selected" : ""}>${esc(m.nome)}</option>`).join("");

  $("#casal-ajustes").innerHTML = cfg.casalId
    ? `<p class="sub mb-3">${estado.casal ? `Você está no espaço com <b>${esc(nomeOutro())}</b>.` : "Esperando a outra pessoa entrar."} Código: <b class="font-mono">${esc(cfg.casalId)}</b></p>
       <div class="linha-2 mb-3">
         <label class="campo">Conta do casal no seu controle
           <select id="casal-conta">${contasDisponiveis().map((c) => `<option value="${c.id}" ${c.id === contaDoCasal() ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select>
           <span class="ajuda">De onde sai a sua parte das metas e das compras, e onde entra o que ${esc(nomeOutro())} te paga.</span></label>
         <label class="campo">Dia de guardar nas metas
           <input id="casal-dia" type="number" min="1" max="28" inputmode="numeric" value="${diaMetasCasal()}">
           <span class="ajuda">A sua parte do mês aparece em Vencimentos neste dia.</span></label>
       </div>
       <div class="flex flex-wrap gap-2"><button class="btn btn-secundario" data-copiar="${esc(cfg.casalId)}">${ic("copy")}Copiar código</button>
       <button class="btn btn-perigo-leve" data-casal-sair>${ic("log-out")}Sair do espaço</button></div>`
    : `<p class="sub mb-3">Você ainda não tem um espaço do casal.</p><button class="btn btn-primario" data-ir="casal">${ic("heart-handshake")}Ir para Nós dois</button>`;
}

document.addEventListener("change", async (e) => {
  if (e.target.id === "casal-conta") { estado.cfg.casalContaId = e.target.value; await salvarCfg("Conta do casal salva"); agendarSincCasal(300); }
  else if (e.target.id === "casal-dia") {
    estado.cfg.casalDia = Math.max(1, Math.min(28, parseInt(e.target.value) || 10));
    await salvarCfg("Dia de guardar salvo"); agendarSincCasal(300);
  }
});

$("#form-regra").addEventListener("submit", async (e) => {
  e.preventDefault();
  const contem = e.target.contem.value.trim();
  const [categoria, sub] = e.target.cat.value.split("|");
  if (!contem) return;
  estado.cfg.regras.push({ id: novoId(), contem, categoria, subcategoria: sub || null });
  e.target.contem.value = "";
  await salvarCfg("Regra criada");
});

$("#btn-aplicar-regras").addEventListener("click", async () => {
  const mudar = {};
  for (const l of estado.tudo) {
    if (l.tipo !== "despesa") continue;
    const r = (estado.cfg.regras || []).find((x) => semAcento(l.descricao).includes(semAcento(x.contem)));
    if (r && (l.categoria !== r.categoria || (r.subcategoria && l.subcategoria !== r.subcategoria))) {
      const k = r.categoria + "|" + (r.subcategoria || "");
      (mudar[k] ??= []).push(l.id);
    }
  }
  const total = Object.values(mudar).reduce((t, v) => t + v.length, 0);
  if (!total) { toast("Nenhum lançamento para mudar."); return; }
  if (!confirm(`Mudar a categoria de ${plural(total, "lançamento", "lançamentos")} seguindo as regras?`)) return;
  for (const [k, ids] of Object.entries(mudar)) { const [c, s] = k.split("|"); await estado.store.atualizarVarios(ids, { categoria: c, subcategoria: s || null }); }
  toast(`${plural(total, "lançamento atualizado", "lançamentos atualizados")}`);
});

$("#form-psp").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  estado.cfg.pagueSePrimeiro = { ativo: f.ativo.checked, tipo: f.tipo.value, valor: Number(f.valor.value) || 0, destinoId: f.destino.value, metaId: f.meta.value };
  await salvarCfg(f.ativo.checked ? "Pague-se primeiro ligado" : "Pague-se primeiro desligado");
});

// ---------------------------------------------------------------------
//  AVISOS EXTRAS (entram na lista de avisos da Visão geral)
// ---------------------------------------------------------------------
function alertasExtras(add, mes, atual, hoje) {
  const atrasadasS = typeof atrasadasSaude === "function" ? atrasadasSaude() : [];
  if (atrasadasS.length) add("medio", `${atrasadasS.length > 1 ? `<b>${atrasadasS.length} metas de saúde</b> passaram do prazo` : `<b>${esc(atrasadasS[0].titulo)}</b> passou do prazo`}. Que tal marcar?`, { txt: "Ver saúde", ir: "saude" });
  if (estado.casal && outroUid()) {
    const s = saldoCasal();
    if (Math.abs(s) >= 1) add("info", s > 0 ? `<b>${esc(nomeOutro())}</b> te deve <b>${fmt(s)}</b> das compras juntos.` : `Você deve <b>${fmt(-s)}</b> para <b>${esc(nomeOutro())}</b> das compras juntos.`, { txt: "Ver Nós dois", ir: "casal" });
  }
  if (mes === atual) {
    const dia = partes(hoje)[2];
    const inicio = `${atual}-01`;
    const semConferir = contasCaixa().filter((c) => c.tipo === "banco" && (!c.conferidoEm || c.conferidoEm < inicio));
    if ((dia >= 25 || dia <= 5) && semConferir.length) add("info", `Hora de conferir o saldo de <b>${esc(semConferir.map((c) => c.nome).join(", "))}</b> com o app do banco.`, { txt: "Conferir", ir: "contas" });
    for (const c of estado.cfg.caixinhas || []) {
      const falta = Number(c.valor) - (Number(c.guardado) || 0);
      if (c.mes === atual && falta > 0) add("medio", `<b>${esc(c.nome)}</b> vence este mês e faltam ${fmt(falta)} na caixinha.`, { txt: "Ver caixinhas", ir: "metas" });
    }
    for (const c of cartoesDeOutros()) {
      const devo = soma(estado.tudo.filter((l) => l.contaId === c.id && l.fatura && !l.deTerceiro && !l.pago && vencimentoFatura(c, l.fatura) <= dataMaisDias(hoje, 7)));
      if (devo > 0) add("medio", `Você precisa devolver <b>${fmt(devo)}</b> para <b>${esc(c.dono)}</b> (gastos no ${esc(c.nome)}).`, { txt: "Ver", ir: "emprestimos" });
    }
  }
  if ((estado.cfg.dividas || []).length && simularDividas(estado.cfg.dividas, estado.cfg.dividaExtra, estado.cfg.dividaEstrategia).travou)
    add("alto", "Alguma dívida tem parcela menor que os juros do mês: do jeito que está, ela não acaba.", { txt: "Ver dívidas", ir: "emprestimos" });
}

// ---------------------------------------------------------------------
//  Telas que ganharam partes novas
// ---------------------------------------------------------------------
const _resumo = RENDER.resumo, _metas = RENDER.metas, _emp = RENDER.emprestimos, _ajustes = RENDER.ajustes, _contas = RENDER.contas, _lanc = RENDER.lancamentos;
RENDER.resumo = () => { _resumo(); renderSaude(); renderObjetivosMes(); renderCasalMes(); };
RENDER.metas = () => { renderMetasAno(); renderLiberdade(); _metas(); renderCaixinhas(); };
RENDER.emprestimos = () => { renderDividas(); renderTerceiros(); _emp(); };
RENDER.ajustes = () => { _ajustes(); renderAjustesExtras(); };
RENDER.contas = () => { _contas(); };
RENDER.lancamentos = () => { _lanc(); if (!$("#rapido-preview").innerHTML) previaRapido(); };

function atualizarBadgeCasal() {
  const b = $("#badge-casal");
  if (!b) return;
  const s = estado.casal && outroUid() ? saldoCasal() : 0;
  b.hidden = !(s > 0.99);
  b.textContent = "!";
}

// ---------------------------------------------------------------------
//  Eventos das novidades
// ---------------------------------------------------------------------
document.addEventListener("click", async (e) => {
  const alvo = (sel) => e.target.closest(sel);
  let el;
  try {
    if ((el = alvo("[data-copiar]"))) { await navigator.clipboard?.writeText(el.dataset.copiar); toast("Código copiado"); }
    else if (alvo("[data-fechar-imp]")) dlgImp.close();
    else if (alvo("[data-saude-detalhe]")) abrirSaudeDetalhe();
    else if ((el = alvo("[data-conferir]"))) abrirConferir(el.dataset.conferir);
    else if ((el = alvo("[data-importar-conta]"))) abrirImportar(el.dataset.importarConta);
    else if ((el = alvo("[data-divida-pagar]"))) abrirPagarDivida(el.dataset.dividaPagar);
    else if ((el = alvo("[data-divida-editar]"))) abrirDivida(el.dataset.dividaEditar);
    else if ((el = alvo("[data-caixinha-guardar]"))) guardarCaixinha(el.dataset.caixinhaGuardar, el.dataset.mes || null);
    else if ((el = alvo("[data-caixinha-usar]"))) usarCaixinha(el.dataset.caixinhaUsar);
    else if ((el = alvo("[data-caixinha-editar]"))) abrirCaixinha(el.dataset.caixinhaEditar);
    else if ((el = alvo("[data-ano-editar]"))) abrirMetaAno(el.dataset.anoEditar);
    else if ((el = alvo("[data-ano-progresso]"))) progressoManualMetaAno(el.dataset.anoProgresso);
    else if ((el = alvo("[data-ano-feito]"))) { const a = estado.cfg.metasAno.find((x) => x.id === el.dataset.anoFeito); if (a) { a.feito = !a.feito; await salvarCfg(a.feito ? "Meta concluída!" : "Desmarcada"); } }
    else if ((el = alvo("[data-ano-nav]"))) { estado.anoMetas = (estado.anoMetas || anoPadraoMetas()) + Number(el.dataset.anoNav); renderAtivo(); }
    else if ((el = alvo("[data-regra-tirar]"))) { estado.cfg.regras = estado.cfg.regras.filter((r) => r.id !== el.dataset.regraTirar); await salvarCfg("Regra apagada"); }
    else if ((el = alvo("[data-casal-acao]"))) {
      const a = el.dataset.casalAcao;
      if (a === "criar") abrirCriarCasal(); else if (a === "entrar") abrirEntrarCasal(); else if (a === "compra") abrirCompra();
      else if (a === "meta") abrirMetaCasal(); else if (a === "acertar") abrirAcerto();
    }
    else if ((el = alvo("[data-casal-editar-compra]"))) { e.preventDefault(); abrirCompra(el.dataset.casalEditarCompra); }
    else if ((el = alvo("[data-casal-excluir-compra]"))) { e.preventDefault(); await excluirCompraCasal(el.dataset.casalExcluirCompra); }
    else if ((el = alvo("[data-casal-quitar]"))) { e.preventDefault(); abrirQuitarCompra(el.dataset.casalQuitar); }
    else if ((el = alvo("[data-casal-lancar-compra]"))) { e.preventDefault(); abrirLancarCompra(el.dataset.casalLancarCompra); }
    else if ((el = alvo("[data-casal-lancar-acerto]"))) abrirLancarAcerto(el.dataset.casalLancarAcerto);
    else if ((el = alvo("[data-casal-excluir-acerto]"))) await excluirAcertoCasal(el.dataset.casalExcluirAcerto);
    else if ((el = alvo("[data-casal-aporte]"))) abrirGuardarMetaCasal(el.dataset.casalAporte, el.dataset.mes || null);
    else if ((el = alvo("[data-casal-editar-meta]"))) abrirMetaCasal(el.dataset.casalEditarMeta);
    else if ((el = alvo("[data-casal-tirar-aporte]"))) {
      const [mid, aid] = el.dataset.casalTirarAporte.split("|");
      const m = estado.casalDados.metas.find((x) => x.id === mid);
      const ap = m?.aportes?.find((x) => x.id === aid);
      if (ap) await tirarAporteCasal(m, ap);
    }
    else if (alvo("[data-casal-revelar]")) revelarMetas();
    else if (alvo("[data-casal-sair]")) sairCasal(false);
    else if (alvo("[data-casal-desligar]")) sairCasal(true);
    else if ((el = alvo("[data-acao-global]"))) {
      const a = el.dataset.acaoGlobal;
      if (a === "nova-divida") abrirDivida(null);
      else if (a === "nova-caixinha") abrirCaixinha(null);
      else if (a === "nova-meta-ano") abrirMetaAno(null);
    }
    else if (alvo("#orc-copiar")) { const ant = estado.cfg.planos?.[somarMes(estado.mes, -1)] || estado.cfg.orcamentos || {}; await salvarPlano({ ...ant }); }
    else if (alvo("#orc-media")) {
      const p = {};
      estado.cfg.despesa.forEach((c) => { const m = media([1, 2, 3].map((i) => gastoCat(somarMes(estado.mes, -i), c)).filter((v) => v > 0)); if (m) p[c] = Math.ceil(m / 10) * 10; });
      await salvarPlano(p);
    }
    else if (alvo("#orc-salvar")) await salvarPlano();
  } catch (err) { console.error(err); toast(mensagemErro(err)); }
});

$("#orc-sobra").addEventListener("change", async (e) => { estado.cfg.sobraPassa = e.target.checked; await salvarCfg(e.target.checked ? "A sobra passa para o mês seguinte" : "Cada mês começa do zero"); });
$("#rapido-input").addEventListener("input", previaRapido);
$("#rapido-input").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); salvarRapido(); } });
$("#rapido-ok").addEventListener("click", salvarRapido);
$("#aba-emprestimos").addEventListener("submit", async (e) => {
  if (e.target.id !== "form-dividas") return;
  e.preventDefault();
  estado.cfg.dividaEstrategia = e.target.estrategia.value;
  estado.cfg.dividaExtra = arred(parseFloat(e.target.extra.value) || 0);
  await salvarCfg("Plano recalculado");
});


// ---------------------------------------------------------------------
//  METAS DE SAÚDE: consultas, hábitos da semana e marcos
//  Ficam no seu config (só você lê). As "compartilhadas" ganham uma cópia
//  no espaço do casal, sem as marcações; as "secretas" só aparecem na revelação.
// ---------------------------------------------------------------------
const SAUDE_SUGERIDAS = [
  { titulo: "Consulta com ortopedista de ombro", tipo: "consulta", status: "ativa", prazo: "2027-01-31" },
  { titulo: "Fazer os exames pedidos pelo ortopedista", tipo: "consulta", status: "ativa", prazo: "2027-02-28" },
  { titulo: "Dentista: avaliação e limpeza (1º semestre)", tipo: "consulta", status: "ativa", prazo: "2027-02-28" },
  { titulo: "Dentista: retorno e limpeza (2º semestre)", tipo: "consulta", status: "ativa", prazo: "2027-08-31" },
  { titulo: "Clínico geral: check-up", tipo: "consulta", status: "ativa", prazo: "2027-03-31" },
  { titulo: "Nutricionista: primeira consulta", tipo: "consulta", status: "ativa", prazo: "2027-03-31" },
  { titulo: "Oftalmologista: exame de vista", tipo: "consulta", status: "ativa", prazo: "2027-06-30" },
  { titulo: "Fazer as refeições principais, sem pular", tipo: "habito", status: "ativa", vezesPorSemana: 7 },
  { titulo: "Proteína em todas as refeições", tipo: "habito", status: "ativa", vezesPorSemana: 5 },
  { titulo: "Treino de pernas e abdômen", tipo: "habito", status: "pausada", vezesPorSemana: 2, observacoes: "Ativar com o ok do médico." },
  { titulo: "Fisioterapia do ombro", tipo: "habito", status: "pausada", vezesPorSemana: 2, observacoes: "Ajustar a frequência com o fisioterapeuta." },
  { titulo: "Conferir a carteira de vacinação", tipo: "marco", status: "ativa", prazo: "2027-04-30" },
  { titulo: "Definir o tratamento do ombro", tipo: "marco", status: "ativa", prazo: "2027-04-30" },
  { titulo: "Voltar à academia completa", tipo: "marco", status: "pausada", observacoes: "Só depois da liberação médica." }
];
const TIPOS_SAUDE = { consulta: ["Consulta", "stethoscope", "azul"], habito: ["Hábito", "repeat", "verde"], marco: ["Marco", "flag", "roxo"] };
const VIS_SAUDE = { privada: ["Só eu vejo", "lock"], compartilhada: ["O casal vê", "users"], secreta: ["Secreta até a revelação", "gift"] };
const DIAS_CURTOS = ["S", "T", "Q", "Q", "S", "S", "D"];

const metasSaude = () => (estado.cfg.saude ||= []);
// a lista sugerida é a do Rafael: só aparece na conta dele (nome da conta Google); a Ana cria as dela
const podeSugeridasSaude = () => /\brafael\b/i.test(semAcento(estado.usuario?.nome || "")) && !estado.cfg.saudeSugeridas;
const metaSaude = (id) => metasSaude().find((m) => m.id === id);
// semana de segunda a domingo
function segundaDa(iso) { const dow = new Date(iso + "T12:00:00").getDay(); return dataMaisDias(iso, -((dow + 6) % 7)); }
const diasDaSemana = (segunda) => Array.from({ length: 7 }, (_, i) => dataMaisDias(segunda, i));
const feitosNaSemana = (m, segunda) => diasDaSemana(segunda).filter((d) => m.marcas?.[d]).length;
function semanasCumpridas(m, ano = partes(hojeISO())[0]) {
  const alvo = Number(m.vezesPorSemana) || 7;
  let seg = segundaDa(`${ano}-01-01`), n = 0;
  const ate = segundaDa(hojeISO());
  while (seg <= ate) {
    if (partes(dataMaisDias(seg, 3))[0] === ano && feitosNaSemana(m, seg) >= alvo) n++;   // a semana conta para o ano da quinta-feira
    seg = dataMaisDias(seg, 7);
  }
  return n;
}
function situacaoSaude(m) {
  const hoje = hojeISO();
  if (m.status === "concluida") return { cod: "verde", txt: `Concluída${m.concluidoEm ? ` em ${dataBR(m.concluidoEm)}` : ""}`, ordem: 9 };
  if (m.status === "pausada") return { cod: "cinza", txt: "Pausada", ordem: 8 };
  if (m.tipo === "habito") return { cod: "cinza", txt: "", ordem: 5 };
  if (m.dataMarcada && m.dataMarcada.slice(0, 10) >= hoje)
    return { cod: "azul", txt: `Agendada ${dataBR(m.dataMarcada.slice(0, 10))}${m.dataMarcada.length > 10 ? ` às ${m.dataMarcada.slice(11, 16)}` : ""}`, ordem: 1 };
  if (m.prazo && m.prazo < hoje) return { cod: "vermelho", txt: `Atrasada desde ${dataBR(m.prazo)}`, ordem: 0, atrasada: true };
  if (m.prazo) { const d = diasEntre(hoje, m.prazo); return { cod: d <= 15 ? "amarelo" : "cinza", txt: d === 0 ? "Prazo é hoje" : `até ${dataBR(m.prazo)} · faltam ${plural(d, "dia", "dias")}`, ordem: 1 }; }
  return { cod: "cinza", txt: "Sem prazo", ordem: 3 };
}
// data que vale para ordenar: a marcada (se for futura) ou o prazo
const dataOrdemSaude = (m) => (m.dataMarcada && m.dataMarcada.slice(0, 10) >= hojeISO() ? m.dataMarcada.slice(0, 10) : m.prazo) || "9999";
const atrasadasSaude = () => metasSaude().filter((m) => situacaoSaude(m).atrasada);

async function salvarSaude(msg) {
  await salvarCfg(msg);
  sincronizarSaudeCasal();
  contarMetasNoCasal();
}

// cópia das compartilhadas no espaço do casal (sem marcações)
function sincronizarSaudeCasal() {
  if (!estado.casal || !estado.cfg.casalId) return;
  const eu = meuUid();
  const minhas = metasSaude().filter((m) => m.visibilidade === "compartilhada");
  const ids = new Set();
  for (const m of minhas) {
    const docId = `${eu}_${m.id}`;
    ids.add(docId);
    const dados = { dono: eu, titulo: m.titulo, tipo: m.tipo, status: m.status, prazo: m.prazo || null, dataMarcada: m.dataMarcada || null,
      local: m.local || "", vezesPorSemana: m.vezesPorSemana || null, concluidoEm: m.concluidoEm || null };
    const atual = estado.casalDados.saude?.find((x) => x.id === docId);
    const igual = atual && Object.entries(dados).every(([k, v]) => (atual[k] ?? null) === v);
    if (!igual) estado.store.casal.definir(estado.cfg.casalId, "saude", docId, dados).catch(() => {});
  }
  for (const x of estado.casalDados.saude || []) if (x.dono === eu && !ids.has(x.id)) estado.store.casal.remover(estado.cfg.casalId, "saude", x.id).catch(() => {});
}

// ---------- painel "Metas e saúde" na Visão geral ----------
// metas de dinheiro, consultas, marcos e hábitos da semana, com o que já foi concluído
function pmLinhaSaude(m, extra = false) {
  const st = situacaoSaude(m);
  const [, icone, cor] = TIPOS_SAUDE[m.tipo];
  return `<div class="pm-item ${extra ? "pm-extra" : ""}">
    <span class="ic-cat ${cor}">${ic(icone)}</span>
    <div class="info"><b>${esc(m.titulo)}</b><span class="meta">${st.txt ? `<span class="badge ${st.cod}">${esc(st.txt)}</span>` : ""}${m.local ? `<span class="sub">${ic("map-pin")}${esc(m.local)}</span>` : ""}</span></div>
    <div class="dir"><button class="btn btn-verde btn-pequeno" data-saude-concluir="${m.id}">${ic("check")}Concluir</button></div>
  </div>`;
}
function pmLinhaFeita(m) {
  return `<div class="pm-item feito">
    <span class="ic-cat verde">${ic("circle-check")}</span>
    <div class="info"><b>${esc(m.titulo)}</b><span class="sub">${TIPOS_SAUDE[m.tipo][0]} concluíd${m.tipo === "marco" || m.tipo === "habito" ? "o" : "a"}${m.concluidoEm ? ` em ${dataBR(m.concluidoEm)}` : ""}</span></div>
    <div class="dir"><span class="badge verde">${ic("check")}Feito</span></div>
  </div>`;
}
function pmLinhaHabito(m, seg, hoje) {
  const a = Number(m.vezesPorSemana) || 7, f = feitosNaSemana(m, seg), ok = f >= a;
  return `<div class="pm-hab">
    <div class="pm-linha"><b>${esc(m.titulo)}</b><span class="badge ${ok ? "verde" : "cinza"}">${ok ? ic("check") : ""}${f} de ${a}</span></div>
    <div class="hab-dias">${diasDaSemana(seg).map((d, i) => `<button class="hab-dia ${m.marcas?.[d] ? "feito" : ""} ${d === hoje ? "hoje" : ""}" ${d > hoje ? "disabled" : ""}
      data-saude-dia="${m.id}|${d}" title="${dataBR(d)}" aria-label="${esc(m.titulo)}, ${dataBR(d)}${m.marcas?.[d] ? ", feito" : ""}">${DIAS_CURTOS[i]}</button>`).join("")}</div>
  </div>`;
}
function pmLinhaAno(a) {
  const pct = progressoMetaAno(a), ok = pct >= 100;
  const atual = valorAtualMetaAno(a);
  const det = ok ? "Concluída" : a.tipo === "dinheiro" ? `${fmt(atual)} de ${fmt(a.alvo)}` : a.tipo === "numero" ? `${atual} de ${a.alvo} ${esc(a.unidade || "")}` : "A fazer";
  const acao = a.tipo === "concluir"
    ? `<button class="btn ${a.feito ? "btn-secundario" : "btn-verde"} btn-pequeno" data-ano-feito="${a.id}">${ic(a.feito ? "rotate-ccw" : "check")}${a.feito ? "Desmarcar" : "Consegui!"}</button>`
    : ok ? `<span class="badge verde">${ic("check")}Feito</span>`
    : !a.metaId ? `<button class="btn btn-secundario btn-pequeno" data-ano-progresso="${a.id}">${ic("plus")}Progresso</button>` : "";
  return `<div class="pm-item ${ok ? "feito" : ""}">
    <span class="ic-cat ${ok ? "verde" : "roxo"}">${ic(ok ? "trophy" : a.tipo === "dinheiro" ? "piggy-bank" : a.tipo === "numero" ? "hash" : "flag")}</span>
    <div class="info"><div class="pm-linha"><b>${esc(a.titulo)}</b>${a.tipo !== "concluir" ? `<span class="num">${Math.round(pct)}%</span>` : ""}</div>
      ${a.tipo !== "concluir" ? `<div class="barra verde"><div style="width:${pct}%"></div></div>` : ""}
      <span class="sub">${det}</span></div>
    <div class="dir">${acao}</div>
  </div>`;
}
function renderSaudeResumo() {
  const box = $("#metas-saude-card");
  if (!box) return;
  const hoje = hojeISO(), seg = segundaDa(hoje);
  const saude = metasSaude();
  const anoM = anoPadraoMetas();
  const doAno = (estado.cfg.metasAno || []).filter((a) => Number(a.ano) === anoM);
  box.hidden = false;
  const topo = `<div class="card-topo"><h2>${ic("heart-pulse")} <span>Saúde e metas do ano</span></h2>
    <div class="flex gap-3"><button class="btn-link" data-ir="saude">Saúde</button><button class="btn-link" data-ir="metas">Metas do ano</button></div></div>`;
  if (!saude.length && !doAno.length) {
    box.innerHTML = `${topo}
      <p class="sub">Aqui ficam as consultas, os hábitos da semana, os marcos e as metas do ano, com o que já foi concluído.</p>
      <div class="flex flex-wrap gap-2">
        ${podeSugeridasSaude() ? `<button class="btn btn-secundario btn-pequeno" data-saude-sugeridas>${ic("heart-pulse")}Adicionar metas de saúde sugeridas</button>`
          : `<button class="btn btn-secundario btn-pequeno" data-saude-nova>${ic("heart-pulse")}Meta de saúde</button>`}</div>`;
    icones();
    return;
  }
  // números do topo
  const doTipo = (t) => saude.filter((m) => m.tipo === t);
  const consultasPend = doTipo("consulta").filter((m) => m.status === "ativa");
  const consultasFeitas = doTipo("consulta").filter((m) => m.status === "concluida");
  const atrasadas = atrasadasSaude();
  const habitos = doTipo("habito").filter((m) => m.status === "ativa");
  const habOk = habitos.filter((m) => feitosNaSemana(m, seg) >= (Number(m.vezesPorSemana) || 7));
  const marcos = doTipo("marco"), marcosFeitos = marcos.filter((m) => m.status === "concluida");
  const anoFeitas = doAno.filter((a) => progressoMetaAno(a) >= 100);
  const saudeFeitas = saude.filter((m) => m.status === "concluida");
  const concluidas = saudeFeitas.length + anoFeitas.length;
  const totalMetas = saude.filter((m) => m.tipo !== "habito").length + doAno.length;
  const chips = `<div class="pm-chips pm-chips-4">
    <div class="cm-kpi"><span class="rotulo">Consultas</span><b>${plural(consultasPend.length, "pendente", "pendentes")}</b><span class="sub">${plural(consultasFeitas.length, "concluída", "concluídas")}${atrasadas.length ? ` · <span class="negativo">${plural(atrasadas.length, "atrasada", "atrasadas")}</span>` : ""}</span></div>
    <div class="cm-kpi"><span class="rotulo">Hábitos da semana</span><b>${habOk.length} de ${habitos.length}</b><span class="sub">cumpridos até agora</span></div>
    <div class="cm-kpi"><span class="rotulo">Marcos</span><b>${marcosFeitos.length} de ${marcos.length}</b><span class="sub">concluídos</span></div>
    <div class="cm-kpi destaque"><span class="rotulo">Concluídas</span><b>${concluidas} de ${totalMetas}</b><span class="sub">consultas, marcos e metas do ano</span></div>
  </div>`;

  // consultas e marcos (cada um na sua coluna): atrasadas, agendadas e prazos; depois as concluídas mais recentes
  const pausadas = saude.filter((m) => m.status === "pausada");
  const colTipo = (tipo, titulo, vazio) => {
    const pend = saude.filter((m) => m.tipo === tipo && m.status === "ativa")
      .sort((a, b) => situacaoSaude(a).ordem - situacaoSaude(b).ordem || dataOrdemSaude(a).localeCompare(dataOrdemSaude(b)) || a.titulo.localeCompare(b.titulo));
    const feitas = saude.filter((m) => m.tipo === tipo && m.status === "concluida").sort((a, b) => (b.concluidoEm || "").localeCompare(a.concluidoEm || ""));
    const paus = pausadas.filter((m) => m.tipo === tipo);
    const nenhuma = !pend.length && !feitas.length && !paus.length;
    return `<div class="pm-col">
      <div class="casal-mes-tit"><span>${titulo}</span><button class="btn-link" data-saude-nova>${ic("plus")}Nova</button></div>
      ${pend.slice(0, 6).map((m, i) => pmLinhaSaude(m, i >= 4)).join("")}
      ${pend.length > 6 ? `<button class="pm-nota" data-ir="saude">Ver todas as pendentes (${pend.length})</button>`
        : pend.length > 4 ? `<button class="pm-nota pm-so-celular" data-ir="saude">Ver todas as pendentes (${pend.length})</button>` : ""}
      ${nenhuma ? (podeSugeridasSaude() ? `<button class="btn btn-secundario btn-pequeno" data-saude-sugeridas>${ic("plus")}Adicionar metas de saúde sugeridas</button>` : `<p class="vazio">${vazio}</p>`) : ""}
      ${!pend.length && feitas.length ? `<p class="vazio">${ic("party-popper")}Nada pendente. Tudo concluído!</p>` : ""}
      ${paus.length ? `<button class="pm-nota" data-ir="saude">${ic("pause")}${plural(paus.length, "pausado", "pausados")}: ${paus.map((m) => esc(m.titulo)).join(", ")}</button>` : ""}
      ${feitas.length ? `<div class="pm-sub-tit">Concluíd${tipo === "marco" ? "o" : "a"}s (${feitas.length})</div>${feitas.slice(0, 3).map(pmLinhaFeita).join("")}
        ${feitas.length > 3 ? `<button class="pm-nota" data-painel-concluidas>Ver todas as concluídas</button>` : ""}` : ""}
    </div>`;
  };
  const colSaude = colTipo("consulta", "Consultas", "Nenhuma consulta.") + colTipo("marco", "Marcos", "Nenhum marco.");

  // hábitos: marca o dia aqui mesmo
  const habPausados = pausadas.filter((m) => m.tipo === "habito");
  const colHab = `<div class="pm-col">
    <div class="casal-mes-tit"><span>Hábitos da semana</span><span class="pm-semana">${dataBR(seg).slice(0, 5)} a ${dataBR(dataMaisDias(seg, 6)).slice(0, 5)}</span></div>
    ${habitos.map((m) => pmLinhaHabito(m, seg, hoje)).join("") || `<p class="vazio">Nenhum hábito ativo.</p>`}
    ${habPausados.length ? `<button class="pm-nota" data-ir="saude">${ic("pause")}${plural(habPausados.length, "hábito pausado", "hábitos pausados")}: ${habPausados.map((m) => esc(m.titulo)).join(", ")}</button>` : ""}
  </div>`;

  // metas secretas do ano: ficam fechadas até você abrir (para ninguém ver de relance)
  const abertas = pref.ler("painel-secretas") === "1";
  const linhaAno = doAno.length ? `<div class="pm-ano">
    <div class="casal-mes-tit"><span>${ic("gift")} Metas secretas de ${anoM} · ${anoFeitas.length} de ${doAno.length} concluída${doAno.length > 1 ? "s" : ""}</span>
      <button class="btn-link" data-painel-secretas>${ic(abertas ? "eye-off" : "eye")}${abertas ? "Esconder" : "Mostrar"}</button></div>
    ${abertas ? `<div class="pm-ano-lista">${[...doAno].sort((a, b) => progressoMetaAno(a) - progressoMetaAno(b)).map(pmLinhaAno).join("")}</div>` : ""}
  </div>` : "";

  box.innerHTML = `${topo}
    ${atrasadas.length ? `<div class="alerta-card alto"><span class="ic">${ic("triangle-alert")}</span><div><b>${plural(atrasadas.length, "consulta atrasada", "consultas atrasadas")}</b>: ${atrasadas.slice(0, 3).map((m) => esc(m.titulo)).join(", ")}</div></div>` : ""}
    ${chips}
    <div class="pm-grade pm-grade-3">${colHab}${colSaude}</div>
    ${linhaAno}`;
  icones();
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-painel-secretas]")) {
    pref.gravar("painel-secretas", pref.ler("painel-secretas") === "1" ? "0" : "1");
    renderSaudeResumo();
  } else if (e.target.closest("[data-painel-concluidas]")) {
    estado.abaSaude = "concluida";
    irPara("saude");
  }
});

// ---------- página Saúde ----------
RENDER.saude = function renderPaginaSaude() {
  const aba = estado.abaSaude || "consulta";
  $$("[data-aba-saude]").forEach((b) => b.classList.toggle("ativo", b.dataset.abaSaude === aba));
  const todas = metasSaude();
  const box = $("#saude-lista");
  const kpi = $("#saude-kpis");
  const hoje = hojeISO(), seg = segundaDa(hoje);
  const ativas = todas.filter((m) => m.status === "ativa");
  const habitos = ativas.filter((m) => m.tipo === "habito");
  const cumpridosSemana = habitos.filter((m) => feitosNaSemana(m, seg) >= (Number(m.vezesPorSemana) || 7)).length;
  const concluidasAno = todas.filter((m) => m.status === "concluida" && (m.concluidoEm || "").startsWith(String(partes(hoje)[0]))).length;
  kpi.innerHTML = todas.length ? `
    <div class="kpi"><div class="kpi-topo"><span class="kpi-icone azul">${ic("stethoscope")}</span><span class="kpi-rotulo">Consultas pendentes</span></div><strong class="kpi-valor">${ativas.filter((m) => m.tipo === "consulta").length}</strong><span class="sub">${atrasadasSaude().length ? `${atrasadasSaude().length} atrasada(s)` : "nenhuma atrasada"}</span></div>
    <div class="kpi"><div class="kpi-topo"><span class="kpi-icone verde">${ic("repeat")}</span><span class="kpi-rotulo">Hábitos cumpridos na semana</span></div><strong class="kpi-valor">${cumpridosSemana} de ${habitos.length}</strong><span class="sub">semana de ${dataBR(seg)} a ${dataBR(dataMaisDias(seg, 6))}</span></div>
    <div class="kpi"><div class="kpi-topo"><span class="kpi-icone roxo" style="background:#F5F3FF;color:#7C3AED">${ic("flag")}</span><span class="kpi-rotulo">Marcos pendentes</span></div><strong class="kpi-valor">${ativas.filter((m) => m.tipo === "marco").length}</strong></div>
    <div class="kpi kpi-escuro"><div class="kpi-topo"><span class="kpi-icone escuro">${ic("circle-check")}</span><span class="kpi-rotulo">Concluídas em ${partes(hoje)[0]}</span></div><strong class="kpi-valor">${concluidasAno}</strong></div>` : "";

  if (!todas.length) {
    box.innerHTML = podeSugeridasSaude() ? `<div class="card casal-convite">
      <span class="ic-cat verde" style="width:52px;height:52px">${ic("heart-pulse")}</span>
      <h2 class="text-xl font-extrabold">Metas de saúde de 2027</h2>
      <p class="sub">Consultas com prazo (ortopedista do ombro, dentista, check-up, nutricionista, oftalmo), hábitos da semana (refeições, proteína, treino, fisioterapia) e marcos (vacinas, tratamento do ombro, voltar à academia). São 14 metas, todas privadas. Os treinos começam pausados até a liberação médica.</p>
      <div class="flex flex-wrap gap-2 justify-center"><button class="btn btn-primario" data-saude-sugeridas>${ic("plus")}Adicionar metas sugeridas</button>
        <button class="btn btn-secundario" data-saude-dispensar>Começar do zero</button></div>
    </div>` : `<div class="card casal-convite">
      <span class="ic-cat verde" style="width:52px;height:52px">${ic("heart-pulse")}</span>
      <h2 class="text-xl font-extrabold">Suas metas de saúde</h2>
      <p class="sub">Consultas com prazo (dentista, check-up, exames), hábitos que se repetem na semana (treinar, comer bem, beber água) e marcos feitos uma vez. Cada meta pode ser só sua, vista pelo casal ou secreta até a revelação de dezembro.</p>
      <button class="btn btn-primario" data-saude-nova>${ic("plus")}Criar a primeira meta</button>
    </div>`;
    renderSaudeCasal();
    icones();
    return;
  }
  let lista;
  if (aba === "concluida") lista = todas.filter((m) => m.status === "concluida").sort((a, b) => (b.concluidoEm || "").localeCompare(a.concluidoEm || ""));
  else lista = todas.filter((m) => m.tipo === aba && m.status !== "concluida")
    .sort((a, b) => situacaoSaude(a).ordem - situacaoSaude(b).ordem || dataOrdemSaude(a).localeCompare(dataOrdemSaude(b)) || a.titulo.localeCompare(b.titulo));
  box.innerHTML = lista.map((m) => (m.tipo === "habito" && aba !== "concluida" ? linhaHabito(m) : linhaMetaSaude(m))).join("")
    || `<div class="card-vazio">${ic(aba === "concluida" ? "circle-check" : TIPOS_SAUDE[aba][1])}${aba === "concluida" ? "Nada concluído ainda." : `Nenhum${aba === "habito" ? "" : "a"} ${TIPOS_SAUDE[aba][0].toLowerCase()} aqui.`}</div>`;
  renderSaudeCasal();
  icones();
};

function badgeVis(m) {
  const [txt, i] = VIS_SAUDE[m.visibilidade || "privada"];
  return `<span class="badge cinza" title="${txt}">${ic(i)}${txt}</span>`;
}

function linhaMetaSaude(m) {
  const [, icone, cor] = TIPOS_SAUDE[m.tipo];
  const st = situacaoSaude(m);
  const pausada = m.status === "pausada";
  return `<div class="card meta-saude ${pausada ? "pausada" : ""}">
    <span class="ic-cat ${cor}">${ic(icone)}</span>
    <div class="info">
      <strong>${esc(m.titulo)}</strong>
      <span class="meta">${st.txt ? `<span class="badge ${st.cod}">${esc(st.txt)}</span>` : ""}${m.local ? `<span>${ic("map-pin")}${esc(m.local)}</span>` : ""}${Number(m.custoPrevisto) ? `<span>${ic("wallet")}${fmt(m.custoPrevisto)}</span>` : ""}${m.repetirMeses ? `<span>${ic("refresh-cw")}a cada ${plural(m.repetirMeses, "mês", "meses")}</span>` : ""}${badgeVis(m)}</span>
      ${m.observacoes ? `<span class="sub">${esc(m.observacoes)}</span>` : ""}
    </div>
    <div class="acoes">
      ${m.status === "concluida" && m.despesaEm ? `<button class="btn btn-secundario btn-pequeno" ${attrFiltro({ cat: "Saúde", mes: m.despesaEm.slice(0, 7) })}>${ic("receipt")}Ver despesa</button>` : ""}
      ${m.status === "concluida" ? `<button class="btn btn-secundario btn-pequeno" data-saude-reabrir="${m.id}">${ic("rotate-ccw")}Reabrir</button>`
        : pausada ? `<button class="btn btn-primario btn-pequeno" data-saude-ativar="${m.id}">${ic("play")}Ativar</button>`
        : `<button class="btn btn-verde btn-pequeno" data-saude-concluir="${m.id}">${ic("check")}Concluir</button>`}
      <button class="btn-icone" data-saude-editar="${m.id}" aria-label="Editar">${ic("pencil")}</button>
    </div>
  </div>`;
}

function linhaHabito(m) {
  const hoje = hojeISO(), seg = segundaDa(hoje);
  const alvo = Number(m.vezesPorSemana) || 7, feitos = feitosNaSemana(m, seg);
  const pausada = m.status === "pausada";
  const ano = partes(hoje)[0];
  return `<div class="card meta-saude habito ${pausada ? "pausada" : ""}">
    <span class="ic-cat verde">${ic("repeat")}</span>
    <div class="info">
      <strong>${esc(m.titulo)}</strong>
      <span class="meta">${pausada ? `<span class="badge cinza">Pausada</span>` : `<span class="badge ${feitos >= alvo ? "verde" : "cinza"}">${feitos} de ${alvo} esta semana</span>`}<span>${ic("trophy")}${plural(semanasCumpridas(m, ano), "semana cumprida", "semanas cumpridas")} em ${ano}</span>${badgeVis(m)}</span>
      ${m.observacoes ? `<span class="sub">${esc(m.observacoes)}</span>` : ""}
    </div>
    <div class="hab-dias">${diasDaSemana(seg).map((d, i) => `<button class="hab-dia ${m.marcas?.[d] ? "feito" : ""} ${d === hoje ? "hoje" : ""}" ${d > hoje || pausada ? "disabled" : ""}
      data-saude-dia="${m.id}|${d}" title="${dataBR(d)}" aria-label="${dataBR(d)}${m.marcas?.[d] ? " feito" : ""}">${DIAS_CURTOS[i]}</button>`).join("")}</div>
    <div class="acoes">
      ${pausada ? `<button class="btn btn-primario btn-pequeno" data-saude-ativar="${m.id}">${ic("play")}Ativar</button>` : ""}
      <button class="btn-icone" data-saude-editar="${m.id}" aria-label="Editar">${ic("pencil")}</button>
    </div>
  </div>`;
}

function renderSaudeCasal() {
  const sec = $("#saude-casal");
  const eu = meuUid();
  const delas = (estado.casalDados?.saude || []).filter((x) => x.dono !== eu);
  sec.hidden = !estado.casal || !delas.length;
  if (sec.hidden) return;
  sec.innerHTML = `<div class="secao-topo"><div><h2>Do casal</h2><p class="sub">Metas de saúde que ${esc(nomeOutro())} compartilhou. Só leitura.</p></div></div>
    <div class="grid gap-3">${delas.sort((a, b) => (a.status === "concluida") - (b.status === "concluida") || (a.prazo || "9").localeCompare(b.prazo || "9")).map((x) => {
      const st = situacaoSaude({ ...x, marcas: {} });
      const [, icone, cor] = TIPOS_SAUDE[x.tipo] || TIPOS_SAUDE.marco;
      return `<div class="card meta-saude ${x.status === "pausada" ? "pausada" : ""}"><span class="ic-cat ${cor}">${ic(icone)}</span>
        <div class="info"><strong>${esc(x.titulo)}</strong><span class="meta">${x.tipo === "habito" ? `<span class="badge cinza">${x.vezesPorSemana || 7}x por semana</span>` : ""}${st.txt ? `<span class="badge ${st.cod}">${esc(st.txt)}</span>` : ""}${x.local ? `<span>${ic("map-pin")}${esc(x.local)}</span>` : ""}</span></div></div>`;
    }).join("")}</div>`;
}

// ---------- criar / editar ----------
function abrirMetaSaude(id = null) {
  const m = id ? metaSaude(id) : null;
  const tipoIni = m?.tipo || (estado.abaSaude && estado.abaSaude !== "concluida" ? estado.abaSaude : "consulta");
  abrirForm({
    titulo: m ? "Editar meta de saúde" : "Nova meta de saúde",
    campos: [
      { name: "titulo", label: "Título", value: m?.titulo, required: true, maxlength: 80, placeholder: "Ex.: Dentista, treinar, check-up" },
      { name: "tipo", label: "Tipo", type: "select", value: tipoIni, options: [
        { value: "consulta", label: "Consulta (tem data, marca e conclui)" }, { value: "habito", label: "Hábito (repete toda semana)" }, { value: "marco", label: "Marco (feito uma vez)" }] },
      { name: "prazo", label: "Prazo (opcional)", type: "date", value: m?.prazo || "" },
      { name: "dataMarcada", label: "Data e hora marcadas (opcional)", type: "datetime-local", value: m?.dataMarcada || "" },
      { name: "local", label: "Local (opcional)", value: m?.local || "", maxlength: 80, placeholder: "Ex.: Clínica Ortoclin, Balneário Camboriú" },
      { name: "vezesPorSemana", label: "Vezes por semana (1 a 7)", type: "number", min: 1, max: 7, step: "1", inputmode: "numeric", value: m?.vezesPorSemana ?? 3 },
      { name: "repetirMeses", label: "Repetir a cada quantos meses (opcional)", type: "number", min: 1, max: 60, step: "1", inputmode: "numeric", value: m?.repetirMeses ?? "",
        ajuda: "Ao concluir, o site pergunta se quer criar a próxima." },
      { name: "custoPrevisto", label: "Custo previsto (R$, opcional)", type: "number", min: 0, step: "0.01", value: m?.custoPrevisto ?? "" },
      { name: "visibilidade", label: "Quem pode ver", type: "select", value: m?.visibilidade || "privada", options: [
        { value: "privada", label: "Só eu" }, { value: "compartilhada", label: "O casal vê (só eu edito)" }, { value: "secreta", label: "Secreta até a revelação de dezembro" }] },
      { name: "status", label: "Situação", type: "select", value: m?.status || "ativa", options: [
        { value: "ativa", label: "Ativa" }, { value: "pausada", label: "Pausada" }, ...(m?.status === "concluida" ? [{ value: "concluida", label: "Concluída" }] : [])] },
      { name: "observacoes", label: "Observações (opcional)", type: "textarea", value: m?.observacoes || "", maxlength: 300 }
    ],
    aoMudar: (f) => {
      const t = f.tipo.value;
      const mostrar = { prazo: t !== "habito", dataMarcada: t === "consulta", local: t === "consulta", vezesPorSemana: t === "habito", repetirMeses: t === "consulta", custoPrevisto: t !== "habito" };
      for (const [k, v] of Object.entries(mostrar)) f.querySelector(`[data-campo="${k}"]`).hidden = !v;
    },
    aoExcluir: m ? async () => {
      if (!confirm(`Excluir "${m.titulo}"? As marcações dela também somem.`)) return false;
      estado.cfg.saude = metasSaude().filter((x) => x.id !== m.id);
      await salvarSaude("Meta excluída");
    } : null,
    aoSalvar: async (v) => {
      const vezes = Math.round(Number(v.vezesPorSemana));
      if (v.tipo === "habito" && !(vezes >= 1 && vezes <= 7)) { toast("Escolha de 1 a 7 vezes por semana."); return false; }
      const dados = {
        titulo: v.titulo, tipo: v.tipo, status: v.status, visibilidade: v.visibilidade,
        prazo: v.tipo !== "habito" ? v.prazo || null : null,
        dataMarcada: v.tipo === "consulta" ? v.dataMarcada || null : null,
        local: v.tipo === "consulta" ? v.local : "",
        vezesPorSemana: v.tipo === "habito" ? vezes : null,
        repetirMeses: v.tipo === "consulta" && v.repetirMeses ? Math.round(v.repetirMeses) : null,
        custoPrevisto: v.tipo !== "habito" && v.custoPrevisto ? arred(v.custoPrevisto) : null,
        observacoes: v.observacoes,
        ano: v.visibilidade === "secreta" ? m?.ano || anoPadraoMetas() : m?.ano || null
      };
      if (m) Object.assign(m, dados, dados.status !== "concluida" ? { concluidoEm: null } : {});
      else metasSaude().push({ id: novoId(), ...dados, marcas: {}, criadoEm: hojeISO(), concluidoEm: null });
      await salvarSaude(m ? "Meta atualizada" : "Meta criada");
    }
  });
}

async function adicionarSugeridasSaude() {
  if (!podeSugeridasSaude()) { toast("As metas sugeridas já foram adicionadas."); return; }
  if (!confirm(`Adicionar as ${SAUDE_SUGERIDAS.length} metas sugeridas? Todas entram como privadas (só você vê).`)) return;
  const existentes = new Set(metasSaude().map((m) => semAcento(m.titulo)));
  const hoje = hojeISO();
  for (const s of SAUDE_SUGERIDAS) {
    if (existentes.has(semAcento(s.titulo))) continue;    // nunca duplica
    metasSaude().push({ id: novoId(), titulo: s.titulo, tipo: s.tipo, status: s.status, visibilidade: "privada", prazo: s.prazo || null, dataMarcada: null,
      local: "", vezesPorSemana: s.vezesPorSemana || null, repetirMeses: null, custoPrevisto: null, observacoes: s.observacoes || "",
      marcas: {}, criadoEm: hoje, concluidoEm: null, ano: null });
  }
  estado.cfg.saudeSugeridas = hoje;
  await salvarSaude("Metas de saúde adicionadas");
}

// ---------- concluir (com despesa e repetição opcionais) ----------
function concluirMetaSaude(id) {
  const m = metaSaude(id);
  if (!m) return;
  if (m.tipo !== "consulta") {
    m.status = "concluida"; m.concluidoEm = hojeISO();
    salvarSaude("Marco concluído!");
    return;
  }
  const temCasal = estado.casal && outroUid();
  const proxima = (data, meses) => { const [y, mm, d] = partes(data); const alvo = somarMes(`${y}-${String(mm).padStart(2, "0")}`, meses); return diaNoMes(alvo, d); };
  abrirForm({
    titulo: "Concluir consulta",
    texto: `<p><b>${esc(m.titulo)}</b></p>`,
    ok: "Concluir",
    campos: [
      { name: "data", label: "Quando foi", type: "date", value: m.dataMarcada?.slice(0, 10) && m.dataMarcada.slice(0, 10) <= hojeISO() ? m.dataMarcada.slice(0, 10) : hojeISO(), required: true },
      ...(m.repetirMeses ? [{ name: "repetir", label: `Criar a próxima daqui a ${plural(m.repetirMeses, "mês", "meses")}`, type: "checkbox", value: true }] : []),
      { name: "lancar", label: "Lançar o custo como despesa em Saúde", type: "checkbox", value: false },
      { name: "valor", label: "Valor pago (R$)", type: "number", min: 0, step: "0.01", value: m.custoPrevisto ?? "", hidden: true },
      { name: "conta", label: "Pago com", type: "select", value: contas()[0]?.id, options: opcoesContas(contas()), hidden: true },
      ...(temCasal ? [{ name: "onde", label: "Onde lançar", type: "select", value: "meu", hidden: true, options: [
        { value: "meu", label: "Só no meu controle" }, { value: "casal", label: `Compra juntos com ${nomeOutro()} (meio a meio)` }],
        ajuda: m.visibilidade === "compartilhada" ? "" : `Em Nós dois a compra aparece só como "Saúde", sem revelar a consulta.` }] : [])
    ],
    aoMudar: (f) => { ["valor", "conta", "onde"].forEach((k) => { const el = f.querySelector(`[data-campo="${k}"]`); if (el) el.hidden = !f.lancar.checked; }); },
    aoSalvar: async (v) => {
      if (v.lancar && !(v.valor > 0)) { toast("Coloque o valor pago."); return false; }
      m.status = "concluida"; m.concluidoEm = v.data;
      if (v.repetir && m.repetirMeses) {
        metasSaude().push({ ...m, id: novoId(), status: "ativa", prazo: proxima(v.data, m.repetirMeses), dataMarcada: null, concluidoEm: null, criadoEm: hojeISO(), marcas: {} });
      }
      if (v.lancar) {
        garantirCategoria("Saúde");
        const conta = contaPorId(v.conta);
        const sub = (estado.cfg.subcategorias?.["Saúde"] || []).includes("Consultas") ? "Consultas" : null;
        if (v.onde === "casal") {
          const desc = m.visibilidade === "compartilhada" ? m.titulo : "Saúde";
          const metade = arred(Math.floor((v.valor / 2) * 100) / 100);
          const compra = { descricao: desc, data: v.data, categoria: "Saúde", total: arred(v.valor), pagoPor: meuUid(), divisao: "igual",
            partes: { [meuUid()]: metade, [outroUid()]: arred(v.valor - metade) }, itens: [], obs: "" };
          const cid = await estado.store.casal.adicionar(estado.cfg.casalId, "compras", { ...compra, criadoPor: meuUid(), lancadoPor: {} });
          await lancarCompraNoControle({ id: cid, ...compra }, v.conta);
        } else {
          await estado.store.adicionarVarios(gerarItens({ tipo: "despesa", descricao: m.titulo, valor: arred(v.valor), data: v.data, mes: v.data.slice(0, 7),
            categoria: "Saúde", subcategoria: sub, destinoId: null, pago: conta.tipo !== "cartao", fatura: null, obs: "Meta de saúde concluída" }, conta));
        }
      }
      if (v.lancar) m.despesaEm = v.data;
      await salvarSaude(v.lancar ? "Consulta concluída e despesa lançada" : "Consulta concluída!");
    }
  });
}

// ---------- eventos ----------
document.addEventListener("click", async (e) => {
  const alvo = (sel) => e.target.closest(sel);
  let el;
  try {
    if ((el = alvo("[data-aba-saude]"))) { estado.abaSaude = el.dataset.abaSaude; RENDER.saude(); }
    else if (alvo("[data-saude-nova]")) abrirMetaSaude(null);
    else if (alvo("[data-saude-sugeridas]")) adicionarSugeridasSaude();
    else if (alvo("[data-saude-dispensar]")) { estado.cfg.saudeSugeridas = "dispensado"; await salvarCfg(); abrirMetaSaude(null); }
    else if ((el = alvo("[data-saude-editar]"))) abrirMetaSaude(el.dataset.saudeEditar);
    else if ((el = alvo("[data-saude-concluir]"))) concluirMetaSaude(el.dataset.saudeConcluir);
    else if ((el = alvo("[data-saude-ativar]"))) { const m = metaSaude(el.dataset.saudeAtivar); if (m) { m.status = "ativa"; await salvarSaude("Meta ativada"); } }
    else if ((el = alvo("[data-saude-reabrir]"))) { const m = metaSaude(el.dataset.saudeReabrir); if (m) { m.status = "ativa"; m.concluidoEm = null; await salvarSaude("Meta reaberta"); } }
    else if ((el = alvo("[data-saude-dia]"))) {
      const [id, dia] = el.dataset.saudeDia.split("|");
      const m = metaSaude(id);
      if (!m || dia > hojeISO() || m.status !== "ativa") return;
      m.marcas ||= {};
      if (m.marcas[dia]) delete m.marcas[dia]; else m.marcas[dia] = true;   // uma marcação por dia; clicar de novo desmarca
      await estado.store.salvarConfig(estado.cfg);
      renderAtivo();
    }
  } catch (err) { console.error(err); toast(mensagemErro(err)); }
});

const _resumoSaude = RENDER.resumo;
RENDER.resumo = () => { _resumoSaude(); renderSaudeResumo(); };

// ---------------------------------------------------------------------
//  NÓS DOIS NO MÊS: metas do casal e compras juntos ligadas ao seu controle
//  - a sua parte de cada meta vira, todo mês, uma transferência prevista
//    (sua conta -> "Metas do casal"); ao marcar "Guardei", entra na meta para os dois
//  - compra juntos: a sua parte (quando a outra pessoa pagou) vira despesa a pagar;
//    a parte da outra pessoa (quando você pagou) vira receita a receber;
//    "Paguei minha parte" / "Me pagou" registra o acerto daquela compra para os dois
// ---------------------------------------------------------------------
const contasDisponiveis = () => contasCaixa().filter((c) => !c.casal);
const saldoMetasCasalConta = () => arred(contas().filter((c) => c.casal).reduce((t, c) => t + saldoConta(c.id), 0));
function contaDoCasal() {
  const disp = contasDisponiveis();
  return (disp.find((c) => c.id === estado.cfg.casalContaId) || disp.find((c) => c.tipo === "banco") || disp[0])?.id || "";
}
async function contaMetasCasal() {
  let c = contas().find((x) => x.casal);
  if (!c) {
    c = { id: novoId(), nome: "Metas do casal", tipo: "poupanca", saldoInicial: 0, casal: true };
    estado.cfg.contas.push(c);
    await estado.store.salvarConfig(estado.cfg);
  }
  return c.id;
}
const diaMetasCasal = () => Math.max(1, Math.min(28, Number(estado.cfg.casalDia) || 10));

// ---------- metas: plano do mês ----------
function pctMetaCasal(m, uid) {
  const d = m.divisao || {};
  if (d[uid] != null && d[uid] !== "") return Number(d[uid]);
  const outro = Object.keys(d).find((k) => k !== uid);
  return outro != null ? 100 - Number(d[outro]) : 50;
}
const mesDoAporte = (a) => a.mes || String(a.data || "").slice(0, 7);
function inicioPadraoMetaCasal() { return partes(hojeISO())[2] > 15 ? somarMes(mesDeHoje(), 1) : mesDeHoje(); }
function inicioMetaCasal(m) {
  if (m.inicio) return m.inicio;
  const meses = (m.aportes || []).map(mesDoAporte).filter(Boolean).sort();
  return meses[0] || inicioPadraoMetaCasal();
}
// Quanto a pessoa guarda na meta no mês: o que falta da parte dela dividido pelos meses até o prazo.
// Os meses que já passaram contam pelo que foi guardado de verdade; os próximos, pelo plano.
function planoMetaCasal(m, uid, mes) {
  const aportes = (m.aportes || []).filter((a) => a.uid === uid);
  const noMes = (x) => soma(aportes.filter((a) => mesDoAporte(a) === x));
  const guardado = arred(noMes(mes));
  const totalPessoa = arred(soma(aportes));
  const inicio = inicioMetaCasal(m);
  const alvo = arred(((Number(m.alvo) || 0) * pctMetaCasal(m, uid)) / 100);
  if (!m.prazo || mes < inicio || mes > m.prazo || !alvo) return { parte: 0, guardado, falta: 0, alvo, totalPessoa, ativo: false };
  const atual = mesDeHoje();
  let k = mes <= atual ? mes : (atual > inicio ? atual : inicio);
  let resta = alvo - soma(aportes.filter((a) => mesDoAporte(a) < k));
  let parte = 0;
  for (let i = 0; i < 600; i++) {
    parte = Math.max(0, resta / (mesesEntre(k, m.prazo) + 1));
    if (k === mes) break;
    resta -= Math.max(parte, noMes(k));
    k = somarMes(k, 1);
  }
  parte = arred(parte);
  return { parte, guardado, falta: arred(Math.max(0, parte - guardado)), alvo, totalPessoa, ativo: true };
}
const metasDoCasal = () => (estado.casal ? estado.casalDados.metas : []);
function metasCasalDoMes(mes, uid = meuUid()) {
  let parte = 0, guardado = 0, falta = 0;
  for (const m of metasDoCasal()) { const p = planoMetaCasal(m, uid, mes); parte += p.parte; guardado += p.guardado; falta += p.falta; }
  return { parte: arred(parte), guardado: arred(guardado), falta: arred(falta) };
}

// ---------- compras: quem deve o quê ----------
function valorAcertarCompra(c) {
  const devedor = (estado.casal?.membros || []).find((u) => u !== c.pagoPor);
  return arred(Number(c.partes?.[devedor]) || 0);
}
// compras já acertadas: as marcadas (quitadaEm) e, para acertos antigos sem a lista de compras,
// as mais antigas primeiro, enquanto o valor do acerto der
function statusComprasCasal() {
  const st = {};
  const compras = [...estado.casalDados.compras].sort((a, b) => (a.data || "").localeCompare(b.data || ""));
  for (const c of compras) if (c.quitadaEm) st[c.id] = { quitada: true, data: c.quitadaEm, acertoId: c.acertoId || null, legado: false };
  const legados = estado.casalDados.acertos.filter((a) => !Array.isArray(a.compras));
  const membros = estado.casal?.membros || [];
  for (const de of membros) for (const para of membros) {
    if (de === para) continue;
    let credito = soma(legados.filter((a) => a.de === de && a.para === para));
    for (const c of compras) {
      if (st[c.id] || c.pagoPor !== para) continue;
      const v = Number(c.partes?.[de]) || 0;
      if (v <= 0) continue;
      if (credito + 0.01 < v) break;
      credito -= v;
      st[c.id] = { quitada: true, data: null, acertoId: null, legado: true };
    }
  }
  return st;
}
// parte de um acerto que não é de nenhuma compra (ex.: um Pix a mais)
function valorAvulsoAcerto(a) {
  if (!Array.isArray(a.compras)) return Number(a.valor) || 0;
  const cobertas = a.compras.map((id) => estado.casalDados.compras.find((c) => c.id === id)).filter(Boolean);
  return arred(Math.max(0, (Number(a.valor) || 0) - soma(cobertas.map((c) => ({ valor: Number(c.partes?.[a.de]) || 0 })))));
}
function entradaCompraCasal(c) {
  const eu = meuUid(), ele = outroUid();
  if (!ele) return null;
  const quem = primeiroNome(nomeOutro());
  let r;
  if (c.pagoPor === eu) r = { tipo: "receita", valor: Number(c.partes?.[ele]) || 0, descricao: `Parte de ${quem}: ${c.descricao}`, categoria: categoriaOuOutros("Reembolso", "receita"), papel: "receber" };
  else if (c.pagoPor === ele) r = { tipo: "despesa", valor: Number(c.partes?.[eu]) || 0, descricao: `Minha parte: ${c.descricao} (${quem} pagou)`, categoria: categoriaOuOutros(c.categoria), papel: "parte" };
  else return null;
  r.valor = arred(r.valor);
  return r.valor >= 0.01 ? r : null;
}
function montarEntradaCompra(c, alvo, { pago, data, contaId, quitadaRef }) {
  const quem = primeiroNome(nomeOutro());
  return { id: `cj-${c.id}`, tipo: alvo.tipo, descricao: alvo.descricao, valor: alvo.valor, data, mes: data.slice(0, 7),
    contaId, categoria: alvo.categoria, subcategoria: null, destinoId: null, fatura: null, pago: !!pago,
    compraCasalId: c.id, papelCasal: alvo.papel, quitadaRef: quitadaRef || null,
    obs: alvo.papel === "parte" ? `Compra junto com ${quem}. Total ${brl.format(Number(c.total) || 0)}.` : `Você pagou ${brl.format(Number(c.total) || 0)}. Esta é a parte de ${quem}.` };
}
const igualNum = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;
function lancDiferente(l, d) {
  if (!l) return true;
  for (const k of ["tipo", "descricao", "data", "mes", "contaId", "destinoId", "categoria", "metaCasalId", "metaCasalMes", "compraCasalId", "papelCasal", "obs"])
    if ((l[k] ?? null) !== (d[k] ?? null)) return true;
  return !igualNum(l.valor, d.valor) || !!l.pago !== !!d.pago || (l.quitadaRef ?? null) !== (d.quitadaRef ?? null);
}

// ---------- sincronização (roda sozinha quando algo muda) ----------
let sincCasalTimer = null, sincCasalRodando = false, sincCasalDeNovo = false;
function agendarSincCasal(ms = 900) {
  clearTimeout(sincCasalTimer);
  sincCasalTimer = setTimeout(() => sincronizarCasalLancamentos(), ms);
}
function casalPronto() {
  const r = estado.casalRecebido;
  return !estado.primeiraCarga && !!estado.casal && !!r && ["doc", "compras", "acertos", "metas"].every((k) => r.has(k));
}
async function sincronizarCasalLancamentos() {
  if (sincCasalRodando) { sincCasalDeNovo = true; return; }
  if (!estado.cfg || estado.primeiraCarga || !estado.store) return;
  sincCasalRodando = true;
  try { await passoSincCasal(); }
  catch (e) { console.error("Nós dois: sincronização", e); }
  finally {
    sincCasalRodando = false;
    if (sincCasalDeNovo) { sincCasalDeNovo = false; agendarSincCasal(700); }
  }
}
async function passoSincCasal() {
  const eu = meuUid();
  const meus = estado.tudo.filter((l) => l.metaCasalId || (l.compraCasalId && l.papelCasal !== "total"));
  // saiu do espaço do casal: tira o que estava só previsto (o que já foi pago fica)
  if (!estado.cfg.casalId) {
    const tirar = meus.filter((l) => !l.pago).map((l) => l.id);
    if (tirar.length) await estado.store.removerVarios(tirar);
    return;
  }
  if (!casalPronto()) return;
  const cid = estado.cfg.casalId;
  const porId = new Map(estado.tudo.map((l) => [l.id, l]));
  const noLixo = new Map((estado.lixeira || []).map((l) => [l.id, l]));
  const origem = contaDoCasal();
  const gravar = [], tirar = new Set();

  // 1) meta sem mês de início: grava uma vez
  for (const m of estado.casalDados.metas) {
    if (m.inicio) continue;
    m.inicio = inicioMetaCasal(m);
    await estado.store.casal.atualizar(cid, "metas", m.id, { inicio: m.inicio });
  }

  // 2) depósito feito no seu controle <-> depósito na meta do casal
  for (const m of estado.casalDados.metas) {
    const aportes = [...(m.aportes || [])];
    const vistos = new Set();
    for (const ap of [...aportes]) {          // repetido (dois aparelhos ao mesmo tempo): fica um
      if (ap.uid !== eu || !ap.lancId) continue;
      if (vistos.has(ap.lancId)) { await estado.store.casal.tirarDaLista(cid, "metas", m.id, "aportes", ap); aportes.splice(aportes.indexOf(ap), 1); }
      vistos.add(ap.lancId);
    }
    for (const l of meus.filter((x) => x.metaCasalId === m.id && x.pago)) {
      const ap = aportes.find((a) => a.lancId === l.id);
      const certo = { id: l.id, uid: eu, valor: arred(Number(l.valor) || 0), data: l.data, mes: l.metaCasalMes || l.mes, obs: "", lancId: l.id };
      if (!ap) { await estado.store.casal.juntarNaLista(cid, "metas", m.id, "aportes", certo); aportes.push(certo); }
      else if (!igualNum(ap.valor, certo.valor) || ap.data !== certo.data) {
        const novo = { ...certo, obs: ap.obs || "", mes: ap.mes || certo.mes };
        await estado.store.casal.tirarDaLista(cid, "metas", m.id, "aportes", ap);
        await estado.store.casal.juntarNaLista(cid, "metas", m.id, "aportes", novo);
        aportes.splice(aportes.indexOf(ap), 1, novo);
      }
    }
    for (const ap of [...aportes]) {
      if (ap.uid !== eu || !ap.lancId) continue;
      const l = porId.get(ap.lancId);
      if (!l || !l.pago || l.metaCasalId !== m.id) {
        await estado.store.casal.tirarDaLista(cid, "metas", m.id, "aportes", ap);
        aportes.splice(aportes.indexOf(ap), 1);
      }
    }
    m.aportes = aportes;
  }

  // 3) metas: a sua parte de cada mês (do mês atual até o prazo) fica prevista no controle
  const desejadas = new Map();
  if (origem) {
    let destino = null;
    const atual = mesDeHoje();
    for (const m of estado.casalDados.metas) {
      if (!m.prazo) continue;
      const ini = inicioMetaCasal(m);
      let mes = ini > atual ? ini : atual;
      for (let i = 0; mes <= m.prazo && i < 240; i++, mes = somarMes(mes, 1)) {
        const p = planoMetaCasal(m, eu, mes);
        if (p.falta < 0.01) continue;
        let id = `mc-${m.id}-${mes}`;
        while (porId.get(id)?.pago) id += "b";
        const apagada = noLixo.get(id);
        if (apagada && !apagada.pago) continue;      // você apagou a parte deste mês: não volta
        destino ??= await contaMetasCasal();
        const data = diaNoMes(mes, diaMetasCasal());
        desejadas.set(id, { id, tipo: "transferencia", descricao: `Meta do casal: ${m.nome}`, valor: p.falta, data, mes,
          contaId: origem, destinoId: destino, categoria: null, subcategoria: null, pago: false, fatura: null,
          metaCasalId: m.id, metaCasalMes: mes, obs: `Sua parte (${pctMetaCasal(m, eu)}%) de ${nomeMes(mes, true)}` });
      }
    }
  }
  for (const l of meus.filter((x) => x.metaCasalId && !x.pago)) if (!desejadas.has(l.id)) tirar.add(l.id);
  for (const d of desejadas.values()) if (lancDiferente(porId.get(d.id), d)) gravar.push(d);

  // 4) compras juntos: a sua parte (ou a parte da outra pessoa) no controle, pendente ou acertada
  const st = statusComprasCasal();
  const idsCompras = new Set(estado.casalDados.compras.map((c) => c.id));
  const idsAcertos = new Set(estado.casalDados.acertos.map((a) => a.id));
  for (const c of estado.casalDados.compras) {
    const id = `cj-${c.id}`;
    const l = porId.get(id);
    const s = st[c.id];
    const alvo = entradaCompraCasal(c);
    if (!alvo || s?.legado) { if (l && !l.pago) tirar.add(id); continue; }
    if (!l && noLixo.has(id)) continue;                       // você apagou do controle: não volta
    if (l?.pago && !s && !l.quitadaRef) {                      // marcou como pago no controle: registra o acerto
      await quitarCompraCasal(c, { data: l.data, contaId: l.contaId });
      continue;
    }
    if (!origem && !l) continue;
    const contaId = l?.contaId && contaPorId(l.contaId) && contaPorId(l.contaId).tipo !== "cartao" ? l.contaId : origem;
    const d = s
      ? montarEntradaCompra(c, alvo, { pago: true, data: s.data, contaId, quitadaRef: s.acertoId || "ok" })
      : montarEntradaCompra(c, alvo, { pago: false, data: c.data, contaId, quitadaRef: null });
    if (lancDiferente(l, d)) gravar.push(d);
  }
  // compra apagada: some do controle (a já acertada só sai se o acerto também saiu)
  for (const l of meus.filter((x) => x.compraCasalId && !idsCompras.has(x.compraCasalId)))
    if (!l.pago || !l.quitadaRef || l.quitadaRef === "ok" || !idsAcertos.has(l.quitadaRef)) tirar.add(l.id);

  const ids = [...tirar].filter((id) => !gravar.some((g) => g.id === id));
  if (ids.length) await estado.store.removerVarios(ids);
  if (gravar.length) await estado.store.adicionarVarios(gravar);
}

// ---------- ações ----------
async function quitarCompraCasal(c, { data = hojeISO(), contaId = "" } = {}) {
  const eu = meuUid(), ele = outroUid();
  const valor = valorAcertarCompra(c);
  if (!ele || valor < 0.01) return null;
  const devedor = c.pagoPor === eu ? ele : eu;
  const cid = estado.cfg.casalId;
  // id fixo por compra: se dois aparelhos acertarem ao mesmo tempo, fica um acerto só
  const acertoId = `q-${c.id}`;
  await estado.store.casal.definir(cid, "acertos", acertoId, { de: devedor, para: c.pagoPor, valor, data, obs: c.descricao, compras: [c.id], lancadoPor: {} });
  await estado.store.casal.atualizar(cid, "compras", c.id, { quitadaEm: data, acertoId });
  const alvo = entradaCompraCasal(c);
  if (alvo) {
    const l = estado.tudo.find((x) => x.id === `cj-${c.id}`);
    await estado.store.adicionarVarios([montarEntradaCompra(c, alvo, { pago: true, data, contaId: contaId || l?.contaId || contaDoCasal(), quitadaRef: acertoId })]);
  }
  return acertoId;
}
// volta a compra para "em aberto" (apaga o acerto se ele era só desta compra)
async function desfazerQuitacao(c) {
  const cid = estado.cfg.casalId;
  const a = c.acertoId && estado.casalDados.acertos.find((x) => x.id === c.acertoId);
  if (a) {
    const resto = (a.compras || []).filter((x) => x !== c.id);
    if (!resto.length) await estado.store.casal.remover(cid, "acertos", a.id);
    else await estado.store.casal.atualizar(cid, "acertos", a.id, { compras: resto, valor: arred((Number(a.valor) || 0) - valorAcertarCompra(c)) });
  }
  await estado.store.casal.atualizar(cid, "compras", c.id, { quitadaEm: null, acertoId: null });
}

function abrirQuitarCompra(id) {
  const c = estado.casalDados.compras.find((x) => x.id === id);
  if (!c) return;
  const euDevo = c.pagoPor !== meuUid();
  const quem = primeiroNome(nomeOutro());
  const valor = valorAcertarCompra(c);
  abrirForm({
    titulo: euDevo ? "Paguei a minha parte" : `${quem} me pagou`,
    texto: `<p><b>${esc(c.descricao)}</b> · ${dataBR(c.data)}<br>${euDevo ? `Sua parte: <b>${fmt(valor)}</b> para ${esc(quem)}.` : `Parte de ${esc(quem)}: <b>${fmt(valor)}</b> para você.`}</p><p class="sub">Fica acertado para os dois, e o lançamento no seu controle é marcado como ${euDevo ? "pago" : "recebido"}.</p>`,
    ok: "Confirmar",
    campos: [
      { name: "data", label: "Data", type: "date", value: hojeISO(), required: true },
      { name: "conta", label: euDevo ? "Saiu da conta" : "Entrou na conta", type: "select", value: contaDoCasal(), options: opcoesContas(contasDisponiveis()) }
    ],
    aoSalvar: async (v) => { await quitarCompraCasal(c, { data: v.data, contaId: v.conta }); toast("Acertado para os dois"); }
  });
}

function opcoesMesesMeta(m) {
  const ini = inicioMetaCasal(m);
  let de = somarMes(mesDeHoje(), -2);
  if (de < ini) de = ini;
  const ate = m.prazo || somarMes(mesDeHoje(), 12);
  const out = [];
  for (let k = de, i = 0; k <= ate && i < 120; k = somarMes(k, 1), i++) out.push({ value: k, label: nomeMes(k) });
  return out;
}
function abrirGuardarMetaCasal(metaId, mesPedido = null) {
  const m = estado.casalDados.metas.find((x) => x.id === metaId);
  if (!m) return;
  const opcoes = opcoesMesesMeta(m);
  let mes = mesPedido || estado.mes;
  if (!opcoes.some((o) => o.value === mes)) mes = opcoes.find((o) => planoMetaCasal(m, meuUid(), o.value).falta > 0)?.value || opcoes[0]?.value || mesDeHoje();
  const p = planoMetaCasal(m, meuUid(), mes);
  const disp = contasDisponiveis();
  abrirForm({
    titulo: `Guardar em ${m.nome}`,
    texto: p.ativo ? `<p>Sua parte em ${nomeMes(mes)}: <b>${fmt(p.parte)}</b>${p.guardado ? ` · já guardou ${fmt(p.guardado)}` : ""}.</p>` : "",
    ok: "Guardei",
    campos: [
      { name: "valor", label: "Quanto você guardou (R$)", type: "number", step: "0.01", min: 0.01, value: p.falta || "", required: true },
      ...(opcoes.length ? [{ name: "mes", label: "É a parte de qual mês", type: "select", value: mes, options: opcoes }] : []),
      { name: "data", label: "Data", type: "date", value: hojeISO(), required: true },
      { name: "conta", label: "Saiu da conta", type: "select", value: disp.length ? contaDoCasal() : "",
        options: [...opcoesContas(disp), { value: "", label: "Não lançar no meu controle" }],
        ajuda: "Vira uma transferência para a conta \"Metas do casal\": o dinheiro continua seu, só fica separado." },
      { name: "obs", label: "Observação (opcional)", maxlength: 60, placeholder: "Ex.: 13º salário" }
    ],
    aoSalvar: async (v) => {
      await guardarNaMetaCasal(m, { ...v, mes: v.mes || mes });
      toast(`Guardado em ${m.nome}`);
    }
  });
}
async function guardarNaMetaCasal(m, v) {
  const eu = meuUid(), cid = estado.cfg.casalId;
  const valor = arred(Number(v.valor) || 0), mes = v.mes || v.data.slice(0, 7);
  if (valor < 0.01) return;
  let lancId = null;
  if (v.conta) {
    lancId = `mc-${m.id}-${mes}`;
    while (estado.tudo.find((l) => l.id === lancId)?.pago) lancId += "b";
  }
  // primeiro na meta do casal, depois no seu controle: assim a sincronização não duplica
  await estado.store.casal.juntarNaLista(cid, "metas", m.id, "aportes",
    { id: lancId || novoId(), uid: eu, valor, data: v.data, mes, obs: v.obs || "", ...(lancId ? { lancId } : {}) });
  if (lancId) {
    const destino = await contaMetasCasal();
    await estado.store.adicionarVarios([{ id: lancId, tipo: "transferencia", descricao: `Meta do casal: ${m.nome}`, valor, data: v.data, mes: v.data.slice(0, 7),
      contaId: v.conta, destinoId: destino, categoria: null, subcategoria: null, pago: true, fatura: null,
      metaCasalId: m.id, metaCasalMes: mes, obs: `Sua parte de ${nomeMes(mes, true)}${v.obs ? ` · ${v.obs}` : ""}` }]);
  }
  agendarSincCasal(500);
}
async function tirarAporteCasal(m, ap) {
  if (!confirm(`Apagar o depósito de ${fmt(ap.valor)}?${ap.lancId ? " A transferência no seu controle volta a ficar pendente." : ""}`)) return;
  const l = ap.lancId && estado.tudo.find((x) => x.id === ap.lancId);
  if (l) {
    if (/^mc-/.test(l.id)) await estado.store.atualizar(l.id, { pago: false });
    else await estado.store.removerVarios([l.id]);
  }
  await estado.store.casal.tirarDaLista(estado.cfg.casalId, "metas", m.id, "aportes", ap);
  agendarSincCasal(500);
  toast("Depósito apagado");
}

async function excluirCompraCasal(id) {
  const c = estado.casalDados.compras.find((x) => x.id === id);
  if (!c || !confirm(`Excluir ${c.descricao} para os dois?`)) return;
  const cid = estado.cfg.casalId;
  const a = c.acertoId && estado.casalDados.acertos.find((x) => x.id === c.acertoId);
  if (a && (a.compras || []).length <= 1) await estado.store.casal.remover(cid, "acertos", a.id);
  else if (a) await estado.store.casal.atualizar(cid, "acertos", a.id, { compras: a.compras.filter((x) => x !== id) });
  await estado.store.casal.remover(cid, "compras", id);
  const meus = estado.tudo.filter((l) => l.compraCasalId === id);
  const total = meus.find((l) => l.papelCasal === "total");
  const tirar = meus.filter((l) => l.papelCasal !== "total").map((l) => l.id);
  if (total && confirm(`Apagar também o lançamento de ${fmt(total.valor)} (${total.descricao}) no seu controle?`)) tirar.push(total.id);
  if (tirar.length) await estado.store.removerVarios(tirar);
  toast("Compra excluída");
}
async function excluirAcertoCasal(id) {
  const a = estado.casalDados.acertos.find((x) => x.id === id);
  if (!a) return;
  const n = Array.isArray(a.compras) ? a.compras.length : 0;
  const meu = a.lancadoPor?.[meuUid()];
  const temLanc = typeof meu === "string" && estado.tudo.some((l) => l.id === meu);
  if (!confirm(`Excluir este acerto de ${fmt(a.valor)} para os dois?${n ? ` ${plural(n, "A compra volta", "As compras voltam")} a ficar em aberto.` : ""}${temLanc ? " O lançamento dele no seu controle também sai." : ""}`)) return;
  const cid = estado.cfg.casalId;
  for (const cId of a.compras || []) if (estado.casalDados.compras.some((c) => c.id === cId)) await estado.store.casal.atualizar(cid, "compras", cId, { quitadaEm: null, acertoId: null });
  await estado.store.casal.remover(cid, "acertos", id);
  if (temLanc) await estado.store.removerVarios([meu]);
  agendarSincCasal(500);
  toast("Acerto excluído");
}

// ---------- card da Visão geral ----------
function linhaMetaCasalMes(m, mes) {
  const eu = meuUid(), ele = outroUid();
  const total = soma(m.aportes || []), alvo = Number(m.alvo) || 0;
  const pe = planoMetaCasal(m, eu, mes), po = ele ? planoMetaCasal(m, ele, mes) : null;
  const ini = inicioMetaCasal(m);
  const pessoa = (nome, p) => {
    const pct = p.parte ? Math.min(100, (p.guardado / p.parte) * 100) : 0;
    const ok = p.parte > 0 && p.falta < 0.01;
    return `<div class="mc-pessoa"><div class="orc-topo"><span>${esc(nome)}</span><span>${ok ? ic("circle-check") : ""}${fmt(p.guardado)} de ${fmt(p.parte)}</span></div>
      <div class="barra ${ok ? "verde" : ""}"><div style="width:${pct}%"></div></div></div>`;
  };
  let corpo, botao = "";
  if (alvo && total >= alvo - 0.004) corpo = `<span class="badge verde">${ic("party-popper")}Meta batida!</span>`;
  else if (!m.prazo) corpo = `<span class="sub">Sem prazo: defina um prazo para dividir por mês.</span>`;
  else if (mes < ini) corpo = `<span class="sub">Vocês começam a guardar em ${nomeMes(ini)}.</span>`;
  else if (mes > m.prazo) corpo = `<span class="sub">O prazo (${nomeMes(m.prazo, true)}) já passou. Edite a meta em Nós dois.</span>`;
  else corpo = pessoa("Você", pe) + (po ? pessoa(primeiroNome(nomeOutro()), po) : "");
  if (!(alvo && total >= alvo - 0.004)) botao = pe.ativo && pe.falta < 0.01
    ? `<span class="badge verde">${ic("check")}Guardado</span>`
    : `<button class="btn btn-primario btn-pequeno" data-casal-aporte="${m.id}" data-mes="${mes}">${ic("piggy-bank")}Guardei</button>`;
  return `<div class="mc-linha">
    <div class="mc-topo"><span class="ic-cat verde">${ic("house")}</span>
      <div class="info"><b>${esc(m.nome)}</b><span class="sub">${fmt(total)} de ${fmt(alvo)} · ${alvo ? Math.round((total / alvo) * 100) : 0}%${m.conta ? ` · ${esc(m.conta)}` : ""}</span></div>
      <div class="dir">${botao}</div></div>
    ${corpo}
  </div>`;
}
function linhaCompraCasalMes(c, st) {
  const eu = meuUid();
  const s = st[c.id];
  const v = valorAcertarCompra(c);
  const euPaguei = c.pagoPor === eu;
  const quem = primeiroNome(nomeOutro());
  const [icone, cor] = iconeLanc({ tipo: "despesa", categoria: c.categoria, descricao: c.descricao });
  const botao = v < 0.01 ? `<span class="badge cinza">sem parte para acertar</span>`
    : s ? `<span class="badge verde" title="${s.data ? `Acertado em ${dataBR(s.data)}` : "Acertado"}">${ic("check")}acertado</span>`
    : `<button class="badge ${euPaguei ? "verde" : "amarelo"}" data-casal-quitar="${c.id}">${ic(euPaguei ? "hand-coins" : "check")}${euPaguei ? `${esc(quem)} me pagou` : "Paguei minha parte"}</button>`;
  return `<div class="venc-item"><span class="ic-cat ${cor}">${ic(icone)}</span>
    <div class="info"><span>${esc(c.descricao)}</span><span class="data">${diaMes(c.data)} · ${euPaguei ? "você pagou" : `${esc(quem)} pagou`} ${fmt(c.total)}</span></div>
    <div class="dir"><span class="num ${euPaguei ? "positivo" : ""}" title="${euPaguei ? `Parte de ${esc(quem)}` : "Sua parte"}">${euPaguei ? "+ " : ""}${fmt(euPaguei ? v : Number(c.partes?.[eu]) || 0)}</span>${botao}</div>
  </div>`;
}
function renderCasalMes() {
  const box = $("#casal-mes");
  if (!box) return;
  if (!estado.cfg.casalId || !estado.casal) { box.hidden = true; return; }
  const eu = meuUid(), ele = outroUid(), M = estado.mes;
  const metas = estado.casalDados.metas;
  const compras = estado.casalDados.compras;
  box.hidden = false;
  const quem = primeiroNome(nomeOutro());
  const st = statusComprasCasal();
  const doMes = compras.filter((c) => (c.data || "").startsWith(M));
  const abertasAte = compras.filter((c) => !st[c.id] && valorAcertarCompra(c) >= 0.01 && (c.data || "").slice(0, 7) <= M);
  const lista = [...abertasAte.sort((a, b) => a.data.localeCompare(b.data)),
    ...doMes.filter((c) => !abertasAte.includes(c)).sort((a, b) => b.data.localeCompare(a.data))];
  const mc = metasCasalDoMes(M);
  const minhaParte = arred(soma(doMes.map((c) => ({ valor: Number(c.partes?.[eu]) || 0 }))));
  const totalMes = arred(soma(doMes.map((c) => ({ valor: c.total }))));
  const aPagar = arred(soma(abertasAte.filter((c) => c.pagoPor !== eu).map((c) => ({ valor: Number(c.partes?.[eu]) || 0 }))));
  const aReceber = arred(soma(abertasAte.filter((c) => c.pagoPor === eu).map((c) => ({ valor: valorAcertarCompra(c) }))));
  const saldo = ele ? saldoCasal() : 0;
  const separar = arred(mc.falta + aPagar);
  const saldoTxt = !ele ? `Esperando ${esc(quem)} entrar` : Math.abs(saldo) < 0.01 ? "Vocês estão quites" : saldo > 0 ? `${esc(quem)} te deve ${fmt(saldo)}` : `Você deve ${fmt(-saldo)} para ${esc(quem)}`;

  box.innerHTML = `<div class="card-topo"><h2>${ic("heart-handshake")} <span>Nós dois em ${soNomeMes(M).toLowerCase()}</span></h2><button class="btn-link" data-ir="casal">Abrir Nós dois</button></div>
    <div class="casal-mes-kpis">
      <div class="cm-kpi destaque"><span class="rotulo">Ainda separar para o casal</span><b>${fmt(separar)}</b><span class="sub">${separar >= 0.01 ? [mc.falta >= 0.01 ? `${fmt(mc.falta)} nas metas` : "", aPagar >= 0.01 ? `${fmt(aPagar)} de compras` : ""].filter(Boolean).join(" + ") : "tudo em dia neste mês"}</span></div>
      <div class="cm-kpi"><span class="rotulo">Metas do casal · sua parte</span><b>${fmt(mc.parte)}</b><span class="sub">guardado ${fmt(mc.guardado)}</span></div>
      <div class="cm-kpi"><span class="rotulo">Compras juntos · sua parte</span><b>${fmt(minhaParte)}</b><span class="sub">de ${fmt(totalMes)} no mês${aReceber >= 0.01 ? ` · a receber ${fmt(aReceber)}` : ""}</span></div>
      <div class="cm-kpi"><span class="rotulo">Acertos</span><b class="${saldo > 0.009 ? "positivo" : saldo < -0.009 ? "negativo" : ""}">${saldoTxt}</b>
        ${Math.abs(saldo) >= 0.01 ? `<button class="btn-link" data-casal-acao="acertar">Acertar contas</button>` : `<span class="sub">somando tudo</span>`}</div>
    </div>
    <div class="grade-2 casal-mes-grade">
      <div class="bloco-pilha">
        <div class="casal-mes-tit"><span>Metas do casal</span><button class="btn-link" data-casal-acao="meta">${ic("plus")}Nova meta</button></div>
        ${metas.map((m) => linhaMetaCasalMes(m, M)).join("") || `<div class="card-vazio" style="border:0;padding:12px">${ic("house")}Crie uma meta juntos, como a casa própria.</div>`}
      </div>
      <div class="bloco-pilha">
        <div class="casal-mes-tit"><span>Compras juntos</span>${ele ? `<button class="btn-link" data-casal-acao="compra">${ic("plus")}Compra juntos</button>` : ""}</div>
        ${lista.slice(0, 6).map((c) => linhaCompraCasalMes(c, st)).join("") || `<p class="vazio">Nenhuma compra juntos em ${soNomeMes(M).toLowerCase()}.</p>`}
        ${lista.length > 6 ? `<button class="btn-link" data-ir="casal">Ver todas (${lista.length})</button>` : ""}
      </div>
    </div>`;
}

// ---------------------------------------------------------------------
//  METAS E CAIXINHAS: plano do mês e dinheiro separado nas contas
//  - cada meta (com prazo ou valor por mês) e cada caixinha tem a parte do mês,
//    que não muda dentro do mês; o que você guarda fica registrado (movs) no mês
//  - o guardado fica "separado" na conta escolhida: a conta mostra o livre
// ---------------------------------------------------------------------
const movsDe = (x) => (Array.isArray(x?.movs) ? x.movs : []);
const mesDoMov = (v) => v.mes || String(v.data || "").slice(0, 7);
const guardadoNoMes = (x, mes) => arred(soma(movsDe(x).filter((v) => mesDoMov(v) === mes)));
// quanto já estava guardado antes do mês: o guardado de hoje menos o que entrou/saiu deste mês em diante
const guardadoAntesDe = (x, mes) => Math.max(0, (Number(x.guardado) || 0) - soma(movsDe(x).filter((v) => mesDoMov(v) >= mes)));
function registrarMov(x, valor, mes, obs = "") {
  x.movs = [...movsDe(x), { id: novoId(), data: hojeISO(), mes, valor: arred(valor), ...(obs ? { obs } : {}) }].slice(-120);
}
function contaPrincipal() {
  const disp = contasDisponiveis();
  return (disp.find((c) => c.tipo === "banco") || disp[0])?.id || "";
}
const contaDoObjetivo = (x) => {
  const c = x?.contaId && contaPorId(x.contaId);
  return c && c.tipo !== "cartao" ? c.id : "";
};

// ---------- plano do mês ----------
function planoMeta(m, mes = estado.mes) {
  const alvo = Number(m.alvo) || 0, g = Number(m.guardado) || 0;
  const noMes = guardadoNoMes(m, mes);
  const base = { alvo, guardado: g, noMes, parte: 0, falta: 0, ok: alvo > 0 && g >= alvo - 0.004, modo: "livre", chegaEm: null };
  if (base.ok) return { ...base, modo: "ok" };
  const atual = mesDeHoje();
  if (m.prazo) {
    if (mes > m.prazo) return { ...base, modo: "vencido" };
    let k = mes <= atual ? mes : atual;
    let resta = alvo - guardadoAntesDe(m, k);
    let parte = 0;
    for (let i = 0; i < 600; i++) {
      parte = Math.max(0, resta / (mesesEntre(k, m.prazo) + 1));
      if (k === mes) break;
      resta -= Math.max(parte, guardadoNoMes(m, k));
      k = somarMes(k, 1);
    }
    parte = arred(parte);
    return { ...base, modo: "prazo", parte, falta: arred(Math.max(0, parte - noMes)) };
  }
  const porMes = Number(m.porMes) || 0;
  if (porMes > 0) {
    const parte = arred(Math.min(porMes, Math.max(0, alvo - guardadoAntesDe(m, mes))));
    const falta = arred(Math.max(0, parte - noMes));
    // quando chega lá, guardando o valor por mês a partir de agora
    const resta = Math.max(0, alvo - g);
    const parteAtual = Math.min(porMes, Math.max(0, alvo - guardadoAntesDe(m, atual)));
    const feitoAtual = guardadoNoMes(m, atual) >= parteAtual - 0.004;
    const n = Math.ceil(resta / porMes - 1e-9);
    const chegaEm = somarMes(atual, Math.max(0, feitoAtual ? n : n - 1));
    return { ...base, modo: "porMes", parte, falta, chegaEm };
  }
  return base;
}
function planoCaixinha(c, mes = estado.mes) {
  const valor = Number(c.valor) || 0, g = Number(c.guardado) || 0;
  const noMes = guardadoNoMes(c, mes);
  const ok = valor > 0 && g >= valor - 0.004;
  const base = { valor, guardado: g, noMes, parte: 0, falta: 0, ok, agora: mes >= c.mes, meses: mesesEntre(mes, c.mes) };
  if (ok || mes > c.mes) return base;
  const atual = mesDeHoje();
  let k = mes <= atual ? mes : atual;
  let resta = valor - guardadoAntesDe(c, k);
  let parte = 0;
  for (let i = 0; i < 600; i++) {
    parte = Math.max(0, resta / Math.max(1, mesesEntre(k, c.mes)));
    if (k === mes) break;
    resta -= Math.max(parte, guardadoNoMes(c, k));
    k = somarMes(k, 1);
  }
  parte = arred(parte);
  return { ...base, parte, falta: arred(Math.max(0, parte - noMes)) };
}
function objetivosDoMes(mes = estado.mes) {
  const pm = (estado.cfg.metas || []).map((m) => planoMeta(m, mes));
  const pc = (estado.cfg.caixinhas || []).map((c) => planoCaixinha(c, mes));
  const s = (l, k) => arred(l.reduce((t, p) => t + (p[k] || 0), 0));
  return {
    metas: { parte: s(pm, "parte"), noMes: s(pm, "noMes"), falta: s(pm, "falta") },
    caixinhas: { parte: s(pc, "parte"), noMes: s(pc, "noMes"), falta: s(pc, "falta") },
    parte: arred(s(pm, "parte") + s(pc, "parte")),
    noMes: arred(s(pm, "noMes") + s(pc, "noMes")),
    falta: arred(s(pm, "falta") + s(pc, "falta"))
  };
}
const metasDoMesPlano = (mes = estado.mes) => objetivosDoMes(mes).metas.parte;

// ---------- dinheiro separado por conta ----------
function separadoPorConta() {
  const mapa = {};
  const add = (cid, nome, v) => {
    if (!(v > 0.004)) return;
    const k = cid || "_fora";
    (mapa[k] ||= { total: 0, itens: [] });
    mapa[k].total = arred(mapa[k].total + v);
    mapa[k].itens.push({ nome, valor: arred(v) });
  };
  for (const m of estado.cfg.metas || []) add(contaDoObjetivo(m), m.nome, Number(m.guardado) || 0);
  for (const c of estado.cfg.caixinhas || []) add(contaDoObjetivo(c), c.nome, Number(c.guardado) || 0);
  return mapa;
}
function resumoSeparado() {
  const mapa = separadoPorConta();
  const disp = contasDisponiveis();
  const separado = arred(disp.reduce((t, c) => t + (mapa[c.id]?.total || 0), 0));
  const saldo = arred(disp.reduce((t, c) => t + saldoConta(c.id), 0));
  return { mapa, separado, saldo, livre: arred(saldo - separado), fora: mapa._fora || null };
}

// ---------- card da Visão geral ----------
function linhaObjMeta(m, mes) {
  const p = planoMeta(m, mes);
  const pct = p.alvo ? Math.min(100, (p.guardado / p.alvo) * 100) : 0;
  const conta = contaDoObjetivo(m) ? contaPorId(m.contaId).nome : "";
  const mesTxt = soNomeMes(mes).toLowerCase();
  let plano = "";
  if (p.modo === "ok") plano = `<span class="positivo">${ic("party-popper")}Meta atingida</span>`;
  else if (p.modo === "prazo") plano = `Em ${mesTxt}: <b>${fmt(p.parte)}</b>${p.noMes ? ` · guardou ${fmt(p.noMes)}` : ""} <span class="sub">(até ${nomeMes(m.prazo, true)})</span>`;
  else if (p.modo === "porMes") plano = `Em ${mesTxt}: <b>${fmt(p.parte)}</b>${p.noMes ? ` · guardou ${fmt(p.noMes)}` : ""} <span class="sub">· chega lá em ${nomeMes(p.chegaEm, true)}</span>`;
  else if (p.modo === "vencido") plano = `<span class="negativo">O prazo (${nomeMes(m.prazo, true)}) passou. Faltam ${fmt(p.alvo - p.guardado)}.</span>`;
  else plano = `<button class="btn-link" data-editar-meta="${m.id}">Defina um prazo ou quanto guardar por mês</button>`;
  const emDia = p.parte > 0 && p.falta < 0.01;
  const acao = p.modo === "ok" ? `<span class="badge verde">${ic("check")}Concluída</span>`
    : `${emDia ? `<span class="badge verde">${ic("check")}Em dia</span>` : p.falta >= 0.01 ? `<span class="badge amarelo">falta ${fmt(p.falta)}</span>` : ""}
       <button class="btn ${emDia ? "btn-secundario" : "btn-primario"} btn-pequeno" data-meta-mov="${m.id}|+" data-mes="${mes}">${ic("piggy-bank")}Guardei</button>`;
  return `<div class="obj-item ${p.modo === "ok" ? "feito" : ""}">
    <span class="ic-cat ${p.modo === "ok" ? "verde" : m.reserva ? "azul" : "verde"}">${ic(p.modo === "ok" ? "circle-check" : m.reserva ? "shield" : "target")}</span>
    <div class="info">
      <div class="pm-linha"><b>${esc(m.nome)}</b><span class="num">${Math.round(pct)}%</span></div>
      <div class="barra verde"><div style="width:${pct}%"></div></div>
      <span class="sub">${fmt(p.guardado)} de ${fmt(p.alvo)}${conta ? ` · na ${esc(conta)}` : ""}</span>
      <span class="obj-plano">${plano}</span>
    </div>
    <div class="dir">${acao}</div>
  </div>`;
}
function linhaObjCaixinha(c, mes) {
  const p = planoCaixinha(c, mes);
  const pct = p.valor ? Math.min(100, (p.guardado / p.valor) * 100) : 0;
  const conta = contaDoObjetivo(c) ? contaPorId(c.contaId).nome : "";
  const mesTxt = soNomeMes(mes).toLowerCase();
  const quando = p.ok ? "Pronta" : p.agora ? "É agora" : `em ${plural(p.meses, "mês", "meses")}`;
  const cor = p.ok ? "verde" : p.agora ? "vermelho" : p.meses <= 1 ? "amarelo" : "cinza";
  const plano = p.ok ? `<span class="positivo">${ic("circle-check")}Dinheiro todo separado</span>`
    : p.agora ? `<span class="negativo">Vence agora e faltam ${fmt(p.valor - p.guardado)}</span>`
    : `Em ${mesTxt}: <b>${fmt(p.parte)}</b>${p.noMes ? ` · guardou ${fmt(p.noMes)}` : ""}`;
  const emDia = p.parte > 0 && p.falta < 0.01;
  return `<div class="obj-item ${p.ok ? "feito" : ""}">
    <span class="ic-cat ${p.ok ? "verde" : "azul"}">${ic(p.ok ? "circle-check" : "archive")}</span>
    <div class="info">
      <div class="pm-linha"><b>${esc(c.nome)}</b><span class="badge ${cor}">${quando}</span></div>
      <div class="barra verde"><div style="width:${pct}%"></div></div>
      <span class="sub">${fmt(p.guardado)} de ${fmt(p.valor)} · vence em ${nomeMes(c.mes, true)}${conta ? ` · na ${esc(conta)}` : ""}</span>
      <span class="obj-plano">${plano}</span>
    </div>
    <div class="dir">
      ${!p.ok && !p.agora ? (emDia ? `<span class="badge verde">${ic("check")}Em dia</span>` : p.falta >= 0.01 ? `<span class="badge amarelo">falta ${fmt(p.falta)}</span>` : "") : ""}
      ${!p.ok ? `<button class="btn ${emDia ? "btn-secundario" : "btn-primario"} btn-pequeno" data-caixinha-guardar="${c.id}" data-mes="${mes}">${ic("piggy-bank")}Guardei</button>` : ""}
      ${p.ok || p.agora ? `<button class="btn btn-verde btn-pequeno" data-caixinha-usar="${c.id}">${ic("check")}Já paguei</button>` : ""}
    </div>
  </div>`;
}
function renderObjetivosMes() {
  const box = $("#objetivos-mes");
  if (!box) return;
  const M = estado.mes;
  const metas = estado.cfg.metas || [], caix = estado.cfg.caixinhas || [];
  box.hidden = false;
  const topo = `<div class="card-topo"><h2>${ic("piggy-bank")} <span>Metas e caixinhas em ${soNomeMes(M).toLowerCase()}</span></h2><button class="btn-link" data-ir="metas">Abrir Metas</button></div>`;
  if (!metas.length && !caix.length) {
    box.innerHTML = `${topo}<p class="sub">Crie metas (viagem, carro, reserva) e caixinhas para os gastos do ano (IPVA, IPTU, presentes). O site calcula quanto guardar por mês e separa o dinheiro nas suas contas.</p>
      <div class="flex flex-wrap gap-2"><button class="btn btn-primario btn-pequeno" data-acao-global="nova-meta">${ic("plus")}Nova meta</button>
      <button class="btn btn-secundario btn-pequeno" data-acao-global="nova-caixinha">${ic("archive")}Nova caixinha</button></div>`;
    icones();
    return;
  }
  const ob = objetivosDoMes(M);
  const sep = resumoSeparado();
  const totalAlvo = soma(metas.map((m) => ({ valor: m.alvo }))) + soma(caix.map((c) => ({ valor: c.valor })));
  const totalG = arred(soma(metas.map((m) => ({ valor: Math.min(Number(m.guardado) || 0, Number(m.alvo) || 0) }))) + soma(caix.map((c) => ({ valor: Math.min(Number(c.guardado) || 0, Number(c.valor) || 0) }))));
  const concl = metas.filter((m) => planoMeta(m, M).ok).length + caix.filter((c) => planoCaixinha(c, M).ok).length;
  const guardarMensal = Number(estado.cfg.guardarMensal) || 0;
  const metasOrd = [...metas].sort((a, b) => planoMeta(a, M).ok - planoMeta(b, M).ok || (a.prazo || "9999").localeCompare(b.prazo || "9999"));
  const caixOrd = [...caix].sort((a, b) => planoCaixinha(a, M).ok - planoCaixinha(b, M).ok || a.mes.localeCompare(b.mes));
  const fora = sep.fora;
  box.innerHTML = `${topo}
    <div class="pm-chips obj-chips">
      <div class="cm-kpi destaque"><span class="rotulo">Guardar em ${soNomeMes(M).toLowerCase()}</span><b>${fmt(ob.parte)}</b><span class="sub">${ob.parte ? (ob.falta >= 0.01 ? `guardou ${fmt(ob.noMes)} · falta ${fmt(ob.falta)}` : "tudo guardado neste mês") : "defina prazos para calcular"}</span></div>
      <div class="cm-kpi"><span class="rotulo">Nas metas este mês</span><b>${fmt(ob.metas.parte)}</b><span class="sub">+ ${fmt(ob.caixinhas.parte)} nas caixinhas</span></div>
      <div class="cm-kpi"><span class="rotulo">Já separado</span><b>${fmt(totalG)}</b><span class="sub">de ${fmt(totalAlvo)} · ${totalAlvo ? Math.round((totalG / totalAlvo) * 100) : 0}%</span></div>
      <div class="cm-kpi"><span class="rotulo">Livre nas contas</span><b class="${sep.livre < 0 ? "negativo" : ""}">${fmt(sep.livre)}</b><span class="sub">saldo ${fmt(sep.saldo)} − separado ${fmt(sep.separado)}</span></div>
      <div class="cm-kpi"><span class="rotulo">Concluídas</span><b>${concl} de ${metas.length + caix.length}</b><span class="sub">metas atingidas e caixinhas prontas</span></div>
    </div>
    <div class="grade-2 casal-mes-grade">
      <div class="bloco-pilha">
        <div class="casal-mes-tit"><span>Metas (${metas.length})</span><button class="btn-link" data-acao-global="nova-meta">${ic("plus")}Nova</button></div>
        ${metasOrd.map((m) => linhaObjMeta(m, M)).join("") || `<p class="vazio">Nenhuma meta ainda.</p>`}
      </div>
      <div class="bloco-pilha">
        <div class="casal-mes-tit"><span>Caixinhas (${caix.length})</span><button class="btn-link" data-acao-global="nova-caixinha">${ic("plus")}Nova</button></div>
        ${caixOrd.map((c) => linhaObjCaixinha(c, M)).join("") || `<p class="vazio">Nenhuma caixinha. IPVA, IPTU e presentes cabem aqui.</p>`}
      </div>
    </div>
    ${guardarMensal ? `<button class="pm-nota" data-ir="ajustes">${ic("piggy-bank")}Fora isso, você definiu guardar ${fmt(guardarMensal)} todo mês (pague-se primeiro). O "Quanto posso gastar por dia" já desconta tudo.</button>` : ""}
    ${fora ? `<button class="pm-nota" data-ir="metas">${ic("info")}${fmt(fora.total)} guardados sem conta escolhida (${fora.itens.map((i) => esc(i.nome)).join(", ")}). Em Editar, escolha onde o dinheiro fica para ele aparecer separado nas contas.</button>` : ""}`;
  icones();
}

// ---------------------------------------------------------------------
//  EMPRÉSTIMOS PARCELADOS (quem me deve / quem eu devo)
//  As parcelas viram lançamentos previstos (a pagar ou a receber), cada um no
//  seu mês. Pagar uma parcela (aqui, em Lançamentos ou em Vencimentos)
//  atualiza o empréstimo; se pagar um valor diferente, o resto se divide nas
//  parcelas que faltam.
// ---------------------------------------------------------------------
const empParcelado = (e) => !!e?.parcelado && (Number(e.parcelas) || 0) > 0;
const parcelasLancEmp = (e) => estado.tudo.filter((l) => l.empId === e.id && l.empParcela).sort((a, b) => a.empParcela - b.empParcela);
function situacaoEmp(e) {
  const ls = parcelasLancEmp(e);
  const pagas = ls.filter((l) => l.pago), pend = ls.filter((l) => !l.pago);
  const pagoParc = arred(soma(pagas));
  const pago = arred((Number(e.pagoAntes) || 0) + pagoParc);
  return { pagas, pend, pagoParc, pago, restante: arred(Math.max(0, (Number(e.valor) || 0) - pago)), proxima: pend[0] || null, ultima: ls[ls.length - 1] || null, n: Number(e.parcelas) || 0 };
}
function dataParcelaEmp(e, k) {
  const ini = e.primeira || dataMaisDias(e.data || hojeISO(), 30);
  return diaNoMes(somarMes(ini.slice(0, 7), k - 1), Number(ini.slice(8, 10)) || 10);
}
// pago e quitado do parcelado vêm das parcelas pagas (roda antes de cada tela)
function atualizarEmprestimos() {
  for (const e of estado.cfg?.emprestimos || []) {
    if (!empParcelado(e)) continue;
    const s = situacaoEmp(e);
    e.pago = s.pago;
    const quitado = s.restante < 0.01 && !s.pend.length;
    if (quitado && !e.quitado) e.quitadoEm = s.pagas[s.pagas.length - 1]?.data || hojeISO();
    if (!quitado) delete e.quitadoEm;
    e.quitado = quitado;
  }
}
function lancParcelaEmp(e, k, valor, contaId) {
  const meDeve = e.direcao === "me-deve", n = Number(e.parcelas) || 0;
  const data = dataParcelaEmp(e, k);
  return { id: `emp-${e.id}-${k}`, tipo: meDeve ? "receita" : "despesa",
    descricao: meDeve ? `Parcela ${k}/${n} de ${e.pessoa}` : `Parcela ${k}/${n} para ${e.pessoa}`,
    valor, data, mes: data.slice(0, 7), contaId, categoria: meDeve ? categoriaOuOutros("Reembolso", "receita") : CAT_DIVIDA,
    subcategoria: null, destinoId: null, pago: false, fatura: null, empId: e.id, empParcela: k, obs: e.obs || null };
}
// (re)cria as parcelas que faltam pagar; as pagas ficam como estão. Grava só o que mudou.
async function gerarParcelasEmp(e) {
  const ls = parcelasLancEmp(e);
  const pagasK = new Set(ls.filter((l) => l.pago).map((l) => l.empParcela));
  const apagadas = new Set((estado.lixeira || []).filter((l) => l.empId === e.id && l.empParcela && !l.pago).map((l) => l.empParcela));
  const desejadas = [];
  if (empParcelado(e)) {
    if (e.direcao === "eu-devo" && garantirCategoria(CAT_DIVIDA)) await estado.store.salvarConfig(estado.cfg);
    const conta = contaPorId(e.contaParcelas) && contaPorId(e.contaParcelas).tipo !== "cartao" ? e.contaParcelas : contasDisponiveis()[0]?.id;
    const s = situacaoEmp(e);
    const ks = [];
    for (let k = 1; k <= s.n; k++) if (!pagasK.has(k) && !apagadas.has(k)) ks.push(k);
    let resto = s.restante;
    ks.forEach((k, i) => {
      const v = i === ks.length - 1 ? arred(resto) : Math.floor((s.restante / ks.length) * 100 + 1e-6) / 100;   // centavos que sobram vão na última
      resto = arred(resto - v);
      if (v >= 0.01 && conta) desejadas.push(lancParcelaEmp(e, k, v, conta));
    });
  }
  const ids = new Set(desejadas.map((d) => d.id));
  const tirar = ls.filter((l) => !l.pago && !ids.has(l.id)).map((l) => l.id);
  const gravar = desejadas.filter((d) => lancDiferente(estado.tudo.find((l) => l.id === d.id), d));
  if (tirar.length) await estado.store.removerVarios(tirar);
  if (gravar.length) await estado.store.adicionarVarios(gravar);
}
// confere todos os parcelados depois que os lançamentos mudam (ex.: marcou uma parcela como paga em Lançamentos)
let sincEmpTimer = null, sincEmpRodando = false;
function agendarSincEmp(ms = 800) {
  clearTimeout(sincEmpTimer);
  sincEmpTimer = setTimeout(async () => {
    if (sincEmpRodando || !estado.cfg || estado.primeiraCarga) return;
    sincEmpRodando = true;
    try { for (const e of (estado.cfg.emprestimos || []).filter(empParcelado)) await gerarParcelasEmp(e); }
    catch (err) { console.error("empréstimos parcelados", err); }
    finally { sincEmpRodando = false; }
  }, ms);
}

function abrirListaParcelasEmp(id) {
  const e = (estado.cfg.emprestimos || []).find((x) => x.id === id);
  if (!e) return;
  const s = situacaoEmp(e), meDeve = e.direcao === "me-deve", hoje = hojeISO();
  const linhas = parcelasLancEmp(e).map((l) => `<tr class="${l.pago ? "paga" : ""}">
      <td>${l.empParcela}/${s.n}</td><td>${dataBR(l.data)}</td><td class="num">${fmt(l.valor)}</td>
      <td>${l.pago ? `<span class="badge verde">${ic("check")}${meDeve ? "recebida" : "paga"}</span>` : l.data < hoje ? `<span class="badge vermelho">atrasada</span>` : `<span class="badge cinza">a ${meDeve ? "receber" : "pagar"}</span>`}</td>
    </tr>`).join("");
  abrirForm({
    titulo: `Parcelas · ${e.pessoa}`,
    texto: `<p>${meDeve ? `${esc(e.pessoa)} te deve` : `Você deve para ${esc(e.pessoa)}`} ${fmt(e.valor)} em ${s.n}×. ${meDeve ? "Recebeu" : "Pagou"} ${fmt(s.pago)}, faltam <b>${fmt(s.restante)}</b>.</p>
      <div class="tabela-parcelas"><table><thead><tr><th>Parcela</th><th>Vence</th><th class="num">Valor</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div>
      ${Number(e.pagoAntes) > 0 ? `<p class="sub">Antes de parcelar, já tinha ${meDeve ? "recebido" : "pago"} ${fmt(e.pagoAntes)}.</p>` : ""}`,
    ok: "Fechar",
    campos: [],
    semCancelar: true,
    aoSalvar: async () => true
  });
}
function abrirPagarParcelaEmp(e) {
  const s = situacaoEmp(e);
  const p = s.proxima;
  const meDeve = e.direcao === "me-deve";
  if (!p) return false;
  abrirForm({
    titulo: meDeve ? `${e.pessoa} pagou a parcela ${p.empParcela}/${s.n}` : `Você pagou a parcela ${p.empParcela}/${s.n}`,
    texto: `<p>Parcela ${p.empParcela} de ${s.n}, vence em ${dataBR(p.data)}: <b>${fmt(p.valor)}</b>. Faltam ${fmt(s.restante)} no total.</p>
      <p class="sub">Se o valor for diferente, o resto é dividido nas parcelas que faltam. Para quitar tudo, coloque ${fmt(s.restante)}.</p>`,
    ok: "Registrar",
    campos: [
      { name: "valor", label: "Valor (R$)", type: "number", step: "0.01", min: 0.01, value: p.valor, required: true },
      { name: "data", label: "Data", type: "date", value: hojeISO(), required: true },
      { name: "conta", label: meDeve ? "Entrou na conta" : "Saiu da conta", type: "select", value: p.contaId, options: opcoesContas(contasDisponiveis()) }
    ],
    aoSalvar: async (v) => {
      await estado.store.atualizar(p.id, { pago: true, valor: arred(v.valor), data: v.data, mes: v.data.slice(0, 7), contaId: v.conta });
      setTimeout(async () => {
        await gerarParcelasEmp(e);
        atualizarEmprestimos();
        renderAtivo();
        toast(e.quitado ? "Quitado!" : `Parcela ${p.empParcela}/${s.n} registrada`);
      }, 400);
    }
  });
  return true;
}

// ---------------------------------------------------------------------
//  EMPRÉSTIMO EM CONTAS E CARTÕES (funciona como um cartão, sem limite)
// ---------------------------------------------------------------------
function resumoContaEmp(c) {
  const abertos = estado.todos.filter((l) => l.contaId === c.id && ehCompraCartao(l) && !l.pago);
  const meses = [...new Set(abertos.map((l) => l.fatura))].sort();
  const proxFat = meses[0] || null;
  return {
    falta: arred(limiteUsado(c.id)),
    meses,
    proxima: proxFat ? { fatura: proxFat, valor: arred(soma(abertos.filter((l) => l.fatura === proxFat))), venc: vencimentoFatura(c, proxFat) } : null,
    ultima: meses[meses.length - 1] || null
  };
}
function cardContaEmprestimo(c) {
  const itens = comprasDaFatura(c.id, estado.mes);
  const total = soma(itens);
  const st = statusFatura(c, estado.mes, itens);
  const r = resumoContaEmp(c);
  const pendente = itens.some((l) => !l.pago);
  return `<div class="card-conta card-cartao card-emp-conta">
    <div class="topo-card"><span class="ic-cat">${ic("handshake")}</span>
      <div class="ident"><span class="nome">${esc(c.nome)}</span><span class="tipo">Empréstimo${c.pessoa ? ` com ${esc(c.pessoa)}` : ""}</span></div>
      <span class="badge ${st.cod}">${itens.length ? st.txt : "Sem parcela"}</span></div>
    <span class="rotulo-cartao">Falta pagar no total</span><span class="grande">${fmt(r.falta)}</span>
    <div class="linha"><span>Parcela de ${nomeMes(estado.mes)}</span><b>${itens.length ? fmt(total) : "—"}</b></div>
    ${itens.length ? `<div class="linha"><span>Vence em</span><b>${dataBR(vencimentoFatura(c, estado.mes))}</b></div>` : ""}
    <div class="linha"><span>Parcelas que faltam</span><b>${r.meses.length ? `${r.meses.length}${r.ultima ? ` · até ${nomeMes(r.ultima, true)}` : ""}` : "nenhuma"}</b></div>
    ${!itens.length && r.proxima ? `<div class="linha"><span>Próxima</span><b>${fmt(r.proxima.valor)} em ${dataBR(r.proxima.venc)}</b></div>` : ""}
    <div class="botoes">
      <button class="btn btn-claro btn-pequeno" data-emp-conta-add="${c.id}">${ic("plus")}Lançar com parcelas</button>
      <button class="btn btn-claro btn-pequeno" data-ver-fatura="${c.id}|${estado.mes}">${ic("list")}Ver parcelas</button>
      ${pendente ? `<button class="btn btn-verde btn-pequeno" data-pagar-fatura="${c.id}|${estado.mes}">${ic("check")}Pagar parcela</button>` : ""}
      <button class="btn-icone btn-icone-claro" data-editar-conta="${c.id}" aria-label="Editar empréstimo" style="width:34px;height:34px">${ic("pencil")}</button>
    </div>
  </div>`;
}
// lança o valor do empréstimo (ou da compra feita com ele) já dividido nas parcelas
function abrirParcelasContaEmp(contaId) {
  const c = contaPorId(contaId);
  if (!c) return;
  const prox = somarMes(mesDeHoje(), 1);
  garantirCategoria(CAT_DIVIDA);
  abrirForm({
    titulo: `Lançar em ${c.nome}`,
    texto: `<p class="sub">Coloque o valor total e o número de parcelas. O site divide e põe cada parcela no mês dela, como num cartão.</p>`,
    ok: "Lançar",
    campos: [
      { name: "descricao", label: "Do que se trata", value: c.nome, required: true, maxlength: 80, placeholder: "Ex.: Celular, dinheiro emprestado" },
      { name: "valor", label: "Valor total (R$)", type: "number", step: "0.01", min: 0.01, required: true },
      { name: "parcelas", label: "Número de parcelas", type: "number", step: "1", min: 1, max: 120, inputmode: "numeric", value: 1, required: true, ajuda: " " },
      { name: "primeira", label: "Mês da 1ª parcela", type: "month", value: prox, required: true },
      { name: "categoria", label: "Categoria", type: "select", value: CAT_DIVIDA, options: (estado.cfg.despesa || []).map((x) => ({ value: x, label: x })) },
      { name: "data", label: "Data do empréstimo ou da compra", type: "date", value: hojeISO(), required: true }
    ],
    aoMudar: (f) => {
      const dica = () => {
        const n = parseInt(f.elements.parcelas.value) || 0, t = Number(f.elements.valor.value) || 0, m = f.elements.primeira.value;
        f.querySelector('[data-campo="parcelas"] .ajuda').textContent = n && t
          ? `${n}× de ${brl.format(Math.floor((t / n) * 100) / 100)}${m ? `, de ${nomeMes(m)} a ${nomeMes(somarMes(m, n - 1))}, vencendo dia ${c.vencimento}` : ""}`
          : "O site divide o valor total pelas parcelas.";
      };
      if (!f.dataset.empContaDica) { f.dataset.empContaDica = "1"; f.addEventListener("input", () => { if ($("#gen-titulo").textContent.startsWith("Lançar em")) dica(); }); }
      dica();
    },
    aoSalvar: async (v) => {
      const n = Math.max(1, Math.min(120, Math.round(Number(v.parcelas) || 1)));
      if (!v.primeira) { toast("Escolha o mês da 1ª parcela."); return false; }
      const total = arred(Number(v.valor) || 0);
      const parcela = Math.floor((total / n) * 100) / 100;
      const grupo = n > 1 ? novoId() : null;
      const itens = Array.from({ length: n }, (_, i) => {
        const fatura = somarMes(v.primeira, i);
        return { tipo: "despesa", descricao: n > 1 ? `${v.descricao} (${i + 1}/${n})` : v.descricao,
          valor: i < n - 1 ? parcela : arred(total - parcela * (n - 1)), data: v.data, mes: fatura, fatura, contaId: c.id,
          categoria: v.categoria || CAT_DIVIDA, subcategoria: null, destinoId: null, pago: false,
          ...(grupo ? { grupo, parcela: `${i + 1}/${n}` } : {}), obs: c.pessoa ? `Empréstimo com ${c.pessoa}` : null };
      });
      await estado.store.adicionarVarios(itens);
      await salvarCfg(n > 1 ? `Lançado em ${n} parcelas` : "Lançado");
    }
  });
}

aplicarPrivacidade();
iniciar();
