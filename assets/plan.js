/* The plan page: what the four plans cost, which one the company is on, and a
   request that the operator answers. Nothing is paid here: the request is
   recorded for the console and the same words are offered on WhatsApp and by
   email, with the plan and its price in them. */
(function () {
  var params = new URLSearchParams(location.search);
  var want = String(params.get('plan') || '').toLowerCase();
  var PAID = ['starter', 'pro', 'agency'];
  if (PAID.indexOf(want) === -1) want = '';

  var PRICE = { free: '0', starter: '1,500', pro: '3,500', agency: '7,000' };
  /* [tours, rooms per tour]; null is unlimited */
  var LIMITS = { free: [1, 6], starter: [5, 10], pro: [20, 20], agency: [null, null] };
  var ORDER = ['free', 'starter', 'pro', 'agency'];
  var WA_NUMBER = '201126935422';
  var MAIL = 'owstour.support@gmail.com';

  var state = { company: null, request: null, email: '', busy: false, ready: false };

  function $(s) { return TS.$(s); }

  function toast(m) {
    var el = $('#dash-toast');
    if (!el) return;
    el.textContent = m;
    el.classList.add('on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { el.classList.remove('on'); }, 3600);
  }

  function showErr(m) {
    var el = $('#plan-error');
    if (!el) return;
    if (!m) { el.hidden = true; el.textContent = ''; return; }
    el.textContent = m;
    el.hidden = false;
  }

  function here() { return 'plan.html' + (want ? '?plan=' + want : ''); }

  function price(plan) { return TS.t('pl.price_fmt', { amount: PRICE[plan] }); }
  function priceShort(plan) { return TS.t('pl.price_short', { amount: PRICE[plan] }); }

  function toursText(n) {
    if (n === null) return TS.t('pl.tours_unlimited');
    return TS.t(n === 1 ? 'pl.tours_one' : 'pl.tours_many', { n: n });
  }
  function roomsText(n) {
    if (n === null) return TS.t('pl.rooms_unlimited');
    return TS.t(n === 1 ? 'pl.rooms_one' : 'pl.rooms_many', { n: n });
  }

  /* The words that leave the studio: the plan by name and its price, then the
     company and the signed-in account's email, so whoever answers on the number
     can tie the conversation to that company's account. */
  function askText(plan) {
    var text = TS.t('pl.wa_text', { plan: TS.t('plan.' + plan), price: priceShort(plan) });
    var name = state.company && String(state.company.name || '').trim();
    if (name && name !== 'My company') text += ' — ' + name;
    if (state.email) text += ' — ' + TS.t('pl.wa_account', { email: state.email });
    return text;
  }

  function waLink(plan) {
    return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(askText(plan));
  }
  function mailLink(plan) {
    return 'mailto:' + MAIL
      + '?subject=' + encodeURIComponent(TS.t('pl.mail_subject', { plan: TS.t('plan.' + plan) }))
      + '&body=' + encodeURIComponent(askText(plan));
  }

  function currentPlan() {
    return (state.company && state.company.plan) || 'free';
  }

  function card(plan) {
    var on = currentPlan() === plan;
    var asked = !!(state.request && state.request.plan === plan);
    /* the link can name a plan, but a request already on file speaks louder:
       only one card may carry the emphasis */
    var picked = want === plan && !on && !asked && !state.request;
    var cls = 'plan-card' + (on ? ' plan-card--on' : '') + (picked ? ' plan-card--pick' : '');

    var head = TS.el('div', { class: 'plan-card__name' }, [
      TS.el('h2', { text: TS.t('plan.' + plan) }),
      TS.el('span', { class: 'plan-card__flag', text: on ? TS.t('pl.current') : (asked ? TS.t('pl.requested_flag') : '') })
    ]);

    var priceRow = TS.el('div', { class: 'plan-card__price' }, [
      TS.el('span', { class: 'plan-card__amount', text: PRICE[plan] }),
      TS.el('span', { class: 'plan-card__unit', text: TS.t('pl.per_month') })
    ]);

    var list = TS.el('ul', { class: 'plan-card__list' });
    [toursText(LIMITS[plan][0]), roomsText(LIMITS[plan][1])].forEach(function (line) {
      list.appendChild(TS.el('li', { text: line }));
    });
    var extra = { free: ['pl.share'], starter: ['pl.branded'], pro: ['pl.branded', 'pl.own_domain', 'pl.stats'], agency: ['pl.branded', 'pl.own_domain', 'pl.users'] }[plan];
    extra.forEach(function (k) { list.appendChild(TS.el('li', { text: TS.t(k) })); });

    var action;
    if (plan === 'free') {
      action = TS.el('button', { class: 'btn ghost', type: 'button', disabled: 'disabled', text: TS.t(on ? 'pl.current_btn' : 'pl.included') });
    } else if (on) {
      action = TS.el('button', { class: 'btn ghost', type: 'button', disabled: 'disabled', text: TS.t('pl.current_btn') });
    } else if (asked) {
      action = TS.el('button', { class: 'btn ghost', type: 'button', disabled: 'disabled', text: TS.t('pl.requested_btn') });
    } else {
      action = TS.el('button', { class: 'btn ' + (picked ? 'gold' : 'ghost'), type: 'button', text: TS.t('pl.request_btn') });
      action.addEventListener('click', function () { ask(plan); });
    }

    return TS.el('div', { class: cls }, [head, priceRow, list, action]);
  }

  function render() {
    var grid = $('#plan-grid');
    grid.innerHTML = '';
    ORDER.forEach(function (p) { grid.appendChild(card(p)); });
    grid.setAttribute('aria-busy', 'false');

    var on = $('#plan-on');
    on.hidden = false;
    on.textContent = TS.t('pl.on', { plan: TS.t('plan.' + currentPlan()) });

    var setup = $('#plan-setup');
    setup.hidden = !!state.company;

    var box = $('#plan-handoff');
    var req = state.request;
    if (req) {
      $('#handoff-title').textContent = TS.t('pl.requested_title', { plan: TS.t('plan.' + req.plan) });
      $('#handoff-hint').textContent = TS.t('pl.requested_hint', { plan: TS.t('plan.' + req.plan), price: price(req.plan) });
      $('#handoff-wa').setAttribute('href', waLink(req.plan));
      $('#handoff-mail').setAttribute('href', mailLink(req.plan));
      $('#handoff-mail-addr').textContent = MAIL;
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function ask(plan) {
    if (state.busy) return;
    state.busy = true;
    showErr('');
    var grid = $('#plan-grid');
    grid.setAttribute('aria-busy', 'true');
    TS.store.rpc('request_plan', { p_plan: plan, p_source: 'plan-page' })
      .then(function () {
        return TS.store.rpc('my_plan_request').then(function (rows) {
          state.request = (rows && rows[0]) || { plan: plan };
        }, function () { state.request = { plan: plan }; });
      })
      .then(function () {
        render();
        toast(TS.t('pl.done'));
        var box = $('#plan-handoff');
        if (box && !box.hidden && box.scrollIntoView) {
          try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
        }
      })
      .catch(function (e) {
        showErr(TS.userError(e, 'pl.err'));
      })
      .finally(function () {
        state.busy = false;
        grid.setAttribute('aria-busy', 'false');
      });
  }

  function load() {
    return TS.auth.ensure().then(function (s) {
      if (!s) {
        location.replace('login.html?next=' + encodeURIComponent(here()));
        return null;
      }
      return Promise.all([
        TS.store.myCompany(s.user.id).catch(function () { return null; }),
        TS.store.rpc('my_plan_request').catch(function () { return null; })
      ]).then(function (r) {
        state.company = r[0] || null;
        state.request = (r[1] && r[1][0]) || null;
        state.email = String((s.user && s.user.email) || '');
        state.ready = true;
        render();
      });
    }).catch(function (e) {
      showErr(TS.userError(e, 'pl.err'));
    });
  }

  document.addEventListener('ts:lang', function () {
    if (!state.ready) return;
    render();
  });

  /* The labels written into the page, and the language switch itself. */
  TS.i18n.apply();

  var out = $('#btn-signout');
  if (out) out.addEventListener('click', function () {
    TS.auth.signOut().then(function () { location.replace('../ows-tour-site/'); });
  });

  load();
})();
