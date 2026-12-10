// Apply the saved (or system) theme before Angular boots, to avoid a flash.
(function () {
  var t = null;
  try {
    t = localStorage.getItem('ss-theme');
  } catch (e) {}
  if (t !== 'light' && t !== 'dark') {
    t = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.setAttribute('data-theme', t);
})();
