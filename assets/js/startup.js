(function () {
  'use strict';
  const api = window.SocialInsuranceDemo = window.SocialInsuranceDemo || {};

  // The form must never fall back to a native GET while scripts are loading
  // or missing. In particular, do not put the password in the address bar.
  document.addEventListener('submit', event => {
    if (api.ready !== true) event.preventDefault();
  }, true);

  // Remove a password query left by an older copy without reading or logging it.
  try {
    const address = new URL(window.location.href);
    if (address.searchParams.has('password')) {
      address.searchParams.delete('password');
      window.history.replaceState(null, '', address.href);
    }
  } catch {
    // Some file browsers restrict history; form submission remains blocked.
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (api.ready === true) return;
    const error = document.getElementById('startup-error');
    if (error) {
      error.textContent = '页面脚本未能加载，请重新打开完整项目中的 index.html，或通过本地 HTTP 地址访问。';
      error.hidden = false;
    }
  }, { once: true });
})();
