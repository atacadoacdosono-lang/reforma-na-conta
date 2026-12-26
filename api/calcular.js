// Recebe a simulação da página, monta a operação e chama a calculadora (API da Receita, licença MIT) na VPS.
// A página nunca fala direto com a VPS: só esta rota, que aceita um formato fechado.
import { json, readBody } from './_lib.js';

const CENARIOS = {
  // 2026: ano de teste, alíquotas de referência vêm do banco da calculadora (CBS 0,9% e IBS 0,1%).
  2026: { data: '2026-06-15T10:00:00-03:00', aliquotas: false },
  // 2027: CBS cheia (estimada) e IBS ainda de teste (0,05% + 0,05%).
  2027: { data: '2027-06-15T10:00:00-03:00', aliquotas: true, ibsFixo: { ibsEstadual: 0.05, ibsMunicipal: 0.05 } },
  // 2033: regime completo, alíquotas estimadas informadas pela pessoa.
  2033: { data: '2033-06-15T10:00:00-03:00', aliquotas: true },
};

const num = (v, min, max) => {
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { erro: 'Use POST' });
  const base = process.env.CALC_API_URL; // ex.: https://calc.seudominio.com.br/api
  if (!base) return json(res, 503, { erro: 'Calculadora não configurada' });

  let b;
  try { b = await readBody(req); } catch { return json(res, 400, { erro: 'Pedido inválido' }); }

  const tipo = b.tipo === 's' ? 's' : b.tipo === 'p' ? 'p' : null;
  const codigo = String(b.codigo || '');
  const cClassTrib = String(b.cClassTrib || '');
  const valor = num(b.valor, 0.01, 1e9);
  const uf = String(b.uf || '').toUpperCase();
  const municipio = Number(b.municipio);
  const cenario = CENARIOS[b.ano];
  if (!tipo || !/^\d{8,9}$/.test(codigo) || !/^\d{6}$/.test(cClassTrib) || !valor || !/^[A-Z]{2}$/.test(uf) || !Number.isInteger(municipio) || !cenario) {
    return json(res, 400, { erro: 'Confira os campos da simulação' });
  }

  const item = { numero: 1, cst: cClassTrib.slice(0, 3), cClassTrib, baseCalculo: Number(valor.toFixed(2)) };
  if (tipo === 'p') Object.assign(item, { ncm: codigo, quantidade: 1, unidade: 'UN' });
  else item.nbs = codigo;

  if (cenario.aliquotas) {
    const cbs = num(b.aliquotas?.cbs, 0, 50);
    const ibsEstadual = cenario.ibsFixo ? cenario.ibsFixo.ibsEstadual : num(b.aliquotas?.ibsEstadual, 0, 50);
    const ibsMunicipal = cenario.ibsFixo ? cenario.ibsFixo.ibsMunicipal : num(b.aliquotas?.ibsMunicipal, 0, 50);
    if (cbs === null || ibsEstadual === null || ibsMunicipal === null) return json(res, 400, { erro: 'Confira as alíquotas estimadas' });
    item.aliquotasNominais = { cbs, ibsEstadual, ibsMunicipal };
  }

  const operacao = { id: 'sim-' + Date.now(), versao: '1.0.0', dhFatoGerador: cenario.data, municipio, uf, itens: [item] };

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.CALC_API_TOKEN) headers['X-Token'] = process.env.CALC_API_TOKEN;
    const r = await fetch(`${base}/calculadora/observabilidade/regime-geral`, {
      method: 'POST', headers, body: JSON.stringify(operacao), signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return json(res, 502, { erro: 'A calculadora não respondeu agora. Tente de novo em instantes.' });
    const d = await r.json();
    const obj = d.objetos?.[0] || {};
    return json(res, 200, {
      estado: obj.estadoItem,
      erros: (obj.erros || []).map((e) => e.detail || e.title),
      ibscbs: obj.tribCalc?.IBSCBS || null,
      aliquotas: item.aliquotasNominais || null,
      ano: b.ano,
    });
  } catch {
    return json(res, 502, { erro: 'A calculadora não respondeu agora. Tente de novo em instantes.' });
  }
}
