(function () {
'use strict';
const { CONFIG } = window.SocialInsuranceDemo;

const SESSION_VALUE = 'authenticated';

function checkSession(storage) {
  try {
    const target = storage === undefined ? window.sessionStorage : storage;
    return { authenticated: target.getItem(CONFIG.sessionKey) === SESSION_VALUE, error: '' };
  } catch {
    return { authenticated: false, error: '无法读取演示会话，请检查浏览器存储设置。' };
  }
}

function authenticate(password, storage) {
  if (password !== CONFIG.password) return { ok: false, error: '密码错误，请重试。' };
  try {
    const target = storage === undefined ? window.sessionStorage : storage;
    target.setItem(CONFIG.sessionKey, SESSION_VALUE);
    return { ok: true, error: '' };
  } catch {
    return { ok: false, error: '无法保存演示会话，请检查浏览器存储设置。' };
  }
}
Object.assign(window.SocialInsuranceDemo, { checkSession, authenticate });
})();
