/* Renders a video card grid from a JSON list.
   <div class="vgrid" data-list="media/videos/list-farm.json"></div>
   Needs a #vplay lightbox on the page (same markup as videos.html). */
(function () {
  var grids = document.querySelectorAll('.vgrid[data-list]');
  if (!grids.length) return;

  var box = document.getElementById('vplay');
  if (!box) return;
  var video = box.querySelector('video');
  var cap = box.querySelector('.vcap');
  var closeBtn = box.querySelector('.lb-close');
  var backBtn = box.querySelector('.lb-back');
  if (!video || !cap || !closeBtn || !backBtn) return;

  function shut() {
    box.classList.remove('open');
    box.hidden = true;
    document.body.classList.remove('lb-on');
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  function open(btn) {
    cap.textContent = btn.getAttribute('data-label') || '';
    video.src = btn.getAttribute('data-src');
    box.hidden = false;
    box.classList.add('open');
    document.body.classList.add('lb-on');
    function size() {
      if (!video.videoWidth) return;
      video.style.width = Math.min(video.videoWidth, window.innerWidth * 0.92) + 'px';
    }
    video.onloadedmetadata = size;
    function kick() { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
    video.addEventListener('canplay', kick, { once: true });
    kick();
    backBtn.focus();
  }

  function card(item) {
    var src = item.src || item.file || '';
    if (!src) return null;
    var poster = item.poster || '';
    var label = item.label || '';
    var alt = item.alt || label;
    var btn = document.createElement('button');
    btn.className = 'vcard';
    btn.type = 'button';
    btn.setAttribute('data-src', src);
    btn.setAttribute('data-label', label);
    btn.setAttribute('data-poster', poster);
    var img = document.createElement('img');
    img.src = poster;
    img.alt = alt;
    img.width = 352;
    img.height = 240;
    var span = document.createElement('span');
    span.textContent = label;
    btn.appendChild(img);
    btn.appendChild(span);
    btn.addEventListener('click', function () { open(btn); });
    return btn;
  }

  function fill(grid, list) {
    grid.innerHTML = '';
    if (!Array.isArray(list) || !list.length) {
      grid.innerHTML = '<p>No videos on this page right now.</p>';
      return;
    }
    var frag = document.createDocumentFragment();
    list.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var el = card(item);
      if (el) frag.appendChild(el);
    });
    grid.appendChild(frag);
  }

  Array.prototype.forEach.call(grids, function (grid) {
    var url = grid.getAttribute('data-list');
    if (!url) return;
    fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('list');
      return r.json();
    }).then(function (list) { fill(grid, list); }).catch(function () {
      if (!grid.querySelector('.vcard')) grid.innerHTML = '<p>Videos are loading slowly &mdash; please refresh.</p>';
    });
  });

  closeBtn.addEventListener('click', function (e) { e.stopPropagation(); shut(); });
  backBtn.addEventListener('click', function (e) { e.stopPropagation(); shut(); });
  box.addEventListener('click', function (e) { if (e.target === box) shut(); });
  document.addEventListener('fullscreenchange', function () {
    if (document.fullscreenElement === video && document.exitFullscreen) document.exitFullscreen();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.classList.contains('open')) shut(); });

  /* Workshops (and any other page) can mount a single player from the same list. */
  var slot = document.getElementById('book-reading-slot');
  if (slot) {
    var listUrl = slot.getAttribute('data-list') || 'media/videos/list-books.json';
    var want = slot.getAttribute('data-src') || '';
    fetch(listUrl, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      if (!Array.isArray(list) || !list.length) { slot.style.display = 'none'; return; }
      var item = null;
      if (want) {
        for (var i = 0; i < list.length; i++) {
          if (list[i] && list[i].src === want) { item = list[i]; break; }
        }
      }
      if (!item) item = list[0];
      if (!item || !item.src) { slot.style.display = 'none'; return; }
      var vid = document.createElement('div');
      vid.className = 'vid';
      vid.innerHTML = '<video controls preload="none" playsinline poster="' + String(item.poster || '').replace(/"/g, '') +
        '" width="960" height="540" aria-label="' + String(item.label || '').replace(/"/g, '') +
        '"><source src="' + String(item.src).replace(/"/g, '') + '" type="video/mp4">Your browser does not support the video tag.</video>';
      var title = document.createElement('h3');
      title.className = 'vidtitle';
      title.style.cssText = 'text-align:center;margin:10px 0 24px';
      title.textContent = item.label || '';
      slot.innerHTML = '';
      slot.appendChild(vid);
      slot.appendChild(title);
    }).catch(function () { slot.style.display = 'none'; });
  }
})();

(function () {
  function fillStills(slot, url, boxed) {
    fetch(url, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      if (!Array.isArray(list) || !list.length) {
        if (!slot.getAttribute('data-keep')) slot.style.display = 'none';
        return;
      }
      if (boxed) slot.style.cssText = 'display:flex;flex-wrap:wrap;gap:24px;justify-content:center;margin:24px auto 40px';
      slot.innerHTML = '';
      list.forEach(function (it) {
        if (!it || !it.src) return;
        var fig = document.createElement('figure');
        if (boxed) {
          fig.style.cssText = 'flex:1 1 300px;max-width:420px;margin:0;text-align:center';
          fig.innerHTML = '<img class="zoom" src="' + String(it.src).replace(/"/g, '') +
            '" alt="' + String(it.alt || '').replace(/"/g, '') +
            '" width="400" height="400" style="width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;border:2px solid #f5a623;border-radius:8px">' +
            '<figcaption class="cap" style="margin-top:8px">' + String(it.caption || '').replace(/</g, '') + '</figcaption>';
        } else {
          fig.innerHTML = '<img class="zoom" src="' + String(it.src).replace(/"/g, '') +
            '" alt="' + String(it.alt || '').replace(/"/g, '') +
            '" loading="eager" decoding="async">' +
            '<figcaption>' + String(it.caption || '').replace(/</g, '') + '</figcaption>';
        }
        slot.appendChild(fig);
      });
      if (typeof window.vgfRefreshZoom === 'function') window.vgfRefreshZoom();
    }).catch(function () { /* keep any server-rendered fallback */ });
  }
  var workshop = document.getElementById('workshop-stills');
  if (workshop) fillStills(workshop, workshop.getAttribute('data-list') || 'media/workshops-stills.json', true);
  Array.prototype.forEach.call(document.querySelectorAll('[data-stills]'), function (slot) {
    var url = slot.getAttribute('data-stills') || '';
    if (!url) return;
    fillStills(slot, url, false);
  });
})();
