/* Add/delete photos and videos on The Farm, Childrens Workshops,
   and Banned Book Readings. Shown only when this browser has already
   saved the same key used on the Volunteers page (vgfPhotoKey).
   Photos: upload to photos/{album}/upload/; delete photos/{album}/large/{name}.
   The GitHub Action resizes uploads, removes thumbs, and rebuilds list.json.
   Videos: delete the video file; the same Action drops it from the list
   and removes the poster. */
(function () {
  var KEY_NAME = 'vgfPhotoKey';
  var REPO = 'https://api.github.com/repos/Morphicshift/varrigreenfarm/contents/';
  var OK_EXT = { '.jpg': 1, '.jpeg': 1, '.png': 1, '.webp': 1, '.heic': 1, '.heif': 1, '.gif': 1, '.bmp': 1, '.tif': 1, '.tiff': 1 };

  function saveHash() {
    var h = location.hash.length > 1 ? location.hash.slice(1) : '';
    if (!h) return;
    var k = h;
    try { k = decodeURIComponent(h); } catch (e) {}
    k = (k || '').replace(/^\s+|\s+$/g, '');
    if (/^(github_pat_|ghp_)[A-Za-z0-9_]+$/.test(k) && k.length >= 20) {
      try { localStorage.setItem(KEY_NAME, k); } catch (e) {}
    }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }
  saveHash();

  var key = '';
  try { key = localStorage.getItem(KEY_NAME) || ''; } catch (e) {}
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]+$/.test(key)) return;

  var photoGrid = document.getElementById('vgal');
  var videoGrids = document.querySelectorAll('.vgrid[data-list]');
  var bookSlot = document.getElementById('book-reading-slot');
  var albums = [];
  if (photoGrid && photoGrid.getAttribute('data-base')) {
    var base = photoGrid.getAttribute('data-base');
    if (base.indexOf('photos/farm/') === 0) albums.push({ kind: 'photos', id: 'farm', label: 'Farm photos', list: 'photos/farm/list.json', thumb: 'photos/farm/thumbs/', del: 'photos/farm/large/', upload: 'photos/farm/upload/' });
    else if (base.indexOf('photos/workshops/') === 0) albums.push({ kind: 'photos', id: 'workshops', label: "Children's workshop photos", list: 'photos/workshops/list.json', thumb: 'photos/workshops/thumbs/', del: 'photos/workshops/large/', upload: 'photos/workshops/upload/' });
  }
  Array.prototype.forEach.call(videoGrids, function (g) {
    var list = g.getAttribute('data-list') || '';
    if (list.indexOf('list-farm') !== -1) albums.push({ kind: 'videos', id: 'farm-videos', label: 'Farm videos', list: list });
    else if (list.indexOf('list-books') !== -1) albums.push({ kind: 'videos', id: 'books', label: 'Banned book readings', list: list });
  });
  if (bookSlot && bookSlot.getAttribute('data-list')) {
    var already = false;
    for (var i = 0; i < albums.length; i++) if (albums[i].id === 'books') already = true;
    if (!already) albums.push({ kind: 'videos', id: 'books', label: 'Banned book readings', list: bookSlot.getAttribute('data-list') });
  }
  /* Standalone stills (workshops page photos, farm-project photos, event photos). */
  var extras = [];
  var stillsSlot = document.getElementById('workshop-stills');
  var stillsList = (stillsSlot && stillsSlot.getAttribute('data-list')) || (document.body.getAttribute('data-stills-list') || '');
  if (!stillsList && /childrens-workshops\.html$/i.test(location.pathname)) stillsList = 'media/workshops-stills.json';
  if (stillsList) albums.push({ kind: 'stills', id: 'stills-workshops', label: 'Page photos', list: stillsList });
  Array.prototype.forEach.call(document.querySelectorAll('[data-stills]'), function (slot, idx) {
    var url = slot.getAttribute('data-stills') || '';
    if (!url) return;
    var lab = slot.getAttribute('data-label') || ('Page photos' + (idx ? ' ' + (idx + 1) : ''));
    var id = 'stills-' + url.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
    var already = false;
    for (var i = 0; i < albums.length; i++) if (albums[i].list === url) already = true;
    if (!already) albums.push({ kind: 'stills', id: id, label: lab, list: url });
  });
  if (!albums.length && !extras.length) return;

  var css = document.createElement('style');
  css.textContent = '#vgf-media-edit{max-width:1100px;margin:16px auto;padding:12px 14px;border:1px solid #f5a623;border-radius:6px;background:rgba(0,0,0,.55);text-align:center}' +
    '#vgf-media-edit p{font-size:1em;line-height:1.45;color:#f5c518}' +
    '#vgf-media-edit button{font:inherit;color:#071c12;background:#f5c518;border:2px solid #f5a623;border-radius:5px;padding:8px 14px;margin:4px;cursor:pointer}' +
    '#vgf-media-edit button.on{background:#f5a623}' +
    '#vgf-media-edit .add{display:inline-block;background:#33cc33;color:#0b1a0b;padding:12px 22px;border-radius:6px;font-size:1.25em;cursor:pointer;margin:8px}' +
    '#vgf-media-edit .add input{display:none}' +
    '#vgf-media-edit .add.hid{display:none}' +
    '#vgf-mgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px;margin:12px 0;text-align:center}' +
    '#vgf-mgrid div{position:relative;border:1px solid #f5a623;border-radius:4px;overflow:hidden;aspect-ratio:1;background:rgba(0,0,0,.55)}' +
    '#vgf-mgrid img{width:100%;height:100%;object-fit:cover;display:block}' +
    '#vgf-mgrid button.x{position:absolute;top:4px;right:4px;margin:0;padding:4px 8px;background:#8c1c1c;color:#fff;border:2px solid #fff;font-size:.85em}' +
    '#vgf-media-edit a{color:#ffd700}' +
    '#vgf-mstatus{min-height:1.4em}';
  document.head.appendChild(css);

  var box = document.createElement('div');
  box.id = 'vgf-media-edit';
  var tabHtml = albums.map(function (a, i) {
    return '<button type="button" class="tab' + (i === 0 ? ' on' : '') + '" data-id="' + a.id + '">' + a.label + '</button>';
  }).join('');

  box.innerHTML = '<p>Website photo and video editing is on. A red Delete removes that item from the public page.</p>' +
    '<p><label class="add" id="vgf-add-wrap">Add photos<input id="vgf-mfile" type="file" accept="image/*" multiple></label></p>' +
    '<p id="vgf-mtabs">' + tabHtml + '</p>' +
    '<div id="vgf-mgrid"></div>' +
    '<p><a href="media-admin.html">Open the delete page</a> &nbsp; ' +
    '<a href="https://github.com/Morphicshift/varrigreenfarm" target="_blank" rel="noopener">Edit any page on GitHub</a> ' +
    '<button type="button" id="vgf-mhide">Hide</button></p>' +
    '<p id="vgf-mstatus"></p>';
  var mount = photoGrid || videoGrids[0] || bookSlot || document.querySelector('main');
  if (mount && mount.parentNode) mount.parentNode.insertBefore(box, mount);
  else return;

  var fileEl = document.getElementById('vgf-mfile');
  var gridEl = document.getElementById('vgf-mgrid');
  var statusEl = document.getElementById('vgf-mstatus');
  var addWrap = document.getElementById('vgf-add-wrap');
  var current = albums[0] || { kind: 'extras', id: 'extras', label: 'Page photos' };
  var busy = false;

  function say(text) { statusEl.textContent = text; }

  function gh(method, path, body) {
    var url = REPO + path.split('/').map(encodeURIComponent).join('/');
    var opts = {
      method: method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + key,
        'X-GitHub-Api-Version': '2022-11-28'
      }
    };
    if (body) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (r) {
      return r.text().then(function (t) {
        var j = {};
        if (t) { try { j = JSON.parse(t); } catch (e) { j = {}; } }
        if (!r.ok) {
          var msg = (j && j.message) ? j.message : ('HTTP ' + r.status);
          var err = new Error(String(msg).slice(0, 180));
          err.status = r.status;
          throw err;
        }
        return j;
      });
    });
  }

  function explain(err) {
    if (err && (err.status === 401 || err.status === 403)) return 'GitHub refused the saved key. Use Unlock Website Photo Editing on the desktop again.';
    return (err && err.message) ? err.message : 'Something went wrong.';
  }

  function safeRel(name) {
    if (!name || name.indexOf('..') !== -1 || name.charAt(0) === '/' || name.indexOf('\\') !== -1) return '';
    if (!/^[A-Za-z0-9._/-]+$/.test(name)) return '';
    if (name.charAt(0) === '.' || name.indexOf('/.') !== -1) return '';
    return name;
  }

  function cleanStem(filename) {
    var base = String(filename || '').split(/[/\\]/).pop();
    var stem = base.replace(/\.[^.]+$/, '').toLowerCase();
    stem = stem.replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|[-_]+$/g, '');
    return stem || 'photo';
  }

  function uploadName(filename) {
    var base = String(filename || '').split(/[/\\]/).pop();
    var m = base.match(/(\.[^.]+)$/);
    var ext = m ? m[1].toLowerCase() : '';
    if (!OK_EXT[ext]) ext = '.jpg';
    return cleanStem(base) + ext;
  }

  function fileToB64(file) {
    return file.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf);
      var bin = '';
      var step = 0x8000;
      for (var i = 0; i < bytes.length; i += step) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + step, bytes.length)));
      }
      return btoa(bin);
    });
  }

  function fill(items) {
    gridEl.innerHTML = '';
    items.forEach(function (it) {
      var rel = safeRel(it.name);
      if (!rel) return;
      var cell = document.createElement('div');
      var img = document.createElement('img');
      img.alt = it.label || '';
      img.loading = 'lazy';
      img.src = it.thumb || rel;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'x';
      btn.textContent = 'Delete';
      btn.setAttribute('data-name', rel);
      btn.setAttribute('data-path', it.path || rel);
      btn.onclick = function () { removeNamed(it.path || rel, it.label || rel); };
      cell.appendChild(img);
      cell.appendChild(btn);
      gridEl.appendChild(cell);
    });
  }

  function listPhotos(album) {
    return fetch(album.list, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Could not load the photo list.');
      return r.json();
    }).then(function (list) {
      if (!Array.isArray(list)) return [];
      return list.filter(function (n) { return typeof n === 'string' && safeRel(n) && n.indexOf('/') === -1; })
        .map(function (n) { return { name: n, path: album.del + n, thumb: album.thumb + n, label: n }; });
    });
  }

  function listVideos(album) {
    return fetch(album.list, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Could not load the video list.');
      return r.json();
    }).then(function (list) {
      if (!Array.isArray(list)) return [];
      return list.filter(function (it) { return it && typeof it === 'object' && safeRel(it.src); })
        .map(function (it) { return { name: it.src, path: it.src, thumb: it.poster || '', label: it.label || it.src }; });
    });
  }

  function listStills(album) {
    return fetch(album.list, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Could not load the photo list.');
      return r.json();
    }).then(function (list) {
      if (!Array.isArray(list)) return [];
      return list.filter(function (it) { return it && typeof it === 'object' && safeRel(it.src); })
        .map(function (it) { return { name: it.src, path: it.src, thumb: it.src, label: it.caption || it.alt || it.src }; });
    });
  }

  function listExtras() {
    if (stillsList) {
      return fetch(stillsList, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) return [];
        return r.json();
      }).then(function (list) {
        if (!Array.isArray(list)) return [];
        return list.filter(function (it) { return it && safeRel(it.src); })
          .map(function (it) { return { name: it.src, path: it.src, thumb: it.src, label: it.caption || it.alt || it.src }; });
      });
    }
    return Promise.resolve(extras.filter(function (it) { return safeRel(it.src); })
      .map(function (it) { return { name: it.src, path: it.src, thumb: it.src, label: it.label || it.src }; }));
  }

  function showAdd() {
    if (current.kind === 'photos') addWrap.classList.remove('hid');
    else addWrap.classList.add('hid');
  }

  function refresh() {
    say('Loading...');
    showAdd();
    var job;
    if (current.id === 'extras') job = Promise.resolve(listExtras());
    else if (current.kind === 'videos') job = listVideos(current);
    else if (current.kind === 'stills') job = listStills(current);
    else job = listPhotos(current);
    return job.then(function (items) {
      fill(items);
      say(items.length ? '' : 'Nothing in this group right now.');
    }).catch(function (err) { say(explain(err)); });
  }

  function putFile(path, b64, message) {
    return gh('PUT', path, { message: message, content: b64, branch: 'main' });
  }

  function addOne(file, index, total) {
    if (file.size > 25 * 1024 * 1024) return Promise.reject(new Error(file.name + ' is over 25 MB.'));
    if (current.kind !== 'photos' || !current.upload) return Promise.reject(new Error('Photos can be added on this page. Videos are added from the site files.'));
    var up = uploadName(file.name);
    say('Uploading ' + (index + 1) + ' of ' + total + ': ' + up);
    return fileToB64(file).then(function (b64) {
      return putFile(current.upload + up, b64, 'Add ' + current.label + ' ' + up);
    });
  }

  function addAll() {
    var files = fileEl.files ? Array.prototype.slice.call(fileEl.files) : [];
    if (!files.length) { say('Choose a photo first.'); return; }
    if (current.kind !== 'photos') { say('Use Add photos on a photo group.'); return; }
    busy = true;
    var chain = Promise.resolve();
    files.forEach(function (file, i) {
      chain = chain.then(function () { return addOne(file, i, files.length); });
    });
    chain.then(function () {
      fileEl.value = '';
      say('Added. It shows up here in a minute or two.');
    }).catch(function (err) {
      say(explain(err));
    }).then(function () { busy = false; });
  }

  function removeNamed(path, label) {
    path = safeRel(path);
    if (!path) return;
    if (!confirm('Delete this from the website?')) return;
    busy = true;
    say('Deleting...');
    gh('GET', path).then(function (info) {
      if (!info || !info.sha) throw new Error('Could not find that file.');
      return gh('DELETE', path, { message: 'Remove ' + (label || path), sha: info.sha, branch: 'main' });
    }).then(function () {
      var btn = gridEl.querySelector('button[data-path="' + path.replace(/"/g, '') + '"]');
      if (btn && btn.parentNode && btn.parentNode.parentNode) btn.parentNode.parentNode.removeChild(btn.parentNode);
      say('Deleted. It leaves the page in about a minute.');
    }).catch(function (err) {
      if (err && err.status === 404) say('That file is already gone.');
      else say(explain(err));
    }).then(function () { busy = false; });
  }

  fileEl.onchange = function () { if (!busy && fileEl.files && fileEl.files.length) addAll(); };
  Array.prototype.forEach.call(box.querySelectorAll('button.tab'), function (tab) {
    tab.onclick = function () {
      if (busy) return;
      Array.prototype.forEach.call(box.querySelectorAll('button.tab'), function (t) { t.className = 'tab'; });
      tab.className = 'tab on';
      var id = tab.getAttribute('data-id');
      current = { kind: 'extras', id: 'extras', label: 'Page photos' };
      for (var i = 0; i < albums.length; i++) if (albums[i].id === id) current = albums[i];
      refresh();
    };
  });
  document.getElementById('vgf-mhide').onclick = function () {
    try { localStorage.removeItem(KEY_NAME); } catch (e) {}
    if (box.parentNode) box.parentNode.removeChild(box);
    if (css.parentNode) css.parentNode.removeChild(css);
  };

  refresh();
})();
