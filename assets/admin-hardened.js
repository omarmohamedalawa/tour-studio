/* The operator console: every company, its plan, its status, its storage and
   its tours, plus an account panel for one company. Every control here talks
   to the admin functions in the database, which check is_admin() on the
   caller's own token: nothing on this page can widen what an account sees. */
(function () {
  var PLANS = ['free', 'starter', 'pro', 'agency', 'pay'];
  /* the same plan table the company dashboard uses: [tours, rooms per tour] */
  var LIMITS = { free: [1, 6], starter: [5, 10], pro: [20, 20], agency: [null, null], pay: [null, 20] };
  var TEST = ((window.TS_TEST_COMPANIES || {}).slugs || []).map(String);

  var state = { rows: [], q: '', filter: 'all', view: 'list', company: null };

  function $(s) { return TS.$(s); }

  function toast(m) {
    var el = $('#dash-toast');
    if (!el) return;
    el.textContent = m;
    el.classList.add('on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { el.classList.remove('on'); }, 3600);
  }

  function mb(bytes) {
    var n = Number(bytes || 0);
    if (!n) return '0 MB';
    if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
    return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }
  function when(ts) { try { return new Date(ts).toLocaleDateString(); } catch (e) { return ''; } }
  function isTest(row) { return TEST.indexOf(String(row.slug || '')) !== -1; }
  function tourLink(row, t) {
    return new URL('index.html?c=' + encodeURIComponent(row.slug || '') + '&t=' + encodeURIComponent(t.id), location.href).href;
  }
  function companyLink(row) {
    return new URL('index.html?c=' + encodeURIComponent(row.slug || ''), location.href).href;
  }

  function copy(text, okKey) {
    function done() { toast(TS.t(okKey || 'a.link_copied')); }
    function manual() { try { window.prompt(TS.t('c.copylink'), text); } catch (e) {} }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, manual);
    } else manual();
  }

  /* ------------------------------------------------------------ data */

  function load() {
    return TS.store.rpc('admin_overview').then(function (rows) {
      state.rows = rows || [];
      $('#admin-denied').hidden = true;
      render();
    }).catch(function (e) {
      if (/NOT_ADMIN/i.test(e.detail || '') || /NOT_ADMIN/i.test(e.message || '')) {
        $('#admin-denied').hidden = false;
        $('#admin-strip').textContent = TS.t('a.unavailable');
        $('#view-list').hidden = true;
      } else {
        $('#admin-strip').textContent = TS.userError(e);
      }
    });
  }

  function act(fn, okMsg) {
    return fn().then(function () { toast(okMsg); return load(); })
      .catch(function (e) { toast(TS.userError(e)); });
  }

  function findRow(id) {
    for (var i = 0; i < state.rows.length; i++) {
      if (String(state.rows[i].company_id) === String(id)) return state.rows[i];
    }
    return null;
  }

  /* ------------------------------------------------------- the list */

  function filtered() {
    var q = String(state.q || '').trim().toLowerCase();
    return state.rows.filter(function (r) {
      if (state.filter === 'active' && r.status !== 'active') return false;
      if (state.filter === 'off' && r.status === 'active') return false;
      if (state.filter === 'test' && !isTest(r)) return false;
      if (!q) return true;
      return (String(r.name) + ' ' + String(r.email) + ' ' + String(r.slug)).toLowerCase().indexOf(q) !== -1;
    });
  }

  function tourItem(row, t) {
    var link = tourLink(row, t);
    var open = TS.el('a', { class: 'btn ghost sm', href: link, target: '_blank', rel: 'noopener', text: TS.t('a.open_tour') });
    var copyBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.copy_link') });
    copyBtn.addEventListener('click', function () { copy(link); });
    var meta = TS.t('a.rooms', { n: t.rooms }) + ' · ' + TS.t(t.published ? 'd.published' : 'd.hidden') + ' · ' + when(t.updated_at);
    return TS.el('div', { class: 'tour-item' }, [
      TS.el('div', { class: 'tour-line' }, [
        TS.el('strong', { text: t.title || t.id }),
        TS.el('span', { class: 'hint', text: meta })
      ]),
      TS.el('div', { class: 'tour-acts' }, [open, copyBtn])
    ]);
  }

  function toursInto(box, row) {
    box.innerHTML = '';
    box.textContent = TS.t('c.loading');
    TS.store.rpc('admin_tours', { p_owner: row.company_id }).then(function (tours) {
      box.innerHTML = '';
      if (!tours || !tours.length) {
        box.appendChild(TS.el('p', { class: 'hint', text: TS.t('a.no_tours') }));
        return;
      }
      tours.forEach(function (t) { box.appendChild(tourItem(row, t)); });
    }).catch(function (e) { box.textContent = TS.userError(e); });
    return box;
  }

  function statusBtn(row) {
    var on = row.status === 'active';
    var b = TS.el('button', {
      class: 'btn ' + (on ? 'danger' : 'gold') + ' sm',
      type: 'button',
      text: TS.t(on ? 'a.disable' : 'a.enable')
    });
    b.addEventListener('click', function () {
      var next = on ? 'disabled' : 'active';
      if (next === 'disabled' && !window.confirm(TS.t('a.confirm_disable', { name: row.name }))) return;
      act(function () {
        return TS.store.rpc('admin_set_company', { p_id: row.company_id, p_status: next, p_plan: null });
      }, TS.t('a.status_set', { name: row.name, status: TS.t(next === 'active' ? 'a.active' : 'a.disabled') }));
    });
    return b;
  }

  function creditBtn(row) {
    var b = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.credit') });
    b.addEventListener('click', function () {
      act(function () { return TS.store.rpc('admin_add_credits', { p_id: row.company_id, p_n: 1 }); }, TS.t('a.credit_added'));
    });
    return b;
  }

  function rowEl(row) {
    var planBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.plan_btn') });
    planBtn.addEventListener('click', function () { planDialog(row); });

    var accountBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.account') });
    accountBtn.addEventListener('click', function () { openAccount(row.company_id); });

    var toursBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.tours_btn', { n: row.tours }) });
    var block = null;
    toursBtn.addEventListener('click', function () {
      if (block) { block.remove(); block = null; return; }
      block = toursInto(TS.el('div', { class: 'admin-tours' }), row);
      li.appendChild(block);
    });

    var name = TS.el('div', { class: 'admin-name' }, [TS.el('h3', { text: row.name })]);
    if (isTest(row)) name.appendChild(TS.el('span', { class: 'tag-test', text: TS.t('a.test') }));

    var li = TS.el('li', { class: 'admin-row' + (row.status === 'active' ? '' : ' off') }, [
      TS.el('div', { class: 'admin-main' }, [
        name,
        TS.el('p', { class: 'tour-meta', text: row.email + ' · ' + row.slug + ' · ' + TS.t('a.joined', { date: when(row.created_at) }) })
      ]),
      TS.el('div', { class: 'admin-stats' }, [
        TS.el('span', { text: TS.t(row.tours === 1 ? 'a.tours_one' : 'a.tours_many', { n: row.tours }) }),
        TS.el('span', { text: TS.t('a.rooms', { n: row.rooms }) }),
        TS.el('span', { text: mb(row.bytes) }),
        TS.el('span', { text: TS.t('plan.' + row.plan) + (row.plan === 'pay' ? ' (' + TS.t('d.credits_many', { n: row.tour_credits }) + ')' : '') }),
        TS.el('span', { class: row.status === 'active' ? 'ok' : 'bad', text: TS.t(row.status === 'active' ? 'a.active' : 'a.disabled') })
      ]),
      TS.el('div', { class: 'row-actions' }, [accountBtn, planBtn, statusBtn(row), creditBtn(row), toursBtn])
    ]);
    return li;
  }

  function renderList() {
    var list = $('#admin-list');
    list.innerHTML = '';
    var rows = filtered();
    rows.forEach(function (r) { list.appendChild(rowEl(r)); });
    $('#admin-empty').hidden = state.rows.length > 0;
    $('#admin-none').hidden = !(state.rows.length > 0 && rows.length === 0);
  }

  /* ------------------------------------------------------ the plan sheet */

  function planLimits(p) {
    var l = LIMITS[p] || LIMITS.free;
    return (l[0] === null ? TS.t('d.unlimited_tours') : TS.t('a.plan_tours', { n: l[0] })) + ' · ' +
      (l[1] === null ? TS.t('d.unlimited_rooms') : TS.t('a.plan_rooms', { n: l[1] }));
  }

  function planDialog(row) {
    var chosen = row.plan;
    var card = $('#plan-card');
    card.innerHTML = '';
    card.appendChild(TS.el('h2', { text: TS.t('a.plan_title', { name: row.name }) }));
    card.appendChild(TS.el('p', { class: 'hint', text: TS.t('a.plan_hint') }));

    var grid = TS.el('div', { class: 'plan-grid' });
    PLANS.forEach(function (p) {
      var input = TS.el('input', { type: 'radio', name: 'plan-choice', value: p });
      if (p === row.plan) input.checked = true;
      var lim = planLimits(p) + (p === 'pay' ? ' · ' + TS.t('a.plan_credits', { n: row.tour_credits }) : '');
      var opt = TS.el('label', { class: 'plan-opt' + (p === row.plan ? ' on' : '') }, [
        input,
        TS.el('span', { class: 'pl-body' }, [
          TS.el('span', { class: 'pl-name', text: TS.t('plan.' + p) }),
          TS.el('span', { class: 'pl-lim', text: lim })
        ])
      ]);
      input.addEventListener('change', function () {
        chosen = p;
        TS.$$('.plan-opt', grid).forEach(function (o) { o.classList.remove('on'); });
        opt.classList.add('on');
      });
      grid.appendChild(opt);
    });
    card.appendChild(grid);

    var cancel = TS.el('button', { class: 'btn ghost', type: 'button', text: TS.t('c.cancel') });
    cancel.addEventListener('click', closePlan);
    var apply = TS.el('button', { class: 'btn gold', type: 'button', text: TS.t('a.plan_apply') });
    apply.addEventListener('click', function () {
      closePlan();
      act(function () {
        return TS.store.rpc('admin_set_company', { p_id: row.company_id, p_status: null, p_plan: chosen });
      }, TS.t('a.plan_applied', { name: row.name, plan: TS.t('plan.' + chosen) }));
    });
    card.appendChild(TS.el('div', { class: 'row' }, [cancel, apply]));
    $('#plan-modal').hidden = false;
  }

  function closePlan() { $('#plan-modal').hidden = true; $('#plan-card').innerHTML = ''; }

  /* ---------------------------------------------------- the account panel */

  function openAccount(id) {
    var row = findRow(id);
    if (!row) { goList(); return; }
    state.view = 'account';
    state.company = row;
    try { history.replaceState(null, '', location.pathname + location.search + '#c=' + encodeURIComponent(row.company_id)); } catch (e) {}
    renderAccount();
  }

  function goList() {
    state.view = 'list';
    state.company = null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    $('#view-account').hidden = true;
    $('#view-account').innerHTML = '';
    $('#view-list').hidden = false;
    $('#btn-back').hidden = true;
    render();
  }

  function kv(labelKey, value, cls) {
    return TS.el('div', { class: 'kv' }, [
      TS.el('b', { class: cls || '', text: value }),
      TS.el('span', { text: TS.t(labelKey) })
    ]);
  }

  function renderAccount() {
    var row = state.company;
    if (!row) { goList(); return; }
    $('#view-list').hidden = true;
    $('#btn-back').hidden = false;
    renderChrome();
    var panel = $('#view-account');
    panel.hidden = false;
    panel.innerHTML = '';

    var head = TS.el('div', { class: 'admin-name' }, [TS.el('h2', { class: 'account-name', text: row.name })]);
    if (isTest(row)) head.appendChild(TS.el('span', { class: 'tag-test', text: TS.t('a.test') }));

    var planBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.plan_btn') });
    planBtn.addEventListener('click', function () { planDialog(row); });
    var copyBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.company_link') });
    copyBtn.addEventListener('click', function () { copy(companyLink(row), 'a.company_link_copied'); });
    var openBtn = TS.el('a', {
      class: 'btn ghost sm', href: companyLink(row), target: '_blank', rel: 'noopener', text: TS.t('a.open_company')
    });

    var toursBox = TS.el('div', { class: 'admin-tours' });

    panel.appendChild(TS.el('section', { class: 'card' }, [
      head,
      TS.el('p', { class: 'tour-meta', text: row.email + ' · ' + row.slug + ' · ' + TS.t('a.joined', { date: when(row.created_at) }) }),
      TS.el('div', { class: 'account-grid' }, [
        kv('a.kv_plan', TS.t('plan.' + row.plan)),
        kv('a.kv_status', TS.t(row.status === 'active' ? 'a.active' : 'a.disabled'), row.status === 'active' ? 'ok' : 'bad'),
        kv('a.kv_credits', String(row.plan === 'pay' ? row.tour_credits : '—')),
        kv('a.kv_tours', String(row.tours)),
        kv('a.kv_rooms', String(row.rooms)),
        kv('a.kv_storage', mb(row.bytes))
      ]),
      TS.el('div', { class: 'account-acts' }, [planBtn, statusBtn(row), creditBtn(row), copyBtn, openBtn]),
      row.status === 'active' ? null : TS.el('p', { class: 'hint err', text: TS.t('a.disabled_note') })
    ]));

    panel.appendChild(TS.el('section', { class: 'card account-tours' }, [
      TS.el('h2', { text: TS.t('a.tours_heading') }),
      TS.el('p', { class: 'hint', text: TS.t('a.tours_hint') }),
      toursBox
    ]));
    toursInto(toursBox, row);
    panel.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /* ------------------------------------------------------------ chrome */

  function renderChrome() {
    $('#console-title').textContent = state.view === 'account' && state.company ? state.company.name : TS.t('a.title');
    $('#admin-sub').textContent = (TS.auth.user() || {}).email || TS.t('a.operator');
  }

  function renderChips() {
    var host = $('#admin-chips');
    host.innerHTML = '';
    [['all', 'a.filter_all'], ['active', 'a.filter_active'], ['off', 'a.filter_off'], ['test', 'a.filter_test']]
      .forEach(function (pair) {
        var b = TS.el('button', {
          class: 'chip' + (state.filter === pair[0] ? ' on' : ''),
          type: 'button',
          text: TS.t(pair[1])
        });
        b.addEventListener('click', function () {
          state.filter = pair[0];
          renderChips();
          renderList();
        });
        host.appendChild(b);
      });
  }

  function renderStrip() {
    var tours = 0, bytes = 0;
    state.rows.forEach(function (r) { tours += Number(r.tours || 0); bytes += Number(r.bytes || 0); });
    $('#admin-strip').textContent = TS.t(state.rows.length === 1 ? 'a.summary_one' : 'a.summary_many', {
      n: state.rows.length,
      tours: TS.t(tours === 1 ? 'a.tours_one' : 'a.tours_many', { n: tours }),
      mb: mb(bytes)
    });
  }

  function render() {
    renderChrome();
    renderStrip();
    renderChips();
    if (state.view === 'account' && state.company) renderAccount();
    else renderList();
  }

  var operatorFactor = null;
  function mfaMessage(key) { $('#operator-mfa-status').textContent = TS.t(key); }
  function beginMfa(optional) {
    $('#operator-mfa-cancel').hidden = !optional;
    $('#operator-mfa').hidden = false;
    $('#btn-refresh').disabled = true;
    $('#view-list').hidden = true;
    $('#admin-strip').textContent = TS.t('a.mfa_title');
    return TS.auth.mfaFactors().then(function (factors) {
      operatorFactor = factors[0] && factors[0].id;
      $('#operator-mfa-form').hidden = !operatorFactor;
      $('#operator-mfa-enroll').hidden = !!operatorFactor;
      mfaMessage(operatorFactor ? 'a.mfa_enter' : 'a.mfa_setup');
    }).catch(function () { mfaMessage('a.mfa_failed'); });
  }
  $('#operator-mfa-start').addEventListener('click', function () { this.hidden = true; beginMfa(true); });
  $('#operator-mfa-cancel').addEventListener('click', function () {
    $('#operator-mfa').hidden = true;
    $('#operator-mfa-form').hidden = true;
    $('#operator-mfa-qr').hidden = true;
    $('#operator-mfa-qr').removeAttribute('src');
    $('#operator-mfa-start').hidden = false;
    $('#btn-refresh').disabled = false;
    $('#view-list').hidden = false;
    operatorFactor = null;
    load();
  });
  $('#operator-mfa-enroll').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    TS.auth.mfaEnroll().then(function (r) {
      if (!r || !r.id || !r.totp || !r.totp.qr_code) throw new Error('MFA enrollment failed');
      operatorFactor = r.id;
      var q = String(r.totp.qr_code).replace(/^data:image\/svg\+xml(?:;(?:charset=)?utf-?8)?,/i, '').trim();
      $('#operator-mfa-qr').src = q.indexOf('<svg') === 0
        ? 'data:image/svg+xml,' + encodeURIComponent(q) : '';
      if (!$('#operator-mfa-qr').getAttribute('src')) throw new Error('MFA QR unavailable');
      $('#operator-mfa-qr').hidden = false;
      $('#operator-mfa-form').hidden = false;
      b.hidden = true;
      mfaMessage('a.mfa_scan');
    }).catch(function () { mfaMessage('a.mfa_failed'); }).finally(function () { b.disabled = false; });
  });
  $('#operator-mfa-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var input = $('#operator-mfa-code'), submit = $('#operator-mfa-submit');
    if (submit.disabled || !operatorFactor) return;
    var code = input.value.trim();
    input.value = '';
    submit.disabled = true;
    TS.auth.mfaVerify(operatorFactor, code).then(function () { location.reload(); })
      .catch(function () { mfaMessage('a.mfa_bad_code'); })
      .finally(function () { submit.disabled = false; });
  });

  /* ------------------------------------------------------------- wiring */

  $('#btn-refresh').addEventListener('click', function () { load(); });
  $('#btn-signout').addEventListener('click', function () { TS.auth.signOut().finally(function () { location.replace('login.html'); }); });
  $('#btn-back').addEventListener('click', goList);
  $('#admin-search').addEventListener('input', function (e) { state.q = e.target.value; renderList(); });
  $('#plan-modal').addEventListener('click', function (e) { if (e.target === $('#plan-modal')) closePlan(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePlan(); });
  document.addEventListener('ts:lang', function () { closePlan(); TS.i18n.apply(); render(); });

  TS.i18n.apply();
  document.title = TS.t('doc.admin');

  TS.auth.ensure().then(function (s) {
    if (!s) { location.replace('login.html?next=' + encodeURIComponent(location.hash === '#setup-mfa' ? 'admin.html#setup-mfa' : 'admin.html')); return; }
    var m = /(?:^#|&)c=([^&]+)/.exec(location.hash || '');
    return TS.store.rpc('operator_mfa_status').then(function (status) {
      if (!status || !status.operator) return load();
      if (status.level !== 'aal2' && status.enforced) return beginMfa(false);
      if (status.level !== 'aal2' && location.hash === '#setup-mfa') return beginMfa(true);
      if (status.level !== 'aal2') $('#operator-mfa-start').hidden = false;
      return load().then(function () { if (m) openAccount(decodeURIComponent(m[1])); });
    }).catch(function () {
      // Compatibility until the AAL status RPC has been deployed. The server
      // remains the source of operator authorization in either mode.
      return load().then(function () { if (m) openAccount(decodeURIComponent(m[1])); });
    });
  });
})();
