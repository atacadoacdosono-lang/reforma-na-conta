// Recebe o contato de quem pediu o relatório. Guarda só o necessário (LGPD).
// Destino configurável por variável de ambiente: Supabase (tabela "leads") ou um webhook.
// Sem nenhum dos dois configurado, só confirma o recebimento (modo protótipo).
import { json, readBody } from './_lib.js';

const limpa = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { erro: 'Use POST' });
  let b;
  try { b = await readBody(req); } catch { return json(res, 400, { erro: 'Pedido inválido' }); }
  if (b.site) return json(res, 200, { ok: true }); // campo isca contra robôs

  const lead = {
    nome: limpa(b.nome, 80),
    email: limpa(b.email, 120).toLowerCase(),
    whatsapp: limpa(b.whatsapp, 20).replace(/[^\d+]/g, ''),
    perfil: ['empresario', 'contador', 'outro'].includes(b.perfil) ? b.perfil : 'outro',
    regime: ['simples', 'presumido', 'real', 'mei', 'nao_sei'].includes(b.regime) ? b.regime : 'nao_sei',
    faixa: ['ate_81k', 'ate_360k', 'ate_4_8m', 'acima_4_8m', 'nao_informar'].includes(b.faixa) ? b.faixa : 'nao_informar',
    aceita_marketing: b.aceita_marketing === true,
    origem: limpa(b.origem, 40) || 'simulador',
    criado_em: new Date().toISOString(),
  };
  if (!lead.nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email)) return json(res, 400, { erro: 'Confira nome e e-mail' });

  try {
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
      const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/leads`, {
        method: 'POST',
        headers: {
          apikey: process.env.SUPABASE_SERVICE_KEY,
          Authorization: `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(lead),
      });
      if (!r.ok) throw new Error('supabase ' + r.status);
    } else if (process.env.LEAD_WEBHOOK_URL) {
      const r = await fetch(process.env.LEAD_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead) });
      if (!r.ok) throw new Error('webhook ' + r.status);
    } else if (process.env.LEAD_DEV_FILE) {
      const { appendFile } = await import('node:fs/promises');
      await appendFile(process.env.LEAD_DEV_FILE, JSON.stringify(lead) + '\n');
    }
    return json(res, 200, { ok: true });
  } catch {
    return json(res, 502, { erro: 'Não consegui salvar agora. Tente de novo.' });
  }
}
