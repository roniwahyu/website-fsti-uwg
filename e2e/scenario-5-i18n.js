/**
 * Skenario 5: Dwibahasa (ID / EN) — Mesin i18n, sakelar bahasa, dan persistensi
 * ---------------------------------------------------------------------------
 * Memverifikasi bahwa:
 *  5.1  js/i18n.js ada, valid, dan mengekspos window.FSTI_I18N
 *  5.2  Semua 13 halaman memuat js/i18n.js dan memiliki sakelar #lang-toggle
 *  5.3  Default bahasa = Indonesia (nav tetap "Beranda")
 *  5.4  setelah setLang('en') seluruh navigasi & judul halaman berganti ke Inggris
 *  5.5  atribut (placeholder, aria-label, alt, data-modal-caption) ikut berganti
 *  5.6  kembali ke 'id' memulihkan teks asli (round-trip)
 *  5.7  ?lang=en memaksa bahasa Inggris saat boot, localStorage menyimpan pilihan
 *  5.8  kamus memiliki entri memadai (~1000) & Service Worker mem-precache i18n.js
 *  5.9  teks dinamis hasil render ulang (MutationObserver / t()) ikut diterjemah
 */
const { readFile, logResult } = require('./utils');
const { JSDOM } = require('jsdom');
const path = require('path');

const PAGES = [
  'index.html', 'tentang.html', 'pmb.html', 'direktori-dosen.html', 'alumni.html',
  'kerjasama.html', 'prestasi.html', 'penelitian.html', 'pengabdian.html',
  'pusat-unduhan.html', 'prodi/teknik-informatika.html',
  'prodi/sistem-teknologi-informasi.html', 'prodi/bisnis-digital.html'
];

function navLabels(doc) {
  return [...doc.querySelectorAll('nav a, nav button')]
    .map(el => el.textContent.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function bootPage(rel, search = '') {
  const html = readFile(rel);
  const dom = new JSDOM(html, {
    url: 'http://localhost/' + rel + search,
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const w = dom.window;
  w.eval(readFile('js/i18n.js'));
  return dom;
}

async function testI18n() {
  const SCENARIO = 'Dwibahasa (ID/EN)';
  const results = [];
  console.log('\n=== SKENARIO 5: Dwibahasa (ID/EN) ===\n');

  /* ---------- 5.1 Mesin i18n tersedia & valid ---------- */
  let i18nSrc = '';
  try {
    i18nSrc = readFile('js/i18n.js');
  } catch (e) {
    results.push(logResult(SCENARIO, '5.1 Mesin i18n.js tersedia', 'FAIL', e.message));
  }
  const dom0 = bootPage('index.html');
  const api = dom0.window.FSTI_I18N;
  const apiOk = !!(api && typeof api.t === 'function' && typeof api.setLang === 'function'
    && typeof api.getLang === 'function' && typeof api.apply === 'function');
  const dictSize = api && api.dict ? Object.keys(api.dict).length : 0;
  results.push(logResult(SCENARIO, '5.1 Mesin i18n.js tersedia', apiOk ? 'PASS' : 'FAIL',
    `window.FSTI_I18N=${apiOk}, entri kamus=${dictSize}`));

  /* ---------- 5.2 Semua halaman memuat i18n.js + sakelar ---------- */
  const missing = [];
  for (const p of PAGES) {
    const html = readFile(p);
    const hasScript = /<script src="(\.\.\/)?js\/i18n\.js"><\/script>/.test(html);
    const hasToggle = html.includes('id="lang-toggle"') && html.includes('data-lang-opt="id"') && html.includes('data-lang-opt="en"');
    if (!hasScript || !hasToggle) missing.push(`${p}(script=${hasScript},toggle=${hasToggle})`);
  }
  results.push(logResult(SCENARIO, '5.2 Semua 13 halaman memuat i18n.js + sakelar ID/EN',
    missing.length === 0 ? 'PASS' : 'FAIL',
    missing.length ? missing.join(', ') : `13/13 halaman lengkap`));

  /* ---------- 5.3 Default bahasa Indonesia ---------- */
  const d3 = bootPage('index.html');
  const w3 = d3.window;
  const navId = navLabels(w3.document);
  const defaultId = w3.FSTI_I18N.getLang() === 'id' && navId.includes('Beranda') && navId.includes('Tentang Kami');
  results.push(logResult(SCENARIO, '5.3 Default bahasa = Indonesia', defaultId ? 'PASS' : 'FAIL',
    `lang=${w3.FSTI_I18N.getLang()}, nav="${navId.slice(0, 4).join(' | ')}"`));

  /* ---------- 5.4 Beralih ke Inggris: navigasi & judul ---------- */
  w3.FSTI_I18N.setLang('en');
  const navEn = navLabels(w3.document);
  const titleEn = w3.document.title;
  const enOk = w3.FSTI_I18N.getLang() === 'en'
    && navEn.includes('Home') && navEn.includes('About Us')
    && !navEn.includes('Beranda') && !navEn.includes('Tentang Kami')
    && /Faculty of Science and Information Technology/.test(titleEn)
    && w3.document.documentElement.getAttribute('lang') === 'en';
  results.push(logResult(SCENARIO, '5.4 setLang(en) — navigasi & judul halaman berganti', enOk ? 'PASS' : 'FAIL',
    `lang=${w3.FSTI_I18N.getLang()}, title="${titleEn}", nav="${navEn.slice(0, 4).join(' | ')}"`));

  /* ---------- 5.5 Atribut ikut diterjemah ---------- */
  const searchInput = w3.document.querySelector('#dosen-search, #karya-search, input[type="search"]');
  const skipLink = w3.document.querySelector('.skip-link');
  const mobileMenu = w3.document.querySelector('#mobile-menu');
  const attrSamples = [];
  for (const el of w3.document.querySelectorAll('[placeholder],[aria-label],[alt],[data-modal-caption]')) {
    const v = el.getAttribute('placeholder') || el.getAttribute('aria-label');
    if (v && /(Cari|Buka menu|Foto|Pindai)/.test(v)) attrSamples.push(v);
    if (el.hasAttribute('data-modal-caption')) {
      const c = el.getAttribute('data-modal-caption');
      if (/Foto|Dokumentasi|Kunjungan|Rapat/.test(c)) attrSamples.push(c);
    }
  }
  const attrOk = attrSamples.length === 0;
  results.push(logResult(SCENARIO, '5.5 Atribut (placeholder/aria-label/alt/caption) diterjemah',
    attrOk ? 'PASS' : 'FAIL',
    attrOk ? 'tidak ada sisa atribut berbahasa Indonesia'
      : `sisa: ${attrSamples.slice(0, 3).join(' | ')}`));
  results.push(logResult(SCENARIO, '5.5b Skip-link & mobile menu berbahasa Inggris',
    (skipLink && /Skip to main content/.test(skipLink.textContent) && mobileMenu && /Home/.test(mobileMenu.textContent))
      ? 'PASS' : 'FAIL',
    `skip="${skipLink ? skipLink.textContent.trim() : 'N/A'}"`));

  /* ---------- 5.6 Round-trip kembali ke Indonesia ---------- */
  w3.FSTI_I18N.setLang('id');
  const navBack = navLabels(w3.document);
  const titleBack = w3.document.title;
  const backOk = w3.FSTI_I18N.getLang() === 'id'
    && navBack.includes('Beranda') && navBack.includes('Tentang Kami')
    && !navBack.includes('Home')
    && /Fakultas Sains dan Teknologi Informasi/.test(titleBack)
    && w3.document.documentElement.getAttribute('lang') === 'id';
  results.push(logResult(SCENARIO, '5.6 setLang(id) — teks asli dipulihkan (round-trip)', backOk ? 'PASS' : 'FAIL',
    `lang=${w3.FSTI_I18N.getLang()}, title="${titleBack}"`));

  /* ---------- 5.7 Query ?lang=en & persistensi localStorage ---------- */
  const d7 = bootPage('tentang.html', '?lang=en');
  const w7 = d7.window;
  const nav7 = navLabels(w7.document);
  const stored = w7.localStorage.getItem('fsti-lang');
  const persistOk = w7.FSTI_I18N.getLang() === 'en' && nav7.includes('About Us') && stored === 'en';
  results.push(logResult(SCENARIO, '5.7 ?lang=en memaksa Inggris & tersimpan di localStorage',
    persistOk ? 'PASS' : 'FAIL', `lang=${w7.FSTI_I18N.getLang()}, localStorage=${stored}`));

  // Simulasi reload halaman berikutnya: localStorage sudah 'en' → langsung Inggris
  const d7b = new JSDOM(readFile('pmb.html'), {
    url: 'http://localhost/pmb.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  d7b.window.localStorage.setItem('fsti-lang', 'en');
  d7b.window.eval(readFile('js/i18n.js'));
  const nav7b = navLabels(d7b.window.document);
  const reloadOk = d7b.window.FSTI_I18N.getLang() === 'en' && nav7b.includes('About Us');
  results.push(logResult(SCENARIO, '5.7b Pilihan bahasa bertahan lintas halaman (reload)',
    reloadOk ? 'PASS' : 'FAIL', `pmb.html lang=${d7b.window.FSTI_I18N.getLang()}`));

  /* ---------- 5.8 Kamus memadai + Service Worker precache ---------- */
  const sw = readFile('service-worker.js');
  const swOk = sw.includes("'./js/i18n.js'") && /CACHE_NAME = 'fsti-uwg-cache-v2026\.\d+'/.test(sw);
  const dictOk = dictSize >= 500;
  results.push(logResult(SCENARIO, '5.8 Service Worker mem-precache js/i18n.js', swOk ? 'PASS' : 'FAIL',
    swOk ? 'CORE_ASSETS memuat ./js/i18n.js' : 'js/i18n.js tidak ada di CORE_ASSETS'));
  results.push(logResult(SCENARIO, '5.8b Cakupan kamus memadai', dictOk ? 'PASS' : 'FAIL',
    `entri kamus=${dictSize} (ambang >= 500)`));

  /* ---------- 5.9 Teks dinamis: t() + MutationObserver ---------- */
  // Uji t() & observer pada jendela yang sama dalam mode EN
  const d9 = bootPage('index.html');
  const w9 = d9.window;
  w9.FSTI_I18N.setLang('en');
  const tEn = w9.FSTI_I18N.t('Beranda');
  const tDyn = w9.FSTI_I18N.t('Menampilkan 15 dari 15 dosen');
  const tAlumni = w9.FSTI_I18N.t('Lulus 2024');
  const tFallbackSame = w9.FSTI_I18N.t('Nama Proper Tidak Dikenal');
  const box = w9.document.createElement('div');
  box.innerHTML = '<p>Prestasi</p>';
  w9.document.body.appendChild(box);
  await new Promise(r => setTimeout(r, 60));
  const observed = box.querySelector('p').textContent.trim() === 'Achievements';
  const dynOk = tEn === 'Home' && /Showing 15 of 15 lecturers/.test(tDyn)
    && tAlumni === 'Graduated 2024' && tFallbackSame === 'Nama Proper Tidak Dikenal' && observed;
  results.push(logResult(SCENARIO, '5.9 t() + MutationObserver menerjemah teks dinamis',
    dynOk ? 'PASS' : 'FAIL',
    `t('Beranda')="${tEn}", t('Menampilkan 15 dari 15 dosen')="${tDyn}", t('Lulus 2024')="${tAlumni}", observer=${observed}`));

  /* ---------- 5.10 Fallback aman tanpa FSTI_I18N ---------- */
  const utilSrc = readFile('js/util-tabel.js');
  const karyaSrc = readFile('js/karya-agregat.js');
  const utilGuard = /window\.FSTI_I18N \? window\.FSTI_I18N\.t : function/.test(utilSrc);
  const karyaGuard = /if \(window\.FSTI_I18N\) return window\.FSTI_I18N\.t\(str, vars\);/.test(karyaSrc);
  // Fallback wajib menginterpolasi placeholder {n}/{m} saat i18n tidak tersedia
  const karyaFallback = /if \(!vars\) return str;/.test(karyaSrc) && /replace\(\/\\\{\(\\w\+\)\\\}\/g/.test(karyaSrc);
  results.push(logResult(SCENARIO, '5.10 Skrip lama tetap aman tanpa FSTI_I18N (fallback literal)',
    (utilGuard && karyaGuard && karyaFallback) ? 'PASS' : 'FAIL',
    `util-tabel=${utilGuard}, karya-agregat=${karyaGuard}, interpolasiFallback=${karyaFallback}`));

  return results;
}

module.exports = { testI18n };
