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
        $('#admin-strip').textContent = 'Not available on this account.';
      } else {
        $('#admin-strip').textContent = e.message;
      }
    });
  }

  function act(fn, okMsg) {
    return fn().then(function () { toast(okMsg); return load(); })
      .catch(function (e) { toast(e.message); });
  }

  function toursBlock(row) {
    var box = TS.el('div', { class: 'admin-tours' });
    box.textContent = 'Loading tours…';
    TS.store.rpc('admin_tours', { p_owner: row.company_id }).then(function (tours) {
      box.innerHTML = '';
      if (!tours || !tours.length) {
        box.appendChild(TS.el('p', { class: 'hint', text: 'No tours yet.' }));
        return;
      }
      tours.forEach(function (t) {
        var href = new URL('index.html?c=' + encodeURIComponent(row.slug) + '&t=' + encodeURIComponent(t.id), location.href).href;
        var a = TS.el('a', { class: 'admin-tour', href: href, target: '_blank', rel: 'noopener' });
        a.appendChild(TS.el('span', { text: t.title || t.id }));
        a.appendChild(TS.el('span', { class: 'hint', text: t.rooms + ' rooms · ' + (t.published ? 'published' : 'hidden') + ' · ' + when(t.updated_at) }));
        box.appendChild(a);
      });
    }).catch(function (e) { box.textContent = e.message; });
    return box;
  }

  function rowEl(row) {
    var planSel = TS.el('select', { class: 'mini-select', 'aria-label': 'Plan for ' + row.name });
    PLANS.forEach(function (p) {
      var o = TS.el('option', { value: p, text: p });
      if (p === row.plan) o.selected = true;
      planSel.appendChild(o);
    });
    planSel.addEventListener('change', function () {
      act(function () { return TS.store.rpc('admin_set_company', { p_id: row.company_id, p_status: null, p_plan: planSel.value }); },
        row.name + ' is on ' + planSel.value);
    });

    var statusBtn = TS.el('button', {
      class: 'btn ' + (row.status === 'active' ? 'danger' : 'gold') + ' sm',
      type: 'button',
      text: row.status === 'active' ? 'Disable' : 'Enable'
    });
    statusBtn.addEventListener('click', function () {
      var next = row.status === 'active' ? 'disabled' : 'active';
      if (next === 'disabled' && !window.confirm('Disable ' + row.name + '? Their tours stop serving and they cannot publish.')) return;
      act(function () { return TS.store.rpc('admin_set_company', { p_id: row.company_id, p_status: next, p_plan: null }); },
        row.name + ' is ' + next);
    });

    var creditBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: '+1 credit' });
    creditBtn.addEventListener('click', function () {
      act(function () { return TS.store.rpc('admin_add_credits', { p_id: row.company_id, p_n: 1 }); }, 'Credit added');
    });

    var toursBtn = TS.el('button', { class: 'btn ghost sm', type: 'button', text: 'Tours (' + row.tours + ')' });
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
        TS.el('p', { class: 'tour-meta', text: row.email + ' · ' + row.slug + ' · joined ' + when(row.created_at) })
      ]),
      TS.el('div', { class: 'admin-stats' }, [
        TS.el('span', { text: row.tours + ' tour' + (row.tours === 1 ? '' : 's') }),
        TS.el('span', { text: row.rooms + ' rooms' }),
        TS.el('span', { text: mb(row.bytes) }),
        TS.el('span', { text: row.plan + (row.plan === 'pay' ? ' (' + row.tour_credits + ' credits)' : '') }),
        TS.el('span', { class: row.status === 'active' ? 'ok' : 'bad', text: row.status })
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
    $('#admin-strip').textContent = state.rows.length + ' compan' + (state.rows.length === 1 ? 'y' : 'ies') +
      ' · ' + tours + ' tours · ' + mb(bytes) + ' stored';
    $('#admin-sub').textContent = (TS.auth.user() || {}).email || 'Operator view';
  }

  $('#btn-refresh').addEventListener('click', function () { load(); });
  $('#btn-signout').addEventListener('click', function () { TS.auth.signOut(); location.replace('login.html'); });

  TS.auth.ensure().then(function (s) {
    if (!s) { location.replace('login.html?next=admin.html'); return; }
    return load();
  });
})();
