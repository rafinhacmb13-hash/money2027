// =====================================================================
//  LEITURA DE EXTRATOS E FATURAS (PDF, OFX e CSV)
//  Devolve uma lista de { data: "AAAA-MM-DD", descricao, valor, importId }
//  valor negativo = saída / compra, positivo = entrada / crédito.
// =====================================================================

const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build";

export async function lerExtrato(arquivo, { faturaMes = "", senha = "" } = {}) {
  if (!arquivo) throw new Error("Escolha um arquivo.");
  const nome = (arquivo.name || "").toLowerCase();
  let lista;
  if (nome.endsWith(".pdf") || arquivo.type === "application/pdf") {
    lista = await lerPDF(arquivo, { faturaMes, senha });
  } else if (/\.(xlsx|xls)$/.test(nome) || /spreadsheet|excel/.test(arquivo.type)) {
    lista = await lerPlanilha(arquivo);
  } else {
    const texto = await lerTexto(arquivo);
    lista = /<OFX>|<STMTTRN>/i.test(texto) ? lerOFX(texto) : lerCSV(texto, faturaMes);
  }
  if (!lista.length) throw new Error("Não encontrei movimentações nesse arquivo. Confira se é a fatura ou o extrato (PDF, Excel, OFX ou CSV).");
  return lista;
}

// Bancos brasileiros às vezes salvam em ISO-8859-1; tenta UTF-8 e cai para Windows-1252
async function lerTexto(arquivo) {
  const bytes = await arquivo.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(bytes) : utf8;
}

// ---------------- Excel (.xlsx), ex.: "Fatura aberta" do Itaú ----------------
// O leitor de Excel só é baixado quando alguém escolhe uma planilha
const URL_XLSX = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
function carregarXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((ok, falha) => {
    const s = document.createElement("script");
    s.src = URL_XLSX;
    s.onload = () => (window.XLSX ? ok(window.XLSX) : falha(new Error("Não consegui abrir o leitor de Excel.")));
    s.onerror = () => falha(new Error("Não consegui baixar o leitor de Excel. Confira a internet e tente de novo."));
    document.head.appendChild(s);
  });
}

const semAcentoI = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// O Itaú junta loja + cidade + país ("KOCH SUPERMERCADOSCAMBORIUBRA"). Tira a cidade e o país para ficar legível.
const RE_PAIS = /(?<=[a-z0-9.*\s])(BRA|USA|GBR|IRL|NLD|CAN|DEU|FRA|ESP|PRT|CHN|SGP|LUX)$/i;
const RE_CIDADE = /\s*(balnea\.?rio ca(m(b(o(r(iu?)?)?)?)?)?|balneario cam(boriu)?|camboriu|joinville|sao paulo|osasco|florianopolis|curitiba|sorocaba|san francisco|governador ce(lso( ramos)?)?|varzea pauli(sta)?|itajai|itapema|blumenau|navegantes|porto belo|rio de janeiro|barueri|belo horizonte|brusque|gaspar|tijucas|bombinhas|campinas|santos|porto alegre|brasilia|dublin|amsterdam|mountain view|seattle|london)$/i;
export function limparLoja(desc) {
  let d = String(desc || "").replace(/\s+/g, " ").trim();
  const semPais = d.replace(RE_PAIS, "");
  if (semPais !== d) {
    const semCidade = semPais.replace(RE_CIDADE, "");
    d = (semCidade.trim().length >= 3 ? semCidade : semPais).trim();
  }
  return d || String(desc || "").trim();
}

const MESES_NOME = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function dataDeCelula(v) {
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  const t = String(v ?? "").trim();
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) { const a = m[3].length === 2 ? "20" + m[3] : m[3]; return `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
function numeroDeCelula(v) {
  if (typeof v === "number") return v;
  const t = String(v ?? "").replace(/r\$|\s/gi, "");
  if (!t) return NaN;
  const neg = /^-|-$|^\(.*\)$/.test(t);
  const n = parseFloat(t.replace(/[()\-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return neg ? -n : n;
}

async function lerPlanilha(arquivo) {
  const XLSX = await carregarXLSX();
  const wb = XLSX.read(await arquivo.arrayBuffer(), { type: "array", cellDates: true });
  const lista = [];
  const meta = {};
  for (const nomeAba of wb.SheetNames) {
    const linhas = XLSX.utils.sheet_to_json(wb.Sheets[nomeAba], { header: 1, raw: true, defval: "" });
    // dados do cabeçalho da fatura (ex.: Itaú): vencimento, valor parcial e data de fechamento
    linhas.slice(0, 15).forEach((r, i) => r.forEach((c, j) => {
      const t = semAcentoI(c);
      const abaixo = linhas[i + 1]?.[j];
      if (/^vencimento/.test(t) && meta.vencimento == null && dataDeCelula(abaixo)) meta.vencimento = dataDeCelula(abaixo);
      if (/^(valor\s*\((parcial|total)\)|valor da fatura|total da fatura)/.test(t) && meta.total == null && isFinite(numeroDeCelula(abaixo))) meta.total = numeroDeCelula(abaixo);
      const f = t.match(/fechamento,? em (\d{1,2}\/\d{1,2}\/\d{2,4})/);
      if (f) meta.fechamento = dataDeCelula(f[1]);
      // "Fatura Aberta - Janeiro/2027": de qual fatura é a planilha
      const fm = t.match(/fatura[^-]*-\s*(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s*\/\s*(\d{4})/);
      if (fm && !meta.faturaMes) meta.faturaMes = `${fm[2]}-${String(MESES_NOME.indexOf(fm[1]) + 1).padStart(2, "0")}`;
    }));
    // acha a linha de cabeçalho: precisa de data, descrição e valor
    let cab = -1, cData = -1, cDesc = -1, cValor = -1, cParc = -1;
    for (let i = 0; i < Math.min(linhas.length, 60) && cab < 0; i++) {
      const r = linhas[i].map(semAcentoI);
      const d = r.findIndex((c) => /^data/.test(c));
      const ds = r.findIndex((c) => /^(lancamento|descricao|historico|estabelecimento)/.test(c));
      const v = r.findIndex((c) => /^valor/.test(c) && !/dolar|us\$/.test(c));
      if (d >= 0 && ds >= 0 && v >= 0) { cab = i; cData = d; cDesc = ds; cValor = v; cParc = r.findIndex((c) => /^parcel/.test(c)); }
    }
    if (cab < 0) continue;
    for (const r of linhas.slice(cab + 1)) {
      const data = dataDeCelula(r[cData]);
      const valor = numeroDeCelula(r[cValor]);
      const desc = String(r[cDesc] ?? "").trim();
      if (!data || !desc || !isFinite(valor) || valor === 0) continue;
      let descricao = limparLoja(desc);
      const p = cParc >= 0 ? String(r[cParc] ?? "").match(/(\d{1,2})\D+(\d{1,2})/) : null;
      if (p && Number(p[1]) <= Number(p[2]) && Number(p[2]) > 1) descricao += ` PARCELA ${Number(p[1])} DE ${Number(p[2])}`;
      // na fatura do cartão a compra vem positiva; aqui saída é negativa (igual ao PDF)
      lista.push({ data, descricao: limparDescricao(descricao), valor: -Math.round(valor * 100) / 100, bruto: desc });
    }
  }
  const final = comIds(lista, "xlsx");
  final.meta = meta;
  return final;
}

function limparDescricao(s) {
  return String(s || "").replace(/\s+/g, " ").trim().slice(0, 90) || "Sem descrição";
}

function idSimples(...partes) {
  let h = 0;
  const s = partes.join("|");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return "h" + (h >>> 0).toString(36);
}

// Linhas idênticas no mesmo dia ganham um contador, para não virarem uma só
function comIds(lista, prefixo = "") {
  const vistas = {};
  return lista.map((x) => {
    const chave = `${prefixo}|${x.data}|${x.valor}|${x.descricao}`;
    vistas[chave] = (vistas[chave] || 0) + 1;
    return { ...x, importId: x.importId || idSimples(chave, vistas[chave]) };
  });
}

// ---------------- Parcelas ("PARC 03/10", "3/10", "Parcela 3 de 10") ----------------
const PADROES_PARCELA = [
  /\s*[-–]?\s*parc(?:ela)?\.?\s*(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})\s*$/i,
  /\s*\((\d{1,2})\s*\/\s*(\d{1,2})\)\s*$/,
  /\s+(\d{1,2})\s*\/\s*(\d{1,2})\s*$/
];
export function detectarParcela(descricao) {
  const d = String(descricao || "");
  for (const re of PADROES_PARCELA) {
    const m = d.match(re);
    if (!m) continue;
    const k = Number(m[1]), n = Number(m[2]);
    if (k >= 1 && n >= 2 && k <= n && n <= 72) return { base: d.slice(0, m.index).trim() || d, k, n };
  }
  return null;
}

// ---------------- Datas e valores ----------------
const MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };

// Data sem ano (dd/mm) ganha o ano da fatura; se o mês for depois do mês da fatura, é do ano anterior
function completarAno(dia, mes, faturaMes) {
  const hoje = new Date();
  let [fy, fm] = faturaMes ? faturaMes.split("-").map(Number) : [hoje.getFullYear(), hoje.getMonth() + 1];
  const ano = mes > fm ? fy - 1 : fy;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function numeroBR(s) {
  let t = String(s || "").replace(/R\$|\s/g, "");
  let negativo = false;
  if (/^\(.*\)$/.test(t)) { negativo = true; t = t.slice(1, -1); }
  if (/[dD]$/.test(t)) { negativo = true; t = t.slice(0, -1); }
  if (/[cC]$/.test(t)) t = t.slice(0, -1);
  if (t.endsWith("-")) { negativo = true; t = t.slice(0, -1); }
  if (t.startsWith("-")) { negativo = !negativo; t = t.slice(1); }
  if (t.includes(",") && t.includes(".")) t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (t.includes(",")) t = t.replace(",", ".");
  const v = parseFloat(t);
  return Number.isFinite(v) ? (negativo ? -Math.abs(v) : v) : NaN;
}

function dataParaISO(s, faturaMes) {
  const t = String(s || "").trim();
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const ano = m[3].length === 2 ? "20" + m[3] : m[3];
    return `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})$/);
  if (m) return completarAno(Number(m[1]), Number(m[2]), faturaMes);
  return "";
}

// ---------------- OFX ----------------
function lerOFX(texto) {
  const tag = (bloco, nome) => {
    const m = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, "i"));
    return m ? m[1].trim() : "";
  };
  const conta = tag(texto, "ACCTID");
  const blocos = texto.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi) || [];
  return blocos.map((b) => {
    const dt = tag(b, "DTPOSTED");
    const data = dt.length >= 8 ? `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}` : "";
    const valor = parseFloat(tag(b, "TRNAMT").replace(",", "."));
    const memo = tag(b, "MEMO"), nome = tag(b, "NAME");
    const descricao = limparDescricao(memo && nome && !memo.includes(nome) ? `${nome} ${memo}` : memo || nome);
    const fitid = tag(b, "FITID");
    return { data, valor, descricao, importId: fitid ? `ofx-${conta}-${fitid}` : idSimples(data, valor, descricao) };
  }).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.data) && Number.isFinite(x.valor) && x.valor !== 0);
}

// ---------------- CSV ----------------
function separarLinha(linha, sep) {
  const campos = [];
  let atual = "", aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') { if (aspas && linha[i + 1] === '"') { atual += '"'; i++; } else aspas = !aspas; }
    else if (c === sep && !aspas) { campos.push(atual.trim()); atual = ""; }
    else atual += c;
  }
  campos.push(atual.trim());
  return campos;
}

function lerCSV(texto, faturaMes) {
  const linhas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!linhas.length) return [];
  const contar = (c) => (linhas[0].match(new RegExp(c === "\t" ? "\t" : "\\" + c, "g")) || []).length;
  const sep = [";", ",", "\t"].sort((a, b) => contar(b) - contar(a))[0];

  const cab = separarLinha(linhas[0], sep).map((c) => c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const achar = (...nomes) => cab.findIndex((c) => nomes.some((n) => c.includes(n)));
  let iData = achar("data", "date");
  let iDesc = achar("descri", "historico", "lancamento", "estabelecimento", "title", "memo");
  let iValor = achar("valor", "amount", "quantia");
  const temCabecalho = iData >= 0 && iValor >= 0;
  if (!temCabecalho) { iData = 0; iDesc = 1; iValor = cab.length - 1; }
  if (iDesc < 0) iDesc = [0, 1, 2].find((i) => i !== iData && i !== iValor) ?? 1;

  // Faturas de cartão em CSV (ex.: Nubank) trazem as compras como valor positivo
  const ehFaturaCartao = cab.some((c) => c.includes("title")) || (cab.includes("amount") && cab.includes("category"));

  const lista = linhas.slice(temCabecalho ? 1 : 0).map((linha) => {
    const c = separarLinha(linha, sep);
    const data = dataParaISO(c[iData], faturaMes);
    let valor = numeroBR(c[iValor]);
    if (ehFaturaCartao) valor = -valor;
    return { data, valor, descricao: limparDescricao(c[iDesc]) };
  }).filter((x) => x.data && Number.isFinite(x.valor) && x.valor !== 0);
  return comIds(lista, faturaMes);
}

// ---------------- PDF ----------------
async function lerPDF(arquivo, { faturaMes, senha }) {
  let pdfjs;
  try {
    pdfjs = await import(`${PDFJS}/pdf.min.mjs`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
  } catch {
    throw new Error("Não consegui carregar o leitor de PDF. Confira a internet e tente de novo.");
  }
  const dados = new Uint8Array(await arquivo.arrayBuffer());
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: dados, password: senha || undefined }).promise;
  } catch (e) {
    if (e?.name === "PasswordException") {
      throw Object.assign(new Error(senha ? "A senha do PDF não confere. Confira e tente de novo." : "Este PDF tem senha. Digite a senha no campo \"Senha do PDF\" (muitos bancos usam os primeiros números do CPF) e tente de novo."), { code: "pdf-senha" });
    }
    throw new Error("Não consegui abrir esse PDF.");
  }

  const linhas = [];
  const paginas = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pagina = await doc.getPage(p);
    const conteudo = await pagina.getTextContent();
    paginas.push({ largura: pagina.getViewport({ scale: 1 }).width, itens: conteudo.items.filter((i) => i.str && i.str.trim())
      .map((i) => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width || 0 })) });
  }
  // extrato de conta com colunas Crédito / Débito / Saldo (ex.: Bradesco)
  const tabela = lerTabelaColunas(paginas);
  if (tabela) return tabela;

  for (const { largura, itens } of paginas) {
    // algumas faturas (ex.: Itaú) têm duas colunas de lançamentos
    const ehData = (s) => /^\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/.test(s.trim()) || /^\d{1,2}\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/i.test(s.trim());
    const meio = largura / 2;
    const datasEsq = itens.filter((i) => ehData(i.s) && i.x < meio - 40).length;
    const datasDir = itens.filter((i) => ehData(i.s) && i.x >= meio - 20 && i.x < largura * 0.85).length;
    const colunas = datasEsq >= 2 && datasDir >= 2 ? [itens.filter((i) => i.x < meio - 10), itens.filter((i) => i.x >= meio - 10)] : [itens];
    colunas.forEach((col) => linhas.push(...agruparLinhas(col)));
  }
  return comIds(interpretarLinhas(linhas, faturaMes), "pdf-" + faturaMes);
}

// ---------------- Extrato em colunas (Data | Histórico | Docto | Crédito | Débito | Saldo) ----------------
const RE_NUM = /^-?\d{1,3}(\.\d{3})*,\d{2}-?$/;
function lerTabelaColunas(paginas) {
  const registros = [];
  const meta = { tipo: "extrato" };
  let achouCab = false;
  for (const { itens } of paginas) {
    if (!meta.nome) { const n = itens.find((i) => /^nome:/i.test(i.s)); if (n) meta.nome = n.s.replace(/^nome:\s*/i, "").trim(); }
    if (!meta.banco) { const b = itens.find((i) => /bradesco|itau|santander|caixa|nubank|inter|sicredi|sicoob|banco do brasil/i.test(i.s)); if (b) meta.banco = b.s; }
    const cred = itens.find((i) => /^cr[eé]dito/i.test(i.s));
    const deb = itens.find((i) => /^d[eé]bito/i.test(i.s) && cred && Math.abs(i.y - cred.y) < 4);
    const sal = itens.find((i) => /^saldo/i.test(i.s) && cred && Math.abs(i.y - cred.y) < 4);
    if (!cred || !deb) continue;
    achouCab = true;
    const yCab = cred.y;
    const hist = itens.find((i) => /^hist[oó]rico|^descri[cç][aã]o|^lan[cç]amento/i.test(i.s) && Math.abs(i.y - yCab) < 4);
    const doc = itens.find((i) => /^doc/i.test(i.s) && Math.abs(i.y - yCab) < 4);
    const dataCab = itens.find((i) => /^data$/i.test(i.s) && Math.abs(i.y - yCab) < 4);
    const fim = (i) => i.x + i.w;
    const cols = [["c", fim(cred)], ["d", fim(deb)], ...(sal ? [["s", fim(sal)]] : [])];
    const xHist = hist ? hist.x - 6 : (dataCab ? dataCab.x + 50 : 90);
    const xFimHist = doc ? doc.x - 4 : cred.x - 30;
    const corpo = itens.filter((i) => i.y < yCab - 4);
    // números de valor: vão para a coluna cujo fim está mais perto do fim do número
    const nums = corpo.filter((i) => RE_NUM.test(i.s) && i.x > xFimHist);
    const linhasNum = [];
    for (const n of nums) {
      let g = linhasNum.find((l) => Math.abs(l.y - n.y) <= 3);
      if (!g) linhasNum.push((g = { y: n.y, c: 0, d: 0, s: null, hist: [], data: null, doc: "" }));
      const col = cols.reduce((m, c) => (Math.abs(c[1] - fim(n)) < Math.abs(m[1] - fim(n)) ? c : m));
      const v = Math.abs(numeroBR(n.s.replace(/-$/, "")));
      if (col[0] === "s") g.s = v; else g[col[0]] = v;
    }
    for (const t of corpo) {
      if (RE_NUM.test(t.s) && t.x > xFimHist) continue;
      const perto = linhasNum.reduce((m, l) => (!m || Math.abs(l.y - t.y) < Math.abs(m.y - t.y) ? l : m), null);
      if (!perto) continue;
      const dy = Math.abs(perto.y - t.y);
      if (t.x >= xHist && t.x < xFimHist && dy <= 13) perto.hist.push(t);
      else if (t.x < xHist && dy <= 9 && /^\d{2}\/\d{2}\/\d{2,4}$/.test(t.s)) perto.data = t.s;
      else if (doc && t.x >= xFimHist && dy <= 9 && /^\d+$/.test(t.s)) perto.doc = t.s;
    }
    linhasNum.sort((a, b) => b.y - a.y).forEach((l) => registros.push(l));
  }
  if (!achouCab) return null;
  let dataAtual = null;
  const lista = [];
  for (const r of registros) {
    if (r.data) dataAtual = r.data;
    let desc = r.hist.sort((a, b) => b.y - a.y || a.x - b.x).map((h) => h.s).join(" ").replace(/\s+/g, " ").trim();
    // PIX: "DES: FULANO 04/11" — a data no fim não é parcela
    if (/\b(rem|des):/i.test(desc)) desc = desc.replace(/\s+\d{2}\/\d{2}$/, "");
    if (!desc || !dataAtual || (!r.c && !r.d) || /^(saldo|total)\b/i.test(desc)) continue;
    const [dd, mm, aa] = dataAtual.split("/");
    const data = `${aa.length === 2 ? "20" + aa : aa}-${mm}-${dd}`;
    lista.push({ data, descricao: limparDescricao(desc), valor: r.c ? Math.round(r.c * 100) / 100 : -Math.round(r.d * 100) / 100, saldoAbs: r.s, doc: r.doc });
  }
  if (!lista.length) return null;
  // o saldo vem sem sinal (negativo só pela cor): descobre o sinal fazendo a conta linha a linha
  const comSaldo = lista.filter((x) => x.saldoAbs != null);
  if (comSaldo.length) {
    let melhor = null;
    for (const sinal0 of [1, -1]) {
      let s = sinal0 * comSaldo[0].saldoAbs, erros = 0;
      for (let i = 1; i < comSaldo.length; i++) {
        const esperado = s + comSaldo[i].valor;
        const a = comSaldo[i].saldoAbs;
        if (Math.abs(esperado - a) < 0.02) s = a;
        else if (Math.abs(esperado + a) < 0.02) s = -a;
        else { erros++; s = Math.abs(esperado - a) < Math.abs(esperado + a) ? a : -a; }
      }
      if (!melhor || erros < melhor.erros) melhor = { erros, s };
    }
    if (melhor.erros === 0) { meta.saldoFinal = Math.round(melhor.s * 100) / 100; meta.dataSaldo = lista[lista.length - 1].data; }
  }
  const final = comIds(lista.map((x) => ({ ...x, importId: idSimples("tab", x.data, x.valor, x.descricao, x.doc) })), "tab");
  // dois registros iguais (mesmo dia, valor, texto e documento) ganham contador
  const vistos = {};
  final.forEach((x) => { vistos[x.importId] = (vistos[x.importId] || 0) + 1; if (vistos[x.importId] > 1) x.importId += "-" + vistos[x.importId]; });
  final.meta = meta;
  return final;
}

function agruparLinhas(itens) {
  const ordenados = [...itens].sort((a, b) => b.y - a.y || a.x - b.x);
  const grupos = [];
  for (const it of ordenados) {
    const g = grupos.find((x) => Math.abs(x.y - it.y) <= 3);
    if (g) g.itens.push(it); else grupos.push({ y: it.y, itens: [it] });
  }
  return grupos.map((g) => g.itens.sort((a, b) => a.x - b.x).map((i) => i.s).join(" ").replace(/\s+/g, " ").trim());
}

const RE_VALOR = /(-\s*)?(?:R\$\s*)?(-?\s*\d{1,3}(?:\.\d{3})*,\d{2})(\s*-)?\s*$/;
const NAO_E_COMPRA = /^(total|subtotal|saldo|limite|pagamento m[ií]nimo|valor m[ií]nimo|vencimento|fatura anterior|encargos? para|taxa de juros|cet|juros do rotativo)/i;

function interpretarLinhas(linhas, faturaMes) {
  const lista = [];
  for (const bruta of linhas) {
    const linha = bruta.replace(/\s+/g, " ").trim();
    let data = "", resto = "";
    let m = linha.match(/^(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+(.+)$/);
    if (m) { data = dataParaISO(m[1], faturaMes); resto = m[2]; }
    else {
      m = linha.match(/^(\d{1,2})\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s+(.+)$/i);
      if (m) { data = completarAno(Number(m[1]), MESES[m[2].toLowerCase()], faturaMes); resto = m[3]; }
    }
    if (!data || !resto) continue;
    const v = resto.match(RE_VALOR);
    if (!v) continue;
    const descricao = limparDescricao(resto.slice(0, v.index).replace(/\s*R\$\s*$/, ""));
    if (!descricao || NAO_E_COMPRA.test(descricao)) continue;
    let valor = numeroBR(v[2]);
    if (v[1] || v[3]) valor = -Math.abs(valor);
    if (!Number.isFinite(valor) || valor === 0) continue;
    // na fatura em PDF a compra aparece positiva; aqui compra = negativo
    lista.push({ data, descricao, valor: -valor });
  }
  return lista;
}

export const _teste = { lerTabelaColunas, lerOFX, lerCSV, numeroBR, dataParaISO, interpretarLinhas, detectarParcela, agruparLinhas };
