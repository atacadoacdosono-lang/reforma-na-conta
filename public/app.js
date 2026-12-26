// Reforma na Conta: simulador de CBS/IBS e gerador de DANFSe.
const $ = (s) => document.querySelector(s);
const brl = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
const numBR = (s) => Number(String(s).trim().replace(/\./g, '').replace(',', '.'));
const sem = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const titulo = (s) => s.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Do|Da|De|Dos|Das)\b/g, (m) => m.toLowerCase());
const curto = (d) => d.split(' > ').slice(-2).join(' > ');
const textoLimpo = (s) => String(s).replace(/<[^>]+>/g, '');

// ---------- abas ----------
document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.abas button').forEach((x) => x.setAttribute('aria-selected', x === b));
  document.querySelectorAll('.aba').forEach((s) => s.classList.toggle('ativa', s.id === 'aba-' + b.dataset.aba));
}));

// ---------- dados ----------
const carregar = (n) => fetch(`/data/${n}.json`).then((r) => r.json());
const dados = {};
Promise.all(['ufs', 'municipios', 'tratamentos', 'aplicaveis', 'versao'].map(async (n) => { dados[n] = await carregar(n); }))
  .then(() => {
    for (const [cd, sigla, nome] of dados.ufs) $('#uf').insertAdjacentHTML('beforeend', `<option value="${sigla}" data-cd="${cd}">${esc(titulo(nome))}</option>`);
    const d = dados.versao.dataDb.slice(0, 10).split('-').reverse().join('/');
    $('#versao-db').textContent = `Regras da calculadora: versão ${dados.versao.versaoDb}, de ${d}.`;
  });
let itensPromise = null;
const itens = () => (itensPromise ||= carregar('itens').then((l) => l.map((x) => ({ t: x[0], c: x[1], d: textoLimpo(x[2]), k: sem(x[1] + ' ' + x[2]) }))));

$('#uf').addEventListener('change', () => {
  const opt = $('#uf').selectedOptions[0];
  const m = $('#municipio');
  m.innerHTML = '<option value="">Escolha</option>';
  m.disabled = !opt?.dataset.cd;
  for (const [cd, nome] of dados.municipios[opt?.dataset.cd] || []) m.insertAdjacentHTML('beforeend', `<option value="${cd}">${esc(nome)}</option>`);
});

// ---------- busca do item ----------
let escolhido = null;
const tipoAtual = () => document.querySelector('input[name=tipo]:checked').value;
let tBusca;
$('#busca').addEventListener('input', () => { clearTimeout(tBusca); tBusca = setTimeout(buscar, 180); });
document.querySelectorAll('input[name=tipo]').forEach((r) => r.addEventListener('change', () => { escolhido = null; $('#item-escolhido').hidden = true; $('#bloco-trat').hidden = true; buscar(); }));

async function buscar() {
  const q = sem($('#busca').value.trim());
  const ul = $('#sugestoes');
  if (q.length < 3) { ul.hidden = true; return; }
  const termos = q.split(/\s+/);
  const lista = (await itens())
    .filter((x) => x.t === tipoAtual() && termos.every((t) => x.k.includes(t)))
    .map((x) => {
      const folha = sem(x.d.split(' > ').pop());
      return { x, s: termos.filter((t) => folha.includes(t)).length * 10 - x.d.length / 200 };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, 30)
    .map((o) => o.x);
  ul.innerHTML = lista.length ? lista.map((x, i) => `<li tabindex="0" data-i="${i}">${esc(x.d)} <code>${x.c}</code></li>`).join('') : '<li>Nada encontrado. Tente outra palavra ou o código.</li>';
  ul.hidden = false;
  ul.querySelectorAll('li[data-i]').forEach((li) => {
    const pick = () => escolher(lista[li.dataset.i]);
    li.addEventListener('click', pick);
    li.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), pick()));
  });
}

function escolher(x) {
  escolhido = x;
  $('#sugestoes').hidden = true;
  $('#busca').value = '';
  $('#busca').required = false;
  const p = $('#item-escolhido');
  p.innerHTML = `<strong>${x.t === 'p' ? 'NCM' : 'NBS'} <code>${x.c}</code></strong><br>${esc(curto(x.d))}`;
  p.hidden = false;
  montarTratamentos(x);
}

function aplicaveis(x) {
  const { apl, excl } = dados.aplicaveis;
  const fora = new Set(excl[x.c] || []);
  const set = new Set();
  for (let n = 2; n <= x.c.length; n++) {
    const pref = x.c.slice(0, n);
    if (apl[pref] && !fora.has(pref)) apl[pref].forEach((c) => set.add(c));
  }
  return [...set];
}

function montarTratamentos(x) {
  const t = dados.tratamentos;
  const redDe = (c) => Math.max(t[c].rc, t[c].ru, t[c].rm);
  const codigos = ['000001', ...aplicaveis(x).filter((c) => c !== '000001' && t[c]).sort((a, b) => redDe(b) - redDe(a))];
  $('#tratamentos').innerHTML = codigos.map((c, i) => {
    const r = t[c];
    const red = Math.max(r.rc, r.ru, r.rm);
    const selo = red ? `<span class="red">redução de ${pct(red)}</span>` : '';
    const nome = i === 0 ? 'Tributação normal (sem benefício)' : esc(r.d);
    return `<label class="opcao"><input type="radio" name="ctrib" value="${c}" ${i === 0 ? 'checked' : ''}>${nome}${selo}<br><span class="dica">Classificação ${c}</span></label>`;
  }).join('');
  $('#bloco-trat').hidden = false;
}

// ---------- simulação ----------
let ultimo = null;
$('#form-sim').addEventListener('submit', async (e) => {
  e.preventDefault();
  const erro = $('#erro-sim');
  erro.hidden = true;
  if (!escolhido) { erro.textContent = 'Escolha na lista o que você vende.'; erro.hidden = false; return; }
  const valor = numBR($('#valor').value);
  if (!(valor > 0)) { erro.textContent = 'Informe o valor da venda.'; erro.hidden = false; return; }
  const cClassTrib = document.querySelector('input[name=ctrib]:checked')?.value || '000001';
  const aliquotas = { cbs: numBR($('#a-cbs').value), ibsEstadual: numBR($('#a-uf').value), ibsMunicipal: numBR($('#a-mun').value) };
  const base = { tipo: escolhido.t, codigo: escolhido.c, cClassTrib, valor, uf: $('#uf').value, municipio: Number($('#municipio').value), aliquotas };
  const btn = $('#btn-sim');
  btn.disabled = true; btn.textContent = 'Calculando...';
  try {
    const anos = [2026, 2027, 2033];
    const res = await Promise.all(anos.map((ano) => fetch('/api/calcular', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base, ano }) }).then(async (r) => ({ ok: r.ok, ...(await r.json()) }))));
    const falha = res.find((r) => !r.ok);
    if (falha) throw new Error(falha.erro || 'Erro na simulação');
    const comErro = res.find((r) => r.erros?.length);
    if (comErro) throw new Error('A calculadora recusou esta combinação: ' + comErro.erros.join('; '));
    ultimo = { base, res, item: escolhido, trat: dados.tratamentos[cClassTrib], municipio: $('#municipio').selectedOptions[0].textContent, quando: new Date() };
    mostrar(ultimo);
  } catch (err) {
    erro.textContent = err.message; erro.hidden = false;
  } finally {
    btn.disabled = false; btn.textContent = 'Simular';
  }
});

const NOMES = { 2026: '2026 · ano de teste', 2027: '2027 · CBS cheia', 2033: '2033 · regime completo' };
const NOTAS = {
  2026: 'Alíquotas de teste da lei: CBS 0,9% e IBS 0,1%.',
  2027: 'CBS na alíquota estimada; IBS ainda em teste (0,05% + 0,05%).',
  2033: 'Alíquotas estimadas que você informou.',
};

function valores(r) {
  const g = r.ibscbs?.gIBSCBS || {};
  const cbs = Number(g.gCBS?.vCBS || 0), ibs = Number(g.vIBS || 0);
  return { cbs, ibs, total: cbs + ibs };
}

function mostrar(u) {
  const { base, res } = u;
  const cards = res.map((r) => {
    const v = valores(r);
    return `<div class="cen"><div class="ano">${NOMES[r.ano]}</div><div class="valor">${brl(v.total)}</div>
      <div class="det">${pct((v.total / base.valor) * 100)} da venda<br>CBS ${brl(v.cbs)} · IBS ${brl(v.ibs)}<br>${NOTAS[r.ano]}</div></div>`;
  }).join('');
  const mem = res[2].ibscbs?.memoriaCalculo || {};
  const red = Math.max(u.trat.rc, u.trat.ru, u.trat.rm);
  $('#resultado').innerHTML = `
    <div class="so-impressao"><h2>Reforma na Conta · Relatório da simulação</h2><p class="dica">Gerado em ${u.quando.toLocaleString('pt-BR')}. ${esc($('#versao-db').textContent)}</p></div>
    <h2>Numa venda de ${brl(base.valor)} em ${esc(u.municipio)}/${base.uf}</h2>
    <p class="dica" title="${esc(u.item.d)}">${esc(curto(u.item.d))} (${u.item.t === 'p' ? 'NCM' : 'NBS'} ${u.item.c}). ${red ? `Este tratamento tem redução de ${pct(red)}.` : 'Tributação normal, sem redução.'}</p>
    <div class="cenarios">${cards}</div>
    <h3>Como a conta foi feita (2033)</h3>
    <p class="memoria">${esc(mem.cbs || '')}<br>${esc(mem.ibsUF || '')}<br>${esc(mem.ibsMun || '')}</p>
    <p class="dica">Simulação educativa. A CBS e o IBS são cobrados "por fora" do preço e geram crédito para quem compra de empresa. Não inclui ICMS, ISS, PIS e Cofins, que vão sendo extintos até 2033. Confirme com o seu contador antes de decidir.</p>
    <div class="linha nao-imprimir">
      <button class="primario" id="btn-relatorio" type="button">Baixar relatório em PDF</button>
      <button class="secundario" id="btn-espera" type="button">Quero saber quanto subir o preço</button>
    </div>`;
  $('#resultado').hidden = false;
  $('#resultado').scrollIntoView({ behavior: 'smooth' });
  $('#btn-relatorio').addEventListener('click', () => pedirLead('relatorio', () => window.print()));
  $('#btn-espera').addEventListener('click', () => pedirLead('lista-espera-preco', () => alert('Pronto! Você vai ser avisado quando a versão completa sair.')));
}

// ---------- captação ----------
let leadFeito = false;
function pedirLead(origem, depois) {
  if (leadFeito && origem === 'relatorio') return depois();
  const dlg = $('#dlg-lead'), f = $('#form-lead'), erro = $('#erro-lead');
  erro.hidden = true;
  dlg.showModal();
  f.onsubmit = async (e) => {
    if (e.submitter?.value === 'cancel') return;
    e.preventDefault();
    const fd = new FormData(f);
    const body = Object.fromEntries(fd.entries());
    body.aceita_marketing = fd.get('aceita_marketing') === 'on';
    body.origem = origem;
    const r = await fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ erro: 'Sem conexão. Tente de novo.' }));
    if (r.erro) { erro.textContent = r.erro; erro.hidden = false; return; }
    leadFeito = true;
    dlg.close();
    depois();
  };
}

// ---------- DANFSe (WASM, no navegador) ----------
let wasmPronto = null;
function carregarWasm() {
  return (wasmPronto ||= new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = '/danfse/wasm_exec.js';
    s.onload = async () => {
      try {
        const go = new Go();
        const r = await WebAssembly.instantiateStreaming(fetch('/danfse/danfse.wasm'), go.importObject);
        go.run(r.instance);
        const espera = () => (window.danfseWasm ? (window.danfseWasm.ready ? ok() : falha(new Error(window.danfseWasm.error))) : setTimeout(espera, 50));
        espera();
      } catch (e) { falha(e); }
    };
    s.onerror = () => falha(new Error('não carregou'));
    document.head.appendChild(s);
  }));
}

async function gerarPdf(xml, nome) {
  const st = $('#status-pdf');
  st.textContent = 'Preparando o gerador (só na primeira vez demora alguns segundos)...';
  try {
    await carregarWasm();
    st.textContent = 'Gerando o PDF...';
    const r = window.danfseWasm.gerarPdf(JSON.stringify({ xml, stc: Number($('#stc').value), canhoto: $('#canhoto').checked }));
    if (r.error) throw new Error(r.error);
    const bin = Uint8Array.from(atob(r.pdf), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bin], { type: 'application/pdf' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: nome.replace(/\.xml$/i, '') + '.pdf' });
    a.click();
    st.textContent = 'PDF pronto. O arquivo não saiu do seu computador.';
  } catch (e) {
    st.textContent = 'Não consegui gerar o PDF: confira se o arquivo é o XML de uma NFS-e do padrão nacional. (' + e.message + ')';
  }
}

$('#btn-pdf').addEventListener('click', async () => {
  const f = $('#xml').files[0];
  if (!f) { $('#status-pdf').textContent = 'Escolha o arquivo XML da nota.'; return; }
  gerarPdf(await f.text(), f.name);
});
$('#btn-exemplo').addEventListener('click', async () => gerarPdf(await fetch('/danfse/exemplo-nfse.xml').then((r) => r.text()), 'exemplo-nfse.xml'));
