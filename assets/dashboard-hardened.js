(function () {
  var LIMITS = { free: [1, 6], starter: [5, 10], pro: [20, 20], agency: [null, null], pay: [null, 20] };
  

  var state = { company: null, tours: [], user: null, logoBlob: null, logoUrl: null, storage: null };

  function $(s) { return TS.$(s); }

  function toast(msg) {
    var el = $('#dash-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { el.classList.remove('on'); }, 3600);
  }

  function tourLink(t) {
    return new URL('index.html?c=' + encodeURIComponent(t.company_slug || (state.company && state.company.slug) || '') + '&t=' + encodeURIComponent(t.id), location.href).href;
  }

  function rooms(t) { return ((t.data || {}).rooms || []); }
  function thumbOf(t) { var r = rooms(t)[0]; return (r && r.img) || ''; }

  function limits() { return LIMITS[(state.company && state.company.plan) || 'free'] || LIMITS.free; }

  function renderStorageNotice() {
    var n = $('#storage-usage-notice');
    if (!n) {
      n = TS.el('p', { id: 'storage-usage-notice', class: 'hint', 'aria-live': 'polite' });
      $('#plan-strip').insertAdjacentElement('afterend', n);
    }
    var ar = TS.i18n.isRTL();
    var notice = ar ? 'بنقيس استخدام مساحة الصور. مفيش حد إجمالي جديد ولا منع للرفع بسبب القياس.'
      : 'We’re measuring image storage use. This does not add a total storage cap or block uploads.';
    if (state.storage && Number.isFinite(Number(state.storage.bytes))) {
      var nf = new Intl.NumberFormat(ar ? 'ar-EG' : 'en', { maximumFractionDigits: 1 });
      var size = nf.format(Number(state.storage.bytes) / (1024 * 1024));
      var files = nf.format(Number(state.storage.files));
      var partial = Number(state.storage.unmeasured_files) > 0;
      notice += ar ? ' المساحة المقاسة: ' + size + ' ميبيبايت، الملفات المخزنة: ' + files + '.'
        : ' Measured storage: ' + size + ' MiB across ' + files + ' stored files.';
      if (partial) notice += ar ? ' بعض الملفات لسه حجمها مش متاح.' : ' Sizes are unavailable for some files.';
    }
    n.textContent = notice;
  }

  function loadStorageUsage() {
    return TS.store.rpc('get_my_storage_usage').then(function (usage) {
      if (!usage || typeof usage !== 'object' || Array.isArray(usage)) return;
      state.storage = usage;
      renderStorageNotice();
    }).catch(function () { /* A missing meter must never block the dashboard or uploads. */ });
  }

  function renderPlan() {
    var c = state.company;
    var l = limits();
    var used = state.tours.length;
    var bits = [TS.t('plan.' + c.plan)];
    bits.push(l[0] === null ? TS.t('d.unlimited_tours') : TS.t('d.tours_used', { used: used, max: l[0] }));
    bits.push(l[1] === null ? TS.t('d.unlimited_rooms') : TS.t('d.rooms_per_tour', { n: l[1] }));
    if (c.plan === 'pay') bits.push(c.tour_credits === 1 ? TS.t('d.credits_one') : TS.t('d.credits_many', { n: c.tour_credits }));
    if (c.status !== 'active') bits.push(TS.t('d.account_disabled'));
    $('#plan-strip').textContent = bits.join(' · ');
    $('#plan-strip').classList.toggle('warn', c.status !== 'active' || (l[0] !== null && used >= l[0]));
    $('#tour-count').textContent = String(used);
    renderStorageNotice();

    var full = l[0] !== null && used >= l[0];
    var noCredit = c.plan === 'pay' && c.tour_credits < 1;
    $('#btn-new').disabled = full || noCredit || c.status !== 'active';
    $('#dash-hint').textContent = c.status !== 'active'
      ? TS.t('d.disabled_hint')
      : (full ? TS.t(l[0] === 1 ? 'd.usage_full' : 'd.usage_full_pl', { n: l[0] })
              : (noCredit ? TS.t('d.no_credit') : ''));
  }

  function rowFor(t) {
    var slug = t.company_slug || (state.company && state.company.slug) || '';
    var link = tourLink(t);
    var n = rooms(t).length;
    var meta = TS.t(n === 1 ? 'd.rooms_one' : 'd.rooms_many', { n: n, state: t.published ? TS.t('d.published') : TS.t('d.hidden') });

    var img = TS.el('div', { class: 'thumb' });
    if (thumbOf(t)) TS.thumb(img, thumbOf(t));

    var actions = TS.el('div', { class: 'row-actions' });
    function btn(label, cls, fn) {
      var b = TS.el('button', { class: 'btn ' + cls + ' sm', type: 'button', text: label });
      b.addEventListener('click', fn);
      actions.appendChild(b);
      return b;
    }

    btn(TS.t('c.open'), 'ghost', function () { window.open(link, '_blank', 'noopener'); });
    btn(TS.t('c.edit'), 'ghost', function () { location.href = 'index.html?edit=' + encodeURIComponent(t.id); });
    btn(TS.t('c.copylink'), 'ghost', function () {
      navigator.clipboard.writeText(link).then(function () { toast(TS.t('d.link_copied')); },
        function () { window.prompt(TS.t('c.copylink'), link); });
    });
    btn(t.published ? TS.t('d.hide') : TS.t('d.publish'), 'ghost', function () {
      TS.store.setPublished(t.id, !t.published).then(function () {
        t.published = !t.published;
        render();
        toast(t.published ? TS.t('d.published_toast') : TS.t('d.hidden_toast'));
      }).catch(function (e) { toast(TS.userError(e)); });
    });
    btn(TS.t('c.duplicate'), 'ghost', function () {
      TS.store.duplicateTour(t, slug).then(function () { return loadTours(); })
        .then(function () { toast(TS.t('d.duplicated')); })
        .catch(function (e) { toast(TS.userError(e)); });
    });
    btn(TS.t('c.delete'), 'danger', function () {
      if (!window.confirm(t.title ? TS.t('d.confirm_delete', { title: t.title }) : TS.t('d.confirm_delete_t'))) return;
      TS.store.deleteTour(t.id).then(function () { return loadTours(); })
        .then(function () { toast(TS.t('d.deleted')); })
        .catch(function (e) { toast(TS.userError(e)); });
    });

    return TS.el('li', { class: 'tour-row' }, [
      img,
      TS.el('div', { class: 'tour-main' }, [
        TS.el('h3', { text: t.title || TS.t('d.untitled') }),
        TS.el('p', { class: 'tour-meta', text: meta })
      ]),
      actions
    ]);
  }

  function render() {
    var list = $('#tour-list');
    list.innerHTML = '';
    state.tours.forEach(function (t) { list.appendChild(rowFor(t)); });
    $('#tours-empty').hidden = state.tours.length > 0;
    renderPlan();
    var c = state.company;
    $('#co-name').textContent = c.name;
    $('#co-sub').textContent = TS.t('plan.' + c.plan);
    var mark = $('#co-mark');
    mark.innerHTML = '';
    if (c.logo_url) mark.appendChild(TS.img(TS.el('img', { alt: c.name }), c.logo_url));
    else mark.textContent = 'OWS';
  }

  function loadTours() {
    return TS.store.listMine(state.user.id).then(function (rows) {
      state.tours = rows || [];
      render();
    });
  }

  function translateCompanyForm(editing) {
    $('#company-title').textContent = TS.t(editing ? 'd.edit_title' : 'd.setup_title');
    $('#co-save').textContent = TS.t(editing ? 'c.save' : 'd.create');
    $('#co-slug-preview').textContent = TS.t('d.slug_hint', { slug: '\u2066raif-interiors\u2069' });
    var im = $('#co-logo-preview img'); if (im) im.alt = TS.t('d.logo_alt');
  }

  function showCompanyForm(editing) {
    translateCompanyForm(editing);
    var c = state.company;
    $('#company').hidden = false;
    $('#company-title').textContent = editing ? TS.t('d.edit_title') : TS.t('d.setup_title');
    $('#co-input-name').value = c ? c.name : '';
    $('#co-input-slug').value = c ? c.slug : '';
    $('#co-save').textContent = editing ? TS.t('c.save') : TS.t('d.create');
    $('#co-cancel').hidden = !editing;
    $('#co-error').hidden = true;
    var preview = $('#co-logo-preview');
    preview.innerHTML = '';
    var url = state.logoUrl || (c && c.logo_url);
    if (url) { preview.hidden = false; preview.appendChild(TS.img(TS.el('img', { alt: TS.t('d.logo_alt') }), url)); }
    else preview.hidden = true;
    if (!editing) $('#company').scrollIntoView({ block: 'start' });
  }

  function slugify(s) { return TS.slugify(s, 'company'); }

  $('#co-input-name').addEventListener('input', function () {
    if (!$('#co-input-slug').dataset.touched) $('#co-input-slug').value = slugify($('#co-input-name').value);
  });
  $('#co-input-slug').addEventListener('input', function (e) { e.target.dataset.touched = '1'; });

  $('#co-logo').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    state.logoBlob = f;
    if (state.logoUrl) URL.revokeObjectURL(state.logoUrl);
    state.logoUrl = URL.createObjectURL(f);
    var preview = $('#co-logo-preview');
    preview.innerHTML = '';
    preview.hidden = false;
    preview.appendChild(TS.el('img', { src: state.logoUrl, alt: TS.t('d.logo_alt') }));
  });

  $('#co-save').addEventListener('click', function () {
    var name = $('#co-input-name').value.trim();
    var slug = slugify($('#co-input-slug').value.trim() || name);
    var btn = $('#co-save');
    if (!name) return err(TS.t('d.err_name'));
    if (!slug) return err(TS.t('d.err_slug'));
    btn.disabled = true;
    var details = { name: name, slug: slug };
    var work = state.company
      ? TS.store.updateCompany(state.user.id, details)
      : TS.store.saveCompany(Object.assign({ id: state.user.id }, details));
    work.then(function (row) {
      state.company = row;
      if (!state.logoBlob) return row;
      return TS.store.uploadLogo(state.user.id, state.logoBlob).then(function (logoUrl) {
        return TS.store.updateCompany(state.user.id, { logo_url: logoUrl });
      });
    }).then(function (row) {
      state.company = row;
      state.logoBlob = null;
      btn.disabled = false;
      $('#company').hidden = true;
      $('#dash').hidden = false;
      toast(TS.t('d.saved'));
      return loadTours();
    }).catch(function (e) {
      btn.disabled = false;
      err(TS.userError(e));
    });

    function err(msg) {
      var el = $('#co-error');
      el.textContent = msg;
      el.hidden = false;
      btn.disabled = false;
    }
  });

  $('#co-cancel').addEventListener('click', function () { $('#company').hidden = true; });
  $('#btn-company').addEventListener('click', function () { showCompanyForm(!!state.company); });
  $('#btn-signout').addEventListener('click', function () {
    TS.auth.signOut().finally(function () { location.replace('login.html'); });
  });
  $('#btn-new').addEventListener('click', function () { location.href = 'index.html?new=1'; });

  TS.i18n.apply();
  document.title = TS.t('doc.dash');
  document.addEventListener('ts:lang', function () {
    TS.i18n.apply();
    document.title = TS.t('doc.dash');
    $('#co-error').hidden = true;
    $('#dash-toast').classList.remove('on');
    if (state.company) render();
    if (!$('#company').hidden) translateCompanyForm(!!state.company);
  });

  /* The operator console is reachable only by URL otherwise, so the one
     account that passes is_admin() gets a link to it here. The database stays
     the gate: this only decides whether to show the door. */
  function showOperatorLink() {
    return TS.store.rpc('operator_mfa_status').then(function (status) {
      var el = $('#foot-ops');
      if (el && status && status.operator) el.hidden = false;
    }).catch(function () {});
  }

  TS.auth.ensure().then(function (session) {
    if (!session) { location.replace('login.html?next=dashboard.html'); return; }
    state.user = session.user;
    showOperatorLink();
    return TS.store.myCompany(session.user.id).then(function (c) {
      if (!c) { showCompanyForm(false); return; }
      state.company = c;
      $('#dash').hidden = false;
      render();
      loadStorageUsage();
      return loadTours();
    });
  }).catch(function (e) {
    $('#co-sub').textContent = TS.t('d.could_not_load');
    toast(TS.userError(e));
  });
})();
