(function () {
  var LIMITS = { free: [1, 6], starter: [5, 10], pro: [20, 20], agency: [null, null], pay: [null, 20] };
  var PLAN_NAME = { free: 'Free', starter: 'Starter', pro: 'Pro', agency: 'Agency', pay: 'Pay per tour' };

  var state = { company: null, tours: [], user: null, logoBlob: null, logoUrl: null };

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

  function renderPlan() {
    var c = state.company;
    var l = limits();
    var used = state.tours.length;
    var bits = [PLAN_NAME[c.plan] || c.plan];
    bits.push(l[0] === null ? 'unlimited tours' : used + ' of ' + l[0] + ' tours used');
    bits.push(l[1] === null ? 'unlimited rooms per tour' : l[1] + ' rooms per tour');
    if (c.plan === 'pay') bits.push(c.tour_credits + ' credit' + (c.tour_credits === 1 ? '' : 's') + ' left');
    if (c.status !== 'active') bits.push('account disabled');
    $('#plan-strip').textContent = bits.join(' · ');
    $('#plan-strip').classList.toggle('warn', c.status !== 'active' || (l[0] !== null && used >= l[0]));
    $('#tour-count').textContent = String(used);

    var full = l[0] !== null && used >= l[0];
    var noCredit = c.plan === 'pay' && c.tour_credits < 1;
    $('#btn-new').disabled = full || noCredit || c.status !== 'active';
    $('#dash-hint').textContent = c.status !== 'active'
      ? 'This account is disabled, so publishing is switched off. Contact the operator.'
      : (full ? 'Your plan is full (' + l[0] + ' tour' + (l[0] === 1 ? '' : 's') + '). Delete a tour, or ask the operator to raise the plan.'
              : (noCredit ? 'No tour credits left. Ask the operator to add one.' : ''));
  }

  function rowFor(t) {
    var slug = t.company_slug || (state.company && state.company.slug) || '';
    var link = tourLink(t);
    var n = rooms(t).length;
    var meta = n + ' room' + (n === 1 ? '' : 's') + ' · ' + (t.published ? 'Published' : 'Hidden');

    var img = TS.el('div', { class: 'thumb' });
    if (thumbOf(t)) img.style.backgroundImage = 'url("' + thumbOf(t) + '")';

    var actions = TS.el('div', { class: 'row-actions' });
    function btn(label, cls, fn) {
      var b = TS.el('button', { class: 'btn ' + cls + ' sm', type: 'button', text: label });
      b.addEventListener('click', fn);
      actions.appendChild(b);
      return b;
    }

    btn('Open', 'ghost', function () { window.open(link, '_blank', 'noopener'); });
    btn('Edit', 'ghost', function () { location.href = 'index.html?edit=' + encodeURIComponent(t.id); });
    btn('Copy link', 'ghost', function () {
      navigator.clipboard.writeText(link).then(function () { toast('Link copied'); },
        function () { window.prompt('Copy this link', link); });
    });
    btn(t.published ? 'Hide' : 'Publish', 'ghost', function () {
      TS.store.setPublished(t.id, !t.published).then(function () {
        t.published = !t.published;
        render();
        toast(t.published ? 'Published' : 'Hidden from clients');
      }).catch(function (e) { toast(e.message); });
    });
    btn('Duplicate', 'ghost', function () {
      TS.store.duplicateTour(t, slug).then(function () { return loadTours(); })
        .then(function () { toast('Duplicated'); })
        .catch(function (e) { toast(e.message); });
    });
    btn('Delete', 'danger', function () {
      if (!window.confirm('Delete "' + (t.title || 'this tour') + '"? The link stops working.')) return;
      TS.store.deleteTour(t.id).then(function () { return loadTours(); })
        .then(function () { toast('Deleted'); })
        .catch(function (e) { toast(e.message); });
    });

    return TS.el('li', { class: 'tour-row' }, [
      img,
      TS.el('div', { class: 'tour-main' }, [
        TS.el('h3', { text: t.title || 'Untitled tour' }),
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
    $('#co-sub').textContent = PLAN_NAME[c.plan] || c.plan;
    var mark = $('#co-mark');
    mark.innerHTML = '';
    if (c.logo_url) mark.appendChild(TS.el('img', { src: c.logo_url, alt: c.name }));
    else mark.textContent = (c.name || 'T').slice(0, 1).toUpperCase();
  }

  function loadTours() {
    return TS.store.listMine(state.user.id).then(function (rows) {
      state.tours = rows || [];
      render();
    });
  }

  function showCompanyForm(editing) {
    var c = state.company;
    $('#company').hidden = false;
    $('#company-title').textContent = editing ? 'Company details' : 'Set up your company';
    $('#co-input-name').value = c ? c.name : '';
    $('#co-input-slug').value = c ? c.slug : '';
    $('#co-save').textContent = editing ? 'Save changes' : 'Create my account';
    $('#co-cancel').hidden = !editing;
    $('#co-error').hidden = true;
    var preview = $('#co-logo-preview');
    preview.innerHTML = '';
    var url = state.logoUrl || (c && c.logo_url);
    if (url) { preview.hidden = false; preview.appendChild(TS.el('img', { src: url, alt: 'Logo' })); }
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
    preview.appendChild(TS.el('img', { src: state.logoUrl, alt: 'Logo' }));
  });

  $('#co-save').addEventListener('click', function () {
    var name = $('#co-input-name').value.trim();
    var slug = slugify($('#co-input-slug').value.trim() || name);
    if (!name) return err('Give your company a name.');
    if (!slug) return err('Pick a link name.');
    var btn = $('#co-save');
    btn.disabled = true;
    var work = state.logoBlob ? TS.store.uploadLogo(state.user.id, state.logoBlob) : Promise.resolve(state.company && state.company.logo_url);
    work.then(function (logoUrl) {
      var patch = { name: name, slug: slug, logo_url: logoUrl || null };
      return state.company ? TS.store.updateCompany(state.user.id, patch)
                           : TS.store.saveCompany(Object.assign({ id: state.user.id }, patch));
    }).then(function (row) {
      state.company = row;
      state.logoBlob = null;
      btn.disabled = false;
      $('#company').hidden = true;
      $('#dash').hidden = false;
      toast('Saved');
      return loadTours();
    }).catch(function (e) {
      btn.disabled = false;
      err(e.message);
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
    TS.auth.signOut();
    location.replace('login.html');
  });
  $('#btn-new').addEventListener('click', function () { location.href = 'index.html'; });

  TS.auth.ensure().then(function (session) {
    if (!session) { location.replace('login.html?next=dashboard.html'); return; }
    state.user = session.user;
    return TS.store.myCompany(session.user.id).then(function (c) {
      if (!c) { showCompanyForm(false); return; }
      state.company = c;
      $('#dash').hidden = false;
      render();
      return loadTours();
    });
  }).catch(function (e) {
    $('#co-sub').textContent = 'Could not load your account';
    toast(e.message);
  });
})();
