(function () {
'use strict';
const { CONFIG, MONTH_FIELDS, RECORD_FIELDS } = window.SocialInsuranceDemo;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD_PATTERN = /^\d{4}(0[1-9]|1[0-2])$/;

function localDateString(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error('日期无效。');
  }
  const year = date.getFullYear();
  if (year < 1 || year > 9999) throw new Error('日期年份须为0001至9999。');
  return `${String(year).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isValidDate(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1];
}

function generatePeriods(queryDate, count = 24) {
  if (!isValidDate(queryDate)) throw new Error('查询日期无效。');
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('月份数量须为非负整数。');
  const year = Number(queryDate.slice(0, 4));
  const monthIndex = Number(queryDate.slice(5, 7)) - 1;
  const endIndex = year * 12 + monthIndex - 1;
  const startIndex = endIndex - count + 1;
  if (count > 0 && startIndex < 12) throw new Error('查询日期之前没有足够的有效自然月。');
  return Array.from({ length: count }, (_, offset) => {
    const index = startIndex + offset;
    return `${String(Math.floor(index / 12)).padStart(4, '0')}${String(index % 12 + 1).padStart(2, '0')}`;
  });
}

function parseMoney(value) {
  if (typeof value !== 'string') throw new Error('缴费基数须为十进制金额。');
  const input = value.trim();
  if (input === '') return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(input)) {
    throw new Error('缴费基数须为非负金额，最多保留两位小数。');
  }
  const [whole, decimal = ''] = input.split('.');
  // Concatenating decimal digits avoids floating-point multiplication errors.
  const cents = Number(`${whole}${decimal.padEnd(2, '0')}`);
  if (!Number.isSafeInteger(cents)) throw new Error('缴费基数超出安全整数范围。');
  return cents;
}

function formatMoney(cents) {
  if (cents === null) return '';
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error('金额数据无效。');
  // Split the integer's digits instead of converting large amounts to floats.
  const digits = String(cents).padStart(3, '0');
  const whole = digits.slice(0, -2);
  const fraction = digits.slice(-2);
  return fraction === '00' ? whole : `${whole}.${fraction}`;
}

// Fixed wording transcribed from the reference. Only these display variables
// are editable; the dates and the remaining wording stay exactly as supplied.
function formatReferenceNotes(model) {
  return [
    '备注：1、本《参保证明》可作为参保人在我市参加社会保险的证明。向相关部门提供，查验部门可通过登录',
    `网址：https://sipub.sz.gov.cn/vp/，输入下列验真码（${model.referenceId}）核查，验真码有效期三个月。`,
    '2、“缴费明细”表中带“*”标识的为补缴，表示未在缴费时段当月及时缴纳社保费用，跨月补缴到账。',
    '空行为断缴，表示缴费时段未缴纳社保费。',
    '3、医疗险种“1”为基本医疗保险一档、“2”为基本医疗保险二档、“4”为基本医疗保险三档。',
    '4、生育险种“1”为生育保险、“2”为生育医疗。',
    '5、带“#”特指退役士兵补缴时段。带“&”标识为参保单位申请缓缴社会保险费单位缴费部分的时段。该参保',
    '人带&标志的缴费年月，养老保险在2026年12月前视同到账，工伤保险、失业保险在2026年12月前视同到账。',
    '',
    '6、单位信息：（单位编号）/（单位名称）',
    ...model.units.map(unit => `${unit.code} / ${unit.name}`)
  ].join('\n');
}

function parseMonths(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) {
    throw new Error('累计月数须为非负整数。');
  }
  const months = Number(value.trim());
  if (!Number.isSafeInteger(months)) throw new Error('累计月数超出安全整数范围。');
  return months;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateModel(model) {
  const errors = [];
  if (!isObject(model)) return ['保存数据须为有效对象。'];
  if (model.schemaVersion !== CONFIG.schemaVersion) errors.push('数据版本不受支持。');
  if (!isValidDate(model.queryDate)) errors.push('查询日期无效。');

  if (!isObject(model.person)) {
    errors.push('参保人信息无效。');
  } else {
    for (const [key, label] of [['name', '参保人姓名'], ['idMasked', '有效身份证号码'], ['socialNo', '社保电脑号']]) {
      if (typeof model.person[key] !== 'string') errors.push(`${label}须为字符串。`);
    }
  }

  if (!isObject(model.months)) {
    errors.push('累计月数数据无效。');
  } else {
    for (const { key, label } of MONTH_FIELDS) {
      if (!Number.isSafeInteger(model.months[key]) || model.months[key] < 0) {
        errors.push(`${label}累计月数须为非负安全整数。`);
      }
    }
  }

  if (!Array.isArray(model.records)) {
    errors.push('缴费明细须为数组。');
  } else {
    const ids = new Set();
    model.records.forEach((record, index) => {
      const prefix = `第${index + 1}条缴费明细：`;
      if (!isObject(record)) {
        errors.push(`${prefix}记录无效。`);
        return;
      }
      if (typeof record.id !== 'string' || record.id.trim() === '') {
        errors.push(`${prefix}记录ID须为非空字符串。`);
      } else if (ids.has(record.id)) {
        errors.push(`${prefix}记录ID重复。`);
      } else {
        ids.add(record.id);
      }
      for (const { key, label, type } of RECORD_FIELDS) {
        const value = record[key];
        if (type === 'period') {
          if (typeof value !== 'string' || !PERIOD_PATTERN.test(value) || Number(value.slice(0, 4)) < 1) {
            errors.push(`${prefix}${label}须为合法YYYYMM。`);
          }
        } else if (type === 'money') {
          if (value !== null && (!Number.isSafeInteger(value) || value < 0)) {
            errors.push(`${prefix}${label}须为空值或非负安全整数分。`);
          }
        } else if (typeof value !== 'string') {
          errors.push(`${prefix}${label}须为字符串。`);
        }
      }
    });
  }

  if (typeof model.notes !== 'string') errors.push('普通备注须为字符串。');
  if (typeof model.referenceId !== 'string') errors.push('验真码（模拟）须为字符串。');
  if (!Array.isArray(model.units)) {
    errors.push('单位映射须为数组。');
  } else {
    const codes = new Set();
    model.units.forEach((unit, index) => {
      const prefix = `第${index + 1}组单位映射：`;
      if (!isObject(unit)) {
        errors.push(`${prefix}单位信息无效。`);
        return;
      }
      if (typeof unit.code !== 'string' || unit.code.trim() === '') {
        errors.push(`${prefix}单位编号须为非空字符串。`);
      } else if (codes.has(unit.code)) {
        errors.push(`${prefix}单位编号重复。`);
      } else {
        codes.add(unit.code);
      }
      if (typeof unit.name !== 'string') errors.push(`${prefix}单位名称须为字符串。`);
    });
  }
  return errors;
}

function sortRecords(records) {
  return records.map((record, index) => ({ record, index })).sort((left, right) => {
    if (left.record.period < right.record.period) return -1;
    if (left.record.period > right.record.period) return 1;
    return left.index - right.index;
  }).map(({ record }) => record);
}

function getRangeWarning(queryDate, records) {
  let expected;
  try {
    expected = generatePeriods(queryDate);
  } catch {
    return '查询日期无效或超出可生成的月份范围，请核对日期与缴费明细。';
  }
  const actual = Array.isArray(records) ? [...new Set(records.map(record => record && record.period))].sort() : [];
  if (expected.length === actual.length && expected.every((period, index) => period === actual[index])) return '';
  return `现有缴费明细与查询日期对应的近24个月（${expected[0]}—${expected[expected.length - 1]}）不一致，请核对。修改查询日期不会自动重置明细。`;
}
Object.assign(window.SocialInsuranceDemo, { localDateString, isValidDate, generatePeriods, parseMoney, formatMoney,
  formatReferenceNotes, parseMonths, validateModel, sortRecords, getRangeWarning });
})();
