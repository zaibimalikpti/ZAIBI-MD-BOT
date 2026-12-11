(() => {
  const $ = (id) => document.getElementById(id);
  const show = (el, visible) => (typeof el === 'string' ? $(el) : el).classList.toggle('hidden', !visible);
  const KEY_STORAGE = 'wjt-pairing-key';
  const PREFIX = '.';

  const STATUS = {
    idle: ['Not linked', 'bg-slate-400'],
    starting: ['Starting…', 'bg-amber-400'],
    pairing: ['Waiting for you', 'bg-amber-400'],
    connecting: ['Reconnecting…', 'bg-amber-400'],
    connected: ['Online 24/7', 'bg-emerald-500'],
    logged_out: ['Logged out', 'bg-red-500'],
    offline: ['Offline', 'bg-red-500'],
    error: ['Needs attention', 'bg-red-500'],
    managed: ['Dashboard mode', 'bg-slate-400'],
    locked: ['Locked', 'bg-slate-400'],
  };

  const COMMANDS = [
    ['play', 'Media', 'Song download karein'],
    ['video', 'Media', 'YouTube video'],
    ['tiktok', 'Media', 'TikTok downloader'],
    ['instagram', 'Media', 'Instagram reels'],
    ['sticker', 'Media', 'Image ko sticker banayein'],
    ['removebg', 'Media', 'Background remove'],
    ['gpt', 'AI', 'ChatGPT se poochein'],
    ['gemini', 'AI', 'Google Gemini AI'],
    ['translate', 'AI', 'Text translate karein'],
    ['summarise', 'AI', 'Lamba text short karein'],
    ['tagall', 'GROUP', 'Sab members tag'],
    ['hidetag', 'GROUP', 'Hidden tag message'],
    ['kick', 'GROUP', 'Member remove'],
    ['antilink', 'GROUP', 'Links block karein'],
    ['welcome', 'GROUP', 'Welcome message on/off'],
    ['goodnight', 'Greetings', 'Good night wish'],
    ['roseday', 'Greetings', 'Rose day wish'],
    ['compliment', 'Greetings', 'Kisi ki tareef'],
    ['quote', 'Greetings', 'Motivational quote'],
    ['joke', 'Greetings', 'Ek joke sunein'],
  ];

  let current = null;
  let method = 'pairing';
  let lastMethod = 'pairing';
  let pollTimer = null;
  let toastTimer = null;

  const getKey = () => sessionStorage.getItem(KEY_STORAGE) || '';

  async function api(path, options = {}) {
    const res = await fetch(path, {
      ...options,
      headers: { 'Content-Type': 'application/json', 'x-pairing-key': getKey(), ...(options.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function toast(message) {
    $('toast-msg').textContent = message;
    const el = $('toast');
    el.classList.remove('hidden');
    el.classList.add('flex');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
      el.classList.remove('flex');
    }, 1800);
  }

  function showNotice(message, tone = 'error') {
    const el = $('notice');
    el.textContent = message || '';
    el.dataset.tone = message ? tone : '';
    show(el, Boolean(message));
  }

  function setStatus(status) {
    const [label, dot] = STATUS[status] || [status, 'bg-slate-400'];
    $('status-text').textContent = label;
    $('avatar-dot').className = `absolute bottom-0 right-0 w-3.5 h-3.5 ${dot} border-2 border-white rounded-full`;
  }

  function formatAge(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
  }

  function showResult(view) {
    show('pairing-result-box', Boolean(view));
    for (const v of ['waiting', 'code-view', 'qr-view']) show(`result-${v}`, v === view);
    show('pairing-actions', view === 'code-view' || view === 'qr-view' || view === 'waiting');
  }

  function render(data) {
    current = data;
    const managed = data.mode === 'dashboard';
    const locked = !managed && data.passwordRequired && !data.authorized;
    const status = managed ? 'managed' : locked ? 'locked' : data.status;
    setStatus(status);

    const linked = !managed && !locked && ['connected', 'connecting'].includes(data.status);
    const pairing = !managed && !locked && ['starting', 'pairing'].includes(data.status);
    const problem = !managed && !locked && ['logged_out', 'offline', 'error'].includes(data.status);

    show('managed-view', managed);
    show('unlock-form', locked);
    show('setup', !managed && !locked && !linked && !pairing);
    show('linked-view', linked);
    show('problem-view', problem);

    if (managed || locked) return showResult(null);

    if (!data.passwordRequired && data.status !== 'connected') {
      showNotice('Is page ka URL jis ke paas hai woh number pair kar sakta hai. Server par PAIRING_PASSWORD set karein taake page lock ho jaye.', 'warn');
    } else if ($('notice').dataset.tone === 'warn') {
      showNotice('');
    }

    if (linked) {
      $('linked-title').textContent = data.status === 'connected'
        ? 'WhatsApp Successfully Linked! Bot is now active 24/7.'
        : 'Reconnecting to WhatsApp…';
      $('connected-number').textContent = [data.name, data.number].filter(Boolean).join(' · ');
      return showResult(null);
    }

    if (problem) {
      $('problem-title').textContent = data.status === 'logged_out' ? 'Logged out from WhatsApp' : 'Connection stopped';
      $('problem-text').textContent = data.status === 'logged_out'
        ? 'Ye device Linked Devices se hata diya gaya. Dobara pair karein.'
        : data.error || 'Bot ka WhatsApp se connection toot gaya. Dobara pair karein.';
    }

    if (data.status === 'pairing' && data.method === 'qr' && data.qr) {
      $('qr-img').src = data.qr;
      return showResult('qr-view');
    }
    if (data.status === 'pairing' && data.code) {
      $('generated-pair-code').textContent = data.code;
      $('generated-pair-code').setAttribute('aria-label', `Pairing code ${data.code.split('').join(' ')}`);
      $('code-age').textContent = data.codeIssuedAt
        ? `Issued ${formatAge(Date.now() - data.codeIssuedAt)} ago. Code galat ya expire ho to "New Code" dabayein.`
        : '';
      return showResult('code-view');
    }
    if (pairing) {
      $('waiting-text').textContent = data.method === 'qr' ? 'QR code ban raha hai, thora intezar karein…' : 'Code ban raha hai, thora intezar karein…';
      return showResult('waiting');
    }
    return showResult(null);
  }

  async function refresh() {
    try {
      render(await api('/api/status'));
    } catch (e) {
      setStatus('offline');
      showNotice('Bot server se rabta nahi ho raha. Dobara koshish ho rahi hai…');
    }
    schedule();
  }

  function schedule() {
    clearTimeout(pollTimer);
    if (document.hidden) return;
    const busy = current && ['starting', 'pairing', 'connecting'].includes(current.status);
    pollTimer = setTimeout(refresh, busy ? 1500 : 5000);
  }

  async function withBusy(button, task) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      await task();
    } catch (e) {
      showNotice(e.message);
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  async function startPairing(kind) {
    showNotice('');
    lastMethod = kind;
    const body = { method: kind };
    if (kind === 'pairing') {
      const input = $('phone-input');
      const number = input.value.replace(/\D/g, '');
      if (number.length < 8 || number.length > 15) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        throw new Error('Pura number country code ke saath likhein, e.g. 923409990011.');
      }
      input.removeAttribute('aria-invalid');
      body.number = number;
    }
    await api('/api/pair', { method: 'POST', body: JSON.stringify(body) });
    render({ ...current, status: 'starting', method: kind, code: null, qr: null });
    refresh();
  }

  async function submitSession() {
    showNotice('');
    const sessionId = $('session-input').value.trim();
    if (!sessionId) {
      $('session-input').focus();
      throw new Error('Pehle apna Session ID paste karein.');
    }
    await api('/api/session', { method: 'POST', body: JSON.stringify({ sessionId }) });
    $('session-input').value = '';
    refresh();
  }

  const BUTTON_LABELS = { pairing: ['fa-bolt', 'Get Code'], qr: ['fa-qrcode', 'Show QR Code'], session: ['fa-link', 'Link Session'] };

  function selectMethod(next) {
    method = next;
    document.querySelectorAll('.method-tab').forEach((tab) => {
      const active = tab.dataset.method === next;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    show('phone-field', next === 'pairing');
    show('qr-hint', next === 'qr');
    show('session-field', next === 'session');
    const [icon, label] = BUTTON_LABELS[next];
    $('get-code-icon').className = `fa-solid ${icon}`;
    $('get-code-btn-text').textContent = label;
  }

  const tabs = [...document.querySelectorAll('.method-tab')];
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectMethod(tab.dataset.method));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(index + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      selectMethod(next.dataset.method);
      next.focus();
    });
  });

  $('phone-input').addEventListener('input', (e) => {
    const cleaned = e.target.value.replace(/\D/g, '');
    if (cleaned !== e.target.value) e.target.value = cleaned;
  });

  $('pair-form').addEventListener('submit', (e) => {
    e.preventDefault();
    withBusy($('get-code-btn'), () => (method === 'session' ? submitSession() : startPairing(method)));
  });

  $('unlock-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const key = $('unlock-input').value;
    withBusy(e.target.querySelector('button'), async () => {
      if (!key) throw new Error('Password likhein.');
      sessionStorage.setItem(KEY_STORAGE, key);
      try {
        await api('/api/auth', { method: 'POST' });
      } catch (err) {
        sessionStorage.removeItem(KEY_STORAGE);
        throw err;
      }
      $('unlock-input').value = '';
      showNotice('');
      refresh();
    });
  });

  document.addEventListener('click', (e) => {
    const scroll = e.target.closest('[data-scroll]');
    if (scroll) {
      $(scroll.dataset.scroll).scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const button = e.target.closest('[data-action]');
    if (!button) return;
    withBusy(button, async () => {
      if (button.dataset.action === 'cancel') {
        await api('/api/cancel', { method: 'POST' });
        refresh();
        return;
      }
      const kind = current?.method === 'qr' ? 'qr' : lastMethod;
      if (kind === 'pairing' && !$('phone-input').value) {
        await api('/api/cancel', { method: 'POST' }).catch(() => {});
        selectMethod('pairing');
        showNotice('Naya code lene ke liye apna number dobara likhein.', 'warn');
        refresh();
        return;
      }
      await startPairing(kind);
    });
  });

  $('mini-bot-card').addEventListener('click', () => toast('Mini Bot jald aa raha hai. Abhi Main Bot use karein.'));

  $('copy-btn').addEventListener('click', async () => {
    const code = current?.code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code.replace(/-/g, ''));
      toast('Pairing code copied!');
    } catch (e) {
      toast('Copy nahi ho saka. Code khud likh lein.');
    }
  });

  $('logout-btn').addEventListener('click', () => {
    if (!confirm('Is WhatsApp ko unlink karke saved session delete karna hai?')) return;
    withBusy($('logout-btn'), async () => {
      await api('/api/logout', { method: 'POST' });
      refresh();
    });
  });

  function renderCommands(cat) {
    document.querySelectorAll('.cmd-tab').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.cat === cat)));
    const grid = $('commands-grid');
    grid.replaceChildren(...COMMANDS.filter(([, c]) => cat === 'All' || c === cat).map(([name, , desc]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'text-left bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-xl p-2.5 transition active:scale-95';
      const title = document.createElement('div');
      title.className = 'font-mono text-xs sm:text-sm font-bold text-emerald-700';
      title.textContent = PREFIX + name;
      const sub = document.createElement('div');
      sub.className = 'text-[11px] text-slate-500 mt-0.5 truncate';
      sub.textContent = desc;
      btn.append(title, sub);
      btn.setAttribute('aria-label', `Copy command ${PREFIX}${name}`);
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(PREFIX + name);
          toast(`${PREFIX}${name} copied!`);
        } catch (e) {
          toast('Copy nahi ho saka.');
        }
      });
      return btn;
    }));
  }
  document.querySelectorAll('.cmd-tab').forEach((t) => t.addEventListener('click', () => renderCommands(t.dataset.cat)));

  $('avatar-img').addEventListener('error', function onError() {
    this.removeEventListener('error', onError);
    this.src = '/bot.jpg';
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
    else clearTimeout(pollTimer);
  });

  selectMethod('pairing');
  renderCommands('All');
  refresh();
})();
