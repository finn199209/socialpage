(function () {
'use strict';
const { CONFIG, validateModel } = window.SocialInsuranceDemo;

function loadData(storage) {
  try {
    const target = storage === undefined ? window.localStorage : storage;
    const raw = target.getItem(CONFIG.dataKey);
    if (raw === null) return { status: 'missing', data: null, error: '' };
    let model;
    try {
      model = JSON.parse(raw);
    } catch {
      return { status: 'error', data: null, error: '已保存的数据无法解析，未修改原数据。' };
    }
    const errors = validateModel(model);
    if (errors.length > 0) {
      return { status: 'error', data: null, error: `已保存的数据校验失败，未修改原数据。${errors.join(' ')}` };
    }
    return { status: 'ok', data: model, error: '' };
  } catch {
    return { status: 'error', data: null, error: '无法读取本地数据，请检查浏览器存储设置；未修改原数据。' };
  }
}

function saveData(model, storage) {
  const errors = validateModel(model);
  if (errors.length > 0) return { ok: false, error: `数据校验失败，未保存。${errors.join(' ')}` };
  try {
    const target = storage === undefined ? window.localStorage : storage;
    target.setItem(CONFIG.dataKey, JSON.stringify(model));
    return { ok: true, error: '' };
  } catch {
    return { ok: false, error: '本地数据保存失败，请检查浏览器存储空间与权限。当前编辑内容已保留。' };
  }
}
Object.assign(window.SocialInsuranceDemo, { loadData, saveData });
})();
