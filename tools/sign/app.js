if (window.lucide) lucide.createIcons();

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');

let ink = '#11192c';
let down = false;
let last;
let history = [];
let redo = [];
let bg = null;
let marked = false;
let tab = 'draw';
let typed = null;

const fonts = ['Allura', 'Great Vibes', 'Dancing Script', 'Sacramento'];

function state() {
  return {
    pixels: ctx.getImageData(0, 0, canvas.width, canvas.height),
    marked,
    typed
  };
}

function snap() {
  history.push(state());
  if (history.length > 15) history.shift();
  redo = [];
}

function restore(s) {
  ctx.putImageData(s.pixels, 0, 0);
  marked = s.marked;
  typed = s.typed;
  guide();
}

function guide() {
  $('guide').hidden = marked || !!bg;
}

function base() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (bg) {
    const s = Math.min(canvas.width / bg.width, canvas.height / bg.height);
    ctx.drawImage(
      bg,
      (canvas.width - bg.width * s) / 2,
      (canvas.height - bg.height * s) / 2,
      bg.width * s,
      bg.height * s
    );
  }
}

function point(e) {
  const r = canvas.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * canvas.width) / r.width,
    ((e.clientY - r.top) * canvas.height) / r.height
  ];
}

// Drawing Events
canvas.onpointerdown = (e) => {
  if (tab === 'type' || down) return;
  snap();
  down = true;
  typed = null;
  last = point(e);
  canvas.setPointerCapture(e.pointerId);
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(...last, +$('width').value * 1.2, 0, Math.PI * 2);
  ctx.fill();
  marked = true;
  guide();
};

canvas.onpointermove = (e) => {
  if (!down) return;
  const p = point(e);
  ctx.strokeStyle = ink;
  ctx.lineWidth = +$('width').value * 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...last);
  ctx.lineTo(...p);
  ctx.stroke();
  last = p;
};

canvas.onpointerup =
canvas.onpointercancel =
canvas.onlostpointercapture = () => {
  down = false;
};

// Undo / Redo / Clear
$('undo').onclick = () => {
  if (history.length) {
    redo.push(state());
    restore(history.pop());
  }
};

$('redo').onclick = () => {
  if (redo.length) {
    history.push(state());
    restore(redo.pop());
  }
};

$('clear').onclick = () => {
  snap();
  base();
  marked = false;
  typed = null;
  guide();
};

// Typed Signature Templates
async function type(i) {
  const n = $('name').value.trim();
  if (!n) {
    $('status').textContent = 'Enter your name first';
    return;
  }
  try {
    await document.fonts.load(`150px "${fonts[i]}"`);
  } catch (e) {}

  snap();
  base();
  ctx.font = `150px "${fonts[i]}", cursive`;
  const w = ctx.measureText(n).width;
  if (w > 1050) {
    ctx.font = `${Math.floor((150 * 1050) / w)}px "${fonts[i]}", cursive`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  ctx.fillText(n, 600, 325);
  marked = true;
  typed = i;
  guide();
}

function templates() {
  $('templates').replaceChildren();
  fonts.forEach((f, i) => {
    const b = document.createElement('button');
    b.style.fontFamily = `"${f}", cursive`;
    b.textContent = $('name').value || 'Your Name';
    b.onclick = () => type(i);
    $('templates').append(b);
  });
}

templates();
$('name').oninput = templates;

// Tabs & Ink Swatches
function select(t) {
  tab = t;
  document.querySelectorAll('[data-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === t);
  });
  $('typePanel').hidden = t !== 'type';
  $('importPanel').hidden = t !== 'import';
}

document.querySelectorAll('[data-tab]').forEach((b) => {
  b.onclick = () => select(b.dataset.tab);
});

document.querySelectorAll('[data-ink]').forEach((b) => {
  b.onclick = () => {
    ink = b.dataset.ink;
    document.querySelectorAll('[data-ink]').forEach((z) => {
      z.classList.toggle('active', z === b);
    });
    if (typed !== null) type(typed);
  };
});

// Hero Quick Actions
$('sign').onclick = () => {
  select('draw');
  $('heading').textContent = 'Create Signature';
  $('guide').textContent = 'SIGN HERE';
  $('workspace').scrollIntoView({ behavior: 'smooth' });
};

$('draw').onclick = () => {
  select('draw');
  $('heading').textContent = 'Drawing Workspace';
  $('guide').textContent = 'DRAW HERE';
  $('workspace').scrollIntoView({ behavior: 'smooth' });
};

$('send').onclick = () => {
  $('export').scrollIntoView({ behavior: 'smooth' });
};

// Image Import
$('file').onchange = () => {
  const f = $('file').files[0];
  if (!f) return;
  const u = URL.createObjectURL(f);
  const im = new Image();
  im.onload = () => {
    bg = im;
    history = [];
    redo = [];
    marked = false;
    typed = null;
    base();
    guide();
    URL.revokeObjectURL(u);
  };
  im.onerror = () => {
    URL.revokeObjectURL(u);
    $('status').textContent = 'Cannot open image';
  };
  im.src = u;
};

$('remove').onclick = () => {
  bg = null;
  history = [];
  redo = [];
  marked = false;
  typed = null;
  base();
  guide();
  $('file').value = '';
};

// Export & Share
function output() {
  return new Promise((resolve, reject) => {
    const a = document.createElement('canvas');
    a.width = canvas.width;
    a.height = canvas.height;
    const z = a.getContext('2d');
    const f = $('format').value;
    if (f !== 'transparent') {
      z.fillStyle = 'white';
      z.fillRect(0, 0, a.width, a.height);
    }
    z.drawImage(canvas, 0, 0);
    const mime = f === 'jpeg' ? 'image/jpeg' : 'image/png';
    a.toBlob(
      (b) =>
        b
          ? resolve(
              new File([b], `CM-Sign-${Date.now()}${f === 'jpeg' ? '.jpg' : '.png'}`, {
                type: mime
              })
            )
          : reject(Error('Export failed')),
      mime,
      0.98
    );
  });
}

function download(f) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(f);
  a.download = f.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

function valid() {
  if (!marked) $('status').textContent = 'Create a signature or drawing first';
  return marked;
}

$('download').onclick = async () => {
  if (!valid()) return;
  try {
    download(await output());
    $('status').textContent = 'Download requested';
  } catch (e) {
    $('status').textContent = 'Export unavailable';
  }
};

$('share').onclick = async () => {
  if (!valid()) return;
  try {
    const f = await output();
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title: 'CM Sign Pro' });
      $('status').textContent = 'Sharing completed';
    } else {
      download(f);
      $('status').textContent = 'Attach the exported image to your message';
    }
  } catch (e) {
    $('status').textContent = 'Sharing cancelled or unavailable';
  }
};

// Fullscreen Workspace Controller
(() => {
  const w = document.getElementById('workspace');
  const b = document.getElementById('expandSign');
  const pad = document.getElementById('canvas');

  function resize() {
    if (!w.classList.contains('fullscreen')) {
      pad.style.width = '';
      pad.style.height = '';
      return;
    }
    const r = pad.parentElement.getBoundingClientRect();
    const s = Math.min(r.width / pad.width, r.height / pad.height);
    pad.style.width = `${pad.width * s}px`;
    pad.style.height = `${pad.height * s}px`;
  }

  function toggle(force) {
    const on = typeof force === 'boolean' ? force : !w.classList.contains('fullscreen');
    w.classList.toggle('fullscreen', on);
    document.body.classList.toggle('sign-expanded', on);
    b.innerHTML = `<i data-lucide="${on ? 'minimize-2' : 'maximize-2'}"></i><span>${on ? 'Done' : 'Full screen'}</span>`;
    b.setAttribute('aria-label', on ? 'Exit full screen' : 'Expand signature workspace');
    if (window.lucide) lucide.createIcons();
    requestAnimationFrame(resize);
  }

  b.onclick = () => toggle();
  window.addEventListener('resize', resize);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && w.classList.contains('fullscreen')) toggle(false);
  });

  if (window.ResizeObserver) {
    new ResizeObserver(resize).observe(pad.parentElement);
  }
})();
