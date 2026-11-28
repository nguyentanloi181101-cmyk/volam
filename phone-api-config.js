// Dia chi HTTPS backend Android; cap nhat khi Quick Tunnel doi URL.
window.MH_PHONE_API = 'https://waters-formation-lying-movies.trycloudflare.com';
function mhPhoneCallable(app, name) {
  const base = window.MH_PHONE_API;
  if (typeof base !== 'string' || !/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(base)) throw Error('Chua cau hinh dia chi may chu Android.');
  return app.functions('us-central1').httpsCallableFromURL(base + '/' + name);
}
