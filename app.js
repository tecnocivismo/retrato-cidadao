document.documentElement.classList.remove('no-js');
document.documentElement.classList.add('js');

const SIMULATED_INDICATORS = new Set(['cobertura_esf']);
const CONTENT_IDS = ['hero-gauges', 'idhm-content', 'ips-content', 'saude-content', 'edu-content', 'social-content', 'ods-content'];
let MUN = null;

function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function finiteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text)) return null;
  const number = Number(text.replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

function ind(data, code) {
  const item = data?.indicadores?.[code];
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  return { ...item, value: finiteNumber(item.value), rawValue: item.value };
}

function val(data, code) {
  return ind(data, code)?.value ?? null;
}

function safeMetadata(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, 120);
}

function temporalLabel(item, code = '') {
  if (!item) return '—';
  const parts = [];
  const year = safeMetadata(item.year);
  const period = safeMetadata(item.period);
  if (year) parts.push(code.startsWith('idsc_') ? `Ano de extração indicado pelo IDSC: ${year}` : `Ano informado pela fonte: ${year}`);
  if (period) parts.push(`Período: ${period}`);
  return esc(parts.join(' · ') || '—');
}

function safeHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function sourceLink(url, label) {
  const safeLabel = esc(safeMetadata(label) || 'Fonte não informada');
  const safeUrl = safeHttpsUrl(url);
  if (!safeUrl) return `<span>${safeLabel}</span>`;
  return `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`;
}

function fmt(value, unit, digits = 3) {
  const number = finiteNumber(value);
  if (number === null) return '—';
  if (unit === '%') return `${number.toFixed(1)}%`;
  if (typeof unit === 'string' && unit.includes('R$')) {
    if (Math.abs(number) >= 1e9) return `R$ ${(number / 1e9).toFixed(2)} bi`;
    if (Math.abs(number) >= 1e6) return `R$ ${(number / 1e6).toFixed(2)} mi`;
    return `R$ ${number.toFixed(2)}`;
  }
  return number % 1 === 0 ? String(number) : number.toFixed(digits);
}

function scoreColor(value, max100 = false) {
  const number = finiteNumber(value);
  if (number === null) return 'var(--muted)';
  const score = max100 ? number : number * 100;
  if (score >= 70) return 'var(--green)';
  if (score >= 50) return 'var(--yellow)';
  return 'var(--red)';
}

function barWidth(value, scale = 1) {
  const number = finiteNumber(value);
  if (number === null) return '0';
  return String(Math.max(0, Math.min(100, number * scale)));
}

function announce(message) {
  const status = document.getElementById('app-status');
  if (status) status.textContent = message;
}

function renderGauge(label, item, scale, format, colorFor, description, code) {
  const value = item?.value ?? null;
  const color = value === null ? 'var(--muted)' : colorFor(value);
  return `
    <div class="gauge-card">
      <div class="gauge-label">${esc(label)}</div>
      <div class="gauge-val" style="color:${color};">${value === null ? '—' : format(value)}</div>
      <div class="gauge-track"><div class="gauge-fill" style="width:${barWidth(value, scale)}%;background:${color};"></div></div>
      <div class="gauge-sub">${esc(description)} · ${temporalLabel(item, code)}</div>
    </div>`;
}

function renderHeroGauges(mun) {
  const idhm = ind(mun, 'idhm');
  const mortality = ind(mun, 'mortalidade_infantil');
  const ideb = ind(mun, 'ideb_anos_iniciais');
  const ips = ind(mun, 'ips_geral');
  document.getElementById('hero-gauges').innerHTML = [
    renderGauge('IDHM', idhm, 100, (n) => n.toFixed(3), (n) => scoreColor(n), 'Escala 0–1', 'idhm'),
    renderGauge('Mortalidade infantil', mortality, 2, (n) => n.toFixed(1), (n) => n <= 15 ? 'var(--green)' : n <= 25 ? 'var(--yellow)' : 'var(--red)', 'Por mil nascidos vivos · meta ≤ 10', 'mortalidade_infantil'),
    renderGauge('IDEB anos iniciais', ideb, 10, (n) => n.toFixed(1), (n) => n >= 6 ? 'var(--green)' : n >= 4.5 ? 'var(--yellow)' : 'var(--red)', 'Escala 0–10 · meta nacional 6,0', 'ideb_anos_iniciais'),
    renderGauge('IPS geral', ips, 1, (n) => n.toFixed(1), (n) => scoreColor(n, true), 'Índice de Progresso Social · escala 0–100', 'ips_geral'),
  ].join('');
}

function renderIDHM(mun) {
  const idhm = ind(mun, 'idhm');
  const idhmEducation = ind(mun, 'idhm_educacao');
  const idhmLongevity = ind(mun, 'idhm_longevidade');
  const idhmIncome = ind(mun, 'idhm_renda');
  const life = ind(mun, 'expectativa_vida');
  const value = idhm?.value ?? null;
  const classification = value === null ? 'Sem dado' : value >= 0.8 ? 'Muito alto' : value >= 0.7 ? 'Alto' : value >= 0.6 ? 'Médio' : 'Baixo';
  const color = value === null ? 'var(--muted)' : value >= 0.7 ? 'var(--green)' : value >= 0.6 ? 'var(--yellow)' : 'var(--red)';
  document.getElementById('idhm-content').innerHTML = `
    <div style="display:flex;align-items:flex-end;gap:16px;margin-bottom:4px;">
      <span style="font-size:clamp(56px,8vw,88px);font-weight:800;letter-spacing:-.06em;line-height:1;color:${color};">${value === null ? '—' : value.toFixed(3)}</span>
      <div style="padding-bottom:8px;">
        <div style="font-size:14px;font-weight:700;color:${color};">${classification}</div>
        <div style="font-size:12px;color:var(--muted);">Brasil: 0,765 · Nordeste: 0,663 · ${temporalLabel(idhm, 'idhm')}</div>
      </div>
    </div>
    <div class="idhm-row">
      ${renderIDHMCell('Longevidade', idhmLongevity, 'idhm_longevidade')}
      ${renderIDHMCell('Educação', idhmEducation, 'idhm_educacao')}
      ${renderIDHMCell('Renda', idhmIncome, 'idhm_renda')}
      <div class="idhm-cell">
        <div class="idhm-label">Expectativa de vida</div>
        <div class="idhm-val" style="color:var(--purple-l);font-size:30px;">${life?.value === null || !life ? '—' : `${life.value.toFixed(1)} anos`}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:4px;">${temporalLabel(life, 'expectativa_vida')}</div>
      </div>
    </div>
    <p class="fonte">Fonte: ${sourceLink(idhm?.source_url, 'PNUD / Atlas Brasil')}</p>`;
}

function renderIDHMCell(label, item, code) {
  if (!item || item.value === null) return `<div class="idhm-cell"><div class="idhm-label">${esc(label)}</div><div class="idhm-val" style="color:var(--muted);">—</div><div class="idhm-year">Sem dado informado</div></div>`;
  const color = scoreColor(item.value);
  return `
    <div class="idhm-cell">
      <div class="idhm-label">${esc(label)}</div>
      <div class="idhm-val" style="color:${color};">${item.value.toFixed(3)}</div>
      <div class="idhm-track"><div class="idhm-fill" style="width:${barWidth(item.value, 100)}%;background:${color};"></div></div>
      <div class="idhm-year">${temporalLabel(item, code)}</div>
    </div>`;
}

function renderIPS(mun) {
  const ips = ind(mun, 'ips_geral');
  const dimensions = [
    { label: 'Necessidades humanas básicas', code: 'ips_nhb' },
    { label: 'Fundamentos do bem-estar', code: 'ips_fbe' },
    { label: 'Oportunidades', code: 'ips_oportunidades' },
  ];
  const blocks = [
    { title: 'Saúde e bem-estar', code: 'ips_saude_bem_estar', rows: [
      ['Cobertura vacinal', 'ips_cobertura_vacinal'], ['Mortalidade infantil (5a)', 'ips_mort_infantil_5'], ['Hospitalizações evitáveis', 'ips_hospit_csap'], ['Gravidez na adolescência', 'ips_gravidez_adolescencia'],
    ] },
    { title: 'Segurança pessoal', code: 'ips_seguranca_pessoal', rows: [
      ['Homicídios (100 mil hab.)', 'ips_homicidios'], ['Assassinatos de mulheres', 'ips_assassinatos_mulheres'], ['Assassinatos de jovens', 'ips_assassinatos_jovens'],
    ] },
    { title: 'Moradia e saneamento', code: 'ips_moradia', rows: [
      ['Esgoto adequado', 'ips_esgoto_adequado'], ['Água tratada', 'ips_agua_rede'], ['Coleta de resíduos', 'ips_coleta_residuos'], ['Iluminação elétrica', 'ips_iluminacao_eletrica'],
    ] },
    { title: 'Inclusão social', code: 'ips_inclusao_social', rows: [
      ['Paridade de gênero', 'ips_paridade_genero'], ['Paridade racial', 'ips_paridade_negros'], ['Direitos humanos', 'ips_direitos_humanos'], ['Liberdades individuais', 'ips_liberdades'],
    ] },
  ];
  document.getElementById('ips-content').innerHTML = `
    <div style="display:flex;align-items:flex-end;gap:16px;margin-bottom:24px;">
      <span style="font-size:clamp(56px,8vw,88px);font-weight:800;letter-spacing:-.06em;line-height:1;color:${scoreColor(ips?.value, true)};">${ips?.value === null || !ips ? '—' : ips.value.toFixed(1)}</span>
      <div style="padding-bottom:8px;"><div style="font-size:12px;color:var(--muted);">Escala 0–100 · ${temporalLabel(ips, 'ips_geral')}</div></div>
    </div>
    <div class="idhm-row ips-dimensions">
      ${dimensions.map(({ label, code }) => renderIPSDimension(label, ind(mun, code), code)).join('')}
    </div>
    <div class="ips-section">${blocks.map((block) => renderIPSBlock(block, mun)).join('')}</div>
    <p class="fonte">Fonte: ${sourceLink(ips?.source_url, 'Instituto do Homem e Meio Ambiente — IPS Municípios')}</p>`;
}

function renderIPSDimension(label, item, code) {
  if (!item || item.value === null) return `<div class="idhm-cell"><div class="idhm-label">${esc(label)}</div><div class="idhm-val" style="color:var(--muted);">—</div><div class="idhm-year">Sem dado informado</div></div>`;
  const color = scoreColor(item.value, true);
  return `<div class="idhm-cell"><div class="idhm-label">${esc(label)}</div><div class="idhm-val" style="font-size:36px;color:${color};">${item.value.toFixed(1)}</div><div class="idhm-track"><div class="idhm-fill" style="width:${barWidth(item.value)}%;background:${color};"></div></div><div class="idhm-year">${temporalLabel(item, code)}</div></div>`;
}

function renderIPSBlock(block, mun) {
  const main = ind(mun, block.code);
  const color = main?.value === null || !main ? 'var(--muted)' : scoreColor(main.value, true);
  const rows = block.rows.map(([label, code]) => {
    const item = ind(mun, code);
    if (!item || item.value === null) return '';
    const rowColor = scoreColor(item.value, true);
    return `<div class="ips-row"><span class="ips-row-label">${esc(label)}</span><span class="ips-row-val" style="color:${rowColor};">${esc(fmt(item.value, item.unit))}</span></div>`;
  }).join('');
  return `<div class="ips-block"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><h3 class="ips-block-title">${esc(block.title)}</h3>${main?.value !== null && main ? `<span style="font-size:22px;font-weight:800;color:${color};">${main.value.toFixed(1)}</span>` : ''}</div>${rows || '<p class="muted-note">Indicadores não informados.</p>'}</div>`;
}

function tableWrapper(label, table) {
  return `<div class="table-wrap" role="region" aria-label="${esc(label)}" tabindex="0">${table}</div>`;
}

function missingRow(label, meta = '—', columns = 6) {
  const cells = [`<td class="td-name">${esc(label)}</td>`, '<td class="td-val">—</td>', `<td>${esc(meta)}</td>`, '<td><span class="badge badge-info">Sem dado informado</span></td>', '<td>—</td>'];
  if (columns === 6) cells.push('<td><span>Fonte não informada</span></td>');
  return `<tr>${cells.join('')}</tr>`;
}

function renderSaude(mun) {
  const rows = [
    { label: 'Mortalidade infantil', code: 'mortalidade_infantil', meta: '≤ 10' },
    { label: 'Leitos SUS por mil hab.', code: 'leitos_por_mil', meta: '≥ 2,0' },
    { label: 'Leitos UTI SUS por 100 mil', code: 'leitos_uti_sus_por_100k', meta: '≥ 10' },
    { label: 'Cobertura ESF', code: 'cobertura_esf', meta: '≥ 90%' },
    { label: 'Cobertura ACS', code: 'cobertura_acs', meta: '≥ 90%' },
    { label: 'Agentes comunitários ativos', code: 'acs_ativos', meta: '—' },
    { label: 'Expectativa de vida', code: 'expectativa_vida', meta: '≥ 75 anos' },
    { label: 'Taxa de analfabetismo', code: 'taxa_analfabetismo', meta: '—' },
  ];
  const rowsHtml = rows.map((row) => {
    if (SIMULATED_INDICATORS.has(row.code)) {
      return `<tr><td class="td-name">${esc(row.label)}</td><td class="td-val">—</td><td>Valor suprimido</td><td><span class="badge badge-info">Dado simulado para MVP · não oficial</span></td><td>—</td><td><span>Fonte real ainda não confirmada</span></td></tr>`;
    }
    const item = ind(mun, row.code);
    if (!item || item.value === null) return missingRow(row.label, row.meta);
    let badge = '<span class="badge badge-info">Sem classificação</span>';
    if (row.code === 'mortalidade_infantil') badge = item.value <= 10 ? '<span class="badge badge-ok">Dentro da meta</span>' : item.value <= 20 ? '<span class="badge badge-warn">Atenção</span>' : '<span class="badge badge-danger">Acima da meta</span>';
    if (row.code === 'cobertura_acs') badge = item.value >= 90 ? '<span class="badge badge-ok">Meta atingida</span>' : item.value >= 70 ? '<span class="badge badge-warn">Parcial</span>' : '<span class="badge badge-danger">Abaixo da meta</span>';
    if (row.code === 'leitos_por_mil') badge = item.value >= 2 ? '<span class="badge badge-ok">Adequado</span>' : '<span class="badge badge-danger">Insuficiente</span>';
    return `<tr><td class="td-name">${esc(row.label)}</td><td class="td-val">${esc(fmt(item.value, item.unit))}</td><td>${esc(row.meta)}</td><td>${badge}</td><td>${temporalLabel(item, row.code)}</td><td>${sourceLink(item.source_url, item.source)}</td></tr>`;
  }).join('');
  const table = `<table class="data-table"><caption>Indicadores de saúde pública de Pinheiro</caption><thead><tr><th scope="col">Indicador</th><th scope="col" style="text-align:right;">Valor</th><th scope="col">Referência</th><th scope="col">Situação</th><th scope="col">Ano/período</th><th scope="col">Fonte</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
  document.getElementById('saude-content').innerHTML = tableWrapper('Tabela de indicadores de saúde', table);
}

function renderEducacao(mun) {
  const rows = [
    { label: 'IDEB anos iniciais', code: 'ideb_anos_iniciais', meta: '6,0 (referência nacional 2023)' },
    { label: 'IDEB anos finais', code: 'ideb_anos_finais', meta: '5,5 (referência nacional 2023)' },
    { label: 'IPS — conhecimento básico', code: 'ips_conhecimento_basico', meta: '—' },
    { label: 'Abandono ensino fundamental', code: 'ips_abandono_fund', meta: '< 1%' },
    { label: 'Abandono ensino médio', code: 'ips_abandono_medio', meta: '< 5%' },
    { label: 'Distorção série-idade', code: 'ips_distorcao_serie', meta: '—' },
    { label: 'Taxa de analfabetismo', code: 'taxa_analfabetismo', meta: '—' },
    { label: 'Mediana ENEM', code: 'ips_enem_mediana', meta: '—' },
  ];
  const rowsHtml = rows.map((row) => {
    const item = ind(mun, row.code);
    if (!item || item.value === null) return missingRow(row.label, row.meta, 5);
    let badge = '<span class="badge badge-info">Sem classificação</span>';
    if (row.code === 'ideb_anos_iniciais') badge = item.value >= 6 ? '<span class="badge badge-ok">Meta atingida</span>' : item.value >= 4 ? '<span class="badge badge-warn">Abaixo da meta</span>' : '<span class="badge badge-danger">Crítico</span>';
    if (row.code === 'ideb_anos_finais') badge = item.value >= 5.5 ? '<span class="badge badge-ok">Meta atingida</span>' : item.value >= 3.5 ? '<span class="badge badge-warn">Abaixo</span>' : '<span class="badge badge-danger">Crítico</span>';
    return `<tr><td class="td-name">${esc(row.label)}</td><td class="td-val">${esc(fmt(item.value, item.unit))}</td><td>${esc(row.meta)}</td><td>${badge}</td><td>${temporalLabel(item, row.code)}</td></tr>`;
  }).join('');
  const table = `<table class="data-table"><caption>Indicadores de educação de Pinheiro</caption><thead><tr><th scope="col">Indicador</th><th scope="col" style="text-align:right;">Valor</th><th scope="col">Referência</th><th scope="col">Situação</th><th scope="col">Ano/período</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
  document.getElementById('edu-content').innerHTML = `${tableWrapper('Tabela de indicadores de educação', table)}<p class="fonte">Fontes indicadas pela API em cada registro; veja o período informado pela fonte.</p>`;
}

function renderSocial(mun) {
  const rows = [
    { label: 'Renda per capita', code: 'renda_per_capita' },
    { label: 'PIB per capita', code: 'pib_per_capita' },
    { label: 'Índice de Gini', code: 'gini' },
    { label: 'Extrema pobreza', code: 'pct_extrema_pobreza' },
    { label: 'Pobreza', code: 'pct_pobreza' },
    { label: 'Famílias Bolsa Família', code: 'bf_familias' },
    { label: '% famílias no Bolsa Família', code: 'bf_familias_pct' },
    { label: 'Valor médio Bolsa Família', code: 'bf_valor_medio' },
  ];
  const rowsHtml = rows.map((row) => {
    const item = ind(mun, row.code);
    if (!item || item.value === null) return `<tr><td class="td-name">${esc(row.label)}</td><td class="td-val">—</td><td>—</td><td><span>Fonte não informada</span></td></tr>`;
    return `<tr><td class="td-name">${esc(row.label)}</td><td class="td-val">${esc(fmt(item.value, item.unit))}</td><td>${temporalLabel(item, row.code)}</td><td>${sourceLink(item.source_url, item.source)}</td></tr>`;
  }).join('');
  const table = `<table class="data-table"><caption>Indicadores de renda e desigualdade de Pinheiro</caption><thead><tr><th scope="col">Indicador</th><th scope="col" style="text-align:right;">Valor</th><th scope="col">Ano/período</th><th scope="col">Fonte</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
  document.getElementById('social-content').innerHTML = tableWrapper('Tabela de renda, desigualdade e transferências', table);
}

function renderODS(mun) {
  const codes = [
    ['Erradicação da pobreza', 'idsc_ods1'], ['Fome zero', 'idsc_ods2'], ['Saúde e bem-estar', 'idsc_ods3'], ['Educação de qualidade', 'idsc_ods4'], ['Igualdade de gênero', 'idsc_ods5'], ['Água e saneamento', 'idsc_ods6'], ['Energia limpa', 'idsc_ods7'], ['Trabalho e crescimento', 'idsc_ods8'], ['Indústria e infraestrutura', 'idsc_ods9'], ['Redução das desigualdades', 'idsc_ods10'], ['Cidades sustentáveis', 'idsc_ods11'], ['Consumo responsável', 'idsc_ods12'], ['Ação climática', 'idsc_ods13'], ['Vida na água', 'idsc_ods14'], ['Vida terrestre', 'idsc_ods15'], ['Paz e justiça', 'idsc_ods16'], ['Parcerias', 'idsc_ods17'],
  ];
  const overall = ind(mun, 'idsc_pontuacao_geral');
  const classification = ind(mun, 'idsc_classificacao');
  const cards = codes.map(([label, code], index) => {
    const item = ind(mun, code);
    const color = item?.value === null || !item ? 'var(--muted)' : scoreColor(item.value, true);
    return `<div class="ods-card" title="${esc(label)}"><div class="ods-num">ODS ${index + 1}</div><div class="ods-score" style="color:${color};">${item?.value === null || !item ? '—' : item.value.toFixed(0)}</div><div class="ods-bar" style="width:${barWidth(item?.value)}%;background:${color};height:3px;border-radius:2px;"></div></div>`;
  }).join('');
  const rank = classification ? safeMetadata(classification.rawValue) : '';
  document.getElementById('ods-content').innerHTML = `
    <div class="ods-summary">
      ${overall?.value !== null && overall ? `<div><span class="ods-overall">${overall.value.toFixed(1)}</span><div class="muted-note">Pontuação geral IDSC · ${temporalLabel(overall, 'idsc_pontuacao_geral')}</div></div>` : '<div class="muted-note">Pontuação geral não informada.</div>'}
      ${rank ? `<div class="ods-rank"><span>Classificação: </span><strong>Posição ${esc(rank)} entre municípios do MA</strong></div>` : ''}
    </div>
    <div class="ods-grid">${cards}</div>
    <p class="fonte">Fonte: ${sourceLink(overall?.source_url, 'IDSC — Índice de Desenvolvimento Sustentável das Cidades')} · Escala 0–100. Para o IDSC, o ano apresentado é o de extração indicado pela API, não necessariamente o ano-base de cada indicador.</p>`;
}

function loadAll() {
  renderHeroGauges(MUN);
  renderIDHM(MUN);
  renderIPS(MUN);
  renderSaude(MUN);
  renderEducacao(MUN);
  renderSocial(MUN);
  renderODS(MUN);
}

function showLoadError(message) {
  for (const id of CONTENT_IDS) {
    const container = document.getElementById(id);
    if (container) container.innerHTML = `<p class="error-msg">${esc(message)}</p>`;
  }
  announce(message);
}

async function loadData() {
  announce('Carregando indicadores…');
  try {
    const response = await fetch('/api/municipios/2108603', { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Resposta indisponível');
    const data = await response.json();
    if (!data || typeof data !== 'object' || !data.indicadores || typeof data.indicadores !== 'object' || Array.isArray(data.indicadores)) {
      throw new Error('Formato de dados inesperado');
    }
    MUN = data;
    loadAll();
    const consulted = new Date().toLocaleString('pt-BR');
    const consultedAt = document.getElementById('consulted-at');
    if (consultedAt) consultedAt.textContent = `Consulta desta página: ${consulted}. Isso não informa quando as fontes originais atualizaram os dados; a resposta pode estar em cache.`;
    announce('Indicadores carregados. Consulte a fonte e a referência temporal em cada seção.');
  } catch {
    showLoadError('Não foi possível carregar os indicadores agora. Recarregue a página para tentar novamente.');
  }
}

loadData();
