// =====================================================================
//  CAMADA DE DADOS
//  Tudo que lê ou grava dados passa por aqui. Existem duas versões
//  com as mesmas funções:
//   - FirebaseStore: login com Google + banco Firestore (uso real)
//   - LocalStore:    salva no navegador (modo demonstração)
//
//  Estrutura no Firestore:
//   users/{uid}/lancamentos/{id}  -> receitas, despesas e transferências (só você vê)
//   users/{uid}/config/geral      -> contas, cartões, categorias, metas... (só você vê)
//   casais/{codigo}               -> espaço compartilhado do casal (os dois veem)
//   casais/{codigo}/compras       -> compras feitas juntos
//   casais/{codigo}/acertos       -> acertos de contas entre os dois
//   casais/{codigo}/metas         -> metas do casal (ex.: nossa casa)
//   casais/{codigo}/revelacoes    -> metas secretas do ano, depois de reveladas
// =====================================================================

const SDK = "13.4.0"; // versão do Firebase JS SDK
const BASE = `https://www.gstatic.com/firebasejs/${SDK}`;

export const CONFIG_PADRAO = {
  despesa: ["Moradia", "Mercado", "Alimentação", "Transporte", "Saúde", "Educação",
            "Lazer", "Assinaturas", "Compras", "Impostos e taxas", "Outros"],
  receita: ["Salário", "Freelance / Vendas", "Investimentos", "Reembolso", "Outros"],
  contas: [
    { id: "conta-corrente", nome: "Conta corrente", tipo: "banco", saldoInicial: 0 },
    { id: "carteira", nome: "Carteira", tipo: "carteira", saldoInicial: 0 },
    { id: "cartao", nome: "Cartão de crédito", tipo: "cartao", limite: 8000, fechamento: 3, vencimento: 10 }
  ],
  subcategorias: {
    Moradia: ["Aluguel", "Condomínio", "Energia", "Água", "Internet"],
    Transporte: ["Combustível", "App de transporte", "Manutenção"],
    Alimentação: ["Restaurante", "Delivery", "Lanche"],
    Saúde: ["Farmácia", "Consultas", "Academia"],
    Lazer: ["Cinema", "Viagem", "Passeios"]
  },
  grupos: {},          // categoria -> "necessidade" | "desejo" (regra 50/30/20)
  guardarMensal: 0,    // quanto quer guardar por mês
  reservaMeses: 6,     // meses de gastos essenciais na reserva de emergência
  orcamentos: {},      // limite padrão por categoria
  planos: {},          // orçamento planejado por mês: { "2027-01": { Mercado: 800 } }
  sobraPassa: false,   // sobra de uma categoria passa para o mês seguinte
  metas: [],
  metasAno: [],        // metas pessoais do ano (secretas)
  caixinhas: [],       // gastos do ano: IPVA, IPTU, presentes...
  dividas: [],         // dívidas com plano de quitação
  dividaExtra: 0,      // valor extra por mês para quitar dívidas
  dividaEstrategia: "avalanche",
  regras: [],          // regras automáticas de categoria
  pagueSePrimeiro: { ativo: false, tipo: "pct", valor: 10, destinoId: "", metaId: "" },
  desafios: [],
  desejos: [],
  emprestimos: [],
  casalId: "",
  saude: [],            // metas de saúde (consultas, hábitos, marcos)
  saudeSugeridas: ""
};

const clone = (x) => JSON.parse(JSON.stringify(x));

function configuracaoPreenchida(cfg) {
  return cfg && cfg.apiKey && cfg.apiKey !== "COLE_AQUI" && cfg.projectId && cfg.projectId !== "seu-projeto";
}

// Código do espaço do casal: difícil de adivinhar, fácil de digitar
export function gerarCodigoCasal() {
  const letras = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const s = [...bytes].map((b) => letras[b % letras.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
}
export function normalizarCodigo(c) {
  const s = String(c || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return s.length === 16 ? `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}` : "";
}

export async function criarStore(firebaseConfig) {
  if (configuracaoPreenchida(firebaseConfig)) return await criarFirebaseStore(firebaseConfig);
  return criarLocalStore();
}

// ---------------------------------------------------------------------
//  FIREBASE
// ---------------------------------------------------------------------
async function criarFirebaseStore(firebaseConfig) {
  const [appMod, authMod, fs] = await Promise.all([
    import(`${BASE}/firebase-app.js`),
    import(`${BASE}/firebase-auth.js`),
    import(`${BASE}/firebase-firestore.js`)
  ]);

  const app = appMod.initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  auth.languageCode = "pt";

  // Cache local: abre mais rápido e funciona sem internet por um tempo
  let db;
  try {
    db = fs.initializeFirestore(app, {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
    });
  } catch {
    db = fs.getFirestore(app);
  }

  let uid = null;
  const col = () => fs.collection(db, "users", uid, "lancamentos");
  const docConfig = () => fs.doc(db, "users", uid, "config", "geral");
  const docCasal = (id) => fs.doc(db, "casais", id);
  const subCasal = (id, sub) => fs.collection(db, "casais", id, sub);

  async function emLotes(itens, fn) {
    for (let i = 0; i < itens.length; i += 450) {
      const lote = fs.writeBatch(db);
      itens.slice(i, i + 450).forEach((it) => fn(lote, it));
      await lote.commit();
    }
  }
  const comId = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    modo: "firebase",

    onAuth(cb) {
      authMod.onAuthStateChanged(auth, (u) => {
        uid = u ? u.uid : null;
        cb(u ? { uid: u.uid, nome: u.displayName, email: u.email, foto: u.photoURL } : null);
      });
    },
    async login() {
      const provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await authMod.signInWithPopup(auth, provider);
    },
    async logout() { await authMod.signOut(auth); },

    // Escuta a coleção inteira em tempo real (sincroniza celular e computador)
    observar(cb, erro) {
      return fs.onSnapshot(col(), (snap) => cb(comId(snap)), erro);
    },
    async adicionarVarios(lista) {
      const ids = [];
      await emLotes(lista, (lote, item) => {
        // item com id próprio (ex.: parcela de dívida "div-<dívida>-<mês>"): gravar de novo não duplica
        const { id, ...dados } = item;
        const ref = id ? fs.doc(col(), id) : fs.doc(col());
        ids.push(ref.id);
        lote.set(ref, { ...dados, criadoEm: fs.serverTimestamp() });
      });
      return ids;
    },
    async atualizar(id, dados) {
      await fs.updateDoc(fs.doc(col(), id), { ...dados, alteradoEm: fs.serverTimestamp() });
    },
    async atualizarVarios(ids, dados) {
      await emLotes(ids, (lote, id) => lote.update(fs.doc(col(), id), { ...dados, alteradoEm: fs.serverTimestamp() }));
    },
    async removerVarios(ids) {
      await emLotes(ids, (lote, id) => lote.delete(fs.doc(col(), id)));
    },
    async lerConfig() {
      const snap = await fs.getDoc(docConfig());
      return snap.exists() ? { ...clone(CONFIG_PADRAO), ...snap.data() } : clone(CONFIG_PADRAO);
    },
    async salvarConfig(cfg) {
      await fs.setDoc(docConfig(), cfg);
    },
    // avisa quando o config muda em OUTRO aparelho (o que este aparelho acabou de salvar é ignorado)
    observarConfig(cb) {
      return fs.onSnapshot(docConfig(), (snap) => {
        if (snap.metadata.hasPendingWrites || !snap.exists()) return;
        cb({ ...clone(CONFIG_PADRAO), ...snap.data() });
      }, () => {});
    },

    // ---------- Espaço do casal ----------
    casal: {
      async criar(nome) {
        const id = gerarCodigoCasal();
        await fs.setDoc(docCasal(id), {
          membros: [uid], nomes: { [uid]: nome }, revelacaoEm: "2027-12-27", criadoEm: fs.serverTimestamp()
        });
        return id;
      },
      async entrar(id, nome) {
        await fs.updateDoc(docCasal(id), { membros: fs.arrayUnion(uid), [`nomes.${uid}`]: nome });
      },
      async sair(id) {
        await fs.updateDoc(docCasal(id), { membros: fs.arrayRemove(uid), [`nomes.${uid}`]: fs.deleteField() });
      },
      async atualizarEspaco(id, dados) { await fs.updateDoc(docCasal(id), dados); },
      observar(id, cb, erro) {
        const parar = [
          fs.onSnapshot(docCasal(id), (s) => cb("doc", s.exists() ? { id: s.id, ...s.data() } : null), erro),
          ...["compras", "acertos", "metas", "revelacoes", "saude"].map((sub) =>
            fs.onSnapshot(subCasal(id, sub), (snap) => cb(sub, comId(snap)), erro))
        ];
        return () => parar.forEach((p) => p());
      },
      async adicionar(id, sub, dados) {
        const ref = await fs.addDoc(subCasal(id, sub), { ...dados, criadoEm: fs.serverTimestamp() });
        return ref.id;
      },
      async definir(id, sub, docId, dados) { await fs.setDoc(fs.doc(db, "casais", id, sub, docId), dados); },
      async atualizar(id, sub, docId, dados) { await fs.updateDoc(fs.doc(db, "casais", id, sub, docId), dados); },
      async remover(id, sub, docId) { await fs.deleteDoc(fs.doc(db, "casais", id, sub, docId)); },
      async juntarNaLista(id, sub, docId, campo, item) {
        await fs.updateDoc(fs.doc(db, "casais", id, sub, docId), { [campo]: fs.arrayUnion(item) });
      },
      async tirarDaLista(id, sub, docId, campo, item) {
        await fs.updateDoc(fs.doc(db, "casais", id, sub, docId), { [campo]: fs.arrayRemove(item) });
      }
    }
  };
}

// ---------------------------------------------------------------------
//  MODO DEMONSTRAÇÃO (localStorage)
// ---------------------------------------------------------------------
function criarLocalStore() {
  const CHAVE = "financas-demo-v4";
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || null; } catch { return null; } };
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch {} };
  const gravar = () => { salvar(); avisar(); };

  let dados = ler();
  if (!dados) { dados = exemplos(); salvar(); }

  let ouvinte = null;
  const avisar = () => ouvinte && setTimeout(() => ouvinte(clone(dados.lancamentos)), 0);
  const novoId = () => Math.random().toString(36).slice(2, 12);

  // casal de mentira: a "Ana" de exemplo já está no espaço
  let ouvinteCasal = null;
  const avisarCasal = () => {
    if (!ouvinteCasal || !dados.casal) return;
    const c = dados.casal;
    setTimeout(() => {
      ouvinteCasal("doc", clone({ id: c.id, membros: c.membros, nomes: c.nomes, revelacaoEm: c.revelacaoEm, metasAnoQtd: c.metasAnoQtd || {} }));
      ["compras", "acertos", "metas", "revelacoes", "saude"].forEach((s) => ouvinteCasal(s, clone(c[s] || [])));
    }, 0);
  };
  const gravarCasal = () => { salvar(); avisarCasal(); };
  const lista = (sub) => (dados.casal[sub] ??= []);

  return {
    modo: "demo",
    onAuth(cb) { setTimeout(() => cb({ uid: "demo", nome: "Rafael (demonstração)", email: "", foto: "" }), 30); },
    async login() {},
    async logout() {
      if (confirm("Modo demonstração: apagar os dados de exemplo e recomeçar?")) {
        localStorage.removeItem(CHAVE); location.reload();
      }
    },
    observar(cb) { ouvinte = cb; avisar(); return () => (ouvinte = null); },
    async adicionarVarios(itens) {
      const ids = itens.map((l) => l.id || novoId());
      itens.forEach((l, i) => {
        dados.lancamentos = dados.lancamentos.filter((x) => x.id !== ids[i]);
        dados.lancamentos.push({ ...clone(l), id: ids[i] });
      });
      gravar();
      return ids;
    },
    async atualizar(id, d) { const l = dados.lancamentos.find((x) => x.id === id); if (l) Object.assign(l, clone(d)); gravar(); },
    async atualizarVarios(ids, d) { dados.lancamentos.forEach((l) => ids.includes(l.id) && Object.assign(l, clone(d))); gravar(); },
    async removerVarios(ids) { dados.lancamentos = dados.lancamentos.filter((l) => !ids.includes(l.id)); gravar(); },
    async lerConfig() { return clone(dados.config); },
    async salvarConfig(cfg) { dados.config = clone(cfg); salvar(); },
    observarConfig() { return () => {}; },

    casal: {
      async criar(nome) {
        const id = gerarCodigoCasal();
        dados.casal = { id, membros: ["demo"], nomes: { demo: nome }, revelacaoEm: "2027-12-27", compras: [], acertos: [], metas: [], revelacoes: [] };
        gravarCasal();
        return id;
      },
      async entrar(id) {
        if (!dados.casal || dados.casal.id !== id) throw Object.assign(new Error("Código não encontrado"), { code: "permission-denied" });
      },
      async sair() { dados.casal = null; salvar(); if (ouvinteCasal) ouvinteCasal("doc", null); },
      async atualizarEspaco(id, d) {
        for (const [k, v] of Object.entries(d)) {
          if (k.includes(".")) { const [a, b] = k.split("."); dados.casal[a] ??= {}; dados.casal[a][b] = v; }
          else dados.casal[k] = v;
        }
        gravarCasal();
      },
      observar(id, cb) { ouvinteCasal = cb; avisarCasal(); return () => (ouvinteCasal = null); },
      async adicionar(id, sub, d) { const docId = novoId(); lista(sub).push({ ...clone(d), id: docId }); gravarCasal(); return docId; },
      async definir(id, sub, docId, d) {
        dados.casal[sub] = lista(sub).filter((x) => x.id !== docId);
        dados.casal[sub].push({ ...clone(d), id: docId });
        gravarCasal();
      },
      async atualizar(id, sub, docId, d) {
        const x = lista(sub).find((i) => i.id === docId);
        if (x) for (const [k, v] of Object.entries(clone(d))) {
          if (k.includes(".")) { const [a, b] = k.split("."); x[a] ??= {}; x[a][b] = v; } else x[k] = v;
        }
        gravarCasal();
      },
      async remover(id, sub, docId) { dados.casal[sub] = lista(sub).filter((x) => x.id !== docId); gravarCasal(); },
      async juntarNaLista(id, sub, docId, campo, item) {
        const x = lista(sub).find((i) => i.id === docId);
        if (x) { x[campo] ??= []; x[campo].push(clone(item)); }
        gravarCasal();
      },
      async tirarDaLista(id, sub, docId, campo, item) {
        const x = lista(sub).find((i) => i.id === docId);
        if (x) x[campo] = (x[campo] || []).filter((i) => JSON.stringify(i) !== JSON.stringify(item));
        gravarCasal();
      }
    }
  };
}

// Dados de exemplo do modo demonstração
function exemplos() {
  const config = clone(CONFIG_PADRAO);
  config.contas[0].saldoInicial = 2500;
  config.contas[1].saldoInicial = 150;
  config.contas.push({ id: "poupanca", nome: "Poupança", tipo: "poupanca", saldoInicial: 4000 });
  config.contas.push({ id: "cartao-ana", nome: "Cartão da Ana", tipo: "cartao", limite: 4000, fechamento: 5, vencimento: 12, dono: "Ana" });
  config.orcamentos = { Mercado: 900, Alimentação: 350, Lazer: 300 };
  config.metas = [
    { id: "m1", nome: "Reserva de emergência", alvo: 15000, guardado: 6200, prazo: "", reserva: true },
    { id: "m2", nome: "Viagem de férias", alvo: 6000, guardado: 1800, prazo: "" }
  ];
  config.guardarMensal = 500;
  config.pagueSePrimeiro = { ativo: true, tipo: "pct", valor: 10, destinoId: "poupanca", metaId: "m1" };
  config.regras = [
    { id: "r1", contem: "uber", categoria: "Transporte", subcategoria: "App de transporte" },
    { id: "r2", contem: "ifood", categoria: "Alimentação", subcategoria: "Delivery" }
  ];
  const hojeD = new Date();
  const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const diasAtras = (n) => isoD(new Date(hojeD.getFullYear(), hojeD.getMonth(), hojeD.getDate() - n));
  const mesMais = (n) => { const d = new Date(hojeD.getFullYear(), hojeD.getMonth() + n, 1); return isoD(d).slice(0, 7); };
  config.caixinhas = [
    { id: "c1", nome: "IPVA", valor: 1800, mes: mesMais(3), guardado: 600, anual: true },
    { id: "c2", nome: "Presentes de Natal", valor: 1200, mes: mesMais(11), guardado: 100, anual: true }
  ];
  config.dividas = [
    { id: "v1", nome: "Empréstimo pessoal", credor: "Banco", saldo: 4200, parcela: 420, juros: 3.2, dia: 5 },
    { id: "v2", nome: "Parcelamento do celular", credor: "Loja", saldo: 1500, parcela: 250, juros: 0, dia: 15 }
  ];
  config.dividaExtra = 150;
  const ano = hojeD.getFullYear() + (hojeD.getMonth() === 11 ? 1 : 0);
  config.metasAno = [
    { id: "a1", ano, titulo: "Completar a reserva de emergência", tipo: "dinheiro", alvo: 15000, atual: 0, metaId: "m1", feito: false },
    { id: "a2", ano, titulo: "Ler 12 livros", tipo: "numero", alvo: 12, atual: 1, unidade: "livros", feito: false },
    { id: "a3", ano, titulo: "Tirar a carteira de moto", tipo: "concluir", feito: false }
  ];
  config.desejos = [
    { id: "d1", nome: "Fone com cancelamento de ruído", preco: 1290, prioridade: "alta", link: "", obs: "Esperar a Black Friday", criadoEm: diasAtras(40) },
    { id: "d2", nome: "Cadeira de escritório", preco: 980, prioridade: "media", link: "", obs: "", criadoEm: diasAtras(20) },
    { id: "d3", nome: "Kindle", preco: 499, prioridade: "baixa", link: "", obs: "", criadoEm: diasAtras(5) }
  ];
  config.emprestimos = [
    { id: "e1", direcao: "me-deve", pessoa: "Lucas", valor: 300, pago: 100, data: diasAtras(35), lembrete: diasAtras(2), obs: "Ingresso do show", quitado: false }
  ];
  config.desafios = [
    { id: "x1", tipo: "semanas52", nome: "Desafio das 52 semanas", base: 5, inicio: diasAtras(70), feitas: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { id: "x3", tipo: "categoria", nome: "Gastar menos com Alimentação", categoria: "Alimentação", reducao: 20 }
  ];
  config.casalId = "demo-casa-demo-casa";

  const hoje = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const lancamentos = [];
  const add = (offsetMes, dia, l) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + offsetMes, dia);
    const data = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const passou = new Date(d.getFullYear(), d.getMonth(), d.getDate()) <= new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    lancamentos.push({ id: Math.random().toString(36).slice(2, 12), data, mes: data.slice(0, 7), pago: passou, ...l });
  };
  const cartao = (offsetMes, dia, descricao, valor, categoria, subcategoria = null, extra = {}) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + offsetMes, dia);
    const fechMes = dia < 3 ? 0 : 1;
    const f = new Date(d.getFullYear(), d.getMonth() + fechMes, 1);
    const fatura = `${f.getFullYear()}-${pad(f.getMonth() + 1)}`;
    const venc = new Date(f.getFullYear(), f.getMonth(), 10);
    const paga = venc < hoje;
    const data = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (d > hoje) return;
    lancamentos.push({ id: Math.random().toString(36).slice(2, 12), tipo: "despesa", descricao, valor, categoria, subcategoria,
      contaId: "cartao", data, mes: fatura, fatura, pago: paga, ...(paga ? { pagoCom: "conta-corrente" } : {}), ...extra });
  };

  for (let m = -6; m <= 1; m++) {
    add(m, 5, { tipo: "receita", descricao: "Salário", valor: 5200, categoria: "Salário", contaId: "conta-corrente" });
    if (m % 2 === 0) add(m, 18, { tipo: "receita", descricao: "Trabalho extra", valor: 650 + m * 20, categoria: "Freelance / Vendas", contaId: "conta-corrente" });
    add(m, 10, { tipo: "despesa", descricao: "Aluguel", valor: 1450, categoria: "Moradia", subcategoria: "Aluguel", contaId: "conta-corrente" });
    add(m, 15, { tipo: "despesa", descricao: "Energia", valor: 165 + ((m * 13) % 40), categoria: "Moradia", subcategoria: "Energia", contaId: "conta-corrente" });
    add(m, 25, { tipo: "despesa", descricao: "Academia", valor: 99.9, categoria: "Saúde", subcategoria: "Academia", contaId: "conta-corrente" });
    add(m, 7, { tipo: "transferencia", descricao: "Saque", valor: 200, contaId: "conta-corrente", destinoId: "carteira" });
    add(m, 12, { tipo: "despesa", descricao: "Feira", valor: 120, categoria: "Mercado", contaId: "carteira" });
    cartao(m, 8, "Supermercado", 640 + ((m * 37) % 90), "Mercado");
    cartao(m, 14, "Restaurante", 180 + ((m * 17) % 80), "Alimentação", "Restaurante");
    cartao(m, 20, "Combustível", 300 + ((m * 21) % 60), "Transporte", "Combustível");
    cartao(m, 17, "Delivery", 70 + ((m * 11) % 30), "Alimentação", "Delivery");
    cartao(m, 2, "Streaming e música", m >= 0 ? 64.9 : 59.8, "Assinaturas");
    cartao(m, 6, "Armazenamento na nuvem", 9.9, "Assinaturas");
    add(m, 20, { tipo: "despesa", descricao: "Internet", valor: 119.9, categoria: "Moradia", subcategoria: "Internet", contaId: "conta-corrente" });
    cartao(m, 23, "Cinema", 90, "Lazer");
  }
  // compras no cartão da Ana: uma é minha, outra é dela
  const f0 = `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}`;
  const fAna = hoje.getDate() < 5 ? f0 : (() => { const d = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; })();
  lancamentos.push({ id: "ana1", tipo: "despesa", descricao: "Tênis de corrida", valor: 389.9, categoria: "Compras", contaId: "cartao-ana",
    data: `${f0}-${pad(Math.min(hoje.getDate(), 28))}`, mes: fAna, fatura: fAna, pago: false });
  lancamentos.push({ id: "ana2", tipo: "despesa", descricao: "Perfume (da Ana)", valor: 180, categoria: "Compras", contaId: "cartao-ana",
    data: `${f0}-${pad(Math.min(hoje.getDate(), 28))}`, mes: fAna, fatura: fAna, pago: false, deTerceiro: true });

  const casal = {
    id: "demo-casa-demo-casa", membros: ["demo", "ana-demo"], nomes: { demo: "Rafael", "ana-demo": "Ana" },
    revelacaoEm: `${ano}-12-27`, metasAnoQtd: { [`ana-demo_${ano}`]: 4 },
    compras: [
      { id: "cj1", descricao: "Mercado do mês", data: diasAtras(6), categoria: "Mercado", total: 612.4, pagoPor: "demo", divisao: "igual",
        partes: { demo: 306.2, "ana-demo": 306.2 }, itens: [], obs: "", criadoPor: "demo", lancadoPor: {} },
      { id: "cj2", descricao: "Jantar de aniversário", data: diasAtras(3), categoria: "Alimentação", total: 280, pagoPor: "ana-demo", divisao: "itens",
        partes: { demo: 150, "ana-demo": 130 }, itens: [
          { descricao: "Prato do Rafael", valor: 95, para: "demo" }, { descricao: "Prato da Ana", valor: 75, para: "ana-demo" },
          { descricao: "Vinho e sobremesa", valor: 110, para: "ambos" }], obs: "", criadoPor: "ana-demo", lancadoPor: {} }
    ],
    acertos: [],
    metas: [
      { id: "mc1", nome: "Nossa casa", alvo: 80000, prazo: `${ano + 2}-12`, conta: "Poupança conjunta no Nubank", divisao: { demo: 50, "ana-demo": 50 },
        aportes: [
          { id: "ap1", uid: "demo", valor: 6000, data: diasAtras(60), obs: "" },
          { id: "ap2", uid: "ana-demo", valor: 4500, data: diasAtras(55), obs: "" },
          { id: "ap3", uid: "demo", valor: 1000, data: diasAtras(20), obs: "13º" }
        ], criadoPor: "demo" }
    ],
    revelacoes: [],
    saude: [
      { id: "ana-demo_s1", dono: "ana-demo", titulo: "Pilates", tipo: "habito", status: "ativa", prazo: null, dataMarcada: null, local: "", vezesPorSemana: 2, concluidoEm: null },
      { id: "ana-demo_s2", dono: "ana-demo", titulo: "Dermatologista", tipo: "consulta", status: "ativa", prazo: `${ano}-03-31`, dataMarcada: null, local: "", vezesPorSemana: null, concluidoEm: null }
    ]
  };
  return { config, lancamentos, casal };
}
