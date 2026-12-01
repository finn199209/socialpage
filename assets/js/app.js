(function () {
'use strict';
const api = window.SocialInsuranceDemo;
const requiredFunctions = ['authenticate', 'checkSession', 'cloneData', 'createDefaultData', 'loadData', 'saveData',
  'localDateString', 'generatePeriods', 'formatMoney', 'formatReferenceNotes', 'getRangeWarning',
  'parseMoney', 'parseMonths', 'sortRecords', 'validateModel'];
if (!api || !api.CONFIG || !Array.isArray(api.MONTH_FIELDS) || !Array.isArray(api.RECORD_FIELDS)
  || requiredFunctions.some(name => typeof api[name] !== 'function')) return;
const { MONTH_FIELDS, RECORD_FIELDS, authenticate, checkSession, cloneData, createDefaultData, loadData, saveData,
  formatMoney, formatReferenceNotes, getRangeWarning, parseMoney, parseMonths, sortRecords, validateModel } = api;

const byId = id => document.getElementById(id);
const views = ['login', 'edit', 'preview'];
let savedData = null;
let draft = null;
let refs = {};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function message(id, text = '') {
  const node = byId(id);
  node.textContent = text;
  node.hidden = !text;
}

function showView(name, focus = true) {
  for (const view of views) byId(`${view}-view`).hidden = view !== name;
  document.body.dataset.view = name;
  byId('app-heading-main').textContent = name === 'preview' ? '社保参保证明' : '参保信息预览';
  const simulationLabel = document.querySelector('.simulation-label');
  simulationLabel.hidden = name === 'preview';
  simulationLabel.textContent = name === 'preview' ? '' : '（模拟·非官方）';
  document.querySelector('.page-header h1').setAttribute('aria-label', name === 'preview'
    ? '社保参保证明（模拟·非官方）' : '参保信息预览（模拟·非官方）');
  if (name === 'preview') fitPreview();
  if (focus) {
    window.scrollTo(0, 0);
    const target = name === 'login' ? byId('password') : byId(`${name}-title`);
    target.focus({ preventScroll: true });
  }
}

function makeInput(value, label, options = {}) {
  const input = element(options.multiline ? 'textarea' : 'input');
  if (!options.multiline) input.type = options.type || 'text';
  input.value = value;
  input.setAttribute('aria-label', label);
  if (options.mode) input.inputMode = options.mode;
  input.autocomplete = 'off';
  input.spellcheck = false;
  if (options.type === 'date') { input.min = '0001-01-01'; input.max = '9999-12-31'; }
  if (options.mode === 'numeric') input.pattern = '[0-9]*';
  return input;
}

function field(container, label, value, options = {}) {
  const wrapper = element('label', undefined, `field${options.wide ? ' field-wide' : ''}`);
  const input = makeInput(value, label, options);
  wrapper.append(element('span', label), input);
  container.append(wrapper);
  return input;
}

function recordsTable(editable) {
  const table = element('table', undefined, `records-table${editable ? ' edit-table' : ''}`);
  table.append(element('caption', '近两年参保缴费明细', 'sr-only'));
  const cols = element('colgroup');
  for (let index = 0; index < 9; index += 1) cols.append(element('col'));
  table.append(cols);
  const thead = element('thead');
  const top = element('tr');
  for (const [label, count, rows] of [['缴费时段', 1, 2], ['单位编号', 1, 2], ['养老保险', 1, 1], ['医疗保险', 2, 1], ['生育保险/生育医疗', 2, 1], ['工伤保险', 1, 1], ['失业保险', 1, 1]]) {
    const cell = element('th', label);
    cell.colSpan = count; cell.rowSpan = rows;
    cell.scope = count > 1 ? 'colgroup' : 'col';
    top.append(cell);
  }
  const bottom = element('tr');
  for (const label of ['缴费基数', '缴费基数', '档次', '缴费基数', '险种', '缴费基数', '缴费基数']) {
    const cell = element('th', label); cell.scope = 'col'; bottom.append(cell);
  }
  thead.append(top, bottom); table.append(thead, element('tbody'));
  return table;
}

function updateRangeWarning() {
  if (!draft) return;
  const records = refs.records.map(({ record, inputs }) => ({ ...record, period: inputs.period.value }));
  message('range-warning', getRangeWarning(refs.queryDate.value, records));
}

function updateReferenceNotes() {
  refs.notes.value = formatReferenceNotes({
    referenceId: refs.referenceId.value,
    units: refs.units.map(unit => ({ code: unit.code.value, name: unit.name.value }))
  });
}

function renderEditor(model) {
  draft = cloneData(model);
  // Update the legacy placeholder only in this editable draft. Existing
  // custom values stay intact; no saved data changes until the user saves.
  if (draft.units.length === 0 || (draft.units.length === 1
    && draft.units[0].code === 'DEMO01' && draft.units[0].name === '示例单位')) {
    draft.units = cloneData(api.CONFIG.defaults.units);
  } else if (draft.units.length === 1) {
    const additional = api.CONFIG.defaults.units.find((unit, index) => index > 0 && unit.code !== draft.units[0].code)
      || api.CONFIG.defaults.units.find(unit => unit.code !== draft.units[0].code);
    if (additional) draft.units.push(cloneData(additional));
  }
  refs = { person: {}, months: {}, records: [], units: [] };
  for (const id of ['person-fields', 'month-fields', 'edit-records', 'note-fields', 'unit-fields']) byId(id).replaceChildren();
  const personContainer = byId('person-fields');
  refs.queryDate = field(personContainer, '查询时间', draft.queryDate, { type: 'date' });
  refs.queryDate.addEventListener('input', updateRangeWarning);
  for (const [key, label] of [['name', '参保人姓名'], ['idMasked', '有效身份证号码'], ['socialNo', '社保电脑号']]) refs.person[key] = field(personContainer, label, draft.person[key]);
  for (const { key, label } of MONTH_FIELDS) refs.months[key] = field(byId('month-fields'), `${label}累计月数`, String(draft.months[key]), { mode: 'numeric' });
  const table = recordsTable(true);
  const tbody = table.tBodies[0];
  for (const record of sortRecords(draft.records)) {
    const row = element('tr'); row.dataset.recordId = record.id;
    const inputs = {};
    for (const { key, label, type } of RECORD_FIELDS) {
      const cell = element(key === 'period' ? 'th' : 'td');
      if (key === 'period') cell.scope = 'row';
      const value = type === 'money' ? formatMoney(record[key]) : record[key];
      const input = makeInput(value, `${record.period}（${record.id}）${label}`, { mode: type === 'money' ? 'decimal' : type === 'period' ? 'numeric' : undefined });
      inputs[key] = input; cell.append(input); row.append(cell);
      if (key === 'period') input.addEventListener('input', updateRangeWarning);
    }
    refs.records.push({ record, inputs }); tbody.append(row);
  }
  byId('edit-records').append(table);
  refs.notes = field(byId('note-fields'), '备注原文（固定）', formatReferenceNotes(draft), { multiline: true, wide: true });
  refs.notes.readOnly = true;
  refs.notes.className = 'fixed-notes';
  refs.referenceId = field(byId('note-fields'), '验真码（模拟）', draft.referenceId, { wide: true });
  refs.referenceId.addEventListener('input', updateReferenceNotes);
  draft.units.forEach((unit, index) => {
    const group = element('div', undefined, 'field-grid unit-row');
    const code = field(group, `单位编号（第${index + 1}组）`, unit.code);
    const name = field(group, `单位名称（第${index + 1}组）`, unit.name);
    code.addEventListener('input', updateReferenceNotes);
    name.addEventListener('input', updateReferenceNotes);
    refs.units.push({ code, name }); byId('unit-fields').append(group);
  });
  message('save-error'); updateRangeWarning();
}

function openEditor() {
  const loaded = loadData();
  showView('edit');
  if (loaded.status === 'error') {
    message('load-error', `${loaded.error}\n原有存储未被修改。请检查浏览器本地存储中的模拟数据后刷新。`);
    byId('edit-form').hidden = true;
    return;
  }
  message('load-error'); byId('edit-form').hidden = false;
  try {
    savedData = loaded.status === 'ok' ? loaded.data : createDefaultData();
    if (loaded.status === 'missing') {
      const result = saveData(savedData);
      if (!result.ok) message('load-error', `初始模拟数据尚未保存：${result.error}。编辑内容会保留在当前页面，请在存储恢复后保存。`);
    }
    renderEditor(savedData);
  } catch (error) {
    message('load-error', `初始化失败：${error.message}`);
    byId('edit-form').hidden = true;
  }
}

function readEditor() {
  const next = cloneData(draft);
  const failures = [];
  let firstInvalid;
  function read(input, label, parse) {
    input.removeAttribute('aria-invalid');
    try { return parse(input.value); }
    catch (error) {
      failures.push(`${label}：${error.message}`);
      input.setAttribute('aria-invalid', 'true');
      if (!firstInvalid) firstInvalid = input;
      return null;
    }
  }
  next.queryDate = refs.queryDate.value;
  for (const key of Object.keys(refs.person)) next.person[key] = refs.person[key].value;
  for (const { key, label } of MONTH_FIELDS) next.months[key] = read(refs.months[key], `${label}累计月数`, parseMonths);
  // Preserve the original saved record order even though the displayed rows are sorted.
  const edited = new Map();
  for (const { record, inputs } of refs.records) {
    const nextRecord = { ...record };
    for (const { key, label, type } of RECORD_FIELDS) nextRecord[key] = type === 'money' ? read(inputs[key], `${inputs.period.value} ${label}`, parseMoney) : inputs[key].value;
    edited.set(record.id, nextRecord);
  }
  next.records = next.records.map(record => edited.get(record.id));
  // Preserve legacy notes in the model; the fixed reference text is derived
  // from the editable variables, never submitted from the read-only control.
  next.referenceId = refs.referenceId.value;
  next.units = refs.units.map(unit => ({ code: unit.code.value, name: unit.name.value }));
  if (!failures.length) failures.push(...validateModel(next));
  return { next, failures, firstInvalid };
}

function previewSection(parent, title) {
  const section = element('section', undefined, 'preview-section');
  section.append(element('h3', title)); parent.append(section); return section;
}

function scrollRegion(table, label) {
  const region = element('div', undefined, 'table-scroll');
  region.setAttribute('role', 'region'); region.setAttribute('aria-label', label);
  region.append(table); return region;
}

function renderPreview(model) {
  const content = byId('preview-content'); content.replaceChildren();
  const date = element('p', `${model.queryDate.split('-').join(':')}H`, 'preview-query-date');
  date.setAttribute('aria-label', `查询时间：${model.queryDate}`);
  content.append(date);
  content.append(element('p', '深圳市社会保险参保证明', 'preview-sheet-title'));
  const info = element('dl', undefined, 'preview-person');
  for (const [label, value] of [['参保人姓名', model.person.name], ['有效证件号码', model.person.idMasked], ['社保电脑号', model.person.socialNo]]) {
    const item = element('div'); item.append(element('dt', label), element('dd', value)); info.append(item);
  }
  content.append(info);
  const monthSection = previewSection(content, '（一）历年参保年限');
  const months = element('table', undefined, 'months-table');
  months.append(element('caption', '历年参保年限', 'sr-only'));
  const head = element('thead'), headRow = element('tr'), body = element('tbody'), bodyRow = element('tr');
  for (const label of ['险种', ...MONTH_FIELDS.map(item => item.label)]) { const th = element('th', label); th.scope = 'col'; headRow.append(th); }
  const rowTitle = element('th', '累计月数'); rowTitle.scope = 'row'; bodyRow.append(rowTitle);
  for (const { key } of MONTH_FIELDS) bodyRow.append(element('td', String(model.months[key])));
  head.append(headRow); body.append(bodyRow); months.append(head, body);
  monthSection.append(scrollRegion(months, '历年参保年限'));
  const detailSection = previewSection(content, '（二）近两年参保缴费明细');
  const details = recordsTable(false);
  for (const record of sortRecords(model.records)) {
    const row = element('tr'); row.dataset.recordId = record.id;
    for (const { key, type } of RECORD_FIELDS) {
      const cell = element(key === 'period' ? 'th' : 'td', type === 'money' ? formatMoney(record[key]) : record[key]);
      if (key === 'period') cell.scope = 'row'; row.append(cell);
    }
    details.tBodies[0].append(row);
  }
  detailSection.append(scrollRegion(details, '参保缴费明细'));
  const notes = element('div', undefined, 'reference-notes');
  const lineClasses = ['note-first', 'note-address', 'note-numbered', 'note-continuation', 'note-numbered', 'note-numbered', 'note-numbered', 'note-last-continuation', 'note-spacer', 'note-numbered'];
  formatReferenceNotes({ ...model, units: [] }).split('\n').forEach((line, index) => {
    if (index > 0) notes.append(document.createTextNode('\n'));
    notes.append(element('span', line, lineClasses[index] || 'note-unit'));
  });
  for (const unit of model.units) {
    notes.append(document.createTextNode('\n'));
    const line = element('span', undefined, 'note-unit');
    line.append(element('span', unit.code, 'note-unit-code'), element('span', ' / ', 'note-unit-separator'),
      element('span', unit.name, 'note-unit-name'));
    notes.append(line);
  }
  content.append(notes);
  const seals = element('div', undefined, 'reference-seals');
  seals.setAttribute('aria-label', '原图公章、机构及日期，非官方模拟预览引用');
  for (const [source, agency] of [
    ['./assets/images/seal-social-reference.png', '深圳市社会保险基金管理局'],
    ['./assets/images/seal-medical-reference.png', '深圳市医疗保险基金管理中心']
  ]) {
    const figure = element('figure', undefined, 'seal-reference');
    const seal = element('img');
    seal.src = source;
    seal.alt = `${agency}原图公章及日期，模拟预览引用`;
    seal.width = 280;
    seal.height = 262;
    figure.append(seal, element('figcaption', `${agency}，2026年11月30日。原图区域引用，非官方模拟预览。`, 'sr-only'));
    seals.append(figure);
  }
  content.append(seals);
}

// Keep the reference table geometry intact while fitting the whole sheet to
// the available viewport. All editing controls stay outside this scaled area.
function fitPreview() {
  const frame = byId('preview-frame');
  const sheet = byId('preview-content');
  if (byId('preview-view').hidden || !sheet.children.length || frame.clientWidth === 0) return;
  const scale = Math.min(1, frame.clientWidth / 1206);
  sheet.style.transform = `scale(${scale})`;
  const height = `${Math.ceil(sheet.offsetHeight * scale)}px`;
  if (frame.style.height !== height) frame.style.height = height;
}

window.addEventListener('resize', fitPreview);
if (document.fonts) document.fonts.ready.then(fitPreview);

byId('login-form').addEventListener('submit', event => {
  event.preventDefault();
  const result = authenticate(byId('password').value);
  if (!result.ok) { message('login-error', result.error); return; }
  message('login-error'); byId('password').value = ''; openEditor();
});

byId('edit-form').addEventListener('submit', event => {
  event.preventDefault();
  const { next, failures, firstInvalid } = readEditor();
  if (failures.length) {
    message('save-error', `未保存，请核对：\n${failures.join('\n')}`);
    if (firstInvalid) firstInvalid.focus(); else byId('save-error').scrollIntoView({ block: 'center' });
    return;
  }
  const result = saveData(next);
  if (!result.ok) { message('save-error', `${result.error}\n未进入预览，当前编辑内容已保留。`); return; }
  savedData = cloneData(next); draft = cloneData(next);
  message('save-error'); message('load-error'); renderPreview(savedData); showView('preview');
});

byId('back-to-edit').addEventListener('click', () => { renderEditor(savedData); showView('edit'); });

const session = checkSession();
if (session.authenticated) openEditor();
else { showView('login', false); if (session.error) message('login-error', session.error); }

window.SocialInsuranceDemo.ready = true;
for (const button of document.querySelectorAll('[data-startup-pending]')) {
  button.disabled = false;
  button.removeAttribute('data-startup-pending');
}
})();
