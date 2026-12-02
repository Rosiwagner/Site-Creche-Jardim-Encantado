/* =========================================================
   Jardim Encantado - área do administrador
   ========================================================= */
(function () {
  const JE = window.JE;
  const db = JE.db;
  const { $, $$, esc, money, fmtDate, parseDate, todayISO, initials, MONTHS, EVENT_TYPES, PACKAGES, toast, openModal, closeModal, confirmBox } = JE;
  const MAX_SLIDES = 30;
  let currentTab = 'carrossel';
  let openAlbumId = null;

  /* ---------- Sessão (Firebase Authentication) ---------- */
  const isLogged = () => db.isAdmin();
  function updateAdminBtn() { $('#btnAdminLabel').textContent = isLogged() ? 'Painel' : 'Administrador'; }
  db.onAuth(() => { updateAdminBtn(); if (!isLogged()) { $('#admin').hidden = true; document.body.style.overflow = ''; } });

  window.addEventListener('unhandledrejection', (e) => {
    console.error(e.reason);
    const code = (e.reason && e.reason.code) || '';
    if (code === 'cloudinary/not-configured') { toast('O envio de fotos ainda não foi configurado (Cloudinary).', true); return; }
    if (code === 'cloudinary/upload-failed') { toast('O Cloudinary recusou o arquivo: ' + e.reason.message, true); return; }
    toast(code.includes('permission') ? 'Sem permissão para salvar. Entre de novo como administrador.' : 'Não foi possível salvar. Confira a internet e tente de novo.', true);
  });

  $('#btnAdmin').addEventListener('click', () => (isLogged() ? openAdmin() : showLogin()));
  $('#adminClose').addEventListener('click', () => { $('#admin').hidden = true; document.body.style.overflow = ''; });
  $('#adminLogout').addEventListener('click', async () => { await db.logout(); $('#admin').hidden = true; document.body.style.overflow = ''; JE.renderAll(); toast('Você saiu da área do administrador.'); });

  const AUTH_MSG = {
    'auth/invalid-credential': 'E-mail ou senha incorretos. Confira e tente de novo.',
    'auth/wrong-password': 'E-mail ou senha incorretos. Confira e tente de novo.',
    'auth/user-not-found': 'E-mail ou senha incorretos. Confira e tente de novo.',
    'auth/invalid-email': 'Esse e-mail não parece válido.',
    'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
    'auth/network-request-failed': 'Sem internet. Confira a conexão e tente de novo.',
    'auth/unauthorized-domain': 'Este endereço do site ainda não foi autorizado no Firebase (Authentication > Configurações > Domínios autorizados).'
  };

  function showLogin() {
    if (!db.isOnline()) { toast('Não foi possível conectar ao Firebase. Confira a internet e recarregue a página.', true); return; }
    const body = openModal('Entrar como administrador', `
      <form class="form" id="loginForm">
        <div class="field"><label for="lgUser">E-mail</label><input id="lgUser" type="email" autocomplete="username" required></div>
        <div class="field"><label for="lgPass">Senha</label><input id="lgPass" type="password" autocomplete="current-password" required></div>
        <p class="hint" id="lgErr" hidden style="color:#b02a27"></p>
        <div class="form-actions"><button class="btn btn-ghost sm" type="button" id="lgForgot">Esqueci a senha</button><button class="btn btn-green" type="submit">Entrar</button></div>
      </form>`);
    const showErr = (m) => { $('#lgErr').textContent = m; $('#lgErr').hidden = false; };
    $('#lgForgot', body).addEventListener('click', async () => {
      const email = $('#lgUser').value.trim();
      if (!email) { showErr('Digite seu e-mail acima e clique de novo em “Esqueci a senha”.'); return; }
      try { await db.sendReset(email); showErr('Se esse e-mail for do administrador, chegará uma mensagem para criar uma nova senha.'); }
      catch (err) { showErr(AUTH_MSG[err.code] || 'Não foi possível enviar o e-mail agora.'); }
    });
    $('#loginForm', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#loginForm button[type=submit]'); btn.disabled = true; btn.textContent = 'Entrando...';
      try {
        await db.login($('#lgUser').value.trim(), $('#lgPass').value);
        closeModal(); openAdmin(); JE.renderAll(); toast('Bem-vindo ao painel!');
      } catch (err) {
        console.error(err); showErr(AUTH_MSG[err.code] || 'Não foi possível entrar agora. Tente de novo.');
        btn.disabled = false; btn.textContent = 'Entrar';
      }
    });
  }

  let warned = false;
  function openAdmin() {
    $('#admin').hidden = false;
    document.body.style.overflow = 'hidden';
    renderTab();
    updateStudentBadge().then((r) => {
      if (!r || warned) return; warned = true;
      const parts = [];
      if (r.late) parts.push(r.late + ' mensalidade(s) atrasada(s)');
      if (r.soon) parts.push(r.soon + ' vencendo nos próximos 7 dias');
      if (r.docs) parts.push(r.docs + ' aluno(s) com documentos faltando');
      if (parts.length) setTimeout(() => toast('Atenção: ' + parts.join(', ') + '. Veja em “Alunos e mensalidades”.', true), 1800);
    });
  }

  $$('#adminTabs button').forEach((b) => b.addEventListener('click', () => {
    currentTab = b.dataset.tab; openAlbumId = null;
    $$('#adminTabs button').forEach((x) => x.classList.toggle('on', x === b));
    renderTab();
  }));

  async function renderTab() {
    const p = $('#adminPanel');
    const fn = { carrossel: tabSlides, avisos: tabNotices, albuns: tabAlbums, eventos: tabEvents, equipe: tabStaff, turmas: tabClasses, alunos: tabStudents, config: tabConfig }[currentTab];
    await fn(p);
    db.hydrate(p);
  }
  async function refresh() { await renderTab(); JE.renderAll(); updateStudentBadge(); }

  /* ---------- Ajudantes ---------- */
  function pickFiles(accept, multiple) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept; inp.multiple = !!multiple;
      // fica fora da tela (e não com display:none), porque alguns celulares ignoram o clique em campo escondido
      inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
      inp.addEventListener('change', () => { resolve(Array.from(inp.files || [])); setTimeout(() => inp.remove(), 0); });
      document.body.appendChild(inp);
      try { inp.click(); } catch (e) { toast('Este navegador não abriu a escolha de arquivos.', true); resolve([]); }
    });
  }
  const mini = (src, name, isVideo) => `<div class="mini">${src ? (isVideo ? `<video data-src="${esc(src)}" muted preload="metadata"></video>` : `<img data-src="${esc(src)}" alt="">`) : esc(initials(name))}</div>`;
  const val = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  function photoField(id, current, label) {
    return `<div class="field"><label>${esc(label || 'Foto')}</label><div class="photo-pick">
      <div class="pv" id="${id}Pv">${current ? `<img data-src="${esc(current)}" alt="">` : 'Sem foto'}</div>
      <button class="btn btn-ghost sm" type="button" id="${id}Btn">Escolher foto</button>
      ${current ? `<button class="btn btn-danger sm" type="button" id="${id}Rm">Remover foto</button>` : ''}
      <input type="hidden" id="${id}" value="${esc(current || '')}"></div></div>`;
  }
  function wirePhotoField(id) {
    const newOnes = [];
    $('#' + id + 'Btn').addEventListener('click', async () => {
      const [f] = await pickFiles('image/*');
      if (!f) return;
      let src;
      try { ({ src } = await db.saveUpload(f, 900)); }
      catch (e) { console.error(e); toast(e.code === 'cloudinary/not-configured' ? 'O envio de fotos ainda não foi configurado (Cloudinary).' : 'Não foi possível enviar a foto. Confira a internet e tente de novo.', true); return; }
      newOnes.push(src);
      $('#' + id).value = src;
      $('#' + id + 'Pv').innerHTML = `<img src="${await db.url(src)}" alt="">`;
    });
    const rm = $('#' + id + 'Rm');
    if (rm) rm.addEventListener('click', () => { $('#' + id).value = ''; $('#' + id + 'Pv').textContent = 'Sem foto'; });
    return newOnes; // fotos novas (para apagar se o formulário for cancelado)
  }
  function formModal(title, html, onSave, opts) {
    let saved = false;
    let cleanup = [];
    const body = openModal(title, `<form class="form" id="fm">${html}
      <div class="form-actions"><button class="btn btn-ghost" type="button" data-cancel>Cancelar</button>
      <button class="btn btn-green" type="submit">Salvar</button></div></form>`, Object.assign({}, opts, {
      onClose: () => { if (!saved) cleanup.forEach((src) => db.delMedia(src)); }
    }));
    $('[data-cancel]', body).addEventListener('click', closeModal);
    $('#fm', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const ok = await onSave();
        if (ok === false) return;
        saved = true; closeModal(); await refresh(); toast('Salvo!');
      } catch (err) { console.error(err); toast('Não foi possível salvar (' + (err.code || err.message || 'erro') + ').', true); }
    });
    return { body, track: (arr) => { cleanup = arr; } };
  }

  /* =======================================================
     CARROSSEL
     ======================================================= */
  async function tabSlides(p) {
    const slides = await db.get('slides', []);
    const full = slides.length >= MAX_SLIDES;
    p.innerHTML = `
      <div class="panel-head"><h3>Fotos e vídeos do carrossel</h3><span class="counter">${slides.length} de ${MAX_SLIDES}</span>
        <button class="btn btn-pink" id="slAdd" type="button" ${full ? 'disabled' : ''}>Adicionar fotos ou vídeos</button></div>
      <p class="hint">Estas fotos e vídeos passam no topo do site. Os vídeos tocam sem som (o visitante pode ligar o som) e, quando terminam, o carrossel passa para o próximo. Use vídeos curtos, de até 100 MB. Use as setas para mudar a ordem, “Trocar” para substituir e escreva uma legenda se quiser.${full ? ' <strong>O limite de 30 itens foi atingido.</strong>' : ''}</p>
      <div class="slides-admin">${slides.map((s, i) => `
        <div class="slide-card" data-id="${s.id}">
          <div class="im">${s.type === 'video' ? `<video data-src="${esc(s.src)}" muted preload="metadata"></video><span class="play-badge"></span>` : `<img data-src="${esc(s.src)}" alt="">`}<span class="n">${i + 1}</span></div>
          <input class="capin" value="${esc(s.caption || '')}" placeholder="Legenda (opcional)" aria-label="Legenda do item ${i + 1}" data-cap>
          <div class="bar">
            <button type="button" data-mv="-1" aria-label="Mover para a esquerda" ${i === 0 ? 'disabled' : ''}>←</button>
            <button type="button" data-mv="1" aria-label="Mover para a direita" ${i === slides.length - 1 ? 'disabled' : ''}>→</button>
            <button type="button" data-swap>Trocar</button>
            <button type="button" class="del" data-del>Excluir</button>
          </div></div>`).join('') || '<p class="empty">Nenhuma foto ou vídeo no carrossel ainda.</p>'}</div>`;

    $('#slAdd', p).addEventListener('click', async () => {
      const picked = await pickFiles('image/*,video/*', true);
      if (!picked.length) return;
      const big = picked.filter((f) => f.type.startsWith('video/') && f.size > 100 * 1024 * 1024);
      const files = picked.filter((f) => !big.includes(f));
      const list = await db.get('slides', []);
      const room = MAX_SLIDES - list.length;
      const use = files.slice(0, room);
      let n = 0;
      for (const f of use) {
        n++;
        const r = await db.saveUpload(f, 1800, (pct) => toast(`Enviando ${n} de ${use.length}... ${Math.round(pct * 100)}%`));
        list.push({ id: db.uid('s'), src: r.src, type: r.type, caption: '' });
      }
      await db.set('slides', list);
      await refresh();
      const notes = [];
      if (files.length > room) notes.push('O carrossel aceita no máximo 30.');
      if (big.length) notes.push(`${big.length} vídeo(s) com mais de 100 MB ficaram de fora.`);
      toast(`${use.length} item(ns) adicionado(s). ${notes.join(' ')}`.trim(), notes.length > 0);
    });
    $$('.slide-card', p).forEach((card) => {
      const id = card.dataset.id;
      const mutate = async (fn) => { const list = await db.get('slides', []); const i = list.findIndex((x) => x.id === id); if (i < 0) return; await fn(list, i); await db.set('slides', list); };
      $('[data-cap]', card).addEventListener('change', async (e) => { await mutate((l, i) => { l[i].caption = e.target.value.trim(); }); JE.renderCarousel(); toast('Legenda salva.'); });
      $$('[data-mv]', card).forEach((b) => b.addEventListener('click', async () => {
        await mutate((l, i) => { const j = i + Number(b.dataset.mv); if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; });
        refresh();
      }));
      $('[data-swap]', card).addEventListener('click', async () => {
        const [f] = await pickFiles('image/*,video/*'); if (!f) return;
        if (f.type.startsWith('video/') && f.size > 100 * 1024 * 1024) { toast('Esse vídeo tem mais de 100 MB. Escolha um mais curto.', true); return; }
        const r = await db.saveUpload(f, 1800, (pct) => toast(`Enviando... ${Math.round(pct * 100)}%`));
        await mutate(async (l, i) => { await db.delMedia(l[i].src); l[i].src = r.src; l[i].type = r.type; });
        refresh(); toast('Item trocado.');
      });
      $('[data-del]', card).addEventListener('click', async () => {
        if (!(await confirmBox('Excluir este item do carrossel?'))) return;
        await mutate(async (l, i) => { await db.delMedia(l[i].src); l.splice(i, 1); });
        refresh(); toast('Item excluído.');
      });
    });
  }

  /* =======================================================
     ÁLBUNS
     ======================================================= */
  async function tabAlbums(p) {
    if (openAlbumId) return albumDetail(p, openAlbumId);
    const albums = (await db.get('albums', [])).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const events = await db.get('events', []);
    p.innerHTML = `
      <div class="panel-head"><h3>Álbuns de fotos e vídeos</h3><button class="btn btn-pink" id="alNew" type="button">Novo álbum</button></div>
      <div class="list">${albums.map((a) => {
        const cover = a.cover || (a.items.find((i) => i.type === 'image') || {}).src || (a.items[0] && a.items[0].poster) || '';
        const ev = events.find((e) => e.id === a.eventId);
        return `<div class="item" data-id="${a.id}">${mini(cover, a.title)}
          <div><h4>${esc(a.title)}</h4><p>${a.date ? fmtDate(a.date) + ' · ' : ''}${a.items.length} item(ns)${ev ? ' · Evento: ' + esc(ev.title) : ''}</p></div>
          <div class="acts"><button class="btn btn-green sm" data-open type="button">Fotos e vídeos</button>
          <button class="btn btn-ghost sm" data-edit type="button">Editar</button>
          <button class="btn btn-danger sm" data-del type="button">Excluir</button></div></div>`;
      }).join('') || '<p class="empty">Nenhum álbum ainda. Clique em “Novo álbum”.</p>'}</div>`;
    $('#alNew', p).addEventListener('click', () => albumForm());
    $$('.item', p).forEach((it) => {
      const id = it.dataset.id;
      $('[data-open]', it).addEventListener('click', () => { openAlbumId = id; renderTab(); });
      $('[data-edit]', it).addEventListener('click', () => albumForm(id));
      $('[data-del]', it).addEventListener('click', async () => {
        const list = await db.get('albums', []); const a = list.find((x) => x.id === id);
        if (!(await confirmBox(`Excluir o álbum “${a.title}” e todas as suas ${a.items.length} fotos e vídeos?`))) return;
        for (const i of a.items) await db.delMedia(i.src);
        await db.set('albums', list.filter((x) => x.id !== id));
        const evs = await db.get('events', []); evs.forEach((e) => { if (e.albumId === id) e.albumId = ''; }); await db.set('events', evs);
        refresh(); toast('Álbum excluído.');
      });
    });
  }

  async function albumForm(id, presetEventId) {
    const albums = await db.get('albums', []);
    const events = (await db.get('events', [])).slice().sort((a, b) => a.date.localeCompare(b.date));
    const a = albums.find((x) => x.id === id) || { title: '', date: todayISO(), eventId: presetEventId || '', description: '', items: [] };
    if (!id && presetEventId) { const ev = events.find((e) => e.id === presetEventId); if (ev) { a.title = ev.title; a.date = ev.date; } }
    formModal(id ? 'Editar álbum' : 'Novo álbum', `
      <div class="field"><label for="alTitle">Nome do álbum</label><input id="alTitle" required value="${esc(a.title)}" placeholder="Ex.: Formatura 2026"></div>
      <div class="row"><div class="field"><label for="alDate">Data</label><input id="alDate" type="date" value="${esc(a.date)}"></div>
      <div class="field"><label for="alEvent">Evento da agenda (opcional)</label><select id="alEvent"><option value="">Nenhum</option>
        ${events.map((e) => `<option value="${e.id}" ${e.id === a.eventId ? 'selected' : ''}>${esc(e.title)} (${fmtDate(e.date)})</option>`).join('')}</select></div></div>
      <div class="field"><label for="alDesc">Descrição</label><textarea id="alDesc">${esc(a.description)}</textarea></div>`,
    async () => {
      const list = await db.get('albums', []);
      const data = { title: val('alTitle'), date: val('alDate'), eventId: val('alEvent'), description: val('alDesc') };
      let albumId = id;
      if (id) Object.assign(list.find((x) => x.id === id), data);
      else { albumId = db.uid('a'); list.push(Object.assign({ id: albumId, items: [] }, data)); }
      await db.set('albums', list);
      if (data.eventId) { const evs = await db.get('events', []); const ev = evs.find((e) => e.id === data.eventId); if (ev) { ev.albumId = albumId; await db.set('events', evs); } }
      if (!id) { openAlbumId = albumId; currentTab = 'albuns'; $$('#adminTabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === 'albuns')); }
    });
  }

  async function albumDetail(p, id) {
    const a = (await db.get('albums', [])).find((x) => x.id === id);
    if (!a) { openAlbumId = null; return tabAlbums(p); }
    p.innerHTML = `
      <div class="panel-head"><button class="btn btn-ghost sm" id="alBack" type="button">← Voltar aos álbuns</button></div>
      <div class="panel-head"><h3>${esc(a.title)}</h3><span class="counter">${a.items.length} item(ns)</span>
        <button class="btn btn-pink" id="alUp" type="button">Adicionar fotos e vídeos</button></div>
      <p class="hint">Escolha várias fotos e vídeos de uma vez. As fotos são reduzidas automaticamente para ocupar menos espaço.</p>
      <div class="slides-admin">${a.items.map((it, i) => `
        <div class="slide-card" data-id="${it.id}">
          <div class="im">${it.type === 'video' ? (it.poster ? `<img data-src="${esc(it.poster)}" alt="">` : `<video data-src="${esc(it.src)}" muted preload="metadata"></video>`) + '<span class="play-badge"></span>' : `<img data-src="${esc(it.src)}" alt="">`}<span class="n">${i + 1}</span></div>
          <input class="capin" value="${esc(it.caption || '')}" placeholder="Legenda (opcional)" aria-label="Legenda do item ${i + 1}" data-cap>
          <div class="bar">
            <button type="button" data-view>Ver</button>
            ${it.type === 'image' ? `<button type="button" data-cover ${a.cover === it.src ? 'disabled' : ''}>${a.cover === it.src ? 'Capa' : 'Usar como capa'}</button>` : ''}
            <button type="button" class="del" data-del>Excluir</button>
          </div></div>`).join('') || '<p class="empty">Álbum vazio. Clique em “Adicionar fotos e vídeos”.</p>'}</div>`;
    $('#alBack', p).addEventListener('click', () => { openAlbumId = null; renderTab(); });
    const mutate = async (fn) => { const list = await db.get('albums', []); const al = list.find((x) => x.id === id); await fn(al); await db.set('albums', list); };
    $('#alUp', p).addEventListener('click', async () => {
      const files = await pickFiles('image/*,video/*', true);
      if (!files.length) return;
      const big = files.filter((f) => f.type.startsWith('video/') && f.size > 100 * 1024 * 1024);
      const use = files.filter((f) => !big.includes(f));
      toast('Salvando ' + use.length + ' arquivo(s)...');
      try {
        const added = [];
        let n = 0;
        for (const f of use) {
          n++;
          const r = await db.saveUpload(f, 1800, (pct) => toast(`Enviando ${n} de ${use.length}... ${Math.round(pct * 100)}%`));
          added.push({ id: db.uid('i'), type: r.type, src: r.src, caption: '' });
        }
        await mutate((al) => { al.items.push(...added); });
        await refresh();
        toast(big.length ? `Salvei ${added.length}. ${big.length} vídeo(s) com mais de 100 MB ficaram de fora.` : `${added.length} arquivo(s) adicionado(s).`, !!big.length);
      } catch (e) { console.error(e); toast('Não foi possível salvar. Confira a internet e tente de novo.', true); }
    });
    $$('.slide-card', p).forEach((card) => {
      const iid = card.dataset.id;
      $('[data-cap]', card).addEventListener('change', async (e) => { await mutate((al) => { al.items.find((x) => x.id === iid).caption = e.target.value.trim(); }); JE.renderAlbums(); toast('Legenda salva.'); });
      $('[data-view]', card).addEventListener('click', () => JE.openLightbox(a.items, a.items.findIndex((x) => x.id === iid)));
      const cv = $('[data-cover]', card);
      if (cv) cv.addEventListener('click', async () => { await mutate((al) => { al.cover = al.items.find((x) => x.id === iid).src; }); refresh(); toast('Capa do álbum atualizada.'); });
      $('[data-del]', card).addEventListener('click', async () => {
        if (!(await confirmBox('Excluir esta foto/vídeo do álbum?'))) return;
        await mutate(async (al) => { const it = al.items.find((x) => x.id === iid); if (al.cover === it.src) al.cover = ''; await db.delMedia(it.src); al.items = al.items.filter((x) => x.id !== iid); });
        refresh(); toast('Excluído.');
      });
    });
  }

  /* =======================================================
     AGENDA / EVENTOS
     ======================================================= */
  async function tabEvents(p) {
    const events = (await db.get('events', [])).slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const albums = await db.get('albums', []);
    p.innerHTML = `
      <div class="panel-head"><h3>Agenda de eventos</h3><button class="btn btn-pink" id="evNew" type="button">Novo evento</button></div>
      <div class="list">${events.map((e) => {
        const [c, cs] = JE.EVENT_TYPES[e.type] || JE.EVENT_TYPES['Outro'];
        const d = parseDate(e.date);
        const al = albums.find((x) => x.id === e.albumId);
        return `<div class="item" data-id="${e.id}">
          <div class="mini" style="background:${cs};color:${c};display:grid;text-align:center;line-height:1"><div><b style="font-size:1.4rem">${d.getDate()}</b><br><small style="font-size:.7rem;font-weight:800">${MONTHS[d.getMonth()].slice(0, 3).toUpperCase()} ${String(d.getFullYear()).slice(2)}</small></div></div>
          <div><h4>${esc(e.title)}</h4><p><span class="tag" style="--ec:${c};--ec-soft:${cs}">${esc(e.type)}</span>${fmtDate(e.date)}${e.time ? ' às ' + esc(e.time) : ''}${al ? ' · Álbum: ' + esc(al.title) : ''}</p></div>
          <div class="acts">${al ? '' : '<button class="btn btn-green sm" data-album type="button">Criar álbum</button>'}
          <button class="btn btn-ghost sm" data-edit type="button">Editar</button>
          <button class="btn btn-danger sm" data-del type="button">Excluir</button></div></div>`;
      }).join('') || '<p class="empty">Nenhum evento cadastrado.</p>'}</div>`;
    $('#evNew', p).addEventListener('click', () => eventForm());
    $$('.item', p).forEach((it) => {
      const id = it.dataset.id;
      $('[data-edit]', it).addEventListener('click', () => eventForm(id));
      const ab = $('[data-album]', it); if (ab) ab.addEventListener('click', () => albumForm(null, id));
      $('[data-del]', it).addEventListener('click', async () => {
        const list = await db.get('events', []); const e = list.find((x) => x.id === id);
        if (!(await confirmBox(`Excluir o evento “${e.title}”? O álbum de fotos, se houver, continua na galeria.`))) return;
        await db.set('events', list.filter((x) => x.id !== id));
        const als = await db.get('albums', []); als.forEach((a) => { if (a.eventId === id) a.eventId = ''; }); await db.set('albums', als);
        refresh(); toast('Evento excluído.');
      });
    });
  }

  async function eventForm(id) {
    const events = await db.get('events', []);
    const albums = await db.get('albums', []);
    const e = events.find((x) => x.id === id) || { title: '', type: 'Formatura', date: todayISO(), time: '', description: '', albumId: '' };
    formModal(id ? 'Editar evento' : 'Novo evento', `
      <div class="row"><div class="field"><label for="evType">Tipo</label><select id="evType">${Object.keys(EVENT_TYPES).map((t) => `<option ${t === e.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label for="evTitle">Nome do evento</label><input id="evTitle" required value="${esc(e.title)}" placeholder="Ex.: Formatura do Jardim 2"></div></div>
      <div class="row"><div class="field"><label for="evDate">Data</label><input id="evDate" type="date" required value="${esc(e.date)}"></div>
      <div class="field"><label for="evTime">Horário</label><input id="evTime" type="time" value="${esc(e.time)}"></div></div>
      <div class="field"><label for="evDesc">Descrição</label><textarea id="evDesc" placeholder="Local, o que levar, roupa da criança...">${esc(e.description)}</textarea></div>
      <div class="field"><label>Cor de destaque no calendário</label>
        <div class="swatches" id="evColor" role="radiogroup" aria-label="Cor de destaque">
          <button type="button" role="radio" data-c="" class="sw auto${e.color === undefined || e.color === '' ? ' on' : ''}" aria-label="Automática">Auto</button>
          ${JE.PASTEL.map((c, i) => `<button type="button" role="radio" data-c="${i}" class="sw${String(e.color) === String(i) ? ' on' : ''}" style="background:${c[0]};color:${c[1]}" aria-label="Cor ${i + 1}">${String(new Date().getDate()).padStart(2, '0')}</button>`).join('')}
        </div></div>
      <div class="field"><label for="evAlbum">Álbum de fotos do evento</label><select id="evAlbum"><option value="">Nenhum</option>
        ${albums.map((a) => `<option value="${a.id}" ${a.id === e.albumId ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</select>
        <p class="hint">Depois do evento, crie um álbum na aba Álbuns ou pelo botão “Criar álbum” na lista.</p></div>`,
    async () => {
      const list = await db.get('events', []);
      const sel = document.querySelector('#evColor .sw.on');
      const data = { title: val('evTitle'), type: val('evType'), date: val('evDate'), time: val('evTime'), description: val('evDesc'), albumId: val('evAlbum'), color: sel ? sel.dataset.c : '' };
      let eid = id;
      if (id) Object.assign(list.find((x) => x.id === id), data); else { eid = db.uid('e'); list.push(Object.assign({ id: eid }, data)); }
      await db.set('events', list);
      if (data.albumId) { const als = await db.get('albums', []); const a = als.find((x) => x.id === data.albumId); if (a) { a.eventId = eid; await db.set('albums', als); } }
    });
    $$('#evColor .sw').forEach((b) => b.addEventListener('click', () => { $$('#evColor .sw').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); }));
    const typeSel = $('#evType'), title = $('#evTitle');
    typeSel.addEventListener('change', () => { if (!title.value || Object.keys(EVENT_TYPES).includes(title.value)) title.value = typeSel.value === 'Outro' ? '' : typeSel.value; });
  }

  /* =======================================================
     AVISOS IMPORTANTES
     ======================================================= */
  async function tabNotices(p) {
    const list = await db.get('notices', []);
    const today = todayISO();
    const status = (n) => n.active === false ? 'Escondido' : (n.until && n.until < today ? 'Vencido em ' + fmtDate(n.until) : (n.until ? 'No site até ' + fmtDate(n.until) : 'No site'));
    p.innerHTML = `
      <div class="panel-head"><h3>Avisos importantes</h3><button class="btn btn-pink" id="ntNew" type="button">Novo aviso</button></div>
      <p class="hint">Os avisos aparecem logo abaixo do carrossel, em destaque, e no menu do topo. Coloque uma imagem (cartaz, panfleto) e, se quiser, um texto. Com “Mostrar até”, o aviso sai do site sozinho depois dessa data. Marcando “Abrir sozinho”, o aviso aparece numa janela assim que a pessoa entra no site.</p>
      <div class="list">${list.map((n, i) => `<div class="item" data-id="${n.id}">${mini(n.image, n.title)}
        <div><h4>${esc(n.title)}</h4><p>${esc(status(n))}${n.popup ? ' · abre sozinho' : ''}</p></div>
        <div class="acts"><button class="btn btn-ghost sm" data-mv="-1" type="button" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
        <button class="btn btn-ghost sm" data-mv="1" type="button" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>
        <button class="btn btn-ghost sm" data-tg type="button">${n.active === false ? 'Mostrar' : 'Esconder'}</button>
        <button class="btn btn-ghost sm" data-edit type="button">Editar</button>
        <button class="btn btn-danger sm" data-del type="button">Excluir</button></div></div>`).join('') || '<p class="empty">Nenhum aviso ainda. Clique em “Novo aviso”.</p>'}</div>`;
    $('#ntNew', p).addEventListener('click', () => noticeForm());
    $$('.item', p).forEach((it) => {
      const id = it.dataset.id;
      const mutate = async (fn) => { const l = await db.get('notices', []); const i = l.findIndex((x) => x.id === id); if (i < 0) return; fn(l, i); await db.set('notices', l); await refresh(); };
      $('[data-edit]', it).addEventListener('click', () => noticeForm(id));
      $$('[data-mv]', it).forEach((b) => b.addEventListener('click', () => mutate((l, i) => { const j = i + Number(b.dataset.mv); if (j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]]; })));
      $('[data-tg]', it).addEventListener('click', () => mutate((l, i) => { l[i].active = l[i].active === false; }));
      $('[data-del]', it).addEventListener('click', async () => {
        const n = (await db.get('notices', [])).find((x) => x.id === id);
        if (!(await confirmBox(`Excluir o aviso “${n.title}”?`))) return;
        await mutate((l, i) => { l.splice(i, 1); }); toast('Aviso excluído.');
      });
    });
  }
  async function noticeForm(id) {
    const n = (await db.get('notices', [])).find((x) => x.id === id) || { title: '', text: '', image: '', until: '', popup: false, active: true };
    const f = formModal(id ? 'Editar aviso' : 'Novo aviso', `
      <div class="field"><label>Imagem do aviso (cartaz, panfleto)</label><div class="photo-pick">
        <div class="pv nt-pv" id="ntImgPv">${n.image ? `<img data-src="${esc(n.image)}" alt="">` : 'Sem imagem'}</div>
        <button class="btn btn-ghost sm" type="button" id="ntImgBtn">Escolher imagem</button>
        <button class="btn btn-danger sm" type="button" id="ntImgRm" ${n.image ? '' : 'hidden'}>Remover</button>
        <input type="hidden" id="ntImg" value="${esc(n.image)}"></div></div>
      <div class="field"><label for="ntTitle">Título</label><input id="ntTitle" required value="${esc(n.title)}" placeholder="Ex.: Evento de Natal - venda dos ingressos"></div>
      <div class="field"><label for="ntText">Texto (opcional)</label><textarea id="ntText" placeholder="Ex.: Lote 2 até 01/12. Garanta já o seu ingresso na secretaria.">${esc(n.text)}</textarea></div>
      <div class="row"><div class="field"><label for="ntUntil">Mostrar até (opcional)</label><input id="ntUntil" type="date" value="${esc(n.until)}"></div>
      <div class="field"><label class="chk"><input type="checkbox" id="ntPopup" ${n.popup ? 'checked' : ''}> Abrir sozinho quando alguém entrar no site</label>
      <label class="chk"><input type="checkbox" id="ntActive" ${n.active === false ? '' : 'checked'}> Mostrar no site</label></div></div>`,
    async () => {
      const data = { title: val('ntTitle'), text: val('ntText'), image: val('ntImg'), until: val('ntUntil'),
        popup: $('#ntPopup').checked, active: $('#ntActive').checked, updated: Date.now() };
      if (!data.image && !data.text) { toast('Coloque uma imagem ou escreva um texto para o aviso.', true); return false; }
      const l = await db.get('notices', []);
      if (data.popup) l.forEach((x) => { if (x.id !== id) x.popup = false; }); // só um abre sozinho
      if (id) Object.assign(l.find((x) => x.id === id), data);
      else l.unshift(Object.assign({ id: db.uid('av'), created: Date.now() }, data));
      await db.set('notices', l);
    }, { wide: true });
    $('#ntImgBtn').addEventListener('click', async () => {
      const [file] = await pickFiles('image/*'); if (!file) return;
      try {
        const r = await db.saveUpload(file, 2000, (pct) => toast(`Enviando imagem... ${Math.round(pct * 100)}%`));
        $('#ntImg').value = r.src; $('#ntImgPv').innerHTML = `<img src="${esc(r.src)}" alt="">`; $('#ntImgRm').hidden = false; toast('Imagem pronta. Agora clique em Salvar.');
      } catch (e) { console.error(e); toast('Não foi possível enviar a imagem. Confira a internet e tente de novo.', true); }
    });
    $('#ntImgRm').addEventListener('click', () => { $('#ntImg').value = ''; $('#ntImgPv').textContent = 'Sem imagem'; $('#ntImgRm').hidden = true; });
    return f;
  }

  /* =======================================================
     FUNCIONÁRIOS
     ======================================================= */
  const ROLES = ['Diretora', 'Diretor', 'Coordenadora pedagógica', 'Professora', 'Professor', 'Auxiliar de classe', 'Cuidadora', 'Secretária', 'Cozinheira', 'Serviços gerais', 'Porteiro'];
  async function tabStaff(p) {
    const staff = await db.get('staff', []);
    p.innerHTML = `
      <div class="panel-head"><h3>Funcionários</h3><button class="btn btn-pink" id="stNew" type="button">Cadastrar funcionário</button></div>
      <p class="hint">Foto, nome e função aparecem na seção “Nossa equipe” do site, nesta ordem.</p>
      <div class="list">${staff.map((s, i) => `<div class="item" data-id="${s.id}">${mini(s.photo, s.name)}
        <div><h4>${esc(s.name)}</h4><p>${esc(s.role)}</p></div>
        <div class="acts"><button class="btn btn-ghost sm" data-mv="-1" type="button" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
        <button class="btn btn-ghost sm" data-mv="1" type="button" ${i === staff.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>
        <button class="btn btn-ghost sm" data-edit type="button">Editar</button>
        <button class="btn btn-danger sm" data-del type="button">Excluir</button></div></div>`).join('') || '<p class="empty">Nenhum funcionário cadastrado ainda.</p>'}</div>`;
    $('#stNew', p).addEventListener('click', () => staffForm());
    $$('.item', p).forEach((it) => {
      const id = it.dataset.id;
      $('[data-edit]', it).addEventListener('click', () => staffForm(id));
      $$('[data-mv]', it).forEach((b) => b.addEventListener('click', async () => {
        const l = await db.get('staff', []); const i = l.findIndex((x) => x.id === id); const j = i + Number(b.dataset.mv);
        if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; await db.set('staff', l); refresh();
      }));
      $('[data-del]', it).addEventListener('click', async () => {
        const l = await db.get('staff', []); const s = l.find((x) => x.id === id);
        if (!(await confirmBox(`Excluir ${s.name} da equipe?`))) return;
        await db.delMedia(s.photo); await db.set('staff', l.filter((x) => x.id !== id)); refresh(); toast('Funcionário excluído.');
      });
    });
  }
  async function staffForm(id) {
    const s = (await db.get('staff', [])).find((x) => x.id === id) || { name: '', role: '', photo: '', bio: '' };
    const f = formModal(id ? 'Editar funcionário' : 'Cadastrar funcionário', `
      ${photoField('stPhoto', s.photo)}
      <div class="row"><div class="field"><label for="stName">Nome</label><input id="stName" required value="${esc(s.name)}"></div>
      <div class="field"><label for="stRole">Função</label><input id="stRole" required list="roleList" value="${esc(s.role)}" placeholder="Ex.: Professora"><datalist id="roleList">${ROLES.map((r) => `<option value="${r}">`).join('')}</datalist></div></div>
      <div class="field"><label for="stBio">Frase curta (opcional)</label><input id="stBio" value="${esc(s.bio)}" placeholder="Ex.: Professora do Maternal I"></div>`,
    async () => {
      const l = await db.get('staff', []);
      const data = { name: val('stName'), role: val('stRole'), photo: val('stPhoto'), bio: val('stBio') };
      if (id) { const cur = l.find((x) => x.id === id); if (cur.photo && cur.photo !== data.photo) await db.delMedia(cur.photo); Object.assign(cur, data); }
      else l.push(Object.assign({ id: db.uid('f') }, data));
      await db.set('staff', l);
    });
    f.track(wirePhotoField('stPhoto'));
  }

  /* =======================================================
     TURMAS
     ======================================================= */
  const CLASS_NAMES = ['Baby Class', 'Maternal I', 'Maternal II', 'Jardim I', 'Jardim II'];
  async function tabClasses(p) {
    const classes = await db.get('classes', []);
    const students = await db.get('students', []);
    p.innerHTML = `
      <div class="panel-head"><h3>Turmas</h3><button class="btn btn-pink" id="clNew" type="button">Nova turma</button></div>
      <div class="list">${classes.map((c) => {
        const n = students.filter((s) => s.classId === c.id).length;
        return `<div class="item" data-id="${c.id}"><div class="mini">${esc(initials(c.name))}</div>
        <div><h4>${esc(c.name)}</h4><p>${[c.shift, c.teacher ? 'Prof.: ' + c.teacher : '', c.year, n + (n === 1 ? ' aluno' : ' alunos')].filter(Boolean).map(esc).join(' · ')}</p></div>
        <div class="acts"><button class="btn btn-green sm" data-see type="button">Ver alunos</button>
        <button class="btn btn-ghost sm" data-edit type="button">Editar</button>
        <button class="btn btn-danger sm" data-del type="button">Excluir</button></div></div>`;
      }).join('') || '<p class="empty">Nenhuma turma cadastrada. Comece por “Nova turma”.</p>'}</div>`;
    $('#clNew', p).addEventListener('click', () => classForm());
    $$('.item', p).forEach((it) => {
      const id = it.dataset.id;
      $('[data-edit]', it).addEventListener('click', () => classForm(id));
      $('[data-see]', it).addEventListener('click', () => { studentFilter.classId = id; studentFilter.q = ''; switchTab('alunos'); });
      $('[data-del]', it).addEventListener('click', async () => {
        const l = await db.get('classes', []); const c = l.find((x) => x.id === id);
        if (!(await confirmBox(`Excluir a turma “${c.name}”? Os alunos dela continuam cadastrados, mas ficam sem turma.`))) return;
        await db.set('classes', l.filter((x) => x.id !== id));
        const st = await db.get('students', []); st.forEach((s) => { if (s.classId === id) s.classId = ''; }); await db.set('students', st);
        refresh(); toast('Turma excluída.');
      });
    });
  }
  async function classForm(id) {
    const c = (await db.get('classes', [])).find((x) => x.id === id) || { name: '', shift: 'Manhã', teacher: '', year: String(new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0)) };
    formModal(id ? 'Editar turma' : 'Nova turma', `
      <div class="row"><div class="field"><label for="clName">Nome da turma</label><input id="clName" required list="clList" value="${esc(c.name)}" placeholder="Ex.: Maternal I"><datalist id="clList">${CLASS_NAMES.map((n) => `<option value="${n}">`).join('')}</datalist></div>
      <div class="field"><label for="clShift">Turno</label><select id="clShift">${['Manhã', 'Tarde', 'Integral'].map((t) => `<option ${t === c.shift ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <div class="row"><div class="field"><label for="clTeacher">Professora responsável</label><input id="clTeacher" value="${esc(c.teacher)}"></div>
      <div class="field"><label for="clYear">Ano letivo</label><input id="clYear" inputmode="numeric" value="${esc(c.year)}"></div></div>`,
    async () => {
      const l = await db.get('classes', []);
      const data = { name: val('clName'), shift: val('clShift'), teacher: val('clTeacher'), year: val('clYear') };
      if (id) Object.assign(l.find((x) => x.id === id), data); else l.push(Object.assign({ id: db.uid('t') }, data));
      await db.set('classes', l);
    });
  }
  function switchTab(tab) { currentTab = tab; openAlbumId = null; $$('#adminTabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab)); renderTab(); }

  /* =======================================================
     ALUNOS E MENSALIDADES (somente administrador)
     ======================================================= */
  const studentFilter = { q: '', classId: '', status: '' };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function payStatus(pm) { if (pm.paid) return 'paga'; return pm.due && pm.due < todayISO() ? 'atrasada' : 'pendente'; }
  function paySummary(st) {
    const r = { paga: 0, pendente: 0, atrasada: 0, vPaga: 0, vAberto: 0 };
    (st.payments || []).forEach((pm) => { const s = payStatus(pm); r[s]++; if (s === 'paga') r.vPaga += Number(pm.value) || 0; else r.vAberto += Number(pm.value) || 0; });
    return r;
  }
  function age(birth) {
    const b = parseDate(birth); if (!b) return '';
    const now = new Date(); let months = (now.getFullYear() - b.getFullYear()) * 12 + now.getMonth() - b.getMonth(); if (now.getDate() < b.getDate()) months--;
    if (months < 0) return '';
    const y = Math.floor(months / 12), m = months % 12;
    return (y ? y + (y === 1 ? ' ano' : ' anos') : '') + (y && m ? ' e ' : '') + (m ? m + (m === 1 ? ' mês' : ' meses') : '') || 'menos de 1 mês';
  }

  async function studentAlerts() {
    const students = await db.get('students', []);
    const settings = await getSettings();
    const today = todayISO(), soon = addDays(today, 7);
    const r = { late: 0, lateV: 0, soon: 0, docs: 0, noCt: 0 };
    students.forEach((st) => {
      (st.payments || []).forEach((pm) => { const k = payStatus(pm); if (k === 'atrasada') { r.late++; r.lateV += Number(pm.full > pm.value ? pm.full : pm.value) || 0; } else if (k === 'pendente' && pm.due && pm.due <= soon) r.soon++; });
      if (missingDocs(st, settings.docs).length) r.docs++;
    });
    return r;
  }
  async function updateStudentBadge() {
    try {
      const r = await studentAlerts();
      const b = $('#adminTabs [data-tab="alunos"]'); if (!b) return r;
      const n = r.late + r.docs;
      b.innerHTML = 'Alunos e mensalidades' + (n ? ` <span class="tab-badge" title="${r.late} mensalidade(s) atrasada(s), ${r.docs} aluno(s) com documentos faltando">${n}</span>` : '');
      return r;
    } catch (e) { console.warn(e); return null; }
  }

  async function tabStudents(p) {
    const students = (await db.get('students', [])).slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const classes = await db.get('classes', []);
    const settings = await getSettings();
    const al = await updateStudentBadge() || {};
    const cname = (id) => (classes.find((c) => c.id === id) || {}).name || 'Sem turma';
    p.innerHTML = `
      <div class="panel-head"><h3>Alunos e mensalidades</h3><button class="btn btn-ghost sm" id="ctTpl" type="button">Modelo do contrato</button><button class="btn btn-pink" id="stuNew" type="button">Nova matrícula</button></div>
      <p class="private-note">Área restrita: estas informações aparecem só aqui no painel, nunca na parte pública do site.</p>
      ${al.late || al.soon || al.docs ? `<div class="alerts">
        ${al.late ? `<button type="button" class="al al-late" data-f="atrasada">⚠️ <b>${al.late}</b> mensalidade(s) atrasada(s) · ${money(al.lateV)}</button>` : ''}
        ${al.soon ? `<button type="button" class="al al-soon" data-f="aberto">⏰ <b>${al.soon}</b> vence(m) nos próximos 7 dias</button>` : ''}
        ${al.docs ? `<button type="button" class="al al-docs" data-f="docs">📄 <b>${al.docs}</b> aluno(s) com documentos faltando</button>` : ''}</div>` : '<p class="alerts-ok">✅ Nenhuma mensalidade atrasada e nenhum documento faltando.</p>'}
      <div class="search">
        <input id="stuQ" type="search" placeholder="Pesquisar pelo nome do aluno, da mãe ou do pai" value="${esc(studentFilter.q)}" aria-label="Pesquisar aluno">
        <select id="stuClass" aria-label="Filtrar por turma"><option value="">Todas as turmas</option>${classes.map((c) => `<option value="${c.id}" ${c.id === studentFilter.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <select id="stuStatus" aria-label="Filtrar por mensalidades"><option value="">Todas as situações</option>
          <option value="aberto" ${studentFilter.status === 'aberto' ? 'selected' : ''}>Com mensalidade em aberto</option>
          <option value="atrasada" ${studentFilter.status === 'atrasada' ? 'selected' : ''}>Com mensalidade atrasada</option>
          <option value="emdia" ${studentFilter.status === 'emdia' ? 'selected' : ''}>Em dia</option>
          <option value="docs" ${studentFilter.status === 'docs' ? 'selected' : ''}>Com documentos faltando</option></select>
      </div>
      <div class="list" id="stuList"></div>
      ${students.length ? '' : `<div class="card" style="margin-top:14px"><p class="hint">Quer ver como funciona antes de cadastrar os alunos de verdade? Crie uma turma e dois alunos de exemplo. Depois é só excluí-los.</p>
        <div class="form-actions" style="justify-content:flex-start"><button class="btn btn-yellow sm" id="stuDemo" type="button">Criar alunos de exemplo</button></div></div>`}`;

    const draw = () => {
      const q = norm(studentFilter.q);
      const list = students.filter((s) => {
        if (studentFilter.classId && s.classId !== studentFilter.classId) return false;
        if (q && !norm([s.name, s.mother, s.father, s.guardian].join(' ')).includes(q)) return false;
        const sm = paySummary(s);
        if (studentFilter.status === 'aberto' && !(sm.pendente + sm.atrasada)) return false;
        if (studentFilter.status === 'atrasada' && !sm.atrasada) return false;
        if (studentFilter.status === 'emdia' && sm.atrasada) return false;
        if (studentFilter.status === 'docs' && !missingDocs(s, settings.docs).length) return false;
        return true;
      });
      $('#stuList').innerHTML = list.map((s) => {
        const sm = paySummary(s);
        const md = missingDocs(s, settings.docs).length;
        return `<div class="item" data-id="${s.id}">${mini(s.photo, s.name)}
          <div><h4>${esc(s.name)}</h4><p>${esc(cname(s.classId))}${s.birth ? ' · ' + esc(age(s.birth)) : ''}${s.mother ? ' · Mãe: ' + esc(s.mother) : ''}</p>
          <p><span class="pill ok">${sm.paga} paga(s)</span> <span class="pill pend">${sm.pendente} pendente(s)</span> ${sm.atrasada ? `<span class="pill late">${sm.atrasada} atrasada(s)</span>` : ''} ${md ? `<span class="pill docs">faltam ${md} documento(s)</span>` : '<span class="pill ok">documentos ok</span>'}</p></div>
          <div class="acts"><button class="btn btn-green sm" data-see type="button">Ficha, contrato e mensalidades</button>
          <button class="btn btn-ghost sm" data-edit type="button">Editar</button>
          <button class="btn btn-danger sm" data-del type="button">Excluir</button></div></div>`;
      }).join('') || `<p class="empty">${students.length ? 'Nenhum aluno encontrado com essa pesquisa.' : 'Nenhum aluno cadastrado ainda.'}</p>`;
      db.hydrate($('#stuList'));
      $$('#stuList .item').forEach((it) => {
        const id = it.dataset.id;
        $('[data-see]', it).addEventListener('click', () => studentFicha(id));
        $('[data-edit]', it).addEventListener('click', () => studentForm(id));
        $('[data-del]', it).addEventListener('click', async () => {
          const l = await db.get('students', []); const s = l.find((x) => x.id === id);
          if (!(await confirmBox(`Excluir o cadastro de ${s.name}, com todas as mensalidades? Isso não pode ser desfeito.`))) return;
          await db.delMedia(s.photo);
          for (const d of s.docs || []) for (const fm of d.files || []) await db.delFile(fm);
          await db.set('students', l.filter((x) => x.id !== id));
          try { await db.set('x:contract_' + id, null); } catch (e) { /* ok */ }
          refresh(); toast('Aluno excluído.');
        });
      });
    };
    draw();
    $('#stuQ').addEventListener('input', (e) => { studentFilter.q = e.target.value; draw(); });
    $('#stuClass').addEventListener('change', (e) => { studentFilter.classId = e.target.value; draw(); });
    $('#stuStatus').addEventListener('change', (e) => { studentFilter.status = e.target.value; draw(); });
    $('#stuNew', p).addEventListener('click', () => studentForm());
    $('#ctTpl', p).addEventListener('click', () => contractEditor());
    $$('.alerts [data-f]', p).forEach((b) => b.addEventListener('click', () => { studentFilter.status = b.dataset.f; $('#stuStatus').value = b.dataset.f; draw(); }));
    const demo = $('#stuDemo', p); if (demo) demo.addEventListener('click', createDemo);
  }

  function buildPayments(opts) {
    const out = [];
    for (let m = opts.from; m <= opts.to; m++) {
      const ref = opts.year + '-' + String(m).padStart(2, '0');
      const last = new Date(opts.year, m, 0).getDate();
      const due = ref + '-' + String(Math.min(opts.dueDay || 10, last)).padStart(2, '0');
      const first = m === opts.from && opts.enroll;
      out.push({ id: db.uid('p'), ref, label: first ? 'Matrícula (1ª mensalidade)' : MONTHS[m - 1].replace(/^./, (c) => c.toUpperCase()) + '/' + opts.year, due, value: first ? opts.enroll : opts.fee, paid: false, paidAt: '' });
    }
    return out;
  }

  async function createDemo() {
    const classes = await db.get('classes', []);
    const cls = { id: db.uid('t'), name: 'Maternal I (exemplo)', shift: 'Manhã', teacher: '', year: '2027' };
    classes.push(cls); await db.set('classes', classes);
    const pk = PACKAGES[0];
    const mk = (name, mother, father, birth, paidN) => {
      const pays = buildPayments({ year: 2026, from: 8, to: 12, dueDay: 10, fee: pk.fee, enroll: pk.enroll });
      pays.forEach((pm, i) => { if (i < paidN) { pm.paid = true; pm.paidAt = pm.due; } });
      return { id: db.uid('al'), name, photo: '', classId: cls.id, birth, mother, motherPhone: '', father, fatherPhone: '', guardian: mother, address: '', package: pk.name, schedule: '7h30 às 11h30', fee: pk.fee, dueDay: 10, enrollDate: '2026-08-01', health: '', pickup: '', notes: 'Cadastro de exemplo. Pode excluir.', payments: pays };
    };
    const st = await db.get('students', []);
    st.push(mk('Aluno Exemplo Um', 'Mãe Exemplo Um', 'Pai Exemplo Um', '2024-03-15', 3));
    st.push(mk('Aluna Exemplo Dois', 'Mãe Exemplo Dois', 'Pai Exemplo Dois', '2023-09-02', 5));
    await db.set('students', st);
    refresh(); toast('Turma e alunos de exemplo criados.');
  }

  /* ---------- Ficha de matrícula (mesmos dados da 1ª página do contrato) ---------- */
  const KIN = ['Mãe', 'Pai', 'Avó', 'Avô', 'Tia', 'Tio', 'Responsável legal'];
  const CIVIL = ['Solteira', 'Solteiro', 'Casada', 'Casado', 'União estável', 'Divorciada', 'Divorciado', 'Viúva', 'Viúvo'];
  const DEFAULT_DOCS = ['Certidão de nascimento da criança', 'Cartão de vacinação', 'Cartão do SUS da criança', 'Comprovante de residência',
    'RG e CPF do 1º contratante', 'RG e CPF do 2º contratante', 'RG e CPF do responsável financeiro', 'Foto 3x4 da criança',
    'Contrato assinado', 'Termo de desconto assinado'];
  async function getSettings() { return Object.assign({ pixKey: '', pixName: 'JARDIM ENCANTADO', pixCity: 'BELEM', docs: DEFAULT_DOCS }, await db.get('x:settings', {}) || {}); }

  // pessoas antigas (cadastro anterior só tinha mãe e pai)
  function people(s) {
    const c1 = Object.assign({ name: s.mother || '', phone: s.motherPhone || '', kin: s.mother ? 'Mãe' : '' }, s.c1 || {});
    const c2 = Object.assign({ name: s.father || '', phone: s.fatherPhone || '', kin: s.father ? 'Pai' : '' }, s.c2 || {});
    const c3 = s.c3 || {};
    return { c1, c2, c3, c3same: s.c3same || (s.c3 ? 'outro' : 'c1') };
  }
  function personFields(k, o, title) {
    const v = (f) => esc(o[f] || '');
    return `<fieldset class="ff" data-p="${k}"><legend>${title}</legend>
      <div class="row"><div class="field grow"><label>Nome completo</label><input data-f="name" value="${v('name')}"></div>
      <div class="field"><label>Grau de parentesco</label><input data-f="kin" list="kinList" value="${v('kin')}"></div></div>
      <div class="row"><div class="field"><label>RG</label><input data-f="rg" value="${v('rg')}" placeholder="0000000 – PC/PA"></div>
      <div class="field"><label>CPF</label><input data-f="cpf" value="${v('cpf')}" inputmode="numeric" placeholder="000.000.000-00"></div>
      <div class="field"><label>Nascimento</label><input data-f="birth" type="date" value="${v('birth')}"></div>
      <div class="field"><label>Estado civil</label><input data-f="civil" list="civilList" value="${v('civil')}"></div></div>
      <div class="row"><div class="field grow"><label>Endereço</label><input data-f="address" value="${v('address')}"></div>
      <div class="field"><label>Bairro</label><input data-f="district" value="${v('district')}"></div>
      <div class="field"><label>CEP</label><input data-f="cep" value="${v('cep')}" inputmode="numeric"></div></div>
      <div class="row"><div class="field"><label>Celular(es)</label><input data-f="phone" type="tel" value="${v('phone')}" placeholder="(91) 99999-9999"></div>
      <div class="field"><label>Profissão</label><input data-f="job" value="${v('job')}"></div>
      <div class="field grow"><label>E-mail</label><input data-f="email" type="email" value="${v('email')}"></div></div></fieldset>`;
  }
  const readPerson = (k) => { const o = {}; $$(`fieldset[data-p="${k}"] [data-f]`).forEach((i) => { o[i.dataset.f] = i.value.trim(); }); return o; };

  function contractPayments(s) {
    const f = JE.contract.finance(s);
    const y = Number(s.year) || new Date().getFullYear();
    const out = [];
    if (f.real) out.push({ id: db.uid('p'), ref: (s.contractDate || todayISO()).slice(0, 7), label: 'Matrícula (1ª mensalidade)', due: s.contractDate || todayISO(), value: f.real, full: f.real, paid: false, paidAt: '' });
    buildPayments({ year: y, from: 13 - f.parcels, to: 12, dueDay: s.dueDay, fee: f.disc }).forEach((pm) => { pm.full = f.real; out.push(pm); });
    return out;
  }

  async function studentForm(id) {
    const classes = await db.get('classes', []);
    const nextYear = String(new Date().getFullYear() + (new Date().getMonth() >= 6 ? 1 : 0));
    const s = (await db.get('students', [])).find((x) => x.id === id) || { name: '', photo: '', classId: studentFilter.classId || '', birth: '', sex: '', rg: '', cpf: '', serie: '', address: '', district: '', regime: 'manha', hours: '', schedule: '', dueDay: 10, year: nextYear, feeReal: '', discount: '', parcels: 11, contractDate: todayISO(), enrollDate: todayISO(), health: '', pickup: '', notes: '', payments: [] };
    const pp = people(s);
    if (!s.feeReal && s.fee) s.feeReal = s.fee;
    const f = formModal(id ? 'Editar ficha de matrícula' : 'Nova matrícula', `
      <datalist id="kinList">${KIN.map((k) => `<option value="${k}">`).join('')}</datalist>
      <datalist id="civilList">${CIVIL.map((k) => `<option value="${k}">`).join('')}</datalist>
      <p class="hint">Estes dados preenchem sozinhos a primeira página do contrato. Depois você pode ajustar o contrato à vontade.</p>
      <fieldset class="ff"><legend>Aluno(a) beneficiário(a)</legend>
        ${photoField('suPhoto', s.photo, 'Foto do aluno')}
        <div class="row"><div class="field grow"><label for="suName">Nome completo</label><input id="suName" required value="${esc(s.name)}"></div>
        <div class="field"><label for="suBirth">Nascimento</label><input id="suBirth" type="date" value="${esc(s.birth)}"></div></div>
        <div class="row"><div class="field"><label for="suRg">RG</label><input id="suRg" value="${esc(s.rg || '')}" placeholder="deixe vazio se não tiver"></div>
        <div class="field"><label for="suCpf">CPF</label><input id="suCpf" value="${esc(s.cpf || '')}" inputmode="numeric"></div>
        <div class="field"><label for="suSex">Sexo</label><select id="suSex"><option value="">–</option><option value="F" ${s.sex === 'F' ? 'selected' : ''}>Feminino</option><option value="M" ${s.sex === 'M' ? 'selected' : ''}>Masculino</option></select></div></div>
        <div class="row"><div class="field"><label for="suClass">Turma</label><select id="suClass"><option value="">Sem turma</option>${classes.map((c) => `<option value="${c.id}" ${c.id === s.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="suSerie">Série (no contrato)</label><input id="suSerie" value="${esc(s.serie || '')}" placeholder="Ex.: Maternal 1"></div></div>
        <div class="row"><div class="field grow"><label for="suAddress">Endereço</label><input id="suAddress" value="${esc(s.address || '')}"></div>
        <div class="field"><label for="suDistrict">Bairro</label><input id="suDistrict" value="${esc(s.district || '')}"></div></div>
      </fieldset>
      <fieldset class="ff"><legend>Regime, horário e valores</legend>
        <div class="row"><div class="field"><label for="suPkg">Pacote (preenche os valores)</label><select id="suPkg"><option value="">Escolha</option>${PACKAGES.map((k) => `<option ${k.name === s.package ? 'selected' : ''}>${k.name}</option>`).join('')}</select></div>
        <div class="field"><label for="suRegime">Regime</label><select id="suRegime"><option value="manha" ${s.regime === 'manha' ? 'selected' : ''}>Parcial manhã</option><option value="tarde" ${s.regime === 'tarde' ? 'selected' : ''}>Parcial tarde</option><option value="integral" ${s.regime === 'integral' ? 'selected' : ''}>Integral</option></select></div>
        <div class="field"><label for="suHours">Horas (integral)</label><input id="suHours" type="number" min="1" max="12" value="${esc(s.hours || '')}"></div>
        <div class="field"><label for="suSched">Horário</label><input id="suSched" value="${esc(s.schedule || '')}" placeholder="7h30m às 11h30m"></div></div>
        <div class="row"><div class="field"><label for="suYear">Ano letivo</label><input id="suYear" type="number" value="${esc(s.year || nextYear)}"></div>
        <div class="field"><label for="suFeeReal">Valor mensal real (R$)</label><input id="suFeeReal" inputmode="decimal" value="${esc(String(s.feeReal || '').replace('.', ','))}" placeholder="677,00"></div>
        <div class="field"><label for="suDisc">Desconto de pontualidade (%)</label><input id="suDisc" inputmode="decimal" value="${esc(String(s.discount || '').replace('.', ','))}" placeholder="42"></div>
        <div class="field"><label for="suParcels">Parcelas além da matrícula</label><input id="suParcels" type="number" min="1" max="12" value="${esc(s.parcels || 11)}"></div></div>
        <div class="row"><div class="field"><label for="suDue">Dia do vencimento</label><input id="suDue" type="number" min="1" max="31" value="${esc(s.dueDay || 10)}"></div>
        <div class="field"><label for="suCDate">Data do contrato</label><input id="suCDate" type="date" value="${esc(s.contractDate || s.enrollDate || todayISO())}"></div>
        <div class="field grow"><label>Resumo</label><p class="calc" id="suCalc"></p></div></div>
      </fieldset>
      ${personFields('c1', pp.c1, '1º contratante')}
      ${personFields('c2', pp.c2, '2º contratante')}
      <fieldset class="ff"><legend>3º contratante (responsável financeiro)</legend>
        <div class="field"><label for="suC3same">Quem é o responsável financeiro?</label><select id="suC3same">
          <option value="c1" ${pp.c3same === 'c1' ? 'selected' : ''}>O mesmo do 1º contratante</option>
          <option value="c2" ${pp.c3same === 'c2' ? 'selected' : ''}>O mesmo do 2º contratante</option>
          <option value="outro" ${pp.c3same === 'outro' ? 'selected' : ''}>Outra pessoa</option></select></div>
        <div id="suC3box" ${pp.c3same === 'outro' ? '' : 'hidden'}>${personFields('c3', pp.c3, 'Dados do responsável financeiro')}</div>
      </fieldset>
      <fieldset class="ff"><legend>Outras informações (não vão para o contrato)</legend>
        <div class="field"><label for="suHealth">Saúde (alergias, remédios, cuidados)</label><textarea id="suHealth">${esc(s.health || '')}</textarea></div>
        <div class="field"><label for="suPickup">Pessoas autorizadas a buscar a criança</label><textarea id="suPickup">${esc(s.pickup || '')}</textarea></div>
        <div class="field"><label for="suNotes">Observações</label><textarea id="suNotes">${esc(s.notes || '')}</textarea></div>
      </fieldset>
      ${id ? '' : `<div class="card"><label class="chk"><input type="checkbox" id="suGen" checked> Criar as mensalidades do contrato</label>
        <p class="hint">A matrícula (1ª mensalidade, valor cheio) vence na data do contrato e as demais parcelas, com desconto, vencem no dia escolhido de cada mês até dezembro.</p>
        <label class="chk"><input type="checkbox" id="suCt" checked> Já montar o contrato com estes dados</label></div>`}`,
    async () => {
      const l = await db.get('students', []);
      const c3same = val('suC3same');
      const c1 = readPerson('c1'), c2 = readPerson('c2');
      const c3 = c3same === 'c1' ? Object.assign({}, c1) : c3same === 'c2' ? Object.assign({}, c2) : readPerson('c3');
      const byKin = (k) => [c1, c2, c3].find((p) => p.name && new RegExp('^' + k, 'i').test(p.kin || ''));
      const mom = byKin('m[ãa]e') || c1, dad = byKin('pai') || c2;
      const cls = classes.find((c) => c.id === val('suClass'));
      const data = {
        name: val('suName'), photo: val('suPhoto'), birth: val('suBirth'), rg: val('suRg'), cpf: val('suCpf'), sex: val('suSex'),
        classId: val('suClass'), serie: val('suSerie') || (cls ? cls.name : ''), address: val('suAddress'), district: val('suDistrict'),
        package: val('suPkg'), regime: val('suRegime'), hours: val('suHours'), schedule: val('suSched'),
        year: val('suYear'), feeReal: parseMoney(val('suFeeReal')), discount: parseMoney(val('suDisc')), parcels: Number(val('suParcels')) || 11,
        dueDay: Number(val('suDue')) || 10, contractDate: val('suCDate'), enrollDate: val('suCDate'),
        c1, c2, c3, c3same, health: val('suHealth'), pickup: val('suPickup'), notes: val('suNotes'),
        // campos usados na pesquisa e na lista
        mother: mom.name || '', motherPhone: mom.phone || '', father: dad.name || '', fatherPhone: dad.phone || '', guardian: c3.name || ''
      };
      data.fee = JE.contract.finance(data).disc || data.feeReal;
      let sid = id;
      if (id) { const cur = l.find((x) => x.id === id); if (cur.photo && cur.photo !== data.photo) await db.delMedia(cur.photo); Object.assign(cur, data); }
      else {
        sid = db.uid('al');
        const payments = $('#suGen').checked ? contractPayments(data) : [];
        l.push(Object.assign({ id: sid, payments, docs: [] }, data));
      }
      await db.set('students', l);
      if (!id && $('#suCt').checked) {
        const tpl = (await db.get('x:contract_template', '')) || JE.contract.defaultTemplate();
        await db.set('x:contract_' + sid, { html: JE.contract.fill(tpl, data), at: new Date().toISOString() });
      }
    }, { wide: true });
    f.track(wirePhotoField('suPhoto'));
    const calc = () => {
      const fin = JE.contract.finance({ feeReal: parseMoney(val('suFeeReal')), discount: parseMoney(val('suDisc')), parcels: Number(val('suParcels')) });
      $('#suCalc').textContent = fin.real ? `Matrícula ${money(fin.real)} + ${fin.parcels} parcelas de ${money(fin.disc)} · anuidade ${money(fin.annual)}` : 'Preencha o valor mensal real.';
    };
    ['suFeeReal', 'suDisc', 'suParcels'].forEach((i) => $('#' + i).addEventListener('input', calc)); calc();
    $('#suC3same').addEventListener('change', (e) => { $('#suC3box').hidden = e.target.value !== 'outro'; });
    $('#suClass').addEventListener('change', () => { const c = classes.find((x) => x.id === val('suClass')); if (c && !val('suSerie')) $('#suSerie').value = c.name; });
    $('#suPkg').addEventListener('change', (e) => {
      const pk = PACKAGES.find((k) => k.name === e.target.value); if (!pk) return;
      if (pk.enroll) $('#suFeeReal').value = String(pk.enroll).replace('.', ',');
      if (pk.enroll && pk.fee) $('#suDisc').value = String(Math.round((1 - pk.fee / pk.enroll) * 100));
      if (pk.group === 'parcial') { $('#suRegime').value = /tarde/i.test(pk.ex || pk.name) ? 'tarde' : 'manha'; if (!val('suSched')) $('#suSched').value = (pk.ex || '').split(', ')[1] ? pk.ex.split(', ')[1].replace('das ', '') : ''; }
      else { $('#suRegime').value = 'integral'; if (pk.hours) $('#suHours').value = pk.hours; }
      calc();
    });
  }
  function parseMoney(s) { if (s === '' || s == null) return 0; if (typeof s === 'number') return s; return Number(String(s).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) || 0; }

  /* ---------- Documentos exigidos ---------- */
  function docList(st, required) {
    const have = st.docs || [];
    const out = required.map((name) => Object.assign({ name, files: [], na: false, required: true }, have.find((d) => d.name === name) || {}, { required: true }));
    have.filter((d) => !required.includes(d.name)).forEach((d) => out.push(Object.assign({ files: [], na: false }, d, { required: false })));
    return out;
  }
  const missingDocs = (st, required) => docList(st, required).filter((d) => d.required && !d.na && !(d.files || []).length);

  /* ---------- Pix copia e cola (sem banco: o valor cai direto na chave Pix da escola) ---------- */
  function pixPayload(key, name, city, amount, txid) {
    const clean = (t, n) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, n).trim();
    const f = (id, v) => id + String(v.length).padStart(2, '0') + v;
    let k = key.trim();
    if (/^[\d.\-\/]+$/.test(k) && /[.\/-]/.test(k)) k = k.replace(/\D/g, ''); // CPF ou CNPJ com pontos
    else if (/^\(?\d{2}\)?\s?9?\d{4}-?\d{4}$/.test(k)) k = '+55' + k.replace(/\D/g, ''); // celular
    const mai = f('00', 'br.gov.bcb.pix') + f('01', k);
    let p = f('00', '01') + f('26', mai) + f('52', '0000') + f('53', '986') + (amount ? f('54', Number(amount).toFixed(2)) : '') +
      f('58', 'BR') + f('59', clean(name, 25) || 'ESCOLA') + f('60', clean(city, 15) || 'BELEM') + f('62', f('05', (clean(txid, 25).replace(/ /g, '') || '***'))) + '6304';
    let crc = 0xFFFF;
    for (let i = 0; i < p.length; i++) { crc ^= p.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF; }
    return p + crc.toString(16).toUpperCase().padStart(4, '0');
  }
  const waNumber = (ph) => { const d = String(ph || '').split('/')[0].replace(/\D/g, ''); if (d.length < 10) return ''; return d.startsWith('55') ? d : '55' + d; };

  /* ---------- Ficha completa: dados, contrato, documentos e mensalidades ---------- */
  async function studentFicha(id) {
    const st = (await db.get('students', [])).find((x) => x.id === id);
    if (!st) return;
    const classes = await db.get('classes', []);
    const settings = await getSettings();
    const ct = await db.get('x:contract_' + id, null);
    const cls = classes.find((c) => c.id === st.classId);
    const sm = paySummary(st);
    const pp = people(st);
    const fin = JE.contract.finance(st);
    const docs = docList(st, settings.docs);
    const miss = docs.filter((d) => d.required && !d.na && !(d.files || []).length);
    const pays = (st.payments || []).slice().sort((a, b) => (a.due || a.ref).localeCompare(b.due || b.ref));
    const pname = (o) => [o.name, o.kin && '(' + o.kin + ')', o.phone].filter(Boolean).join(' ');
    const rows = [
      ['Turma', cls ? cls.name + (cls.shift ? ' (' + cls.shift + ')' : '') : 'Sem turma'],
      ['Nascimento', st.birth ? fmtDate(st.birth) + ' (' + age(st.birth) + ')' : ''],
      ['1º contratante', pname(pp.c1)], ['2º contratante', pname(pp.c2)], ['Resp. financeiro', pname(pp.c3same === 'outro' ? pp.c3 : pp[pp.c3same] || {}) || st.guardian],
      ['Endereço', [st.address, st.district].filter(Boolean).join(' · ')],
      ['Regime', st.regime ? JE.contract.regimeLabel(st) + (st.schedule ? ' · ' + st.schedule : '') : [st.package, st.schedule].filter(Boolean).join(' · ')],
      ['Valores', fin.real ? `Matrícula ${money(fin.real)} + ${fin.parcels}x ${money(fin.disc)} (desconto de ${String(fin.pct).replace('.', ',')}%), vence dia ${st.dueDay}` : (st.fee ? money(st.fee) + ', vence todo dia ' + st.dueDay : '')],
      ['Saúde', st.health], ['Autorizados a buscar', st.pickup], ['Observações', st.notes]
    ].filter((r) => r[1]);
    const today = todayISO();
    const body = openModal(st.name, `
      ${miss.length || sm.atrasada ? `<div class="alert-box">${sm.atrasada ? `<p>⚠️ <b>${sm.atrasada} mensalidade(s) atrasada(s)</b>, total em aberto ${money(sm.vAberto)}.</p>` : ''}${miss.length ? `<p>📄 <b>Faltam ${miss.length} documento(s):</b> ${miss.map((d) => esc(d.name)).join(', ')}.</p>` : ''}</div>` : ''}
      <div class="ficha"><div class="foto">${st.photo ? `<img data-src="${esc(st.photo)}" alt="Foto de ${esc(st.name)}">` : esc(initials(st.name))}</div>
      <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>
      <div class="ficha-acts"><button class="btn btn-ghost sm" id="fpEdit" type="button">✏️ Editar ficha</button></div>

      <section class="fsec"><h3>📝 Contrato</h3>
        <p class="hint">${ct ? 'Contrato montado em ' + fmtDate(String(ct.at).slice(0, 10)) + '. Você pode mudar qualquer parte dele.' : 'O contrato ainda não foi montado.'}</p>
        <div class="form-actions" style="justify-content:flex-start">
          ${ct ? '<button class="btn btn-green sm" id="ctOpen" type="button">Abrir e editar contrato</button><button class="btn btn-yellow sm" id="ctPrint" type="button">🖨️ Imprimir para assinar</button>' : '<button class="btn btn-green sm" id="ctMake" type="button">Montar contrato com os dados da ficha</button>'}
        </div></section>

      <section class="fsec"><h3>📄 Documentos ${miss.length ? `<span class="pill late">faltam ${miss.length}</span>` : '<span class="pill ok">completos</span>'}</h3>
        <p class="hint">Fotos ou PDFs. Eles ficam guardados na parte privada (só o administrador vê). Depois de assinado, tire foto ou escaneie o contrato e anexe em “Contrato assinado”.</p>
        <div class="docs">${docs.map((d, i) => `<div class="doc ${d.files.length ? 'has' : d.na ? 'na' : d.required ? 'miss' : ''}" data-i="${i}">
          <div class="doc-name"><span class="doc-ic">${d.files.length ? '✅' : d.na ? '➖' : '❗'}</span>${esc(d.name)}${d.required ? '' : ' <small>(extra)</small>'}</div>
          <div class="doc-files">${d.files.map((fm, j) => `<span class="fchip"><button type="button" class="link" data-view="${j}">${esc(fm.name)}</button><button type="button" class="fx" data-rm="${j}" aria-label="Remover ${esc(fm.name)}">×</button></span>`).join('')}</div>
          <div class="doc-acts"><button class="btn btn-ghost sm" data-up type="button">Anexar</button>
          ${d.required ? `<label class="chk sm"><input type="checkbox" data-na ${d.na ? 'checked' : ''}> Não se aplica</label>` : `<button class="btn btn-danger sm" data-dx type="button">Remover item</button>`}</div></div>`).join('')}</div>
        <div class="form-actions" style="justify-content:flex-start"><button class="btn btn-ghost sm" id="docExtra" type="button">+ Outro documento</button></div></section>

      <section class="fsec"><h3>💰 Mensalidades</h3>
      <div class="sum"><div class="s-ok">Pagas<b>${sm.paga}</b>${money(sm.vPaga)}</div>
        <div class="s-pend">Pendentes<b>${sm.pendente}</b></div>
        <div class="s-late">Atrasadas<b>${sm.atrasada}</b></div>
        <div>Total em aberto<b>${money(sm.vAberto)}</b></div></div>
      <div class="panel-head">
        ${fin.real ? '<button class="btn btn-ghost sm" id="fpCt" type="button">Gerar pelo contrato</button>' : ''}
        <button class="btn btn-ghost sm" id="fpAdd" type="button">Adicionar mensalidade</button>
        <button class="btn btn-ghost sm" id="fpGen" type="button">Gerar meses de um ano</button></div>
      ${settings.pixKey ? '' : '<p class="hint">Dica: cadastre a chave Pix da escola em Configurações para mandar a cobrança com o Pix copia e cola pelo WhatsApp.</p>'}
      <div class="table-wrap"><table class="pay"><thead><tr><th>Referência</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th>Pago em</th><th></th></tr></thead>
      <tbody>${pays.map((pm) => {
        const s = payStatus(pm);
        const soon = s === 'pendente' && pm.due && pm.due <= addDays(today, 7);
        return `<tr data-id="${pm.id}" class="${s}"><td>${esc(pm.label || pm.ref)}</td><td>${fmtDate(pm.due)}</td>
          <td><input data-v value="${esc(String(pm.value).replace('.', ','))}" aria-label="Valor">${s === 'atrasada' && pm.full > pm.value ? `<small class="lost">sem desconto: ${money(pm.full)}</small>` : ''}</td>
          <td><span class="pill ${s === 'paga' ? 'ok' : s === 'atrasada' ? 'late' : 'pend'}">${s === 'paga' ? 'Paga' : s === 'atrasada' ? 'Atrasada' : soon ? 'Vence em breve' : 'Pendente'}</span></td>
          <td>${pm.paid ? fmtDate(pm.paidAt) : '–'}</td>
          <td style="white-space:nowrap"><button class="btn ${pm.paid ? 'btn-ghost' : 'btn-green'} sm" data-t type="button">${pm.paid ? 'Desfazer' : 'Marcar como paga'}</button>
          ${pm.paid ? '' : '<button class="btn btn-ghost sm" data-wa type="button" title="Mandar cobrança pelo WhatsApp">💬 Cobrar</button>'}
          <button class="btn btn-danger sm" data-x type="button" aria-label="Remover mensalidade">×</button></td></tr>`;
      }).join('') || '<tr><td colspan="6">Nenhuma mensalidade lançada. Use “Gerar pelo contrato” ou “Gerar meses de um ano”.</td></tr>'}</tbody></table></div></section>`, { wide: true, noFocus: true });

    const save = async (fn) => { const l = await db.get('students', []); const s = l.find((x) => x.id === id); await fn(s); await db.set('students', l); };
    const again = () => { studentFicha(id); renderTab(); };
    db.hydrate(body);
    $('#fpEdit', body).addEventListener('click', () => studentForm(id));

    // contrato
    const mk = $('#ctMake', body);
    if (mk) mk.addEventListener('click', async () => {
      const tpl = (await db.get('x:contract_template', '')) || JE.contract.defaultTemplate();
      await db.set('x:contract_' + id, { html: JE.contract.fill(tpl, st), at: new Date().toISOString() });
      contractEditor(id);
    });
    const op = $('#ctOpen', body); if (op) op.addEventListener('click', () => contractEditor(id));
    const pr = $('#ctPrint', body); if (pr) pr.addEventListener('click', () => { if (!JE.contract.print(ct.html, 'Contrato - ' + st.name)) toast('O navegador bloqueou a janela de impressão. Permita pop-ups para este site.', true); });

    // documentos
    $$('.doc', body).forEach((row) => {
      const d = docs[Number(row.dataset.i)];
      const upd = (fn) => save((s) => { s.docs = docList(s, settings.docs).map(({ required, ...rest }) => rest); const it = s.docs.find((x) => x.name === d.name); fn(s, it); });
      $('[data-up]', row).addEventListener('click', async () => {
        const files = await pickFiles('image/*,application/pdf', true); if (!files.length) return;
        try {
          const metas = [];
          for (const file of files) metas.push(await db.putFile(file, (p) => toast(`Guardando ${file.name}... ${Math.round(p * 100)}%`)));
          await upd((s, it) => { it.files = (it.files || []).concat(metas); it.na = false; });
          toast('Documento guardado.'); again();
        } catch (e) { console.error(e); toast(e.code === 'file/too-big' ? 'Esse arquivo passa de 7 MB. Tire uma foto ou reduza o PDF.' : 'Não foi possível guardar o documento.', true); }
      });
      $$('[data-view]', row).forEach((b) => b.addEventListener('click', async () => {
        const fm = d.files[Number(b.dataset.view)];
        const w = window.open('', '_blank');
        try { const u = await db.fileURL(fm); if (w) w.location.href = u; else location.href = u; }
        catch (e) { console.error(e); if (w) w.close(); toast('Não foi possível abrir o documento.', true); }
      }));
      $$('[data-rm]', row).forEach((b) => b.addEventListener('click', async () => {
        const fm = d.files[Number(b.dataset.rm)];
        if (!(await confirmBox(`Remover o arquivo “${fm.name}”?`))) { studentFicha(id); return; }
        await db.delFile(fm); await upd((s, it) => { it.files = it.files.filter((x) => x.id !== fm.id); }); again();
      }));
      const na = $('[data-na]', row); if (na) na.addEventListener('change', async () => { await upd((s, it) => { it.na = na.checked; }); again(); });
      const dx = $('[data-dx]', row); if (dx) dx.addEventListener('click', async () => {
        if ((d.files || []).length && !(await confirmBox('Remover este item e os arquivos dele?'))) { studentFicha(id); return; }
        for (const fm of d.files || []) await db.delFile(fm);
        await save((s) => { s.docs = (s.docs || []).filter((x) => x.name !== d.name); }); again();
      });
    });
    $('#docExtra', body).addEventListener('click', async () => {
      const name = (prompt('Nome do documento (ex.: Laudo médico):') || '').trim(); if (!name) return;
      await save((s) => { s.docs = s.docs || []; if (!s.docs.some((x) => x.name === name)) s.docs.push({ name, files: [], na: false }); }); again();
    });

    // mensalidades
    $$('tr[data-id]', body).forEach((tr) => {
      const pid = tr.dataset.id;
      $('[data-t]', tr).addEventListener('click', async () => { await save((s) => { const pm = s.payments.find((x) => x.id === pid); pm.paid = !pm.paid; pm.paidAt = pm.paid ? todayISO() : ''; }); again(); });
      $('[data-v]', tr).addEventListener('change', async (e) => { await save((s) => { s.payments.find((x) => x.id === pid).value = parseMoney(e.target.value); }); toast('Valor atualizado.'); studentFicha(id); });
      $('[data-x]', tr).addEventListener('click', async () => { await save((s) => { s.payments = s.payments.filter((x) => x.id !== pid); }); again(); });
      const wa = $('[data-wa]', tr); if (wa) wa.addEventListener('click', () => {
        const pm = st.payments.find((x) => x.id === pid);
        const payer = pp.c3same === 'outro' ? pp.c3 : (pp[pp.c3same] || pp.c1);
        const late = payStatus(pm) === 'atrasada';
        const value = late && pm.full > pm.value ? pm.full : pm.value;
        let msg = `Olá${payer.name ? ', ' + payer.name.split(' ')[0] : ''}! Aqui é da Creche-Escola Jardim Encantado. ` +
          (late ? `A mensalidade de ${pm.label} de ${st.name} venceu em ${fmtDate(pm.due)} e ainda está em aberto. Valor: ${money(value)}.` : `Lembrete: a mensalidade de ${pm.label} de ${st.name} vence em ${fmtDate(pm.due)}. Valor: ${money(value)}.`);
        if (settings.pixKey) msg += `\n\nPix copia e cola:\n${pixPayload(settings.pixKey, settings.pixName, settings.pixCity, value, 'JE' + (pm.ref || '').replace('-', ''))}`;
        msg += '\n\nSe já pagou, por favor desconsidere. Obrigado!';
        const n = waNumber(payer.phone || st.motherPhone);
        window.open('https://wa.me/' + n + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
        if (!n) toast('Não achei o celular do responsável. Escolha o contato no WhatsApp.', true);
      });
    });
    const fc = $('#fpCt', body); if (fc) fc.addEventListener('click', async () => {
      const items = contractPayments(st);
      const has = (st.payments || []).length;
      if (has && !(await confirmBox(`Já existem ${has} mensalidade(s). Acrescentar só os meses do contrato que ainda não existem?`))) { studentFicha(id); return; }
      let added = 0;
      await save((s) => { s.payments = s.payments || []; items.forEach((it) => { const dup = s.payments.some((x) => (/Matr/.test(it.label) ? /Matr/.test(x.label || '') : x.ref === it.ref && !/Matr/.test(x.label || ''))); if (!dup) { s.payments.push(it); added++; } }); });
      toast(added + ' mensalidade(s) criada(s).'); again();
    });
    $('#fpAdd', body).addEventListener('click', () => {
      const d = new Date();
      const b = openModal('Adicionar mensalidade de ' + st.name, `<form class="form" id="paF">
        <div class="row"><div class="field"><label for="paLabel">Descrição</label><input id="paLabel" required value="${MONTHS[d.getMonth()].replace(/^./, (c) => c.toUpperCase())}/${d.getFullYear()}"></div>
        <div class="field"><label for="paDue">Vencimento</label><input id="paDue" type="date" required value="${todayISO()}"></div>
        <div class="field"><label for="paVal">Valor (R$)</label><input id="paVal" inputmode="decimal" value="${esc(String(st.fee || '').replace('.', ','))}"></div></div>
        <label class="chk"><input type="checkbox" id="paPaid"> Já foi paga</label>
        <div class="form-actions"><button class="btn btn-ghost" type="button" id="paBack">Voltar</button><button class="btn btn-green" type="submit">Adicionar</button></div></form>`);
      $('#paBack', b).addEventListener('click', () => studentFicha(id));
      $('#paF', b).addEventListener('submit', async (e) => {
        e.preventDefault();
        const paid = $('#paPaid').checked;
        await save((s) => { s.payments = s.payments || []; s.payments.push({ id: db.uid('p'), ref: val('paDue').slice(0, 7), label: val('paLabel'), due: val('paDue'), value: parseMoney(val('paVal')), paid, paidAt: paid ? todayISO() : '' }); });
        again(); toast('Mensalidade adicionada.');
      });
    });
    $('#fpGen', body).addEventListener('click', () => {
      const y = new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0);
      const b = openModal('Gerar mensalidades de ' + st.name, `<form class="form" id="gnF">
        <div class="row"><div class="field"><label for="gnYear">Ano</label><input id="gnYear" type="number" required value="${y}"></div>
        <div class="field"><label for="gnFrom">Do mês</label><select id="gnFrom">${MONTHS.map((m, i) => `<option value="${i + 1}" ${i === 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
        <div class="field"><label for="gnTo">Até o mês</label><select id="gnTo">${MONTHS.map((m, i) => `<option value="${i + 1}" ${i === 11 ? 'selected' : ''}>${m}</option>`).join('')}</select></div></div>
        <div class="row"><div class="field"><label for="gnFee">Valor mensal (R$)</label><input id="gnFee" inputmode="decimal" required value="${esc(String(st.fee || '').replace('.', ','))}"></div>
        <div class="field"><label for="gnDue">Dia do vencimento</label><input id="gnDue" type="number" min="1" max="31" value="${esc(st.dueDay || 10)}"></div></div>
        <div class="form-actions"><button class="btn btn-ghost" type="button" id="gnBack">Voltar</button><button class="btn btn-green" type="submit">Gerar</button></div></form>`);
      $('#gnBack', b).addEventListener('click', () => studentFicha(id));
      $('#gnF', b).addEventListener('submit', async (e) => {
        e.preventDefault();
        const from = Number(val('gnFrom')), to = Number(val('gnTo'));
        if (to < from) { toast('O mês final precisa ser depois do mês inicial.', true); return; }
        const items = buildPayments({ year: Number(val('gnYear')), from, to, dueDay: Number(val('gnDue')) || 10, fee: parseMoney(val('gnFee')) });
        let added = 0;
        await save((s) => { s.payments = s.payments || []; items.forEach((it) => { if (!s.payments.some((x) => x.ref === it.ref && !/Matr/.test(x.label || ''))) { s.payments.push(it); added++; } }); });
        again(); toast(added + ' mensalidade(s) criada(s). Meses que já existiam foram mantidos.');
      });
    });
  }
  function addDays(iso, n) { const d = parseDate(iso) || new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  /* ---------- Editor do contrato (de um aluno ou do modelo padrão) ---------- */
  async function contractEditor(id) {
    const isTpl = !id;
    const st = isTpl ? null : (await db.get('students', [])).find((x) => x.id === id);
    const key = isTpl ? 'x:contract_template' : 'x:contract_' + id;
    const cur = await db.get(key, null);
    const html = isTpl ? (cur || JE.contract.defaultTemplate()) : (cur && cur.html) || '';
    const body = openModal(isTpl ? 'Modelo padrão do contrato' : 'Contrato de ' + st.name, `
      <p class="hint">${isTpl ? 'Este é o modelo usado para montar o contrato de cada aluno novo. Os campos entre {{ }} são trocados pelos dados da ficha (por exemplo {{aluno_nome}}). Contratos já montados não mudam.' : 'Clique no texto e altere o que quiser. As mudanças valem só para este aluno.'}</p>
      <div class="ct-tools" role="toolbar" aria-label="Formatação">
        <button type="button" data-cmd="bold" title="Negrito"><b>N</b></button><button type="button" data-cmd="italic" title="Itálico"><i>I</i></button>
        <button type="button" data-cmd="underline" title="Sublinhado"><u>S</u></button>
        <button type="button" data-cmd="justifyLeft" title="Alinhar à esquerda">⯇</button><button type="button" data-cmd="justifyCenter" title="Centralizar">≡</button><button type="button" data-cmd="justifyFull" title="Justificar">☰</button>
        <button type="button" data-cmd="undo" title="Desfazer">↶</button><button type="button" data-cmd="redo" title="Refazer">↷</button></div>
      <div class="ct-sheet"><div class="ct-doc" id="ctEd" contenteditable="true" spellcheck="true">${html}</div></div>
      <div class="form-actions ct-actions">
        ${isTpl ? '<button class="btn btn-danger" type="button" id="ctReset">Voltar ao modelo original</button>' : '<button class="btn btn-danger" type="button" id="ctRefill">Montar de novo com a ficha</button>'}
        <button class="btn btn-ghost" type="button" id="ctBack">${isTpl ? 'Fechar' : 'Voltar à ficha'}</button>
        ${isTpl ? '' : '<button class="btn btn-yellow" type="button" id="ctPr">🖨️ Imprimir</button>'}
        <button class="btn btn-green" type="button" id="ctSave">Salvar</button></div>`, { wide: true, noFocus: true });
    $('.modal-box').classList.add('xwide');
    const ed = $('#ctEd', body);
    let dirty = false;
    ed.addEventListener('input', () => { dirty = true; });
    $$('[data-cmd]', body).forEach((b) => b.addEventListener('mousedown', (e) => { e.preventDefault(); document.execCommand(b.dataset.cmd, false, null); dirty = true; }));
    const doSave = async () => {
      if (isTpl) await db.set(key, ed.innerHTML);
      else await db.set(key, { html: ed.innerHTML, at: (cur && cur.at) || new Date().toISOString(), edited: new Date().toISOString() });
      dirty = false; toast('Contrato salvo.');
    };
    $('#ctSave', body).addEventListener('click', () => doSave().catch((e) => { console.error(e); toast('Não foi possível salvar o contrato.', true); }));
    const pr = $('#ctPr', body); if (pr) pr.addEventListener('click', async () => { if (dirty) await doSave(); if (!JE.contract.print(ed.innerHTML, 'Contrato - ' + st.name)) toast('O navegador bloqueou a janela de impressão. Permita pop-ups para este site.', true); });
    $('#ctBack', body).addEventListener('click', async () => {
      if (dirty && (await confirmBox('Salvar as mudanças antes de sair?'))) await doSave();
      $('.modal-box').classList.remove('xwide');
      if (isTpl) closeModal(); else studentFicha(id);
    });
    const rf = $('#ctRefill', body); if (rf) rf.addEventListener('click', async () => {
      if (!(await confirmBox('Montar o contrato de novo com os dados atuais da ficha? As mudanças feitas à mão neste contrato serão perdidas.'))) { contractEditor(id); return; }
      const tpl = (await db.get('x:contract_template', '')) || JE.contract.defaultTemplate();
      await db.set(key, { html: JE.contract.fill(tpl, st), at: new Date().toISOString() });
      toast('Contrato montado de novo.'); contractEditor(id);
    });
    const rs = $('#ctReset', body); if (rs) rs.addEventListener('click', async () => {
      if (!(await confirmBox('Voltar o modelo padrão ao texto original?'))) { contractEditor(); return; }
      await db.set(key, ''); toast('Modelo original de volta.'); contractEditor();
    });
  }

  /* =======================================================
     CONFIGURAÇÕES
     ======================================================= */
  async function tabConfig(p) {
    const cfg = await getSettings();
    p.innerHTML = `
      <div class="panel-head"><h3>Configurações</h3></div>
      <div class="card" style="margin-bottom:16px">
        <h4 style="margin:0 0 8px;font-family:var(--font-display)">Trocar a senha</h4>
        <p class="hint">Você entrou como <strong>${esc(db.adminEmail())}</strong>.</p>
        <form class="form" id="pwF">
          <div class="field"><label for="pwOld">Senha atual</label><input id="pwOld" type="password" required autocomplete="current-password"></div>
          <div class="row"><div class="field"><label for="pwNew">Nova senha</label><input id="pwNew" type="password" minlength="6" required autocomplete="new-password"></div>
          <div class="field"><label for="pwNew2">Repita a nova senha</label><input id="pwNew2" type="password" minlength="6" required autocomplete="new-password"></div></div>
          <div class="form-actions"><button class="btn btn-green" type="submit">Salvar nova senha</button></div>
        </form></div>
      <div class="card" style="margin-bottom:16px">
        <h4 style="margin:0 0 8px;font-family:var(--font-display)">Cobrança por Pix e documentos exigidos</h4>
        <form class="form" id="stF">
          <p class="hint">Com a chave Pix, o botão “Cobrar” das mensalidades manda pelo WhatsApp um Pix copia e cola já com o valor. O dinheiro cai direto na conta dessa chave.</p>
          <div class="row"><div class="field grow"><label for="stPix">Chave Pix da escola</label><input id="stPix" value="${esc(cfg.pixKey)}" placeholder="CNPJ, e-mail, celular ou chave aleatória"></div>
          <div class="field"><label for="stPixName">Nome do recebedor</label><input id="stPixName" maxlength="25" value="${esc(cfg.pixName)}"></div>
          <div class="field"><label for="stPixCity">Cidade</label><input id="stPixCity" maxlength="15" value="${esc(cfg.pixCity)}"></div></div>
          <div class="field"><label for="stDocs">Documentos exigidos na matrícula (um por linha)</label><textarea id="stDocs" rows="8">${esc(cfg.docs.join('\n'))}</textarea></div>
          <div class="form-actions"><button class="btn btn-green" type="submit">Salvar</button></div>
        </form></div>
      <div class="card">
        <h4 style="margin:0 0 8px;font-family:var(--font-display)">Onde ficam os dados</h4>
        <p class="hint">Os cadastros ficam salvos no Firebase e as fotos e vídeos no Cloudinary, os dois na internet. Ao excluir uma foto aqui, ela sai do site, mas o arquivo continua no painel do Cloudinary (pasta jardim-encantado), onde você pode apagá-lo se quiser liberar espaço. Fotos, vídeos, eventos, álbuns e funcionários aparecem para qualquer pessoa que abrir o site. Turmas, alunos e mensalidades só podem ser vistos por quem entrar com o login do administrador.</p>
      </div>`;
    $('#stF', p).addEventListener('submit', async (e) => {
      e.preventDefault();
      const docs = $('#stDocs').value.split('\n').map((x) => x.trim()).filter(Boolean);
      try { await db.set('x:settings', { pixKey: val('stPix'), pixName: val('stPixName'), pixCity: val('stPixCity'), docs: docs.length ? docs : DEFAULT_DOCS }); toast('Configurações salvas.'); updateStudentBadge(); }
      catch (err) { console.error(err); toast('Não foi possível salvar.', true); }
    });
    $('#pwF', p).addEventListener('submit', async (e) => {
      e.preventDefault();
      if ($('#pwNew').value !== $('#pwNew2').value) { toast('As duas novas senhas não são iguais.', true); return; }
      try { await db.changePassword($('#pwOld').value, $('#pwNew').value); e.target.reset(); toast('Senha alterada.'); }
      catch (err) { console.error(err); toast(AUTH_MSG[err.code] || (err.code === 'auth/weak-password' ? 'Escolha uma senha com pelo menos 6 caracteres.' : 'Não foi possível trocar a senha.'), true); }
    });
  }

  updateAdminBtn();
})();
