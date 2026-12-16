// Progressive enhancement only. The site works without this file.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
// Fill datetime-local inputs with the next top of the hour so admins are not typing from blank.
document.querySelectorAll('input[type="datetime-local"]').forEach((el) => {
  if (el.value) return;
  const d = new Date(); d.setUTCMinutes(0, 0, 0); d.setUTCHours(d.getUTCHours() + 1);
  el.value = d.toISOString().slice(0, 16);
});
// Confirm before leaving a half-written post.
document.querySelectorAll('form textarea').forEach((ta) => {
  let dirty = false;
  ta.addEventListener('input', () => { dirty = ta.value.trim().length > 20; });
  ta.form.addEventListener('submit', () => { dirty = false; });
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
});
