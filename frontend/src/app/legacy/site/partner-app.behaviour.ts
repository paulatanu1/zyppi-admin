// @ts-nocheck: ported as-is from the Astro PartnerApp component.
/** Fills the release card (version, size, SHA-256) from config/appReleases. */
export function initPartnerApp(app: "seller" | "rider"): void {

  // Live release details from config/appReleases (public read). Values are
  // written with textContent only; nothing from the response becomes HTML.
  (function () {
    var URL = 'https://firestore.googleapis.com/v1/projects/zippy-app-2024/databases/(default)/documents/config/appReleases';
    var HEX = /^[0-9a-f]{64}$/;
    var el = function (id) { return document.getElementById(id); };
    var bn = function () { return document.documentElement.lang === 'bn'; };

    // Firestore REST value → plain JS value.
    function val(f) {
      if (!f || typeof f !== 'object') return null;
      if ('stringValue' in f) return f.stringValue;
      if ('integerValue' in f) return Number(f.integerValue);
      if ('doubleValue' in f) return Number(f.doubleValue);
      if ('booleanValue' in f) return f.booleanValue;
      if ('timestampValue' in f) return f.timestampValue;
      if ('mapValue' in f) {
        var out = {}, m = (f.mapValue && f.mapValue.fields) || {};
        for (var k in m) out[k] = val(m[k]);
        return out;
      }
      return null;
    }

    // Static text that follows the language switch (site.ts reads data-en / data-bn).
    function setBilingual(node, en, bnText) {
      if (!node) return;
      node.setAttribute('data-en', en);
      node.setAttribute('data-bn', bnText);
      node.textContent = bn() ? bnText : en;
    }
    // Live values: plain text, no longer swapped by the language switch.
    function setValue(id, text) {
      var node = el(id);
      if (!node) return;
      node.removeAttribute('data-en');
      node.removeAttribute('data-bn');
      node.textContent = text;
    }

    function fail() {
      setValue('pa-version', '—');
      var s = el('pa-status');
      if (s) { setBilingual(s, 'See the latest version in the app.', 'সর্বশেষ সংস্করণ অ্যাপে দেখুন।'); s.hidden = false; }
    }

    function show(r) {
      setValue('pa-version', r.latestVersionName + ' (build ' + r.latestVersionCode + ')');
      setValue('pa-size', (r.sizeBytes / 1048576).toFixed(1) + ' MB');
      var d = r.publishedAt ? new Date(r.publishedAt) : null;
      setValue('pa-date', d && !isNaN(d.getTime())
        ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
        : '—');
      setValue('pa-sha', r.sha256);
      setValue('pa-cert', r.certSha256);
      // Notes follow the site language: Bengali when the page is Bengali and
      // releaseNotes.bn is filled, otherwise English (QA W-1).
      var note = function (k) {
        var n = r.releaseNotes && r.releaseNotes[k];
        return typeof n === 'string' ? n.trim() : '';
      };
      var notesEn = note('en'), notesBn = note('bn');
      if (notesEn || notesBn) {
        setBilingual(el('pa-notes'),
          notesEn || 'See the latest version in the app.',
          notesBn || notesEn || 'সর্বশেষ সংস্করণ অ্যাপে দেখুন।');
      }
    }

    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
    fetch(URL, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (res) { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
      .then(function (doc) {
        var r = val(doc && doc.fields && doc.fields[app]);
        var ok = r && typeof r === 'object'
          && typeof r.latestVersionName === 'string' && r.latestVersionName
          && typeof r.latestVersionCode === 'number' && r.latestVersionCode > 0
          && typeof r.sizeBytes === 'number' && r.sizeBytes > 0
          && typeof r.sha256 === 'string' && HEX.test(r.sha256)
          && typeof r.certSha256 === 'string' && HEX.test(r.certSha256);
        if (ok) show(r); else fail();
      })
      .catch(fail)
      .then(function () { clearTimeout(timer); });
  })();
}
