(function () {
  var PLANS = ['free', 'starter', 'pro', 'agency', 'pay'];
  var state = { rows: [], open: {} };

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

  function load() {
    return TS.store.rpc('admin_overview').then(function (rows) {
      state.rows = rows || [];
      $('#admin-denied').hidden = true;
      render();
    }).catch(function (e) {
      if (/NOT_ADMIN/i.test(e.detail || '') || /NOT_ADMIN/i.test(e.message || '')) {
        $('#admin-denied').hidden = false;
        $('#admin-strip').textContent = TS.t('a.unavailable');
      } else {
        $('#admin-strip').textContent = TS.userError(e);
      }
    });
  }

  function act(fn, okMsg) {
    return fn().then(function () { toast(okMsg); return load(); })
      .catch(function (e) { toast(TS.userError(e)); });
  }

  function toursBlock(row) {
    var box = TS.el('div', { class: 'admin-tours' });
    box.textContent = TS.t('c.loading');
    TS.store.rpc('admin_tours', { p_owner: row.company_id }).then(function (tours) {
      box.innerHTML = '';
      if (!tours || !tours.length) {
        box.appendChild(TS.el('p', { class: 'hint', text: TS.t('a.no_tours') }));
        return;
      }
      tours.forEach(function (t) {
        var href = new URL('index.html?c=' + encodeURIComponent(row.slug) + '&t=' + encodeURIComponent(t.id), location.href).href;
        var a = TS.el('a', { class: 'admin-tour', href: href, target: '_blank', rel: 'noopener' });
        a.appendChild(TS.el('span', { text: t.title || t.id }));
        a.appendChild(TS.el('span', { class: 'hint', text: TS.t('a.rooms', { n: t.rooms }) + ' · ' + TS.t(t.published ? 'd.published' : 'd.hidden') + ' · ' + when(t.updated_at) }));
        box.appendChild(a);
      });
    }).catch(function (e) { box.textContent = TS.userError(e); });
    return box;
  }

  function rowEl(row) {
    var planSel = TS.el('select', { class: 'mini-select', 'aria-label': TS.t('a.plan_for', { name: row.name }) });
    PLANS.forEach(function (p) {
      var o = TS.el('option', { value: p, text: TS.t('plan.' + p) });
      if (p === row.plan) o.selected = true;
      planSel.appendChild(o);
    });
    planSel.addEventListener('change', function () {
      act(function () { return TS.store.rpc('admin_set_company', { p_id: row.company_id, p_status: null, p_plan: planSel.value }); },
        TS.t('a.plan_set', { name: row.name, plan: TS.t('plan.' + planSel.value) }));
    });

    var statusBtn = TS.el('button', {
      class: 'btn ' + (row.status === 'active' ? 'danger' : 'gold') + ' sm',
      type: 'button',
      text: row.status === 'active' ? TS.t('a.disable') : TS.t('a.enable')
    });
    statusBtn.addEventListener('click', function () {
      var next = row.status === 'active' ? 'disabled' : 'active';
      if (next === 'disabled' && !window.confirm(TS.t('a.confirm_disable', { name: row.name }))) return;
      act(function () { return TS.store.rpc('admin_set_company', { p_id: row.company_id, p_status: next, p_plan: null }); },
        TS.t('a.status_set', { name: row.name, status: TS.t(next === 'active' ? 'a.active' : 'a.disabled') }));
    });

    var creditBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.credit') });
    creditBtn.addEventListener('click', function () {
      act(function () { return TS.store.rpc('admin_add_credits', { p_id: row.company_id, p_n: 1 }); }, TS.t('a.credit_added'));
    });

    var toursBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: TS.t('a.tours_btn', { n: row.tours }) });
    var block = null;
    toursBtn.addEventListener('click', function () {
      if (block) { block.remove(); block = null; return; }
      block = toursBlock(row);
      li.appendChild(block);
    });

    var actions = TS.el('div', { class: 'row-actions' }, [planSel, statusBtn, creditBtn, toursBtn]);

    var li = TS.el('li', { class: 'admin-row' + (row.status === 'active' ? '' : ' off') }, [
      TS.el('div', { class: 'admin-main' }, [
        TS.el('h3', { text: row.name }),
        TS.el('p', { class: 'tour-meta', text: row.email + ' · ' + row.slug + ' · ' + TS.t('a.joined', { date: when(row.created_at) }) })
      ]),
      TS.el('div', { class: 'admin-stats' }, [
        TS.el('span', { text: TS.t(row.tours === 1 ? 'a.tours_one' : 'a.tours_many', { n: row.tours }) }),
        TS.el('span', { text: TS.t('a.rooms', { n: row.rooms }) }),
        TS.el('span', { text: mb(row.bytes) }),
        TS.el('span', { text: TS.t('plan.' + row.plan) + (row.plan === 'pay' ? ' (' + TS.t('d.credits_many', { n: row.tour_credits }) + ')' : '') }),
        TS.el('span', { class: row.status === 'active' ? 'ok' : 'bad', text: TS.t(row.status === 'active' ? 'a.active' : 'a.disabled') })
      ]),
      actions
    ]);
    return li;
  }

  function render() {
    var list = $('#admin-list');
    list.innerHTML = '';
    state.rows.forEach(function (r) { list.appendChild(rowEl(r)); });
    $('#admin-empty').hidden = state.rows.length > 0;
    var tours = 0, bytes = 0;
    state.rows.forEach(function (r) { tours += Number(r.tours || 0); bytes += Number(r.bytes || 0); });
    $('#admin-strip').textContent = TS.t(state.rows.length === 1 ? 'a.summary_one' : 'a.summary_many', { n: state.rows.length, tours: TS.t(tours === 1 ? 'a.tours_one' : 'a.tours_many', { n: tours }), mb: mb(bytes) });
    $('#admin-sub').textContent = (TS.auth.user() || {}).email || TS.t('a.operator');
  }

  $('#btn-refresh').addEventListener('click', function () { load(); });
  $('#btn-signout').addEventListener('click', function () { TS.auth.signOut(); location.replace('login.html'); });

  TS.i18n.apply();
  document.title = TS.t('doc.admin');
  document.addEventListener('ts:lang', function () {
    TS.i18n.apply();
    document.title = TS.t('doc.admin');
    $('#dash-toast').classList.remove('on');
    if (!$('#admin-denied').hidden) $('#admin-strip').textContent = TS.t('a.unavailable');
    else render();
  });

  TS.auth.ensure().then(function (s) {
    if (!s) { location.replace('login.html?next=admin.html'); return; }
    return load();
  });
})();
