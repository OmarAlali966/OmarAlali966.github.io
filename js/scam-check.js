// js/scam-check.js
// Front end for the Scam Checker. Sends the pasted text to /api/scam-check
// and renders the report. Screenshots are read on the user's own device with
// Tesseract.js (OCR); only the extracted text is sent, never the image.
(function () {
  'use strict';

  var TESSERACT_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

  function apiBase() {
    var h = location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || /\.vercel\.app$/.test(h)) return '';
    try {
      var ep = window.SITE_CONFIG && window.SITE_CONFIG.osr && window.SITE_CONFIG.osr.apiEndpoint;
      if (ep) return ep.replace(/\/api\/chat\/?$/, '');
    } catch (e) {}
    return 'https://omar-alali966-github-io.vercel.app';
  }

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var MODES = {
    url: { label: 'Paste the website address', hint: 'Tip: you can paste a link even if it starts with hxxp or uses [.] instead of dots.' },
    email: { label: 'Paste the whole email', hint: 'Best result: open the email, choose "Show original" (Gmail) or "View source" (Outlook), and paste all of it. That lets us check SPF, DKIM and DMARC.', placeholder: 'From: PayPal Service <service@paypa1-support.com>\nSubject: Your account has been limited\n\nDear Customer, we noticed unusual activity...' },
    message: { label: 'Paste the text message', hint: 'Works for SMS, WhatsApp, Instagram, Telegram and LinkedIn messages. Include any links.', placeholder: 'USPS: Your package is on hold due to an incomplete address. Update within 24 hours: usps-redelivery.top/track' },
    phone: { label: 'Type the phone number', hint: 'Pick where the number is from, or type it with + and the country code. Works for calls, texts and WhatsApp numbers. We never show who owns a number.' },
    image: { label: 'Upload a screenshot', hint: 'We read the text in the picture on your device, then check it. You can fix the text before checking.' }
  };

  var EXAMPLES = {
    url: [['Look-alike', 'paypa1.com/signin'], ['Real site', 'https://www.paypal.com']],
    email: [['Fake PayPal', 'From: "PayPal Security" <paypal.alerts.team@gmail.com>\nReply-To: support-desk@outlook.com\nSubject: Action required: your account is limited\n\nDear Customer,\n\nWe noticed unusual sign-in activity. Your account has been suspended until you verify your account information within 24 hours.\n\nClick here to restore access: http://paypal.com-account-restore.top/login\n\nPayPal Security Team']],
    phone: [['One-ring scam', '(876) 555-2211'], ['Spoofed caller ID', '123-456-7890'], ['Premium number', '+882 1234 5678']],
    message: [['Toll scam', 'SunPass: You have an unpaid toll balance of $4.35. To avoid a late fee of $50 pay within 12 hours: sunpass-tollpay.xyz/pay'], ['Fake job', 'Hi! I am a recruiter from Amazon. We have a remote part-time job, earn $300 per day, no experience needed. Contact me on Telegram @hr_amz_jobs'], ['Normal text', 'Hey, are we still on for lunch tomorrow at 1? I can pick you up.']]
  };

  var mode = 'url';
  var ocrType = null;

  function setMode(m) {
    mode = m;
    document.querySelectorAll('.sc-tabs .ti-chip').forEach(function (b) {
      var on = b.getAttribute('data-type') === m;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('scLabel').textContent = MODES[m].label;
    $('scHint').textContent = MODES[m].hint;
    $('scUrl').hidden = m !== 'url';
    $('scPhoneRow').hidden = m !== 'phone';
    $('scText').hidden = m === 'url' || m === 'phone' || (m === 'image' && !$('scText').value);
    $('scDrop').hidden = m !== 'image';
    $('scArabicWrap').hidden = m !== 'image';
    $('scLabel').setAttribute('for', m === 'url' ? 'scUrl' : m === 'phone' ? 'scPhone' : 'scText');
    if (m !== 'image') { $('scText').placeholder = MODES[m].placeholder || ''; ocrType = null; }
    else $('scText').placeholder = 'The text from your screenshot will appear here.';
    renderExamples();
    $('scResult').hidden = true;
    hideStatus();
  }

  function renderExamples() {
    var box = $('scExamples');
    var list = EXAMPLES[mode] || [];
    box.hidden = !list.length;
    box.innerHTML = '<span>Try an example:</span>' + list.map(function (e, i) {
      return '<button type="button" class="sc-example" data-i="' + i + '">' + esc(e[0]) + '</button>';
    }).join('');
  }

  function showStatus(html, isError) {
    var s = $('scStatus');
    s.innerHTML = html;
    s.className = 'sc-status' + (isError ? ' sc-status-error' : '');
    s.hidden = false;
  }
  function hideStatus() { $('scStatus').hidden = true; }

  // ---------- OCR

  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = TESSERACT_SRC;
      s.crossOrigin = 'anonymous';
      s.onload = function () { resolve(window.Tesseract); };
      s.onerror = function () { reject(new Error('Could not load the text reader. Check your connection.')); };
      document.head.appendChild(s);
    });
  }

  function guessType(text) {
    var t = text.trim();
    if (/^(from|to|subject|date|reply-to)\s*:/im.test(t) || /\bsubject\s*:/i.test(t)) return 'email';
    if (/^\S+$/.test(t) && /\.[a-z]{2,}/i.test(t)) return 'url';
    if (/^[+\d\s().-]{7,22}$/.test(t) && t.replace(/\D/g, '').length >= 7) return 'phone';
    return 'message';
  }

  function handleImage(file) {
    if (!file || !/^image\//.test(file.type)) { showStatus('Please choose an image file (PNG, JPG, HEIC screenshot).', true); return; }
    if (file.size > 15 * 1024 * 1024) { showStatus('That image is too large (max 15 MB).', true); return; }
    var prev = $('scPreview');
    prev.src = URL.createObjectURL(file);
    prev.hidden = false;
    $('scDropInner').hidden = true;
    $('scResult').hidden = true;
    showStatus('<span class="sc-spinner"></span> Reading the text in your screenshot&hellip; <span id="scOcrPct"></span>');
    var lang = $('scArabic').checked ? 'eng+ara' : 'eng';
    loadTesseract().then(function (T) {
      return T.recognize(file, lang, {
        logger: function (m) {
          if (m.status === 'recognizing text' && $('scOcrPct')) $('scOcrPct').textContent = Math.round(m.progress * 100) + '%';
        }
      });
    }).then(function (r) {
      var text = (r.data && r.data.text || '').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) { showStatus('No text found in that image. Try a clearer screenshot, or paste the text instead.', true); return; }
      $('scText').value = text;
      $('scText').hidden = false;
      ocrType = guessType(text);
      showStatus('Text found. It looks like ' + (ocrType === 'url' ? 'a link' : ocrType === 'email' ? 'an email' : 'a message') + '. Fix any wrong letters (especially in links), then press <strong>Check It</strong>.');
    }).catch(function (e) {
      showStatus(esc(e.message || 'Could not read the image.'), true);
    });
  }

  // ---------- API

  function submit(e) {
    if (e) e.preventDefault();
    var text = mode === 'url' ? $('scUrl').value : mode === 'phone' ? $('scPhone').value : $('scText').value;
    text = (text || '').trim();
    if (!text) { showStatus(mode === 'image' ? 'Add a screenshot first.' : 'Paste something to check first.', true); return; }
    var type = mode === 'image' ? (ocrType || guessType(text)) : mode;
    var btn = $('scSubmit');
    btn.disabled = true;
    btn.querySelector('span').textContent = 'Checking…';
    $('scResult').hidden = true;
    showStatus('<span class="sc-spinner"></span> Checking domain records, the live page and blocklists&hellip;');
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 30000);
    fetch(apiBase() + '/api/scam-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: type, text: text, region: mode === 'phone' ? $('scRegion').value : (/^\+|^00/.test(text) ? 'INTL' : 'US') }),
      signal: ctrl.signal
    }).then(function (r) { return r.json(); }).then(function (rep) {
      if (!rep.ok) throw new Error(rep.error || 'Something went wrong.');
      hideStatus();
      render(rep);
    }).catch(function (err) {
      showStatus(esc(err.name === 'AbortError' ? 'The check took too long. Please try again.' : (err.message || 'Could not reach the checker.')), true);
    }).then(function () {
      clearTimeout(timer);
      btn.disabled = false;
      btn.querySelector('span').textContent = 'Check It';
    });
  }

  // ---------- render

  var SEV_LABEL = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', info: 'Info', good: 'Good sign' };
  var SEV_CLASS = { critical: 'ti-sev-critical', high: 'ti-sev-high', medium: 'ti-sev-medium', low: 'ti-sev-low', info: 'ti-sev-informational', good: 'sc-sev-good' };

  function gauge(score, verdict) {
    var r = 52, c = 2 * Math.PI * r, off = c * (1 - score / 100);
    return '<div class="sc-gauge sc-' + verdict + '"><svg viewBox="0 0 120 120" aria-hidden="true">' +
      '<circle cx="60" cy="60" r="' + r + '" class="sc-gauge-bg"/>' +
      '<circle cx="60" cy="60" r="' + r + '" class="sc-gauge-fg" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + c.toFixed(1) + '" data-off="' + off.toFixed(1) + '"/>' +
      '</svg><div class="sc-gauge-num"><strong>' + score + '</strong><span>risk</span></div></div>';
  }

  function render(rep) {
    var out = [];
    var typeName = { url: 'link', email: 'email', message: 'message', phone: 'number' }[rep.type];
    out.push('<div class="cyber-panel sc-verdict sc-' + rep.verdict + '">' +
      '<span class="corner corner-tl"></span><span class="corner corner-tr"></span><span class="corner corner-bl"></span><span class="corner corner-br"></span>' +
      gauge(rep.score, rep.verdict) +
      '<div class="sc-verdict-text"><span class="kicker">Result for this ' + typeName + '</span>' +
      '<h2>' + esc(rep.verdictLabel) + '</h2><p>' + esc(rep.summary) + '</p></div></div>');

    var bad = rep.findings.filter(function (f) { return f.severity !== 'good' && f.severity !== 'info'; });
    var good = rep.findings.filter(function (f) { return f.severity === 'good' || f.severity === 'info'; });

    out.push('<div class="sc-grid">');
    out.push('<div class="sc-col">');
    out.push('<h3 class="sc-h">' + (bad.length ? 'Red flags found (' + bad.length + ')' : 'No red flags found') + '</h3>');
    if (!bad.length) out.push('<p class="sc-muted">None of our checks found a warning sign.</p>');
    out.push('<ul class="sc-findings">' + bad.concat(good).map(function (f) {
      return '<li class="sc-finding sc-f-' + f.severity + '"><span class="ti-badge ' + SEV_CLASS[f.severity] + '">' + SEV_LABEL[f.severity] + '</span>' +
        '<div><strong>' + esc(f.title) + '</strong><p>' + esc(f.detail) + '</p>' +
        (f.evidence ? '<p class="sc-evidence">Found: &ldquo;' + esc(f.evidence) + '&rdquo;</p>' : '') +
        (f.source ? '<p class="sc-evidence">Source: ' + esc(f.source) + '</p>' : '') + '</div></li>';
    }).join('') + '</ul>');

    out.push('<h3 class="sc-h">What to do</h3><ul class="sc-advice">' + rep.advice.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>');
    out.push('</div>');

    out.push('<div class="sc-col">');
    if (rep.urls && rep.urls.length) {
      out.push('<h3 class="sc-h">Link details</h3>');
      rep.urls.slice(0, 5).forEach(function (u) {
        var rows = [['Domain', u.domain]];
        if (u.ageDays != null) rows.push(['Domain age', ageText(u.ageDays) + (u.registered ? ' (since ' + u.registered.slice(0, 10) + ')' : '')]);
        if (u.registrar) rows.push(['Registrar', u.registrar]);
        if (u.finalUrl && u.finalUrl !== u.url) rows.push(['Really goes to', u.finalUrl]);
        if (u.pageTitle) rows.push(['Page title', u.pageTitle]);
        if (u.virustotal) rows.push(['VirusTotal', u.virustotal.urlMalicious + ' / ' + (u.virustotal.engines || '?') + ' engines flag it']);
        out.push('<div class="sc-card"><div class="sc-card-url">' + esc(u.url) + '</div><dl>' +
          rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl></div>');
      });
    }
    if (rep.email && rep.email.from) {
      var e = rep.email, rows2 = [['From', (e.from.name ? e.from.name + ' ' : '') + '<' + e.from.address + '>']];
      if (e.auth) rows2.push(['SPF / DKIM / DMARC', e.auth.spf + ' / ' + e.auth.dkim + ' / ' + e.auth.dmarc]);
      if (e.senderAgeDays != null) rows2.push(['Sender domain age', ageText(e.senderAgeDays)]);
      if (!e.hasFullHeaders) rows2.push(['Tip', 'Paste the full original email (with headers) for a stronger check.']);
      out.push('<h3 class="sc-h">Sender details</h3><div class="sc-card"><dl>' +
        rows2.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl></div>');
    }
    if (rep.phone) {
      var ph = rep.phone, prow = [['Number', ph.display], ['Country / region', ph.country], ['Type', ph.type]];
      if (ph.callerName) prow.push(['Caller ID name', ph.callerName]);
      if (ph.possibleNames && ph.possibleNames.length) {
        prow.push(['Possible name', ph.possibleNames.map(function (n) { return n.name + ' (' + n.count + ' site' + (n.count > 1 ? 's' : '') + ')'; }).join(', ')]);
      }
      if (ph.lineType) prow.push(['Line type', ph.lineType]);
      if (ph.carrier) prow.push(['Carrier', ph.carrier]);
      out.push('<h3 class="sc-h">Number details</h3><div class="sc-card"><dl>' +
        prow.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
        '<p class="sc-owner-note">' + (ph.possibleNames && ph.possibleNames.length ? '"Possible name" is what public pages write next to this number. It is not verified, and scammers often borrow real company names. ' : '') +
        'Business caller-ID names are shown. Private people\'s names and people-search sites are never shown, to protect them from stalkers and scammers.</p></div>');
      if (ph.web && ph.web.pages && ph.web.pages.length) {
        out.push('<h3 class="sc-h">What the web says (' + ph.web.total + ' page' + (ph.web.total > 1 ? 's' : '') + ')</h3><ul class="sc-web">' +
          ph.web.pages.map(function (pg) {
            return '<li class="' + (pg.scamWord ? 'sc-web-bad' : '') + '"><a href="' + esc(pg.url) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(pg.title || pg.site) + '</a>' +
              '<span class="sc-web-site">' + esc(pg.site) + (pg.scamWord ? ' · <b>mentions &ldquo;' + esc(pg.scamWord) + '&rdquo;</b>' : '') + '</span>' +
              (pg.snippet ? '<p>' + esc(pg.snippet) + '</p>' : '') + '</li>';
          }).join('') + '</ul>');
      }
      out.push('<h3 class="sc-h">' + (ph.web ? 'Search more yourself' : 'Did other people report it?') + '</h3><div class="sc-links">' +
        (ph.reportLinks || []).map(function (l) { return '<a class="btn btn-secondary sc-link-btn" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + ' &rarr;</a>'; }).join('') + '</div>');
      if (ph.reportPlaces && ph.reportPlaces.length) {
        out.push('<div class="sc-links sc-links-report">' + ph.reportPlaces.map(function (l) { return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + '</a>'; }).join(' · ') + '</div>');
      }
    }
    out.push('<h3 class="sc-h">What we checked</h3><ul class="sc-checks">' + rep.checks.map(function (c) {
      return '<li class="sc-check-' + c.status + '"><span class="sc-dot"></span><div><strong>' + esc(c.name) + '</strong><span>' +
        esc(c.status === 'ran' ? c.note : c.status === 'skipped' ? 'Skipped: ' + c.note : 'Unavailable: ' + c.note) + '</span></div></li>';
    }).join('') + '</ul>');
    out.push('<p class="sc-muted sc-small">Checked in ' + (rep.tookMs / 1000).toFixed(1) + ' s. No tool can be 100% sure. When in doubt, contact the company through its official app or website.</p>');
    out.push('</div></div>');

    var box = $('scResult');
    box.innerHTML = out.join('');
    box.hidden = false;
    requestAnimationFrame(function () {
      var fg = box.querySelector('.sc-gauge-fg');
      if (fg) setTimeout(function () { fg.style.strokeDashoffset = fg.getAttribute('data-off'); }, 60);
    });
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function ageText(d) {
    if (d < 1) return 'less than a day';
    if (d < 60) return d + ' day' + (d === 1 ? '' : 's');
    if (d < 730) return Math.round(d / 30) + ' months';
    return (d / 365).toFixed(1).replace(/\.0$/, '') + ' years';
  }

  // ---------- wire up

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.sc-tabs .ti-chip').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-type')); });
    });
    $('scForm').addEventListener('submit', submit);
    $('scText').addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e); });
    $('scClear').addEventListener('click', function () {
      $('scUrl').value = ''; $('scText').value = ''; $('scPhone').value = ''; ocrType = null;
      $('scPreview').hidden = true; $('scDropInner').hidden = false; $('scFile').value = '';
      $('scResult').hidden = true; hideStatus();
      if (mode === 'image') $('scText').hidden = true;
    });
    $('scExamples').addEventListener('click', function (e) {
      var b = e.target.closest('.sc-example');
      if (!b) return;
      var ex = EXAMPLES[mode][+b.getAttribute('data-i')][1];
      if (mode === 'url') $('scUrl').value = ex;
      else if (mode === 'phone') { $('scPhone').value = ex; $('scRegion').value = /^\+/.test(ex) ? 'INTL' : 'US'; }
      else $('scText').value = ex;
      submit();
    });

    var drop = $('scDrop');
    drop.addEventListener('click', function () { $('scFile').click(); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('scFile').click(); } });
    $('scFile').addEventListener('change', function () { handleImage(this.files[0]); });
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('sc-drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('sc-drag'); }); });
    drop.addEventListener('drop', function (e) { handleImage(e.dataTransfer.files[0]); });
    // Paste an image anywhere on the page
    document.addEventListener('paste', function (e) {
      var items = (e.clipboardData && e.clipboardData.items) || [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image/') === 0) {
          e.preventDefault();
          setMode('image');
          handleImage(items[i].getAsFile());
          return;
        }
      }
    });

    // Deep link: scam-check.html?url=example.com
    var params = new URLSearchParams(location.search);
    var q = params.get('url'), qp = params.get('phone');
    var hashMode = (location.hash || '').replace('#', '');
    setMode(qp ? 'phone' : (MODES[hashMode] ? hashMode : 'url'));
    if (qp) { $('scPhone').value = qp; if (/^\+/.test(qp)) $('scRegion').value = 'INTL'; submit(); }
    else if (q) { $('scUrl').value = q; submit(); }
  });
})();
