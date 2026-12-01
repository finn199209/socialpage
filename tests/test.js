(() => {
'use strict';

const summary = document.getElementById('summary');
const output = document.getElementById('results');
const results = { passed: 0, failed: 0, total: 0, details: [], completed: false };
window.testResults = results;

// Independently transcribed from the supplied reference. These are fictional
// personal/reference values and the authorized public units. The application
// formatter must not supply this expectation.
const expectedDefaultUnits = [
  { code: '910004', name: '社保局南山分局个人缴费窗口' },
  { code: '930004', name: '南山失业人员代缴医疗保险库' }
];
const expectedDefaultUnitLines = '910004 / 社保局南山分局个人缴费窗口\n930004 / 南山失业人员代缴医疗保险库';
const expectedReferenceNotes = [
  '备注：1、本《参保证明》可作为参保人在我市参加社会保险的证明。向相关部门提供，查验部门可通过登录',
  '网址：https://sipub.sz.gov.cn/vp/，输入下列验真码（DEMO-REF-001）核查，验真码有效期三个月。',
  '2、“缴费明细”表中带“*”标识的为补缴，表示未在缴费时段当月及时缴纳社保费用，跨月补缴到账。',
  '空行为断缴，表示缴费时段未缴纳社保费。',
  '3、医疗险种“1”为基本医疗保险一档、“2”为基本医疗保险二档、“4”为基本医疗保险三档。',
  '4、生育险种“1”为生育保险、“2”为生育医疗。',
  '5、带“#”特指退役士兵补缴时段。带“&”标识为参保单位申请缓缴社会保险费单位缴费部分的时段。该参保',
  '人带&标志的缴费年月，养老保险在2026年12月前视同到账，工伤保险、失业保险在2026年12月前视同到账。',
  '',
  '6、单位信息：（单位编号）/（单位名称）',
  '910004 / 社保局南山分局个人缴费窗口',
  '930004 / 南山失业人员代缴医疗保险库'
].join('\n');

function assert(condition, message = '断言失败') {
  if (!condition) throw new Error(message);
}

function equal(actual, expected, message = '值不相等') {
  assert(Object.is(actual, expected), `${message}：${String(actual)} / 预期 ${String(expected)}`);
}

function deepEqual(actual, expected, message = '结构不相等') {
  assert(JSON.stringify(actual) === JSON.stringify(expected), message);
}

function rejects(operation, message = '应拒绝非法输入') {
  let rejected = false;
  try { operation(); } catch { rejected = true; }
  assert(rejected, message);
}

function memoryStorage(initialEntries = []) {
  const values = new Map(initialEntries);
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(String(key), String(value)); },
    removeItem(key) { values.delete(key); },
    entries() { return [...values.entries()]; }
  };
}

async function test(plan, name, operation) {
  const detail = { plan, name, status: 'passed', error: '' };
  try {
    const evidence = await operation();
    if (evidence !== undefined) detail.evidence = evidence;
    results.passed += 1;
  } catch (error) {
    detail.status = 'failed';
    detail.error = error instanceof Error ? error.message : String(error);
    results.failed += 1;
  }
  results.total += 1;
  results.details.push(detail);
  const item = document.createElement('li');
  item.className = detail.status;
  if (detail.evidence !== undefined) item.dataset.evidence = JSON.stringify(detail.evidence);
  item.textContent = `${detail.status === 'passed' ? '通过' : '失败'} [${plan}] ${name}`;
  if (detail.error) {
    const message = document.createElement('pre');
    message.textContent = detail.error;
    item.append(message);
  }
  output.append(item);
  summary.textContent = `共 ${results.total} 项：通过 ${results.passed}，失败 ${results.failed}。`;
}

async function run() {
  const api = window.SocialInsuranceDemo;
  if (!api || typeof api.createDefaultData !== 'function') {
    await test('P01', '通过相对路径和classic脚本顺序加载应用API', () => {
      throw new Error('应用脚本尚未完整加载，请检查本地相对路径与加载顺序。');
    });
    return;
  }

  const { CONFIG } = api;
  const { localDateString, isValidDate, generatePeriods, parseMoney, formatMoney,
    parseMonths, validateModel, sortRecords, getRangeWarning, formatReferenceNotes,
    createDefaultData, cloneData, loadData, saveData, checkSession, authenticate } = api;
  const fixture = () => createDefaultData('2026-12-01');
  const valid = model => equal(validateModel(model).length, 0, '模型应合法');
  const invalid = model => assert(validateModel(model).length > 0, '模型应被拒绝');

  await test('D01', '首次初始化为完整合法模型及连续24个月', () => {
    const model = fixture();
    valid(model);
    equal(model.records.length, 24);
    deepEqual(model.records.map(row => row.period), [
      '202412', '202501', '202502', '202503', '202504', '202505',
      '202506', '202507', '202508', '202509', '202510', '202511',
      '202512', '202601', '202602', '202603', '202604', '202605',
      '202606', '202607', '202608', '202609', '202610', '202611'
    ]);
    equal(new Set(model.records.map(row => row.id)).size, 24);
    assert(model.records.every(row => typeof row.id === 'string' && row.id.length > 0));
    assert(model.records.every(row => ['pension', 'medical', 'maternity', 'injury', 'unemployment']
      .every(field => row[field] === null)));
    deepEqual(model.months, { pension: 0, medical: 0, maternity: 0, maternityMedical: 0, injury: 0, unemployment: 0 });
  });

  await test('D01', '默认人员、历史备注、模拟验真码及单位仍为原文档指定模拟值', () => {
    const model = fixture();
    deepEqual(model.person, { name: '示例人员', idMasked: '示例-****', socialNo: 'DEMO-001' });
    equal(model.referenceId, 'DEMO-REF-001');
    equal(model.notes, '');
    deepEqual(model.units, expectedDefaultUnits);
    equal(model.schemaVersion, 1);
  });

  await test('N01', '固定备注六条全文与独立转写逐字一致，格式化不改变模型', () => {
    const model = fixture();
    const before = JSON.stringify(model);
    equal(formatReferenceNotes(model), expectedReferenceNotes);
    equal(JSON.stringify(model), before);
  });

  await test('N02', '仅验真码和多组单位替换，编号前导零及原顺序保留', () => {
    const model = fixture();
    model.referenceId = 'DEMO-EDIT-002';
    model.units = [{ code: '0002', name: '虚构乙单位' }, { code: '0001', name: '虚构甲单位' }];
    const expected = expectedReferenceNotes
      .replace('DEMO-REF-001', 'DEMO-EDIT-002')
      .replace(expectedDefaultUnitLines, '0002 / 虚构乙单位\n0001 / 虚构甲单位');
    const before = JSON.stringify(model);
    equal(formatReferenceNotes(model), expected);
    equal(JSON.stringify(model), before);
  });

  await test('N03', '查询日期和历史自由备注不改固定正文，两处2026年12月保持原文', () => {
    const model = fixture();
    model.queryDate = '2031-03-15';
    model.notes = '历史自由备注，仅保留在数据中。\n不得覆盖固定备注。';
    const text = formatReferenceNotes(model);
    equal(text, expectedReferenceNotes);
    equal(text.split('2026年12月').length - 1, 2);
    assert(!text.includes(model.notes));
  });

  await test('D02', '一月查询正确跨年', () => {
    const periods = generatePeriods('2026-01-15');
    equal(periods.length, 24);
    equal(periods[0], '202401');
    equal(periods[23], '202512');
    equal(new Set(periods).size, 24);
  });

  await test('D03', '闰年月末与月初得到相同连续月份', () => {
    const periods = generatePeriods('2024-03-31');
    deepEqual(periods, generatePeriods('2024-03-01'));
    equal(periods[0], '202203');
    equal(periods[23], '202402');
    equal(new Set(periods).size, 24);
  });

  await test('D03', '非闰年二月及年底日期无月份溢出', () => {
    equal(generatePeriods('2025-03-31')[23], '202502');
    equal(generatePeriods('2026-12-31')[23], '202611');
    equal(generatePeriods('2026-01-31')[23], '202512');
  });

  await test('D03', '日期校验区分闰年、实际日期及格式', () => {
    assert(isValidDate('2024-02-29'));
    assert(isValidDate('2026-12-01'));
    for (const value of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-00-01', '2026-01-00', '2026-1-01', '', null, 20261201]) {
      assert(!isValidDate(value), `应拒绝日期：${String(value)}`);
    }
    equal(localDateString(new Date(2026, 0, 2, 12)), '2026-01-02');
  });

  await test('D04', '独立草稿修改查询日期保留明细且提示范围差异', () => {
    const saved = fixture();
    const before = JSON.stringify(saved);
    const draft = cloneData(saved);
    draft.queryDate = '2025-01-01';
    deepEqual(draft.records, saved.records);
    equal(JSON.stringify(saved), before, '草稿不可改变保存对象');
    equal(getRangeWarning(saved.queryDate, saved.records), '');
    assert(getRangeWarning(draft.queryDate, draft.records).length > 0);
  });

  await test('D05', '同月两行允许存在，独立ID与草稿互不影响', () => {
    const model = fixture();
    const first = { ...model.records[0], id: 'same-month-a', unitCode: '001' };
    const second = { ...model.records[0], id: 'same-month-b', unitCode: '002' };
    model.records = [first, second, ...model.records.slice(1)];
    model.units = [{ code: '001', name: '示例甲单位' }, { code: '002', name: '示例乙单位' }];
    valid(model);
    const draft = cloneData(model);
    draft.records[0].pension = 1234;
    equal(draft.records[1].pension, null);
    equal(model.records[0].pension, null);
    equal(draft.records[0].period, draft.records[1].period);
    assert(draft.records[0].id !== draft.records[1].id);
  });

  await test('D05', '稳定排序保留同月原顺序，不改输入对象', () => {
    const base = fixture().records[0];
    const rows = [
      { ...base, id: 'later', period: '202602' },
      { ...base, id: 'first', period: '202601' },
      { ...base, id: 'second', period: '202601' }
    ];
    const before = JSON.stringify(rows);
    deepEqual(sortRecords(rows).map(row => row.id), ['first', 'second', 'later']);
    equal(JSON.stringify(rows), before);
  });

  await test('D06', '单位和人员字符串编号经保存恢复保留前导零', () => {
    const model = fixture();
    model.records[0].unitCode = '001';
    model.person.socialNo = '0000123';
    model.person.idMasked = '0000-****';
    model.units = [{ code: '001', name: '虚构单位' }];
    const target = memoryStorage();
    assert(saveData(model, target).ok);
    const restored = loadData(target);
    equal(restored.status, 'ok');
    equal(restored.data.records[0].unitCode, '001');
    equal(restored.data.units[0].code, '001');
    equal(restored.data.person.socialNo, '0000123');
    equal(restored.data.person.idMasked, '0000-****');
  });

  await test('D07', '空金额与0在转换、展示和存储中保持区别', () => {
    equal(parseMoney(''), null);
    equal(parseMoney('  '), null);
    equal(parseMoney('0'), 0);
    equal(formatMoney(null), '');
    equal(formatMoney(0), '0');
    const model = fixture();
    model.records[0].pension = null;
    model.records[0].medical = 0;
    const target = memoryStorage();
    assert(saveData(model, target).ok);
    const restored = loadData(target).data;
    equal(restored.records[0].pension, null);
    equal(restored.records[0].medical, 0);
  });

  await test('D08', '金额以整数分精确转换及展示', () => {
    equal(parseMoney('0.01'), 1);
    equal(parseMoney('12.34'), 1234);
    equal(parseMoney('0.10'), 10);
    equal(parseMoney('0012.30'), 1230);
    equal(formatMoney(1), '0.01');
    equal(formatMoney(1234), '12.34');
    equal(formatMoney(10), '0.10');
    equal(parseMoney(formatMoney(1230)), 1230);
  });

  await test('D08', '金额安全整数边界不丢失最后一分', () => {
    equal(parseMoney('90071992547409.91'), Number.MAX_SAFE_INTEGER);
    equal(formatMoney(Number.MAX_SAFE_INTEGER), '90071992547409.91');
    rejects(() => parseMoney('90071992547409.92'));
  });

  await test('D09', '非法金额字符串一律拒绝', () => {
    for (const value of ['-1', '0.001', '1.234', 'abc', 'Infinity', 'NaN', '1e2', '0x10', '+1', '1,000', '.01', '1.']) {
      rejects(() => parseMoney(value), `应拒绝金额：${value}`);
    }
  });

  await test('D09', '金额解析不隐式转换非法类型', () => {
    for (const value of [null, undefined, 0, NaN, Infinity, {}, [], true]) {
      rejects(() => parseMoney(value), `应拒绝金额类型：${String(value)}`);
    }
  });

  await test('D09', '模型拒绝负金额、小数分及非数值金额', () => {
    for (const value of [-1, 1.5, '', '0', undefined, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      const model = fixture();
      model.records[0].medical = value;
      invalid(model);
    }
  });

  await test('D10', '累计月数接受非负安全整数并拒绝空值、小数等', () => {
    equal(parseMonths('0'), 0);
    equal(parseMonths('0012'), 12);
    equal(parseMonths(String(Number.MAX_SAFE_INTEGER)), Number.MAX_SAFE_INTEGER);
    for (const value of ['', ' ', '-1', '1.5', '1e2', 'NaN', '9007199254740992', null, 1, {}, []]) {
      rejects(() => parseMonths(value), `应拒绝月数：${String(value)}`);
    }
  });

  await test('D10', '模型拒绝非法累计月数，六个字段均参与校验', () => {
    for (const field of ['pension', 'medical', 'maternity', 'maternityMedical', 'injury', 'unemployment']) {
      for (const value of [-1, 0.5, '1', null, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
        const model = fixture();
        model.months[field] = value;
        invalid(model);
      }
    }
  });

  await test('D11/D12', '明细编辑保存不覆盖累计月数或相邻字段', () => {
    const model = fixture();
    model.months = { pension: 123, medical: 126, maternity: 78, maternityMedical: 27, injury: 71, unemployment: 71 };
    const expectedMonths = { ...model.months };
    const expectedRow = { ...model.records[0], pension: 1234 };
    const draft = cloneData(model);
    draft.records[0].pension = 1234;
    const target = memoryStorage();
    assert(saveData(draft, target).ok);
    const restored = loadData(target).data;
    deepEqual(restored.months, expectedMonths);
    deepEqual(restored.records[0], expectedRow);
    deepEqual(restored.records[1], model.records[1]);
  });

  await test('D13', '非法YYYYMM被拒绝，合法月份保留字符串', () => {
    for (const value of ['202600', '202613', '20261', '2026-01', '2026010', '', null, 202601]) {
      const model = fixture();
      model.records[0].period = value;
      invalid(model);
    }
    const model = fixture();
    model.records[0].period = '202601';
    valid(model);
  });

  await test('D14', '重复、空白及非字符串记录ID被拒绝', () => {
    const duplicate = fixture();
    duplicate.records[1].id = duplicate.records[0].id;
    invalid(duplicate);
    for (const value of ['', ' ', null, 123]) {
      const model = fixture();
      model.records[0].id = value;
      invalid(model);
    }
  });

  await test('D15', '重复单位映射编号被拒绝，多组唯一映射合法', () => {
    const model = fixture();
    model.units = [{ code: '001', name: '虚构甲单位' }, { code: '002', name: '虚构乙单位' }];
    valid(model);
    model.units[1].code = '001';
    invalid(model);
  });

  await test('D16', '含HTML的普通文本经保存恢复保持原文', () => {
    const model = fixture();
    const text = '<img src=x onerror="window.__unsafeExecuted=true">';
    model.person.name = text;
    model.notes = '<script>window.__unsafeExecuted=true</script>';
    const target = memoryStorage();
    assert(saveData(model, target).ok);
    const restored = loadData(target).data;
    equal(restored.person.name, text);
    equal(restored.notes, model.notes);
    assert(window.__unsafeExecuted !== true);
  });

  await test('D09/D10', '坏类型模型返回校验错误而非抛出异常', () => {
    for (const model of [null, undefined, [], 1, 'model', {}, { ...fixture(), person: null },
      { ...fixture(), months: [] }, { ...fixture(), records: [null] },
      { ...fixture(), units: [null] }, { ...fixture(), schemaVersion: 99 }]) {
      invalid(model);
    }
  });

  await test('S01', '首次读取报告missing，不初始化或写入测试存储', () => {
    const target = memoryStorage();
    equal(loadData(target).status, 'missing');
    deepEqual(target.entries(), []);
  });

  await test('S01', '完整模型一次保存并独立恢复', () => {
    const model = fixture();
    model.records[0].medicalTier = '1';
    model.records[0].maternityType = '2';
    model.notes = '仅为虚构测试';
    const before = JSON.stringify(model);
    const target = memoryStorage();
    assert(saveData(model, target).ok);
    const restored = loadData(target);
    equal(restored.status, 'ok');
    deepEqual(restored.data, model);
    equal(JSON.stringify(model), before);
    restored.data.person.name = '修改后的示例';
    equal(loadData(target).data.person.name, model.person.name);
  });

  await test('S02', '坏JSON读取明确失败且不覆盖原值', () => {
    const target = memoryStorage([[CONFIG.dataKey, '{bad json']]);
    const result = loadData(target);
    equal(result.status, 'error');
    assert(result.error);
    equal(target.getItem(CONFIG.dataKey), '{bad json');
  });

  await test('S02', '合法JSON但无效模型读取失败且不重置', () => {
    const raw = JSON.stringify({ schemaVersion: 1, person: null });
    const target = memoryStorage([[CONFIG.dataKey, raw]]);
    const result = loadData(target);
    equal(result.status, 'error');
    assert(result.error);
    equal(target.getItem(CONFIG.dataKey), raw);
  });

  await test('S02', '存储读取抛错时返回清晰失败', () => {
    const target = { getItem() { throw new Error('模拟读取不可用'); } };
    const result = loadData(target);
    equal(result.status, 'error');
    assert(result.error);
  });

  await test('S03', '无效草稿不覆盖先前保存内容', () => {
    const target = memoryStorage();
    const model = fixture();
    assert(saveData(model, target).ok);
    const original = target.getItem(CONFIG.dataKey);
    const draft = cloneData(model);
    draft.records[0].pension = -1;
    const result = saveData(draft, target);
    equal(result.ok, false);
    assert(result.error);
    equal(target.getItem(CONFIG.dataKey), original);
    equal(draft.records[0].pension, -1, '草稿应保留');
  });

  await test('S03', '写入抛错返回失败并保留草稿与原存储', () => {
    const original = JSON.stringify(fixture());
    const target = {
      getItem() { return original; },
      setItem() { throw new Error('模拟存储空间不足'); }
    };
    const draft = fixture();
    draft.person.name = '未保存的虚构人员';
    const before = JSON.stringify(draft);
    const result = saveData(draft, target);
    equal(result.ok, false);
    assert(result.error);
    equal(JSON.stringify(draft), before);
    equal(target.getItem(CONFIG.dataKey), original);
  });

  await test('A02', '错误密码不能建立会话', () => {
    const target = memoryStorage();
    equal(authenticate('wrong-password', target).ok, false);
    equal(checkSession(target).authenticated, false);
    deepEqual(target.entries(), []);
  });

  await test('A03/A04/A05', '正确密码建立当前会话，新内存会话需重新验证', () => {
    const target = memoryStorage();
    equal(checkSession(target).authenticated, false);
    equal(authenticate(CONFIG.password, target).ok, true);
    equal(checkSession(target).authenticated, true);
    equal(checkSession(memoryStorage()).authenticated, false);
  });

  await test('A04', '会话读取异常不会显示假成功', () => {
    const target = { getItem() { throw new Error('模拟会话读取失败'); } };
    const result = checkSession(target);
    equal(result.authenticated, false);
    assert(result.error);
  });

  await test('A03', '会话写入失败不报告登录成功', () => {
    const target = {
      getItem() { return null; },
      setItem() { throw new Error('模拟会话写入失败'); }
    };
    const result = authenticate(CONFIG.password, target);
    equal(result.ok, false);
    assert(result.error);
  });

  await test('S04', '业务数据与会话键隔离，测试仅使用内存存储', () => {
    assert(CONFIG.dataKey !== CONFIG.sessionKey);
    const target = memoryStorage();
    assert(saveData(fixture(), target).ok);
    const businessBefore = target.getItem(CONFIG.dataKey);
    equal(checkSession(target).authenticated, false);
    assert(authenticate(CONFIG.password, target).ok);
    equal(target.getItem(CONFIG.dataKey), businessBefore);
    equal(loadData(target).status, 'ok');
    const sessionBefore = target.getItem(CONFIG.sessionKey);
    assert(saveData(fixture(), target).ok);
    equal(target.getItem(CONFIG.sessionKey), sessionBefore);
    deepEqual(target.entries().map(([key]) => key).sort(), [CONFIG.dataKey, CONFIG.sessionKey].sort());
  });

  await runIntegrationTests({ CONFIG, createDefaultData });
}

// Runs before the real entry scripts in a separate, same-origin document.
// Memory storage is installed before any application script can access it.
function fixtureBootstrap(options) {
  window.qaReady = false;
  window.qa = { errors: [] };
  window.addEventListener('error', event => {
    window.qa.errors.push(event.message || '隔离页面资源加载错误');
  });
  window.addEventListener('unhandledrejection', event => {
    window.qa.errors.push(String(event.reason));
  });
  try {
    function mockStorage(entries, failures) {
      const values = new Map(entries || []);
      const faults = { get: false, set: false, ...failures };
      return {
        faults,
        getItem(key) {
          if (faults.get) throw new Error('测试模拟读取失败');
          return values.has(key) ? values.get(key) : null;
        },
        setItem(key, value) {
          if (faults.set) throw new Error('测试模拟写入失败');
          values.set(String(key), String(value));
        },
        removeItem(key) { values.delete(key); },
        entries() { return [...values.entries()]; }
      };
    }
    const local = mockStorage(options.local, options.localFailures);
    const session = mockStorage(options.session, options.sessionFailures);
    Object.defineProperty(window, 'localStorage', options.localAccessFailure
      ? { configurable: true, get() { throw new Error('测试模拟localStorage访问被拒绝'); } }
      : { configurable: true, value: local });
    Object.defineProperty(window, 'sessionStorage', options.sessionAccessFailure
      ? { configurable: true, get() { throw new Error('测试模拟sessionStorage访问被拒绝'); } }
      : { configurable: true, value: session });
    Object.assign(window.qa, { local, session });
    // A classic deferred script's load event precedes execution of the next
    // deferred script. Override only this iframe's config after config.js.
    document.addEventListener('load', event => {
      if (event.target.tagName !== 'SCRIPT' || !event.target.src.endsWith('/assets/js/config.js')) return;
      const { CONFIG } = window.SocialInsuranceDemo;
      CONFIG.recordSeeds = options.recordSeeds || [];
      if (options.units) CONFIG.defaults.units = options.units;
      if (options.corruptJSON) local.setItem(CONFIG.dataKey, '{测试坏JSON');
    }, true);
    window.qaProbeSubmission = () => {
      const form = document.getElementById('login-form');
      const button = form.querySelector('[type="submit"]');
      const password = document.getElementById('password');
      const probe = {
        ready: window.SocialInsuranceDemo?.ready === true,
        disabled: button.disabled,
        passwordHasName: password.hasAttribute('name'),
        submitObserved: false,
        preventedByGuard: false
      };
      password.value = 'DEMO-STARTUP-PROBE';
      const fallback = event => {
        probe.submitObserved = true;
        probe.preventedByGuard = event.defaultPrevented;
        event.preventDefault(); // Never navigate, even if the tested guard fails.
      };
      form.addEventListener('submit', fallback, { once: true });
      if (typeof form.requestSubmit === 'function') form.requestSubmit();
      else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      form.removeEventListener('submit', fallback);
      password.value = '';
      return probe;
    };
  } catch (error) {
    window.qaError = error instanceof Error ? error.message : String(error);
  }
  window.addEventListener('DOMContentLoaded', () => {
    // Run after the startup guard's DOMContentLoaded callback, including when
    // app.js was intentionally omitted to simulate a missing entry script.
    setTimeout(() => {
      window.qaReady = true;
      window.parent.postMessage({ type: 'social-demo-qa-ready', id: options.id }, options.parentOrigin);
    }, 0);
  }, { once: true });
}

let fixtureSerial = 0;
let entryHTML;

async function createAppFixture(options = {}) {
  const root = new URL('../', window.location.href);
  if (!entryHTML) {
    entryHTML = fetch(new URL('index.html', root), { cache: 'no-store' }).then(response => {
      if (!response.ok) throw new Error(`入口HTML加载失败：${response.status}`);
      return response.text();
    });
  }
  const html = await entryHTML;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const omittedScripts = options.omitScripts || (options.omitScript ? [options.omitScript] : []);
  for (const script of parsed.querySelectorAll('script[src]')) {
    if (omittedScripts.some(name => script.getAttribute('src').endsWith(`/${name}`))) script.remove();
  }
  const base = parsed.createElement('base');
  base.href = root.href;
  parsed.head.prepend(base);
  const id = `fixture-${++fixtureSerial}`;
  const bootstrap = parsed.createElement('script');
  const serialized = JSON.stringify({ ...options, root: root.href, parentOrigin: window.location.origin, id })
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  bootstrap.textContent = `(${fixtureBootstrap.toString()})(${serialized});`;
  parsed.head.insertBefore(bootstrap, base.nextSibling);
  if (options.probeBeforeReady) {
    const probe = parsed.createElement('script');
    probe.textContent = 'window.qa.beforeReady = window.qaProbeSubmission();';
    parsed.body.append(probe);
  }
  const frame = document.createElement('iframe');
  frame.title = '虚构数据测试隔离页面';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:390px;height:844px;border:0;max-width:none;';
  const ready = new Promise((resolve, reject) => {
    let loaded = false;
    let bootstrapped = false;
    const timeout = setTimeout(() => finish(new Error('真实应用隔离页面在5秒内未完成加载')), 5000);
    function finish(error) {
      clearTimeout(timeout);
      window.removeEventListener('message', onMessage);
      frame.removeEventListener('load', onLoad);
      if (error) { frame.remove(); reject(error); }
      else resolve();
    }
    function check() {
      if (!loaded || !bootstrapped) return;
      const error = frame.contentWindow.qaError;
      finish(error ? new Error(`隔离应用初始化失败：${error}`) : undefined);
    }
    function onMessage(event) {
      if (event.source !== frame.contentWindow || event.data?.type !== 'social-demo-qa-ready' || event.data.id !== id) return;
      bootstrapped = true;
      check();
    }
    function onLoad() { loaded = true; check(); }
    window.addEventListener('message', onMessage);
    frame.addEventListener('load', onLoad);
  });
  frame.srcdoc = `<!doctype html>${parsed.documentElement.outerHTML}`;
  document.body.append(frame);
  await ready;
  return {
    frame,
    win: frame.contentWindow,
    doc: frame.contentDocument,
    qa: frame.contentWindow.qa,
    destroy() { frame.remove(); }
  };
}

async function withAppFixture(options, operation) {
  const fixture = await createAppFixture(options);
  try {
    const evidence = await operation(fixture);
    deepEqual(fixture.qa.errors, [], `应用页面不应有未处理错误：${fixture.qa.errors.join('；')}`);
    return evidence;
  } finally {
    fixture.destroy();
  }
}

function appNode(fixture, selector) {
  const node = fixture.doc.querySelector(selector);
  assert(node, `缺少实际页面元素：${selector}`);
  return node;
}

function inputValue(fixture, input, value) {
  input.value = value;
  input.dispatchEvent(new fixture.win.Event('input', { bubbles: true }));
  input.dispatchEvent(new fixture.win.Event('change', { bubbles: true }));
}

function submitForm(fixture, selector) {
  const form = appNode(fixture, selector);
  if (typeof form.requestSubmit === 'function') form.requestSubmit();
  else form.dispatchEvent(new fixture.win.Event('submit', { bubbles: true, cancelable: true }));
}

function loginApp(fixture, password) {
  inputValue(fixture, appNode(fixture, '#password'), password);
  submitForm(fixture, '#login-form');
}

function assertView(fixture, expected) {
  for (const view of ['login', 'edit', 'preview']) {
    equal(appNode(fixture, `#${view}-view`).hidden, view !== expected, `${view}视图显隐`);
  }
}

function appRecordRows(fixture, preview = false) {
  return [...fixture.doc.querySelectorAll(`${preview ? '#preview-content' : '#edit-records'} .records-table tbody tr`)];
}

function rowForId(fixture, id, preview = false) {
  const row = appRecordRows(fixture, preview).find(item => item.dataset.recordId === id);
  assert(row, `找不到独立记录：${id}`);
  return row;
}

function snapshotApp(fixture) {
  return { local: fixture.qa.local.entries(), session: fixture.qa.session.entries() };
}

async function runIntegrationTests({ CONFIG, createDefaultData }) {
  const readSaved = fixture => JSON.parse(fixture.qa.local.getItem(CONFIG.dataKey));
  const field = (fixture, label) => appNode(fixture, `[aria-label="${label}"]`);
  const save = fixture => submitForm(fixture, '#edit-form');

  await test('A01', '实际页面首次仅显示密码入口且尚无业务存储', () => withAppFixture({}, fixture => {
    assertView(fixture, 'login');
    equal(appNode(fixture, '#password').type, 'password');
    equal(fixture.doc.querySelectorAll('#edit-records input').length, 0);
    deepEqual(fixture.qa.local.entries(), []);
  }));

  await test('A02/A03', '实际表单错误密码提示，正确密码经提交事件进入编辑', () => withAppFixture({}, fixture => {
    loginApp(fixture, 'wrong-password');
    assertView(fixture, 'login');
    assert(!appNode(fixture, '#login-error').hidden);
    loginApp(fixture, CONFIG.password);
    assertView(fixture, 'edit');
    equal(appRecordRows(fixture).length, 24);
    equal(appNode(fixture, '#password').value, '');
    equal(readSaved(fixture).records.length, 24);
  }));

  await test('P06', '真实入口使用相对classic脚本顺序且密码没有可提交的name', () => withAppFixture({}, fixture => {
    const scripts = [...fixture.doc.querySelectorAll('script[src]')];
    deepEqual(scripts.map(script => new URL(script.src).pathname.split('/').pop()), [
      'startup.js', 'config.js', 'utils.js', 'data.js', 'storage.js', 'auth.js', 'app.js'
    ]);
    assert(scripts.every(script => script.type !== 'module'), '双击入口不能依赖ES module加载');
    assert(scripts.every(script => script.getAttribute('src').startsWith('./assets/js/')), '应用脚本必须是相对路径');
    equal(scripts[0].defer, false, '启动守卫必须同步安装');
    assert(scripts.slice(1).every(script => script.defer), '应用classic脚本必须按defer顺序运行');
    equal(appNode(fixture, '#password').hasAttribute('name'), false, '密码不得进入原生表单查询串');
    equal(appNode(fixture, '#login-form').getAttribute('onsubmit'), 'return false');
    equal(appNode(fixture, '#edit-form').getAttribute('onsubmit'), 'return false');
  }));

  await test('P07/A01', '启动完成前按钮禁用且原生提交已被阻止，完成后才启用', () => withAppFixture({ probeBeforeReady: true }, fixture => {
    const pending = fixture.qa.beforeReady;
    assert(pending, '应在defer脚本执行之前实际检查启动状态');
    equal(pending.ready, false);
    equal(pending.disabled, true);
    equal(pending.passwordHasName, false);
    equal(pending.submitObserved, true, '应实际触发requestSubmit提交事件');
    equal(pending.preventedByGuard, true, '安全兜底监听器运行之前就必须已取消默认提交');
    equal(fixture.win.SocialInsuranceDemo.ready, true);
    equal(fixture.doc.querySelectorAll('[data-startup-pending]').length, 0);
    const buttons = [...fixture.doc.querySelectorAll('button[type="submit"]')];
    assert(buttons.length >= 2);
    assert(buttons.every(button => !button.disabled), '只有启动完成后才能启用提交按钮');
    equal(appNode(fixture, '#startup-error').hidden, true);
    deepEqual(fixture.qa.local.entries(), []);
  }));

  await test('P08', 'app脚本缺失时提示启动错误、保持禁用且不发生原生GET提交', () => withAppFixture({ omitScripts: ['app.js'] }, fixture => {
    assert(fixture.win.SocialInsuranceDemo?.ready !== true);
    const error = appNode(fixture, '#startup-error');
    equal(error.hidden, false);
    equal(error.textContent, '页面脚本未能加载，请重新打开完整项目中的 index.html，或通过本地 HTTP 地址访问。');
    const buttons = [...fixture.doc.querySelectorAll('button[type="submit"]')];
    assert(buttons.length >= 2 && buttons.every(button => button.disabled));
    const probe = fixture.win.qaProbeSubmission();
    equal(probe.submitObserved, true);
    equal(probe.preventedByGuard, true);
    equal(probe.passwordHasName, false);
    equal(fixture.win.location.search, '');
    assertView(fixture, 'login');
    deepEqual(fixture.qa.local.entries(), []);
    deepEqual(fixture.qa.session.entries(), []);
  }));

  await test('P09', '启动守卫和app都缺失时HTML兜底仍阻止默认提交及密码查询串', () => withAppFixture({ omitScripts: ['startup.js', 'app.js'] }, fixture => {
    assert(fixture.win.SocialInsuranceDemo?.ready !== true);
    const probe = fixture.win.qaProbeSubmission();
    equal(probe.disabled, true);
    equal(probe.submitObserved, true);
    equal(probe.preventedByGuard, true, 'HTML onsubmit兜底必须独立于启动脚本');
    equal(probe.passwordHasName, false);
    equal(fixture.win.location.search, '');
    assertView(fixture, 'login');
    deepEqual(fixture.qa.local.entries(), []);
    deepEqual(fixture.qa.session.entries(), []);
  }));

  await test('P10', '任一必需依赖脚本缺失均保持未就绪、禁用提交且不写入数据', async () => {
    const evidence = [];
    for (const omitted of ['config.js', 'utils.js', 'data.js', 'storage.js', 'auth.js']) {
      await withAppFixture({ omitScripts: [omitted] }, fixture => {
        assert(fixture.win.SocialInsuranceDemo?.ready !== true, `${omitted}缺失不能标记启动成功`);
        equal(appNode(fixture, '#startup-error').hidden, false, `${omitted}缺失应显示启动错误`);
        const buttons = [...fixture.doc.querySelectorAll('button[type="submit"]')];
        assert(buttons.length >= 2 && buttons.every(button => button.disabled), `${omitted}缺失时提交按钮须保持禁用`);
        const probe = fixture.win.qaProbeSubmission();
        equal(probe.submitObserved, true, `${omitted}缺失时仍应实际触发原生提交事件`);
        equal(probe.preventedByGuard, true, `${omitted}缺失时必须阻止默认GET提交`);
        equal(probe.passwordHasName, false);
        equal(fixture.win.location.search, '');
        assertView(fixture, 'login');
        deepEqual(fixture.qa.local.entries(), [], `${omitted}缺失时不能写业务存储`);
        deepEqual(fixture.qa.session.entries(), [], `${omitted}缺失时不能写会话存储`);
        evidence.push({ omitted, ready: probe.ready, disabled: probe.disabled, prevented: probe.preventedByGuard });
      });
    }
    return evidence;
  });

  await test('S01/U01/A04', '实际编辑验真码和多组单位实时更新备注，保存返回及会话恢复一致', async () => {
    let snapshot;
    let expected;
    const expectedNotes = expectedReferenceNotes
      .replace('DEMO-REF-001', 'DEMO-EDIT-002')
      .replace(expectedDefaultUnitLines, '0002 / 虚构乙单位\n0001 / 虚构甲单位');
    await withAppFixture({
      units: [{ code: 'DEMO01', name: '示例单位' }, { code: 'DEMO02', name: '第二示例单位' }]
    }, fixture => {
      loginApp(fixture, CONFIG.password);
      inputValue(fixture, field(fixture, '参保人姓名'), '虚构恢复测试人员');
      const fixedNotes = field(fixture, '备注原文（固定）');
      equal(fixedNotes.tagName, 'TEXTAREA');
      equal(fixedNotes.readOnly, true, '固定备注不能自由编辑');
      equal(fixture.doc.querySelectorAll('[aria-label="普通备注"]').length, 0);
      inputValue(fixture, field(fixture, '验真码（模拟）'), 'DEMO-EDIT-002');
      inputValue(fixture, field(fixture, '单位编号（第1组）'), '0002');
      inputValue(fixture, field(fixture, '单位名称（第1组）'), '虚构乙单位');
      inputValue(fixture, field(fixture, '单位编号（第2组）'), '0001');
      inputValue(fixture, field(fixture, '单位名称（第2组）'), '虚构甲单位');
      equal(fixedNotes.value, expectedNotes, '输入时固定备注应立即更新变量');
      equal(readSaved(fixture).referenceId, 'DEMO-REF-001', '提交前不能修改保存数据');
      save(fixture);
      assertView(fixture, 'preview');
      assert(appNode(fixture, '#preview-content').textContent.includes('虚构恢复测试人员'));
      equal(appNode(fixture, '#preview-content .reference-notes').textContent, expectedNotes);
      equal(fixture.doc.querySelectorAll('#preview-content a').length, 0, '验真地址仅显示为文字');
      equal(fixture.doc.querySelectorAll('#preview-content input, #preview-content textarea').length, 0);
      equal(readSaved(fixture).referenceId, 'DEMO-EDIT-002');
      deepEqual(readSaved(fixture).units, [{ code: '0002', name: '虚构乙单位' }, { code: '0001', name: '虚构甲单位' }]);
      appNode(fixture, '#back-to-edit').click();
      assertView(fixture, 'edit');
      equal(field(fixture, '参保人姓名').value, '虚构恢复测试人员');
      equal(field(fixture, '验真码（模拟）').value, 'DEMO-EDIT-002');
      equal(field(fixture, '备注原文（固定）').value, expectedNotes);
      equal(field(fixture, '单位编号（第1组）').value, '0002');
      equal(field(fixture, '单位名称（第2组）').value, '虚构甲单位');
      expected = fixture.qa.local.getItem(CONFIG.dataKey);
      snapshot = snapshotApp(fixture);
    });
    await withAppFixture(snapshot, fixture => {
      assertView(fixture, 'edit');
      equal(field(fixture, '参保人姓名').value, '虚构恢复测试人员');
      equal(field(fixture, '验真码（模拟）').value, 'DEMO-EDIT-002');
      equal(field(fixture, '备注原文（固定）').value, expectedNotes);
      equal(field(fixture, '单位编号（第1组）').value, '0002');
      equal(field(fixture, '单位名称（第1组）').value, '虚构乙单位');
      equal(field(fixture, '单位编号（第2组）').value, '0001');
      equal(field(fixture, '单位名称（第2组）').value, '虚构甲单位');
      equal(fixture.qa.local.getItem(CONFIG.dataKey), expected);
      save(fixture);
      assertView(fixture, 'preview');
      equal(appNode(fixture, '#preview-content .reference-notes').textContent, expectedNotes);
      equal(fixture.qa.local.getItem(CONFIG.dataKey), expected);
    });
  });

  await test('N04/S01', '旧v1自由备注无损保存恢复，不显示在固定备注且篡改只读框不能改变原文', async () => {
    const legacy = createDefaultData('2026-12-01');
    legacy.notes = '历史自由备注：必须原样保留。\n<script>window.__unsafeExecuted=true</script>\n$&{}';
    let snapshot;
    let savedBytes;
    const expectedNotes = expectedReferenceNotes.replace('DEMO-REF-001', 'DEMO-LEGACY-003');
    await withAppFixture({ local: [[CONFIG.dataKey, JSON.stringify(legacy)]] }, fixture => {
      const before = fixture.qa.local.getItem(CONFIG.dataKey);
      loginApp(fixture, CONFIG.password);
      equal(fixture.qa.local.getItem(CONFIG.dataKey), before, '载入旧数据不得迁移覆写');
      equal(field(fixture, '备注原文（固定）').value, expectedReferenceNotes);
      inputValue(fixture, field(fixture, '验真码（模拟）'), 'DEMO-LEGACY-003');
      const fixedNotes = field(fixture, '备注原文（固定）');
      assert(fixedNotes.readOnly);
      // Script assignment simulates a changed DOM value; submit must derive
      // the fixed text from the editable variables rather than trusting it.
      fixedNotes.value = '篡改固定备注正文';
      save(fixture);
      assertView(fixture, 'preview');
      const saved = readSaved(fixture);
      equal(saved.notes, legacy.notes);
      equal(saved.schemaVersion, 1);
      equal(appNode(fixture, '#preview-content .reference-notes').textContent, expectedNotes);
      assert(!appNode(fixture, '#preview-content').textContent.includes(legacy.notes));
      assert(!appNode(fixture, '#preview-content').textContent.includes('篡改固定备注正文'));
      appNode(fixture, '#back-to-edit').click();
      equal(field(fixture, '备注原文（固定）').value, expectedNotes);
      savedBytes = fixture.qa.local.getItem(CONFIG.dataKey);
      snapshot = snapshotApp(fixture);
    });
    await withAppFixture(snapshot, fixture => {
      assertView(fixture, 'edit');
      equal(readSaved(fixture).notes, legacy.notes);
      equal(field(fixture, '备注原文（固定）').value, expectedNotes);
      save(fixture);
      assertView(fixture, 'preview');
      equal(fixture.qa.local.getItem(CONFIG.dataKey), savedBytes);
      equal(appNode(fixture, '#preview-content .reference-notes').textContent, expectedNotes);
      assert(!appNode(fixture, '#preview-content').textContent.includes(legacy.notes));
      assert(fixture.win.__unsafeExecuted !== true);
    });
  });

  await test('N05', '旧占位单位升级及自定义单组补齐仅修改草稿，保存保留原值和多组顺序', async () => {
    const cases = [
      { name: '旧单组占位', stored: [{ code: 'DEMO01', name: '示例单位' }], expected: expectedDefaultUnits,
        lines: expectedDefaultUnitLines },
      { name: '自定义单组', stored: [{ code: '000123', name: '虚构自定义单位' }],
        expected: [{ code: '000123', name: '虚构自定义单位' }, { code: '930004', name: '南山失业人员代缴医疗保险库' }],
        lines: '000123 / 虚构自定义单位\n930004 / 南山失业人员代缴医疗保险库' },
      { name: '首组编号930004', stored: [{ code: '930004', name: '虚构自定义原名称' }],
        expected: [{ code: '930004', name: '虚构自定义原名称' }, { code: '910004', name: '社保局南山分局个人缴费窗口' }],
        lines: '930004 / 虚构自定义原名称\n910004 / 社保局南山分局个人缴费窗口' },
      { name: '已有三组', stored: [{ code: '003', name: '虚构丙单位' }, { code: '001', name: '虚构甲单位' }, { code: '002', name: '虚构乙单位' }],
        expected: [{ code: '003', name: '虚构丙单位' }, { code: '001', name: '虚构甲单位' }, { code: '002', name: '虚构乙单位' }],
        lines: '003 / 虚构丙单位\n001 / 虚构甲单位\n002 / 虚构乙单位' }
    ];
    const evidence = [];
    for (const scenario of cases) {
      const legacy = createDefaultData('2026-12-01');
      legacy.units = scenario.stored;
      const originalBytes = JSON.stringify(legacy);
      await withAppFixture({ local: [[CONFIG.dataKey, originalBytes]] }, fixture => {
        loginApp(fixture, CONFIG.password);
        assertView(fixture, 'edit');
        equal(fixture.qa.local.getItem(CONFIG.dataKey), originalBytes, `${scenario.name}载入时不得自动写存储`);
        equal(fixture.doc.querySelectorAll('#unit-fields .unit-row').length, scenario.expected.length);
        scenario.expected.forEach((unit, index) => {
          equal(field(fixture, `单位编号（第${index + 1}组）`).value, unit.code);
          equal(field(fixture, `单位名称（第${index + 1}组）`).value, unit.name);
        });
        const expectedNotes = expectedReferenceNotes.replace(expectedDefaultUnitLines, scenario.lines);
        equal(field(fixture, '备注原文（固定）').value, expectedNotes);
        save(fixture);
        assertView(fixture, 'preview');
        deepEqual(readSaved(fixture), { ...legacy, units: scenario.expected }, `${scenario.name}保存时不得丢失其他数据`);
        equal(appNode(fixture, '#preview-content .reference-notes').textContent, expectedNotes);
        appNode(fixture, '#back-to-edit').click();
        equal(fixture.doc.querySelectorAll('#unit-fields .unit-row').length, scenario.expected.length, '返回编辑不得重复补组');
        equal(field(fixture, '备注原文（固定）').value, expectedNotes);
        evidence.push({ scenario: scenario.name, before: scenario.stored.length, after: readSaved(fixture).units.length });
      });
    }
    return evidence;
  });

  await test('A05', '仅恢复业务数据的新会话仍要求密码', () => withAppFixture({
    local: [[CONFIG.dataKey, JSON.stringify(createDefaultData('2026-12-01'))]]
  }, fixture => {
    assertView(fixture, 'login');
    equal(fixture.doc.querySelectorAll('#edit-records input').length, 0);
  }));

  await test('D04', '实际查询日期编辑提示范围差异且保存不重建已有明细', () => withAppFixture({}, fixture => {
    loginApp(fixture, CONFIG.password);
    const before = readSaved(fixture).records;
    const beforeIDs = appRecordRows(fixture).map(row => row.dataset.recordId);
    inputValue(fixture, field(fixture, '查询时间'), '2020-01-01');
    assert(!appNode(fixture, '#range-warning').hidden);
    assert(appNode(fixture, '#range-warning').textContent.includes('不会自动重置'));
    deepEqual(appRecordRows(fixture).map(row => row.dataset.recordId), beforeIDs);
    save(fixture);
    assertView(fixture, 'preview');
    deepEqual(readSaved(fixture).records, before);
    equal(readSaved(fixture).queryDate, '2020-01-01');
    equal(appNode(fixture, '#preview-content .reference-notes').textContent, expectedReferenceNotes);
  }));

  await test('D05/D15', '真实同月种子行按独立ID编辑，多组单位正确预览', () => withAppFixture({
    recordSeeds: [
      { id: 'qa-same-month-a', period: '202601', unitCode: '001' },
      { id: 'qa-same-month-b', period: '202601', unitCode: '002' }
    ],
    units: [{ code: '001', name: '虚构甲单位' }, { code: '002', name: '虚构乙单位' }]
  }, fixture => {
    loginApp(fixture, CONFIG.password);
    equal(appRecordRows(fixture).length, 26);
    const first = rowForId(fixture, 'qa-same-month-a').querySelectorAll('input');
    const second = rowForId(fixture, 'qa-same-month-b').querySelectorAll('input');
    inputValue(fixture, first[2], '10.01');
    equal(second[2].value, '');
    inputValue(fixture, second[3], '20.02');
    save(fixture);
    assertView(fixture, 'preview');
    const rows = readSaved(fixture).records;
    const a = rows.find(row => row.id === 'qa-same-month-a');
    const b = rows.find(row => row.id === 'qa-same-month-b');
    equal(a.pension, 1001);
    equal(a.medical, null);
    equal(b.pension, null);
    equal(b.medical, 2002);
    equal(a.period, b.period);
    const units = appNode(fixture, '#preview-content .reference-notes').textContent;
    assert(units.includes('001 / 虚构甲单位') && units.includes('002 / 虚构乙单位'));
  }));

  await test('D06/D07/D08', '实际输入与预览保留前导零、空值、0和一分金额', () => withAppFixture({}, fixture => {
    loginApp(fixture, CONFIG.password);
    const row = appRecordRows(fixture)[0];
    const id = row.dataset.recordId;
    const inputs = row.querySelectorAll('input');
    inputValue(fixture, inputs[1], '001');
    inputValue(fixture, inputs[2], '');
    inputValue(fixture, inputs[3], '0');
    inputValue(fixture, inputs[5], '0.01');
    inputValue(fixture, field(fixture, '社保电脑号'), '0000123');
    inputValue(fixture, field(fixture, '单位编号（第1组）'), '001');
    save(fixture);
    assertView(fixture, 'preview');
    const saved = readSaved(fixture).records.find(item => item.id === id);
    equal(saved.unitCode, '001');
    equal(saved.pension, null);
    equal(saved.medical, 0);
    equal(saved.maternity, 1);
    const cells = rowForId(fixture, id, true).children;
    equal(cells[1].textContent, '001');
    equal(cells[2].textContent, '');
    equal(cells[3].textContent, '0');
    equal(cells[5].textContent, '0.01');
    assert(appNode(fixture, '#preview-content').textContent.includes('0000123'));
    appNode(fixture, '#back-to-edit').click();
    equal(rowForId(fixture, id).querySelectorAll('input')[3].value, '0');
    equal(rowForId(fixture, id).querySelectorAll('input')[2].value, '');
  }));

  await test('D11/D12', '实际明细修改保存不影响六项独立累计月数及其他列', () => withAppFixture({}, fixture => {
    loginApp(fixture, CONFIG.password);
    const labels = ['养老保险', '医疗保险', '生育保险', '生育医疗', '工伤保险', '失业保险'];
    labels.forEach((label, index) => inputValue(fixture, field(fixture, `${label}累计月数`), String(index + 11)));
    const before = readSaved(fixture).records;
    const firstRow = appRecordRows(fixture)[0];
    inputValue(fixture, firstRow.querySelectorAll('input')[2], '12.34');
    save(fixture);
    assertView(fixture, 'preview');
    const saved = readSaved(fixture);
    deepEqual(Object.values(saved.months), [11, 12, 13, 14, 15, 16]);
    deepEqual(saved.records[0], { ...before[0], pension: 1234 });
    deepEqual(saved.records.slice(1), before.slice(1));
  }));

  await test('D16', '用户HTML保持纯文本，可信印章图片不变且未执行事件', () => withAppFixture({}, fixture => {
    loginApp(fixture, CONFIG.password);
    const imageSignatures = preview => [...preview.querySelectorAll('img')].map(image => ({
      src: image.getAttribute('src'), alt: image.getAttribute('alt'), width: image.width, height: image.height
    }));
    save(fixture);
    assertView(fixture, 'preview');
    const trustedImages = imageSignatures(appNode(fixture, '#preview-content'));
    equal(trustedImages.length, 2, '干净预览仅应包含两枚可信印章图片');
    appNode(fixture, '#back-to-edit').click();
    const payload = '<img src=x onerror="window.__unsafeExecuted=true">';
    const scriptText = '<script>window.__unsafeExecuted=true</script>$&{referenceId}{{units}}';
    inputValue(fixture, field(fixture, '参保人姓名'), payload);
    inputValue(fixture, field(fixture, '单位名称（第1组）'), payload);
    inputValue(fixture, field(fixture, '单位编号（第1组）'), '00$&{}');
    inputValue(fixture, field(fixture, '验真码（模拟）'), scriptText);
    const expectedNotes = expectedReferenceNotes
      .replace('DEMO-REF-001', () => scriptText)
      .replace('910004 / 社保局南山分局个人缴费窗口', () => `00$&{} / ${payload}`);
    equal(field(fixture, '备注原文（固定）').value, expectedNotes);
    save(fixture);
    assertView(fixture, 'preview');
    const preview = appNode(fixture, '#preview-content');
    assert(preview.textContent.includes(payload));
    assert(preview.textContent.includes(scriptText));
    equal(appNode(fixture, '#preview-content .reference-notes').textContent, expectedNotes);
    equal(readSaved(fixture).referenceId, scriptText);
    equal(readSaved(fixture).units[0].code, '00$&{}');
    deepEqual(imageSignatures(preview), trustedImages, '用户文本不得新增或改变可信印章图片');
    equal(preview.querySelectorAll('script, iframe, svg').length, 0);
    assert(fixture.win.__unsafeExecuted !== true);
  }));

  await test('S02', '真实页面坏JSON显示错误并隐藏表单，原字节未改', () => withAppFixture({ corruptJSON: true }, fixture => {
    const before = fixture.qa.local.getItem(CONFIG.dataKey);
    loginApp(fixture, CONFIG.password);
    assertView(fixture, 'edit');
    assert(!appNode(fixture, '#load-error').hidden);
    assert(appNode(fixture, '#edit-form').hidden);
    equal(fixture.qa.local.getItem(CONFIG.dataKey), before);
  }));

  await test('S02', '真实页面读取存储失败显示错误且不呈现默认表单', () => withAppFixture({
    localFailures: { get: true }
  }, fixture => {
    loginApp(fixture, CONFIG.password);
    assertView(fixture, 'edit');
    assert(!appNode(fixture, '#load-error').hidden);
    assert(appNode(fixture, '#edit-form').hidden);
    deepEqual(fixture.qa.local.entries(), []);
  }));

  await test('S03', '真实页面写入失败保留当前输入，不进入预览且原值不变', () => withAppFixture({
    local: [[CONFIG.dataKey, JSON.stringify(createDefaultData('2026-12-01'))]]
  }, fixture => {
    loginApp(fixture, CONFIG.password);
    const before = fixture.qa.local.getItem(CONFIG.dataKey);
    fixture.qa.local.faults.set = true;
    inputValue(fixture, field(fixture, '参保人姓名'), '尚未保存的虚构人员');
    save(fixture);
    assertView(fixture, 'edit');
    equal(field(fixture, '参保人姓名').value, '尚未保存的虚构人员');
    assert(!appNode(fixture, '#save-error').hidden);
    equal(fixture.qa.local.getItem(CONFIG.dataKey), before);
  }));

  await test('D09', '实际非法金额提交被拒绝，存储字节未变且输入保留', () => withAppFixture({}, fixture => {
    loginApp(fixture, CONFIG.password);
    const before = fixture.qa.local.getItem(CONFIG.dataKey);
    const input = appRecordRows(fixture)[0].querySelectorAll('input')[2];
    for (const value of ['-1', '1.234', 'abc', '1e2']) {
      inputValue(fixture, input, value);
      save(fixture);
      assertView(fixture, 'edit');
      assert(!appNode(fixture, '#save-error').hidden);
      equal(input.value, value);
      equal(input.getAttribute('aria-invalid'), 'true');
      equal(fixture.qa.local.getItem(CONFIG.dataKey), before);
    }
  }));

  await test('D10/D13/D15', '实际非法月数、年月及重复单位映射提交不覆盖存储', () => withAppFixture({
    units: [{ code: '001', name: '虚构甲单位' }, { code: '002', name: '虚构乙单位' }]
  }, fixture => {
    loginApp(fixture, CONFIG.password);
    const before = fixture.qa.local.getItem(CONFIG.dataKey);
    const monthInput = field(fixture, '养老保险累计月数');
    for (const value of ['-1', '1.5']) {
      inputValue(fixture, monthInput, value);
      save(fixture);
      assertView(fixture, 'edit');
      equal(fixture.qa.local.getItem(CONFIG.dataKey), before);
    }
    inputValue(fixture, monthInput, '0');
    const periodInput = appRecordRows(fixture)[0].querySelector('input');
    const originalPeriod = periodInput.value;
    inputValue(fixture, periodInput, '202613');
    save(fixture);
    assertView(fixture, 'edit');
    equal(fixture.qa.local.getItem(CONFIG.dataKey), before);
    inputValue(fixture, periodInput, originalPeriod);
    inputValue(fixture, field(fixture, '单位编号（第2组）'), '001');
    save(fixture);
    assertView(fixture, 'edit');
    assert(!appNode(fixture, '#save-error').hidden);
    equal(fixture.qa.local.getItem(CONFIG.dataKey), before);
  }));

  await test('A03', '真实页面会话写入失败停留入口并显示错误', () => withAppFixture({
    sessionFailures: { set: true }
  }, fixture => {
    loginApp(fixture, CONFIG.password);
    assertView(fixture, 'login');
    assert(!appNode(fixture, '#login-error').hidden);
    deepEqual(fixture.qa.local.entries(), []);
  }));

  await test('S02', '真实localStorage属性访问被拒绝时显示错误并保留原值', () => withAppFixture({
    local: [[CONFIG.dataKey, JSON.stringify(createDefaultData('2026-12-01'))]],
    localAccessFailure: true
  }, fixture => {
    const before = fixture.qa.local.getItem(CONFIG.dataKey);
    loginApp(fixture, CONFIG.password);
    assertView(fixture, 'edit');
    assert(!appNode(fixture, '#load-error').hidden);
    assert(appNode(fixture, '#edit-form').hidden);
    equal(fixture.qa.local.getItem(CONFIG.dataKey), before);
  }));

  await test('A03/A04', '真实sessionStorage属性访问被拒绝时不显示假成功', () => withAppFixture({
    sessionAccessFailure: true
  }, fixture => {
    assertView(fixture, 'login');
    assert(!appNode(fixture, '#login-error').hidden);
    loginApp(fixture, CONFIG.password);
    assertView(fixture, 'login');
    assert(!appNode(fixture, '#login-error').hidden);
    deepEqual(fixture.qa.local.entries(), []);
    deepEqual(fixture.qa.session.entries(), []);
  }));

  await test('P03', '真实应用资源加载记录存在且HTTP资源全部来自本地同源', () => withAppFixture({}, fixture => {
    loginApp(fixture, CONFIG.password);
    save(fixture);
    const resources = fixture.win.performance.getEntriesByType('resource')
      .map(entry => entry.name).filter(name => /^https?:/.test(name));
    assert(resources.length > 0, '应取得实际应用资源记录，不能以空列表判定通过');
    assert(resources.every(name => new URL(name).origin === window.location.origin), '应用不应请求第三方资源');
    assert(resources.some(name => name.includes('/assets/js/app.js')), '应观察到真实应用模块请求');
    assert(resources.some(name => name.includes('/assets/css/style.css')), '应观察到真实样式资源请求');
    return resources;
  }));

  await test('P11', '两枚原图印章本地加载完整，公共机构和固定日期保留且数据规则不变', () => withAppFixture({}, async fixture => {
    loginApp(fixture, CONFIG.password);
    const before = readSaved(fixture);
    const defaultsBefore = JSON.stringify(CONFIG.defaults);
    inputValue(fixture, field(fixture, '查询时间'), '2031-03-15');
    save(fixture);
    assertView(fixture, 'preview');
    deepEqual(readSaved(fixture), { ...before, queryDate: '2031-03-15' }, '印章展示不能改写其他保存字段');
    equal(readSaved(fixture).schemaVersion, 1);
    equal(JSON.stringify(CONFIG.defaults), defaultsBefore);
    const region = appNode(fixture, '#preview-content .reference-seals');
    const figures = [...region.querySelectorAll('figure.seal-reference')];
    const images = [...region.querySelectorAll('img')];
    equal(figures.length, 2);
    equal(images.length, 2);
    const expected = [
      { path: 'assets/images/seal-social-reference.png', agency: '深圳市社会保险基金管理局',
        sha256: '8b606c804a8fc73c9f21d35f61d6bc6291e5e65a7569a8a1c72887ce625358bc' },
      { path: 'assets/images/seal-medical-reference.png', agency: '深圳市医疗保险基金管理中心',
        sha256: '56e4238ef0a72f2dddcba2d57a45d2a2c636a56d777339a849f29051eb201d55' }
    ];
    const hashes = [];
    for (const [index, image] of images.entries()) {
      const source = image.getAttribute('src');
      assert(typeof source === 'string' && !source.startsWith('/'), '印章须使用相对资源路径');
      equal(source.replace(/^\.\//, ''), expected[index].path);
      equal(new URL(image.src).origin, window.location.origin, '印章图片必须来自本地同源');
      assert(window.crypto?.subtle, '本地HTTP测试环境须支持原生SHA-256');
      const response = await fetch(image.src, { cache: 'no-store' });
      assert(response.ok, '原图印章资产必须可通过本地HTTP读取');
      const digest = await window.crypto.subtle.digest('SHA-256', await response.arrayBuffer());
      const hash = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
      equal(hash, expected[index].sha256, '印章资产必须保持已确认原图裁片，禁止被重绘图片替换');
      hashes.push(hash);
      await new Promise((resolve, reject) => {
        let finished = false;
        const timeout = setTimeout(() => finish(new Error('印章图片在5秒内未加载完成')), 5000);
        function finish(error) {
          if (finished) return;
          finished = true;
          clearTimeout(timeout);
          image.removeEventListener('load', onLoad);
          image.removeEventListener('error', onError);
          if (error) reject(error); else resolve();
        }
        function onLoad() { finish(); }
        function onError() { finish(new Error('本地印章图片加载失败')); }
        image.addEventListener('load', onLoad, { once: true });
        image.addEventListener('error', onError, { once: true });
        if (image.complete) finish(image.naturalWidth > 0 ? undefined : new Error('本地印章图片无有效像素'));
        else if (typeof image.decode === 'function') image.decode().then(onLoad, onError);
      });
      equal(image.naturalWidth, 280);
      equal(image.naturalHeight, 262);
      const caption = figures[index].querySelector('figcaption');
      assert(caption, '每枚印章应保留可访问的机构和日期说明');
      assert(caption.textContent.includes(expected[index].agency));
      assert(caption.textContent.includes('2026年11月30日'), '原图日期固定，不随查询时间改写');
    }
    const label = appNode(fixture, '.page-header .simulation-label');
    equal(label.textContent, '', '预览不得留下可见括号文字');
    equal(label.getBoundingClientRect().width, 0);
    equal(label.getBoundingClientRect().height, 0);
    const heading = appNode(fixture, '.page-header h1');
    equal(heading.textContent, '社保参保证明');
    assert(heading.getAttribute('aria-label')?.includes('模拟·非官方'), '标题可访问说明仍保留模拟用途');
    assert(fixture.doc.title.includes('模拟·非官方'), '浏览器标题仍保留模拟用途');
    return images.map((image, index) => ({ path: expected[index].path, width: image.naturalWidth, height: image.naturalHeight, sha256: hashes[index] }));
  }));

  await test('U03/U07', '真实CSS视口375/390/393/402/414/428/430/440及844横屏，编辑和预览共18状态', () => withAppFixture({}, async fixture => {
    loginApp(fixture, CONFIG.password);
    const editorBefore = [...fixture.doc.querySelectorAll('#edit-form input, #edit-form textarea')]
      .map(input => [input.getAttribute('aria-label'), input.type, input.value]);
    const idsBefore = appRecordRows(fixture).map(row => row.dataset.recordId);
    const measurements = [];
    const viewports = [375, 390, 393, 402, 414, 428, 430, 440].map(width => ({ width, height: 844 }));
    viewports.push({ width: 844, height: 390 });
    for (const view of ['edit', 'preview']) {
      if (view === 'preview') { save(fixture); assertView(fixture, 'preview'); }
      for (const viewport of viewports) {
        fixture.frame.style.width = `${viewport.width}px`;
        fixture.frame.style.height = `${viewport.height}px`;
        // Safari may suspend animation frames in an offscreen iframe. Wait on
        // the visible test document, with a bounded fallback for background tabs.
        await new Promise(resolve => {
          const timer = setTimeout(resolve, 100);
          window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
            clearTimeout(timer);
            resolve();
          }));
        });
        const actualWidth = fixture.win.innerWidth;
        equal(actualWidth, viewport.width, `${view}必须使用指定CSS视口宽度`);
        const root = fixture.doc.documentElement;
        assert(root.scrollWidth <= root.clientWidth, `${view} ${actualWidth}px页面级横向溢出：${root.scrollWidth}/${root.clientWidth}`);
        const active = appNode(fixture, `#${view}-view`);
        for (const input of active.querySelectorAll('input, textarea')) {
          const style = fixture.win.getComputedStyle(input);
          assert(parseFloat(style.fontSize) >= 16, `${view} ${actualWidth}px输入字体小于16px`);
          assert(input.getBoundingClientRect().height >= 44, `${view} ${actualWidth}px输入触摸高度小于44px`);
        }
        for (const button of active.querySelectorAll('button')) {
          assert(button.getBoundingClientRect().height >= 44, `${view} ${actualWidth}px按钮高度小于44px`);
        }
        const table = appNode(fixture, view === 'edit' ? '#edit-records' : '#preview-content .records-table').closest('.table-scroll');
        if (view === 'edit') {
          assert(table.scrollWidth > table.clientWidth, `${view} ${actualWidth}px编辑宽表应在自身容器横向滚动`);
        } else {
          const frame = appNode(fixture, '#preview-frame').getBoundingClientRect();
          const sheet = appNode(fixture, '#preview-content').getBoundingClientRect();
          assert(sheet.width > 0 && sheet.right <= actualWidth + 1, '整张预览应适配视口');
          assert(sheet.bottom <= frame.bottom + 1, '预览高度必须包含全部内容');
          for (const selector of ['.records-table', '.months-table']) {
            const bounds = appNode(fixture, `#preview-content ${selector}`).getBoundingClientRect();
            assert(bounds.width > 0 && bounds.left >= frame.left - 1 && bounds.right <= frame.right + 1, `${actualWidth}px ${selector}不能裁切列`);
          }
          const cells = appNode(fixture, '#preview-content .records-table tbody tr').children;
          equal(cells.length, 9, '预览明细必须保留9列');
          for (const cell of cells) {
            const bounds = cell.getBoundingClientRect();
            assert(bounds.width > 0 && bounds.left >= frame.left - 1 && bounds.right <= frame.right + 1, '九列须全部适配可见');
          }
          const seals = appNode(fixture, '#preview-content .reference-seals');
          const images = [...seals.querySelectorAll('img')];
          equal(images.length, 2, '每种预览视口须包含两枚印章');
          for (const node of [seals, ...images]) {
            const bounds = node.getBoundingClientRect();
            assert(bounds.width > 0 && bounds.height > 0, `${actualWidth}px印章区域不可隐藏或折叠`);
            assert(bounds.left >= frame.left - 1 && bounds.right <= frame.right + 1, `${actualWidth}px印章区域不能横向裁切`);
            assert(bounds.top >= sheet.top - 1 && bounds.bottom <= sheet.bottom + 1, `${actualWidth}px预览正文必须包含印章底部`);
            assert(bounds.bottom <= frame.bottom + 1, `${actualWidth}px预览容器必须包含印章底部`);
          }
        }
        const heading = appNode(fixture, '.page-header h1');
        const bounds = heading.getBoundingClientRect();
        equal(heading.textContent, view === 'preview' ? '社保参保证明' : '参保信息预览（模拟·非官方）');
        const simulationLabel = appNode(fixture, '.page-header .simulation-label');
        if (view === 'preview') {
          equal(simulationLabel.textContent, '');
          equal(simulationLabel.getBoundingClientRect().width, 0, '预览不应显示模拟括号行');
          equal(simulationLabel.getBoundingClientRect().height, 0, '预览不应保留模拟括号空行');
        } else {
          equal(simulationLabel.textContent, '（模拟·非官方）');
          assert(simulationLabel.getBoundingClientRect().width > 0 && simulationLabel.getBoundingClientRect().height > 0, '编辑页仍显示模拟用途');
        }
        assert(heading.getAttribute('aria-label')?.includes('模拟·非官方'));
        assert(fixture.doc.title.includes('模拟·非官方'));
        assert(bounds.left >= -0.5 && bounds.right <= actualWidth + 0.5, `${view} ${actualWidth}px标题超出横向视口`);
        assert(bounds.top >= -0.5 && bounds.bottom <= viewport.height, `${view} ${actualWidth}px标题超出纵向视口`);
        assert(heading.scrollWidth <= heading.clientWidth && heading.scrollHeight <= heading.clientHeight, `${view} ${actualWidth}px标题被裁切`);
        measurements.push({ view, width: viewport.width, height: viewport.height, actualWidth,
          pageWidth: root.scrollWidth, viewportWidth: root.clientWidth,
          tableWidth: table.scrollWidth, tableViewportWidth: table.clientWidth });
      }
    }
    appNode(fixture, '#back-to-edit').click();
    assertView(fixture, 'edit');
    equal(appNode(fixture, '.page-header h1').textContent, '参保信息预览（模拟·非官方）', '返回编辑须恢复原模拟标题');
    const restoredLabel = appNode(fixture, '.page-header .simulation-label');
    equal(restoredLabel.textContent, '（模拟·非官方）');
    assert(restoredLabel.getBoundingClientRect().width > 0 && restoredLabel.getBoundingClientRect().height > 0, '返回编辑须恢复可见模拟说明');
    deepEqual([...fixture.doc.querySelectorAll('#edit-form input, #edit-form textarea')]
      .map(input => [input.getAttribute('aria-label'), input.type, input.value]), editorBefore, '预览返回后编辑字段与数值不得改变');
    deepEqual(appRecordRows(fixture).map(row => row.dataset.recordId), idsBefore, '预览返回后独立ID不得改变');
    const restoredInput = appNode(fixture, '#edit-records input');
    assert(parseFloat(fixture.win.getComputedStyle(restoredInput).fontSize) >= 16 && restoredInput.getBoundingClientRect().height >= 44, '整页缩放不可影响编辑输入');
    return measurements;
  }));
}

run()
  .catch(error => test('P01', '测试程序完整执行', () => { throw error; }))
  .finally(() => { results.completed = true; });
})();
