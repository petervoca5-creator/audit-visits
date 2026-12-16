(function () {
  'use strict';

  var KEY = 'audit_db_v1';
  var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var app = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var DB = null;
  var saveTimer = null;

  /* ---------------- helpers ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid(p) { return p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(iso, n) { var p = iso.split('-').map(Number); var d = new Date(p[0], p[1] - 1, p[2] + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fmt(iso) { if (!iso) return '—'; var p = iso.split('-').map(Number); return p[2] + ' ' + MONTHS[p[1] - 1] + ' ' + p[0]; }
  function fmtShort(iso) { if (!iso) return '—'; var p = iso.split('-').map(Number); return p[2] + ' ' + MONTHS[p[1] - 1]; }
  function diffDays(a, b) { var A = new Date(a + 'T00:00:00'), B = new Date(b + 'T00:00:00'); return Math.round((A - B) / 86400000); }
  function monthLabel(d) { return MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.hidden = true; }, 2200);
  }

  /* ---------------- data access ---------------- */
  function dept() { return DB.departments[0]; }
  function roundById(id) { return DB.rounds.filter(function (r) { return r.id === id; })[0] || null; }
  function itemsOf(d) {
    return DB.items.filter(function (i) { return i.deptId === d.id && i.active !== false; })
      .sort(function (a, b) { return a.order - b.order; });
  }
  function resultOf(rid, iid) {
    return DB.results.filter(function (r) { return r.roundId === rid && r.itemId === iid; })[0] || null;
  }
  function findingFor(rid, iid) {
    return DB.findings.filter(function (f) { return f.roundId === rid && f.itemId === iid; })[0] || null;
  }
  function currentRound(d) {
    var open = DB.rounds.filter(function (r) { return r.deptId === d.id && r.status === 'open'; });
    if (open.length) return open.sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
    var all = DB.rounds.filter(function (r) { return r.deptId === d.id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    return all[0] || null;
  }
  function prevRound(r) {
    if (!r) return null;
    var list = DB.rounds.filter(function (x) { return x.deptId === r.deptId && x.id !== r.id && x.date < r.date; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    return list[0] || null;
  }
  function daysWord(n) {
    n = Math.abs(n);
    if (n === 1) return 'يوم';
    if (n === 2) return 'يومين';
    if (n >= 3 && n <= 10) return n + ' أيام';
    return n + ' يوم';
  }
  function fStatus(f) {
    if (f.status === 'closed') return { k: 'closed', label: 'اتقفلت', cls: 'ok' };
    if (f.status === 'submitted') return { k: 'submitted', label: 'مستنية تأكيدك', cls: 'accent' };
    var d = diffDays(f.due, todayISO());
    if (d < 0) return { k: 'late', label: 'متأخرة ' + daysWord(d), cls: 'bad' };
    if (d === 0) return { k: 'open', label: 'ميعادها النهارده', cls: 'warn' };
    if (d <= 5) return { k: 'open', label: 'باقي ' + daysWord(d), cls: 'warn' };
    return { k: 'open', label: 'باقي ' + daysWord(d), cls: 'line' };
  }
  function stats(rid) {
    var s = { ok: 0, bad: 0, na: 0, none: 0, total: 0 };
    itemsOf(dept()).forEach(function (i) {
      s.total++;
      var r = resultOf(rid, i.id);
      if (!r) s.none++; else s[r.verdict]++;
    });
    return s;
  }

  /* ---------------- persistence ---------------- */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      DB = raw ? JSON.parse(raw) : seed();
    } catch (e) { DB = seed(); }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(DB)); }
      catch (e) { toast('مساحة التخزين على الجهاز امتلت — نزّل نسخة من الإعدادات'); }
    }, 150);
  }

  /* ---------------- seed (demo) ---------------- */
  function seed() {
    var d = { id: 'd_proc', name: 'المشتريات', manager: 'أ. سامي فؤاد', phone: '', active: true };
    var raw = [
      ['كل أمر شراء موقّع من المسؤول المختص قبل الشراء', 'موافقات'],
      ['مقارنة ٣ عروض أسعار على الأقل قبل الترسية', 'موافقات'],
      ['الفصل بين اللي بيطلب واللي بيوافق واللي بيستلم', 'فصل مهام'],
      ['ملف المورد فيه السجل التجاري والبطاقة الضريبية سارية', 'مستندات'],
      ['أي تغيير في الحساب البنكي للمورد بخطاب رسمي وموافقة', 'فلوس'],
      ['الجرد الفعلي مطابق لسجلات المخزن آخر الشهر', 'أصول'],
      ['الاستلام بمحضر موقّع ومطابق للكمية المطلوبة', 'مستندات'],
      ['الفواتير مسجّلة في النظام قبل الدفع', 'فلوس'],
      ['مفيش دفعة بدون مستند ولا فاتورة مدفوعة مرتين', 'فلوس'],
      ['العهد والأجهزة المسلّمة للموظفين مسجّلة باسمهم', 'أصول'],
      ['صلاحيات النظام محدودة على اللي محتاجها بس', 'صلاحيات'],
      ['اللي خرج من الشركة اتقفلت صلاحياته', 'صلاحيات'],
      ['المصروف الفعلي في حدود الموازنة المعتمدة', 'فلوس'],
      ['تقرير أداء شهري بيتعمل ويتراجع', 'تقارير'],
      ['ملاحظات الزيارة اللي فاتت اتقفلت في ميعادها', 'متابعة']
    ];
    var items = raw.map(function (x, i) { return { id: 'it_' + (i + 1), deptId: d.id, text: x[0], cat: x[1], order: i + 1, active: true }; });

    var rNov = { id: 'r_nov', deptId: d.id, period: 'نوفمبر 2026', date: '2026-11-18', status: 'done' };
    var rDec = { id: 'r_dec', deptId: d.id, period: 'ديسمبر 2026', date: '2026-12-16', status: 'open' };

    var novVerdicts = { it_1: 'ok', it_2: 'ok', it_3: 'bad', it_4: 'ok', it_5: 'bad', it_6: 'ok', it_7: 'ok', it_8: 'ok', it_9: 'na', it_10: 'ok', it_11: 'ok', it_12: 'bad', it_13: 'ok', it_14: 'ok', it_15: 'ok' };
    var decVerdicts = { it_1: 'ok', it_2: 'ok', it_3: 'bad', it_4: 'ok', it_5: 'bad', it_6: 'ok', it_7: 'ok', it_8: 'ok' };

    var results = [];
    Object.keys(novVerdicts).forEach(function (k) { results.push({ roundId: rNov.id, itemId: k, verdict: novVerdicts[k], note: '' }); });
    Object.keys(decVerdicts).forEach(function (k) { results.push({ roundId: rDec.id, itemId: k, verdict: decVerdicts[k], note: '' }); });

    var findings = [
      {
        id: 'f_1', roundId: rNov.id, itemId: 'it_3', risk: 'high',
        desc: 'مفيش فصل بين اللي بيطلب واللي بيوافق في طلبات الصيانة',
        owner: 'أ. سامي فؤاد', due: '2026-11-30', status: 'closed',
        closureNote: 'اتعمل توزيع جديد للمهام، والطلبات فوق ٥٠ ألف بقت بموافقة مدير القطاع',
        closedAt: '2026-11-27', verifiedAt: '2026-11-28', photo: null
      },
      {
        id: 'f_2', roundId: rNov.id, itemId: 'it_5', risk: 'high',
        desc: 'تغيير حساب بنكي لمورد من غير خطاب رسمي',
        owner: 'أ. سامي فؤاد', due: '2026-11-25', status: 'closed',
        closureNote: 'اتطلب خطاب رسمي من المورد واتحدث ملفه قبل أي تحويل',
        closedAt: '2026-11-24', verifiedAt: '2026-11-24', photo: null
      },
      {
        id: 'f_3', roundId: rNov.id, itemId: 'it_12', risk: 'mid',
        desc: 'صلاحيات موظف مستقيل فضلت مفتوحة ٣ أسابيع بعد خروجه',
        owner: 'أ. سامي فؤاد', due: '2026-11-28', status: 'closed',
        closureNote: 'اتقفلت الصلاحية، واتعمل تنبيه أسبوعي بمراجعة صلاحيات الخارجين',
        closedAt: '2026-11-26', verifiedAt: '2026-11-26', photo: null
      },
      {
        id: 'f_4', roundId: rDec.id, itemId: 'it_3', risk: 'high',
        desc: 'نفس المشكلة اتكررت في ديسمبر: ٤ طلبات اتعملت واتوافق عليها من نفس الشخص',
        owner: 'أ. سامي فؤاد', due: '2026-12-14', status: 'open',
        closureNote: '', closedAt: null, verifiedAt: null, photo: null
      },
      {
        id: 'f_5', roundId: rDec.id, itemId: 'it_5', risk: 'high',
        desc: 'مورد جديد اتضاف بحساب بنكي مختلف عن اللي في ملفه',
        owner: 'أ. سامي فؤاد', due: '2026-12-28', status: 'submitted',
        closureNote: 'المورد بعت خطاب رسمي بالتغيير ومرفق صورة منه في ملفه',
        closedAt: null, verifiedAt: null, photo: null
      }
    ];

    return { version: 1, demo: true, departments: [d], items: items, rounds: [rNov, rDec], results: results, findings: findings };
  }

  /* ---------------- routing ---------------- */
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('/');
    return { name: parts[0] || 'home', id: parts[1] || null };
  }
  function render() {
    var r = parseHash();
    window.scrollTo(0, 0);
    if (r.name === 'v' && r.id) return renderVisit(r.id);
    if (r.name === 'f') return renderFindings();
    if (r.name === 'r' && r.id) return renderReport(r.id);
    if (r.name === 's') return renderSettings();
    return renderHome();
  }
  function topBar(title, sub, opts) {
    opts = opts || {};
    return '<header class="top">' +
      (opts.back ? '<button class="back" data-act="back">›</button>' : '') +
      '<div><h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div>' +
      '<div class="spacer"></div>' + (opts.right || '') +
      '</header>';
  }
  function tabbar(active) {
    var tabs = [['home', 'الأقسام', '▦'], ['f', 'الملاحظات', '☑'], ['s', 'الإعدادات', '⚙']];
    return '<nav class="tabbar">' + tabs.map(function (t) {
      var href = t[0] === 'home' ? '#/' : '#/' + t[0];
      return '<a href="' + href + '" class="' + (active === t[0] ? 'on' : '') + '"><span class="ic">' + t[2] + '</span>' + t[1] + '</a>';
    }).join('') + '</nav>';
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    var d = dept();
    var cur = currentRound(d);
    var s = cur ? stats(cur.id) : { ok: 0, bad: 0, na: 0, none: 0, total: 0 };
    var answered = s.ok + s.bad + s.na;
    var pct = s.total ? Math.round(answered / s.total * 100) : 0;
    var openF = DB.findings.filter(function (f) { return f.status !== 'closed'; });
    var lateF = openF.filter(function (f) { return fStatus(f).k === 'late'; });

    var html = topBar('أوديت الإدارات', 'زيارة الإدارة، ملاحظاتها، وتقريرها');
    html += '<main>';
    if (DB.demo) {
      html += '<div class="banner">دي <b>زيارة تجريبية</b> جاهزة عشان تشوف الشكل. البيانات محفوظة على الجهاز ده بس. من <b>الإعدادات</b> تمسحها وتبدأ بزيارتك الحقيقية.</div>';
    }

    html += '<section class="card">' +
      '<div class="row between"><h2>' + esc(d.name) + '</h2>' +
      (cur ? '<span class="chip accent">زيارة ' + esc(cur.period) + '</span>' : '') + '</div>' +
      '<p class="muted small">مدير القسم: ' + esc(d.manager || '—') + '</p>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '<p class="muted small">' + answered + ' من ' + s.total + ' بند · ' + s.ok + ' مطابق · ' + s.bad + ' مش مطابق' + (s.na ? ' · ' + s.na + ' مش منطبق' : '') + '</p>' +
      '<div class="btns">' +
      (cur ? '<a class="btn primary" href="#/v/' + cur.id + '">' + (answered ? 'كمّل الزيارة' : 'ابدأ الزيارة') + '</a>' +
        '<a class="btn" href="#/r/' + cur.id + '">التقرير</a>' : '') +
      '</div></section>';

    html += '<section class="card"><div class="row between"><h2>ملاحظات لسه مفتوحة</h2>' +
      (lateF.length ? '<span class="chip bad">' + lateF.length + ' متأخرة</span>' : '') + '</div>';
    if (!openF.length) {
      html += '<p class="muted small">مفيش ملاحظات مفتوحة دلوقتي.</p>';
    } else {
      openF.sort(function (a, b) { return a.due < b.due ? -1 : 1; }).slice(0, 4).forEach(function (f) {
        var st = fStatus(f);
        html += '<div class="f-item"><h3>' + esc(f.desc) + '</h3><div class="f-meta">' +
          '<span class="chip ' + st.cls + '">' + st.label + '</span>' +
          '<span>' + esc(f.owner || 'من غير مسؤول') + '</span>' +
          '<span>· ميعاد ' + fmtShort(f.due) + '</span></div></div>';
      });
      html += '<div class="btns"><a class="btn small" href="#/f">كل الملاحظات (' + openF.length + ')</a></div>';
    }
    html += '</section>';

    html += '<section class="card"><h2>الزيارات</h2>';
    DB.rounds.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (r) {
      var ss = stats(r.id);
      var app2 = ss.ok + ss.bad;
      var score = app2 ? Math.round(ss.ok / app2 * 100) : 0;
      html += '<div class="f-item"><div class="row between"><h3>' + esc(r.period) + '</h3>' +
        '<span class="chip ' + (r.status === 'open' ? 'accent' : 'line') + '">' + (r.status === 'open' ? 'مفتوحة' : 'متقفلة') + '</span></div>' +
        '<div class="f-meta"><span>' + fmt(r.date) + '</span><span>· ' + ss.ok + ' مطابق من ' + app2 + (app2 ? ' (' + score + '٪)' : '') + '</span></div>' +
        '<div class="btns"><a class="btn small" href="#/r/' + r.id + '">تقرير ' + esc(r.period) + '</a></div></div>';
    });
    html += '</section>';
    html += '</main>' + tabbar('home');
    app.innerHTML = html;
  }

  /* ---------------- visit ---------------- */
  function renderVisit(rid) {
    var r = roundById(rid);
    if (!r) return renderHome();
    var d = dept();
    var its = itemsOf(d);
    var s = stats(rid);
    var answered = s.ok + s.bad + s.na;
    var pct = s.total ? Math.round(answered / s.total * 100) : 0;

    var html = topBar(d.name, 'زيارة ' + r.period, { back: true });
    html += '<main>';
    var carried = DB.findings.filter(function (f) {
      return f.status !== 'closed' && f.roundId !== rid;
    });
    if (carried.length) {
      html += '<div class="card"><h2>ملاحظات لسه مفتوحة من زيارة فاتت</h2>' + carried.map(function (f) {
        var st = fStatus(f);
        return '<div class="f-item"><h3>' + esc(f.desc) + '</h3><div class="f-meta"><span class="chip ' + st.cls + '">' + st.label + '</span>' +
          '<span>' + esc(f.owner || '') + '</span></div>' +
          '<div class="btns"><button class="btn small" data-act="close-finding" data-f="' + f.id + '">اتقفلت</button></div></div>';
      }).join('') + '</div>';
    }

    its.forEach(function (it, idx) {
      var res = resultOf(rid, it.id);
      var v = res ? res.verdict : '';
      var f = findingFor(rid, it.id);
      html += '<div class="item ' + (v || '') + '">' +
        '<div class="item-h"><span class="num">' + (idx + 1) + '</span><p>' + esc(it.text) + '</p>' +
        (it.cat ? '<span class="chip cat">' + esc(it.cat) + '</span>' : '') + '</div>' +
        '<div class="seg" data-item="' + it.id + '">' +
        '<button data-act="verdict" data-item="' + it.id + '" data-v="ok" class="' + (v === 'ok' ? 'on' : '') + '" data-verdict="ok">مطابق</button>' +
        '<button data-act="verdict" data-item="' + it.id + '" data-v="bad" class="' + (v === 'bad' ? 'on' : '') + '" data-verdict="bad">مش مطابق</button>' +
        '<button data-act="verdict" data-item="' + it.id + '" data-v="na" class="' + (v === 'na' ? 'on' : '') + '" data-verdict="na">مش منطبق</button>' +
        '</div>';
      if (v === 'bad' && f) html += findingEditor(f);
      html += '</div>';
    });
    html += '<div style="height:96px"></div></main>';

    html += '<div class="footbar"><div class="count"><b>' + answered + '/' + s.total + '</b> بند · ' + s.bad + ' ملاحظة</div>' +
      '<button class="btn primary small" data-act="finish">خلصت الزيارة</button></div>';
    html += tabbar('');
    app.innerHTML = html;
  }

  function findingEditor(f) {
    var risks = [['high', 'عالي'], ['mid', 'متوسط'], ['low', 'منخفض']];
    return '<div class="finding-edit">' +
      '<label>الملاحظة<textarea data-f="' + f.id + '" data-field="desc">' + esc(f.desc) + '</textarea></label>' +
      '<div class="two">' +
      '<label>المسؤول<input data-f="' + f.id + '" data-field="owner" value="' + esc(f.owner) + '" placeholder="اسم المسؤول"></label>' +
      '<label>الميعاد<input type="date" data-f="' + f.id + '" data-field="due" value="' + esc(f.due) + '"></label>' +
      '</div>' +
      '<div class="risk-row">خطورة:' + risks.map(function (x) {
        return '<button data-act="risk" data-f="' + f.id + '" data-r="' + x[0] + '" class="' + (f.risk === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      '<label class="photo-add">📷 ' + (f.photo ? 'صورة مرفقة — تغيير' : 'أضف صورة') +
      '<input type="file" accept="image/*" hidden data-photo="' + f.id + '"></label>' +
      (f.photo ? '<img class="photo-thumb" src="' + f.photo + '" alt="">' : '') +
      '</div>';
  }

  /* ---------------- findings ---------------- */
  function renderFindings() {
    var all = DB.findings.slice().sort(function (a, b) {
      var sa = fStatus(a), sb = fStatus(b);
      var order = { late: 0, submitted: 1, open: 2, closed: 3 };
      if (order[sa.k] !== order[sb.k]) return order[sa.k] - order[sb.k];
      return a.due < b.due ? -1 : 1;
    });
    var html = topBar('الملاحظات', all.length + ' ملاحظة في كل الزيارات');
    html += '<main>';
    if (!all.length) html += '<div class="card"><p class="muted">مفيش ملاحظات لسه.</p></div>';
    var byRound = {};
    all.forEach(function (f) {
      var r = roundById(f.roundId);
      var key = r ? r.period : '—';
      byRound[key] = byRound[key] || [];
      byRound[key].push(f);
    });
    Object.keys(byRound).forEach(function (k) {
      html += '<section class="card"><h2>' + esc(k) + '</h2>' + byRound[k].map(function (f) {
        var st = fStatus(f);
        return '<div class="f-item"><h3>' + esc(f.desc) + '</h3>' +
          '<div class="f-meta"><span class="chip ' + st.cls + '">' + st.label + '</span>' +
          '<span class="chip line">' + (f.risk === 'high' ? 'خطورة عالية' : f.risk === 'mid' ? 'خطورة متوسطة' : 'خطورة منخفضة') + '</span>' +
          '<span>' + esc(f.owner || 'من غير مسؤول') + '</span><span>· ميعاد ' + fmtShort(f.due) + '</span></div>' +
          (f.closureNote ? '<p class="small muted" style="margin-top:6px">إغلاق: ' + esc(f.closureNote) + '</p>' : '') +
          '<div class="btns">' +
          (f.status === 'closed'
            ? '<button class="btn small" data-act="reopen" data-f="' + f.id + '">إعادة فتح</button>'
            : '<button class="btn small primary" data-act="close-finding" data-f="' + f.id + '">اتقفلت</button>') +
          '</div></div>';
      }).join('') + '</section>';
    });
    html += '</main>' + tabbar('f');
    app.innerHTML = html;
  }

  /* ---------------- report ---------------- */
  function renderReport(rid) {
    var r = roundById(rid);
    if (!r) return renderHome();
    var d = dept();
    var its = itemsOf(d);
    var prev = prevRound(r);
    var s = stats(rid);
    var applicable = s.ok + s.bad;
    var score = applicable ? Math.round(s.ok / applicable * 100) : 0;
    var fnds = DB.findings.filter(function (f) { return f.roundId === rid; });

    var html = topBar('تقرير ' + r.period, d.name + ' · ' + fmt(r.date), {
      back: true,
      right: '<button class="act" data-act="print">طباعة / PDF</button>'
    });
    html += '<main><div class="card">';
    html += '<div class="report-head"><h2>زيارة ' + esc(d.name) + ' — ' + esc(r.period) + '</h2>' +
      '<p class="muted small">مدير القسم: ' + esc(d.manager || '—') + ' · تاريخ الزيارة: ' + fmt(r.date) + '</p>' +
      '<div class="score"><b>' + score + '٪</b><span class="muted small">' + s.ok + ' بند مطابق من ' + applicable + ' بند منطبق' +
      (s.na ? ' · ' + s.na + ' مش منطبق' : '') + '</span></div></div>';

    html += '<div class="tbl-wrap"><table><thead><tr><th>البند</th><th>الزيارة دي</th><th>' + (prev ? esc(prev.period) : 'اللي فاتت') + '</th></tr></thead><tbody>';
    its.forEach(function (it) {
      var res = resultOf(rid, it.id);
      var pres = prev ? resultOf(prev.id, it.id) : null;
      html += '<tr><td>' + esc(it.text) + '</td><td>' + verdictChip(res && res.verdict) + '</td><td>' +
        (pres ? verdictChip(pres.verdict) : '<span class="muted">—</span>') + '</td></tr>';
    });
    html += '</tbody></table></div></div>';

    html += '<div class="card"><h2>الملاحظات (' + fnds.length + ')</h2>';
    if (!fnds.length) html += '<p class="muted small">مفيش ملاحظات في الزيارة دي.</p>';
    fnds.forEach(function (f) {
      var st = fStatus(f);
      html += '<div class="f-item"><h3>' + esc(f.desc) + '</h3><div class="f-meta">' +
        '<span class="chip ' + st.cls + '">' + st.label + '</span>' +
        '<span>' + esc(f.owner || '') + '</span><span>· ميعاد ' + fmt(f.due) + '</span></div>' +
        (f.closureNote ? '<p class="small muted" style="margin-top:6px">إغلاق: ' + esc(f.closureNote) + '</p>' : '') +
        '</div>';
    });
    html += '</div>';

    html += '<div class="btns noprint"><button class="btn" data-act="copy-report" data-r="' + r.id + '">انسخ الملخص</button>' +
      '<button class="btn primary" data-act="print">طباعة / PDF</button></div>';
    html += '</main>' + tabbar('');
    app.innerHTML = html;
  }
  function verdictChip(v) {
    if (v === 'ok') return '<span class="chip ok">مطابق</span>';
    if (v === 'bad') return '<span class="chip bad">مش مطابق</span>';
    if (v === 'na') return '<span class="chip">مش منطبق</span>';
    return '<span class="muted">—</span>';
  }

  /* ---------------- settings ---------------- */
  function renderSettings() {
    var d = dept();
    var its = itemsOf(d);
    var html = topBar('الإعدادات', 'القسم، البنود، والزيارات');
    html += '<main>';
    html += '<section class="card"><h2>القسم</h2>' +
      '<div class="field"><label>اسم الإدارة</label><input data-dept="name" value="' + esc(d.name) + '"></div>' +
      '<div class="field"><label>مدير القسم</label><input data-dept="manager" value="' + esc(d.manager) + '"></div>' +
      '</section>';

    html += '<section class="card"><h2>بنود الزيارة (' + its.length + ')</h2>' +
      '<p class="muted small" style="margin-bottom:10px">عدّل صياغة أي بند، احذف اللي مش محتاجه، أو ضيف بند جديد.</p>';
    its.forEach(function (it, i) {
      html += '<div class="f-item"><textarea data-item-edit="' + it.id + '" style="width:100%;border:1px solid var(--line);border-radius:10px;padding:9px 10px;font:inherit;font-size:14px;min-height:52px;resize:vertical">' + esc(it.text) + '</textarea>' +
        '<div class="row" style="justify-content:flex-end;gap:6px;margin-top:7px">' +
        '<button class="btn small" data-act="item-up" data-i="' + it.id + '">▲ لفوق</button>' +
        '<button class="btn small" data-act="item-down" data-i="' + it.id + '">▼ لتحت</button>' +
        '<button class="btn small danger" data-act="item-del" data-i="' + it.id + '">حذف</button></div></div>';
    });
    html += '<div class="btns"><button class="btn" data-act="item-add">+ ضيف بند</button></div></section>';

    html += '<section class="card"><h2>الزيارات</h2>';
    DB.rounds.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (r) {
      html += '<div class="f-item"><div class="row between"><h3>' + esc(r.period) + '</h3>' +
        '<span class="chip ' + (r.status === 'open' ? 'accent' : 'line') + '">' + (r.status === 'open' ? 'مفتوحة' : 'متقفلة') + '</span></div>' +
        '<div class="f-meta"><span>' + fmt(r.date) + '</span></div></div>';
    });
    html += '<div class="btns"><button class="btn primary" data-act="new-round">ابدأ زيارة جديدة</button></div></section>';

    html += '<section class="card"><h2>النسخ والاحتياطي</h2>' +
      '<p class="muted small" style="margin-bottom:10px">البيانات محفوظة على الجهاز ده بس. نزّل نسخة كل فترة، أو استوردها على جهاز تاني.</p>' +
      '<div class="btns"><button class="btn" data-act="export">نزّل نسخة</button>' +
      '<button class="btn" data-act="import">استورد نسخة</button></div>' +
      '<div class="btns"><button class="btn danger wide" data-act="reset">امسح البيانات التجريبية وابدأ من الأول</button></div>' +
      '</section>';
    html += '<p class="muted small" style="text-align:center;margin:14px 0 4px">أوديت الإدارات · نسخة تجريبية</p>';
    html += '</main>' + tabbar('s');
    app.innerHTML = html;
  }

  /* ---------------- actions ---------------- */
  function setVerdict(rid, itemId, v) {
    var res = resultOf(rid, itemId);
    if (!res) { res = { roundId: rid, itemId: itemId, verdict: v, note: '' }; DB.results.push(res); }
    var was = res.verdict;
    res.verdict = v;
    if (v === 'bad') {
      var f = findingFor(rid, itemId);
      if (!f || f.status === 'closed') {
        var it = DB.items.filter(function (x) { return x.id === itemId; })[0];
        DB.findings.push({
          id: uid('f'), roundId: rid, itemId: itemId, risk: 'mid',
          desc: it ? it.text : '', owner: dept().manager || '', due: addDays(todayISO(), 14),
          status: 'open', closureNote: '', closedAt: null, verifiedAt: null, photo: null
        });
      }
    } else if (was === 'bad') {
      var ex = findingFor(rid, itemId);
      if (ex && ex.status !== 'closed' && !ex.closureNote) {
        DB.findings = DB.findings.filter(function (x) { return x.id !== ex.id; });
      }
    }
    save(); render();
  }

  function closeFinding(id) {
    var f = DB.findings.filter(function (x) { return x.id === id; })[0];
    if (!f) return;
    var note = prompt('إيه اللي اتعمل؟ (اختياري)', f.closureNote || '');
    if (note === null) return;
    f.closureNote = note;
    f.status = 'closed';
    f.closedAt = todayISO();
    f.verifiedAt = todayISO();
    save(); toast('اتقفلت'); render();
  }

  function compressPhoto(file) {
    return new Promise(function (resolve) {
      var img = new Image();
      var fr = new FileReader();
      fr.onload = function () {
        img.onload = function () {
          var max = 1100, w = img.width, h = img.height;
          if (Math.max(w, h) > max) { var k = max / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
          var c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL('image/jpeg', 0.6));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    var rid = (parseHash().id) || (currentRound(dept()) || {}).id;

    if (act === 'back') { history.length > 1 ? history.back() : (location.hash = '#/'); return; }
    if (act === 'verdict') { setVerdict(rid, t.getAttribute('data-item'), t.getAttribute('data-v')); return; }
    if (act === 'risk') {
      var f = DB.findings.filter(function (x) { return x.id === t.getAttribute('data-f'); })[0];
      if (f) { f.risk = t.getAttribute('data-r'); save(); render(); }
      return;
    }
    if (act === 'close-finding') { closeFinding(t.getAttribute('data-f')); return; }
    if (act === 'reopen') {
      var g = DB.findings.filter(function (x) { return x.id === t.getAttribute('data-f'); })[0];
      if (g) { g.status = 'open'; g.closedAt = null; g.verifiedAt = null; save(); render(); }
      return;
    }
    if (act === 'finish') {
      var r = roundById(rid);
      var st = stats(rid);
      if (st.none && !confirm('فاضل ' + st.none + ' بند من غير نتيجة. تقفل الزيارة كده؟')) return;
      if (r) { r.status = 'done'; save(); }
      toast('الزيارة اتقفلت — التقرير جاهز');
      location.hash = '#/r/' + rid;
      return;
    }
    if (act === 'print') { window.print(); return; }
    if (act === 'copy-report') {
      var rr = roundById(t.getAttribute('data-r'));
      var s = stats(rr.id), ap = s.ok + s.bad;
      var txt = 'تقرير زيارة ' + dept().name + ' — ' + rr.period + '\n' + fmt(rr.date) + '\n' +
        'النتيجة: ' + s.ok + ' مطابق من ' + ap + (ap ? ' (' + Math.round(s.ok / ap * 100) + '٪)' : '') + '\n\nالملاحظات:\n';
      DB.findings.filter(function (f) { return f.roundId === rr.id; }).forEach(function (f, i) {
        txt += (i + 1) + '. ' + f.desc + ' — ' + (f.owner || '') + ' — ميعاد ' + fmt(f.due) + ' — ' + fStatus(f).label + '\n';
      });
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('اتنسخ'); }, function () { toast('مقدرتش أنسخ'); });
      return;
    }
    if (act === 'new-round') {
      DB.rounds.forEach(function (r) { if (r.status === 'open') r.status = 'done'; });
      var nr = { id: uid('r'), deptId: dept().id, period: monthLabel(new Date()), date: todayISO(), status: 'open' };
      DB.rounds.push(nr);
      save(); location.hash = '#/v/' + nr.id;
      return;
    }
    if (act === 'item-add') {
      var its = itemsOf(dept());
      DB.items.push({ id: uid('it'), deptId: dept().id, text: 'بند جديد', cat: '', order: its.length + 1, active: true });
      save(); render(); return;
    }
    if (act === 'item-del') {
      var iid = t.getAttribute('data-i');
      if (!confirm('تحذف البند ده؟')) return;
      DB.items = DB.items.filter(function (x) { return x.id !== iid; });
      DB.results = DB.results.filter(function (x) { return x.itemId !== iid; });
      save(); render(); return;
    }
    if (act === 'item-up' || act === 'item-down') {
      var its2 = itemsOf(dept());
      var idx = its2.findIndex(function (x) { return x.id === t.getAttribute('data-i'); });
      var j = act === 'item-up' ? idx - 1 : idx + 1;
      if (j < 0 || j >= its2.length) return;
      var a = its2[idx], b = its2[j], tmp = a.order;
      a.order = b.order; b.order = tmp;
      save(); render(); return;
    }
    if (act === 'export') {
      var blob = new Blob([JSON.stringify(DB, null, 2)], { type: 'application/json' });
      var a2 = document.createElement('a');
      a2.href = URL.createObjectURL(blob);
      a2.download = 'audit-backup-' + todayISO() + '.json';
      a2.click();
      return;
    }
    if (act === 'import') {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'application/json';
      inp.onchange = function () {
        var file = inp.files[0]; if (!file) return;
        var fr = new FileReader();
        fr.onload = function () {
          try {
            var obj = JSON.parse(fr.result);
            if (!obj.departments || !obj.items) throw new Error('bad');
            DB = obj; DB.demo = false; save(); toast('اتحمّلت النسخة'); render();
          } catch (err) { toast('الملف مش صالح'); }
        };
        fr.readAsText(file);
      };
      inp.click();
      return;
    }
    if (act === 'reset') {
      if (!confirm('هتمسح البيانات التجريبية كلها وتبدأ من الأول. متأكد؟')) return;
      var d = dept();
      DB = {
        version: 1, demo: false,
        departments: [{ id: d.id, name: d.name, manager: d.manager, phone: d.phone || '', active: true }],
        items: itemsOf(d).map(function (it) { return { id: it.id, deptId: d.id, text: it.text, cat: it.cat, order: it.order, active: true }; }),
        rounds: [{ id: uid('r'), deptId: d.id, period: monthLabel(new Date()), date: todayISO(), status: 'open' }],
        results: [], findings: []
      };
      save(); toast('بدأنا من الأول'); location.hash = '#/'; render();
      return;
    }
  });

  document.addEventListener('input', function (e) {
    var el = e.target;
    if (el.hasAttribute && el.hasAttribute('data-f')) {
      var f = DB.findings.filter(function (x) { return x.id === el.getAttribute('data-f'); })[0];
      if (f) { f[el.getAttribute('data-field')] = el.value; save(); }
      return;
    }
    if (el.hasAttribute && el.hasAttribute('data-dept')) {
      dept()[el.getAttribute('data-dept')] = el.value; save(); return;
    }
    if (el.hasAttribute && el.hasAttribute('data-item-edit')) {
      var it = DB.items.filter(function (x) { return x.id === el.getAttribute('data-item-edit'); })[0];
      if (it) { it.text = el.value; save(); }
      return;
    }
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.hasAttribute && el.hasAttribute('data-photo') && el.files && el.files[0]) {
      var id = el.getAttribute('data-photo');
      compressPhoto(el.files[0]).then(function (dataUrl) {
        var f = DB.findings.filter(function (x) { return x.id === id; })[0];
        if (f) { f.photo = dataUrl; save(); render(); toast('الصورة اتحفظت'); }
      });
    }
  });

  /* ---------------- boot ---------------- */
  load();
  if (!location.hash) location.hash = '#/';
  window.addEventListener('hashchange', render);
  render();
})();
