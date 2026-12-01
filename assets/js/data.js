(function () {
'use strict';
const { CONFIG, generatePeriods, localDateString, validateModel } = window.SocialInsuranceDemo;

function emptyRecord(id, period) {
  return {
    id,
    period,
    unitCode: '',
    pension: null,
    medical: null,
    medicalTier: '',
    maternity: null,
    maternityType: '',
    injury: null,
    unemployment: null,
  };
}

function cloneData(model) {
  return JSON.parse(JSON.stringify(model));
}

function createDefaultData(queryDate = localDateString()) {
  const defaults = cloneData(CONFIG.defaults);
  const model = {
    schemaVersion: CONFIG.schemaVersion,
    queryDate,
    person: defaults.person,
    months: defaults.months,
    records: generatePeriods(queryDate).map(period => emptyRecord(`default-${period}`, period)),
    notes: defaults.notes,
    referenceId: defaults.referenceId,
    units: defaults.units,
  };
  if (!Array.isArray(CONFIG.recordSeeds)) throw new Error('虚构种子记录配置须为数组。');
  for (const seed of CONFIG.recordSeeds) {
    if (seed === null || typeof seed !== 'object' || Array.isArray(seed)) {
      throw new Error('虚构种子记录配置无效。');
    }
    model.records.push({ ...emptyRecord(seed.id, seed.period), ...cloneData(seed) });
  }
  const errors = validateModel(model);
  if (errors.length > 0) throw new Error(`默认数据配置无效：${errors.join(' ')}`);
  return model;
}
Object.assign(window.SocialInsuranceDemo, { cloneData, createDefaultData });
})();
