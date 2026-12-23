// Fala com a API do Google Play. Chamado pelo publicar.ps1; sem dependências.
//   node play-api.js estado            -> só consulta (abre um rascunho e o apaga)
//   node play-api.js enviar <aab> <vc> -> envia o bundle e publica na faixa
//   node play-api.js promover <vc>     -> põe um bundle já enviado em outra faixa (sem enviar de novo)
// A conta de serviço chega pela variável SK_CONTA_SERVICO, nunca por argumento ou arquivo.
const crypto = require('crypto');
const fs = require('fs');

const PACOTE = 'com.nicollasmoro.spacekittens';
const API = 'https://androidpublisher.googleapis.com';
const BASE = `${API}/androidpublisher/v3/applications/${PACOTE}/edits`;
const UPLOAD = `${API}/upload/androidpublisher/v3/applications/${PACOTE}/edits`;
const FAIXA = process.env.SK_FAIXA || 'alpha';
// Só os testes. Produção nunca sai daqui.
const FAIXAS_PERMITIDAS = ['internal', 'alpha'];

const b64 = (v) => Buffer.from(v).toString('base64url');

async function obterToken() {
  const conta = JSON.parse(process.env.SK_CONTA_SERVICO);
  const agora = Math.floor(Date.now() / 1000);
  const corpo = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64(JSON.stringify({
    iss: conta.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: agora,
    exp: agora + 3600,
  }));
  const assinatura = crypto.sign('RSA-SHA256', Buffer.from(corpo), conta.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${corpo}.${assinatura}`,
    }),
    signal: AbortSignal.timeout(60000),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Login da conta de serviço recusado: ${j.error_description || j.error}`);
  return j.access_token;
}

let token;
async function chamar(metodo, url, { json, binario, limite = 60000 } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  if (json) headers['Content-Type'] = 'application/json';
  if (binario) headers['Content-Type'] = 'application/octet-stream';
  const r = await fetch(url, {
    method: metodo,
    headers,
    body: json ? JSON.stringify(json) : binario,
    signal: AbortSignal.timeout(limite),
  });
  const texto = await r.text();
  if (!r.ok) {
    let msg = texto;
    try { msg = JSON.parse(texto).error.message; } catch { /* resposta sem JSON */ }
    throw new Error(`Google Play respondeu ${r.status}: ${msg}${dica(r.status, msg)}`);
  }
  return texto ? JSON.parse(texto) : {};
}

function dica(status, msg) {
  if (/draft app/i.test(msg)) return '\n-> O app ainda é rascunho na Play Console. Rode de novo com -Rascunho.';
  if (/changesNotSentForReview/i.test(msg)) return '\n-> Rode de novo com -SemEnviarRevisao e depois clique em enviar para revisão na Play Console.';
  if (/already been used/i.test(msg)) return '\n-> Esse versionCode já foi usado. Suba a versão no build.gradle e gere de novo.';
  if (/has not been used|disabled/i.test(msg)) return '\n-> Ative a "Google Play Android Developer API" no projeto do Google Cloud.';
  if (status === 401 || status === 403) return '\n-> Confira a permissão da conta de serviço na Play Console (pode demorar a valer depois do convite).';
  return '';
}

async function comEdicao(fn) {
  const { id } = await chamar('POST', BASE, { json: {} });
  let concluida = false;
  try {
    return await fn(id, async (query) => {
      const r = await chamar('POST', `${BASE}/${id}:commit${query}`, { limite: 300000 });
      concluida = true;
      return r;
    });
  } finally {
    // Sem commit, nada mudou na Play Console; só limpa o rascunho da edição.
    if (!concluida) await chamar('DELETE', `${BASE}/${id}`).catch(() => {});
  }
}

async function lerEstado(id) {
  const [faixas, bundles, apks] = await Promise.all([
    chamar('GET', `${BASE}/${id}/tracks`),
    chamar('GET', `${BASE}/${id}/bundles`),
    chamar('GET', `${BASE}/${id}/apks`),
  ]);
  const lista = (faixas.tracks || []).map((t) => ({
    faixa: t.track,
    versoes: (t.releases || []).map((r) => ({ codigos: (r.versionCodes || []).map(Number), status: r.status })),
  }));
  const codigos = [
    0,
    ...lista.flatMap((t) => t.versoes.flatMap((v) => v.codigos)),
    ...(bundles.bundles || []).map((b) => b.versionCode),
    ...(apks.apks || []).map((a) => a.versionCode),
  ];
  return { maiorVersionCode: Math.max(...codigos), faixas: lista };
}

function exigirFaixa(estado) {
  const nomes = estado.faixas.map((t) => t.faixa);
  if (!nomes.includes(FAIXA)) {
    throw new Error(`A faixa "${FAIXA}" não existe neste app. Faixas: ${nomes.join(', ') || '(nenhuma)'}. Use -Faixa com um desses nomes.`);
  }
}

function exigirFaixaPermitida() {
  if (!FAIXAS_PERMITIDAS.includes(FAIXA)) throw new Error(`Faixa "${FAIXA}" não permitida. Use internal ou alpha.`);
}

// Põe o versionCode na faixa, com as notas, e confirma a edição.
async function publicarNaFaixa(id, confirmar, versionCode) {
  const versao = {
    versionCodes: [String(versionCode)],
    status: process.env.SK_RASCUNHO === '1' ? 'draft' : 'completed',
  };
  const notas = [];
  if (process.env.SK_NOTAS) notas.push({ language: 'pt-BR', text: process.env.SK_NOTAS });
  if (process.env.SK_NOTAS_EN) notas.push({ language: 'en-US', text: process.env.SK_NOTAS_EN });
  // Só manda notas nos idiomas que a página da loja tem (a API recusa os outros).
  const idiomas = ((await chamar('GET', `${BASE}/${id}/listings`)).listings || []).map((l) => l.language);
  const aceitas = notas.filter((n) => idiomas.includes(n.language));
  for (const n of notas) if (!aceitas.includes(n)) console.error(`Aviso: a loja não tem o idioma ${n.language}; essas notas ficaram de fora.`);
  if (aceitas.length) versao.releaseNotes = aceitas;
  await chamar('PUT', `${BASE}/${id}/tracks/${encodeURIComponent(FAIXA)}`, { json: { track: FAIXA, releases: [versao] } });
  await confirmar(process.env.SK_SEM_REVISAO === '1' ? '?changesNotSentForReview=true' : '');
  return { versionCode, faixa: FAIXA, status: versao.status };
}

async function enviar(aab, versionCode) {
  exigirFaixaPermitida();
  return comEdicao(async (id, confirmar) => {
    exigirFaixa(await lerEstado(id));
    console.error(`Enviando ${(fs.statSync(aab).size / 1048576).toFixed(1)} MB...`);
    const b = await chamar('POST', `${UPLOAD}/${id}/bundles?uploadType=media`, {
      binario: fs.readFileSync(aab),
      limite: 600000,
    });
    if (b.versionCode !== versionCode) {
      throw new Error(`O bundle tem versionCode ${b.versionCode}, mas o esperado era ${versionCode}. Nada foi publicado.`);
    }
    return publicarNaFaixa(id, confirmar, versionCode);
  });
}

// Leva um bundle que já está na Play Console (ex.: do Teste interno) para outra faixa, sem enviar de novo.
async function promover(versionCode) {
  exigirFaixaPermitida();
  return comEdicao(async (id, confirmar) => {
    exigirFaixa(await lerEstado(id));
    const bundles = ((await chamar('GET', `${BASE}/${id}/bundles`)).bundles || []).map((b) => b.versionCode);
    if (!bundles.includes(versionCode)) {
      throw new Error(`O versionCode ${versionCode} ainda não está na Play Console. Publique primeiro (sem -Promover).`);
    }
    return publicarNaFaixa(id, confirmar, versionCode);
  });
}

(async () => {
  const [acao, a1, a2] = process.argv.slice(2);
  if (!['estado', 'enviar', 'promover'].includes(acao)) throw new Error('Use: estado | enviar <aab> <versionCode> | promover <versionCode>');
  token = await obterToken();
  let saida;
  if (acao === 'enviar') saida = await enviar(a1, Number(a2));
  else if (acao === 'promover') saida = await promover(Number(a1));
  else saida = await comEdicao(async (id) => { const e = await lerEstado(id); exigirFaixa(e); return e; });
  console.log(JSON.stringify(saida));
})().catch((e) => { console.error(`ERRO: ${e.message}`); process.exitCode = 1; });
