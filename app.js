const dialog = document.querySelector('#detail');
const projects = [
 {title:'Behind the investigation',category:'Research / illustrative concept',copy:'A place for your technical notes, lab write-ups, and research. Each entry can explain a question, document the investigation, and share the key takeaways.',tags:['Research question','Method','Findings']}
];
function showDetail(title,label,copy,tags=[]){
 document.querySelector('#dialog-title').textContent=title;
 document.querySelector('#dialog-label').textContent=label;
 document.querySelector('#dialog-copy').textContent=copy;
 const extra=document.querySelector('#dialog-extra'); extra.replaceChildren();
 if(tags.length){const group=document.createElement('div');group.className='dialog-tags';tags.forEach(text=>{const tag=document.createElement('span');tag.textContent=text;group.append(tag)});extra.append(group)}
 dialog.showModal();
}
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
 document.querySelectorAll('[data-filter]').forEach(item=>{const active=item===button;item.classList.toggle('active',active);item.setAttribute('aria-pressed',String(active))});
 document.querySelectorAll('.project[data-category]').forEach(card=>{card.hidden=button.dataset.filter!=='all'&&button.dataset.filter!==card.dataset.category});
}));
document.querySelectorAll('[data-project]').forEach(button=>button.addEventListener('click',()=>{const item=projects[Number(button.dataset.project)];showDetail(item.title,item.category,item.copy,item.tags)}));
document.querySelectorAll('.close,.close-bottom').forEach(button=>button.addEventListener('click',()=>dialog.close()));
dialog.addEventListener('click',event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close()}});
const menu=document.querySelector('.menu'),nav=document.querySelector('nav');menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Close navigation':'Open navigation');menu.textContent=open?'×':'☰'});
nav.addEventListener('click', event => {
  if (!event.target.closest('a')) return;
  nav.classList.remove('open');
  menu.setAttribute('aria-expanded', 'false');
  menu.setAttribute('aria-label', 'Open navigation');
  menu.textContent = '☰';
});

// Keep native anchor navigation and indicate the section currently in view.
(() => {
 const header = document.querySelector('.site-header');
 let currentLink = null;
 let frame = 0;

 function updateSection() {
  frame = 0;
  const threshold = header.getBoundingClientRect().bottom + 32;
  const atBottom = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  let nextLink = null;
  for (const link of nav.querySelectorAll('a[href^="#"]')) {
   const section = document.getElementById(link.hash.slice(1));
   if (section && (atBottom || section.getBoundingClientRect().top <= threshold)) nextLink = link;
  }
  if (currentLink === nextLink) return;
  currentLink?.removeAttribute('aria-current');
  nextLink?.setAttribute('aria-current', 'location');
  currentLink = nextLink;
 }

 function scheduleUpdate() {
  if (!frame) frame = requestAnimationFrame(updateSection);
 }

 function measureHeader() {
  document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
  scheduleUpdate();
 }

 window.addEventListener('scroll', scheduleUpdate, {passive: true});
 window.addEventListener('resize', measureHeader);
 if ('ResizeObserver' in window) {
  const layoutObserver = new ResizeObserver(measureHeader);
  layoutObserver.observe(header);
  layoutObserver.observe(document.querySelector('#main'));
 }
 measureHeader();
})();

// Motion is optional, follows OS preferences, and never hides page content.
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionButton = document.querySelector('.motion-toggle');
let motionEnabled = false;
let preferredMotion = true;
try { preferredMotion = localStorage.getItem('portfolio-motion') !== 'off'; } catch {}
const runningAnimations = new Set();
function animateElement(element, frames, options = {}) {
 if (!motionEnabled || !element.animate) return;
 const animation = element.animate(frames, {duration: 650, easing: 'cubic-bezier(.22,1,.36,1)', ...options});
 runningAnimations.add(animation);
 animation.finished.then(() => runningAnimations.delete(animation), () => runningAnimations.delete(animation));
}
function applyMotion() {
 motionEnabled = preferredMotion && !motionQuery.matches;
 document.documentElement.dataset.motion = motionEnabled ? 'on' : 'off';
 motionButton.textContent = motionEnabled ? 'Motion: on' : 'Motion: off';
 motionButton.setAttribute('aria-pressed', String(motionEnabled));
 motionButton.disabled = motionQuery.matches;
 motionButton.setAttribute('aria-label', motionQuery.matches ? 'Animations disabled by your reduced-motion preference' : (motionEnabled ? 'Pause animations' : 'Enable animations'));
 motionButton.title = motionQuery.matches ? 'Respects your system reduced-motion preference' : 'Toggle interface animations';
 if (!motionEnabled) runningAnimations.forEach(animation => animation.cancel());
}
motionButton.addEventListener('click', () => {
 preferredMotion = !preferredMotion;
 try { localStorage.setItem('portfolio-motion', preferredMotion ? 'on' : 'off'); } catch {}
 applyMotion();
});
motionQuery.addEventListener('change', applyMotion);
applyMotion();
const riseIn = [
 {opacity: .25, translate: '0 16px'},
 {opacity: 1, translate: '0 0'}
];
const preloader = document.querySelector('#preloader');
function revealHero() {
 if (preloader) {
  preloader.classList.add('is-done');
  document.body.classList.remove('is-preloading');
  setTimeout(() => preloader.remove(), 600);
 }
 document.querySelectorAll('.hero-copy > *, .cyber-map, .hero-next').forEach((element, index) => {
  animateElement(element, riseIn, {delay: index * 65, duration: 700, fill: 'backwards'});
 });
}
if (preloader && motionEnabled && !location.hash) setTimeout(revealHero, 1200);
else revealHero();

if ('IntersectionObserver' in window) {
 if (!CSS.supports('animation-timeline: view()') || !CSS.supports('animation-range: entry 0% entry 80%')) {
  const revealObserver = new IntersectionObserver(entries => {
   const sectionDelays = new Map();
   entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    const section = entry.target.closest('.section');
    const delay = sectionDelays.get(section) ?? 0;
    if (entry.boundingClientRect.top >= 0 && !entry.target.matches(':focus-within')) {
     animateElement(entry.target, riseIn, {delay, fill: 'backwards'});
     sectionDelays.set(section, Math.min(delay + 60, 180));
    }
    revealObserver.unobserve(entry.target);
   });
  }, {threshold: .08});
  document.querySelectorAll('.section-top, .section-title, .project, .writing-entry, .about-grid > div, .portfolio-rows > div, .platform-card, .contact > h2, .contact > p, .contact > .primary').forEach(element => revealObserver.observe(element));
 }
 const activityObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => entry.target.classList.toggle('motion-visible', entry.isIntersecting));
 }, {rootMargin: '30px'});
 document.querySelectorAll('.cyber-map, .project-art').forEach(element => activityObserver.observe(element));
} else {
 document.querySelectorAll('.cyber-map, .project-art').forEach(element => element.classList.add('motion-visible'));
}
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
 document.querySelectorAll('.project[data-category]:not([hidden])').forEach((card, index) => animateElement(card, [{opacity: .3, transform: 'translateY(12px)'}, {opacity: 1, transform: 'translateY(0)'}], {duration: 350, delay: index * 50}));
}));
new MutationObserver(() => {
 if (dialog.open) animateElement(dialog, [{opacity: 0, transform: 'translateY(16px) scale(.98)'}, {opacity: 1, transform: 'translateY(0) scale(1)'}], {duration: 280});
}).observe(dialog, {attributes: true, attributeFilter: ['open']});
document.addEventListener('visibilitychange', () => {
 document.documentElement.classList.toggle('page-hidden', document.hidden);
});

// Route the line through gutters and the empty space below selected sections.
(() => {
 const line = document.querySelector('.scroll-line');
 const main = line.closest('main');
 const track = line.querySelector('.scroll-line-track');
 const trace = line.querySelector('.scroll-line-trace');
 const tip = line.querySelector('.scroll-line-tip');
 const nodes = line.querySelector('.scroll-line-nodes');
 const panel = document.querySelector('.lock-panel');
 const lockControl = panel.querySelector('.lock-control');
 const lockLabel = lockControl.querySelector('span');
 const shackleCutout = line.querySelector('.scroll-lock-cutout');
 lockControl.hidden = false;
 lockControl.addEventListener('click', () => {
  panel.classList.add('is-operated');
  line.classList.add('is-operated');
  const unlocked = panel.classList.toggle('is-unlocked');
  lockLabel.textContent = unlocked ? 'Lock padlock' : 'Unlock padlock';
 });
 const about = document.getElementById('about');
 const turnSections = new Set(['practice', 'writeups']);
 let checkpoints = [];
 let markers = [];
 let lockEnd = 0;
 let length = 0;
 let start = 0;
 let end = 0;
 let progress = 0;
 let frame = 0;
 let lastTime = 0;
 let snap = true;

 function draw(time) {
  frame = 0;
  if (!motionEnabled || !length) {
   snap = true;
   return;
  }
  const mainTop = main.getBoundingClientRect().top + window.scrollY;
  const viewportLead = window.innerHeight * .84;
  const firstScroll = mainTop + start - viewportLead;
  const lastScroll = Math.min(
   mainTop + end - viewportLead,
   document.documentElement.scrollHeight - window.innerHeight
  );
  const positions = [
   {scroll: firstScroll, progress: 0},
   ...checkpoints.map(checkpoint => ({
    scroll: mainTop + checkpoint.y - window.innerHeight * checkpoint.viewport,
    progress: checkpoint.distance / length
   })),
   {scroll: lastScroll, progress: 1}
  ];
  const nextIndex = positions.findIndex(position => window.scrollY <= position.scroll);
  let target = 1;
  if (nextIndex === 0) target = 0;
  if (nextIndex > 0) {
   const from = positions[nextIndex - 1];
   const to = positions[nextIndex];
   const fraction = (window.scrollY - from.scroll) / Math.max(1, to.scroll - from.scroll);
   target = from.progress + fraction * (to.progress - from.progress);
  }
  const difference = target - progress;
  progress = snap || Math.abs(difference) < .0002
   ? target
   : progress + difference * (1 - Math.exp(-Math.max(16, time - lastTime) / 85));
  snap = false;
  lastTime = time;

  trace.style.strokeDashoffset = 1 - progress;
  const distance = progress * length;
  const point = trace.getPointAtLength(distance);
  panel.classList.toggle('is-traced', distance >= lockEnd);
  for (const marker of markers) marker.node.classList.toggle('is-reached', distance >= marker.distance);
  tip.setAttribute('transform', `translate(${point.x} ${point.y})`);
  line.classList.toggle('is-drawn', progress > 0);
  line.classList.toggle('is-drawing', progress > 0 && progress < 1);
  if (progress !== target) scheduleDraw();
 }

 function measure() {
  const width = line.clientWidth;
  const height = main.clientHeight;
  const gutter = parseFloat(getComputedStyle(about).paddingLeft);
  const wide = width > 900;
  const left = Math.min(gutter * .5, 32);
  const right = wide ? width - left : gutter * .7;
  start = document.getElementById('home').offsetHeight - 24;
  end = height - 24;
  line.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const bounds = panel.getBoundingClientRect();
  const mainBounds = main.getBoundingClientRect();
  const centerX = bounds.left - mainBounds.left + bounds.width / 2;
  const centerY = bounds.top - mainBounds.top + bounds.height / 2;
  shackleCutout.setAttribute('x', centerX - 31);
  shackleCutout.setAttribute('y', centerY - 70);
  shackleCutout.setAttribute('width', 62);
  shackleCutout.setAttribute('height', 52);
  const commands = [`M ${left} ${start}`, `V ${centerY + 51}`];
  const distance = () => {
   trace.setAttribute('d', commands.join(' '));
   return trace.getTotalLength();
  };
  checkpoints = [{y: centerY - 69, viewport: .82, distance: distance()}];
  // Enter at the bottom left, trace the body and shackle, then exit to the right.
  commands.push(
   `H ${centerX - 40}`,
   `Q ${centerX - 48} ${centerY + 51} ${centerX - 48} ${centerY + 43}`,
   `V ${centerY - 10}`,
   `Q ${centerX - 48} ${centerY - 18} ${centerX - 40} ${centerY - 18}`,
   `H ${centerX - 29}`, `V ${centerY - 38}`,
   `A 29 29 0 0 1 ${centerX + 29} ${centerY - 38}`,
   `V ${centerY - 18}`, `H ${centerX + 40}`,
   `Q ${centerX + 48} ${centerY - 18} ${centerX + 48} ${centerY - 10}`,
   `V ${centerY + 43}`,
   `Q ${centerX + 48} ${centerY + 51} ${centerX + 40} ${centerY + 51}`,
   `H ${centerX - 40}`
  );
  lockEnd = distance();
  checkpoints.push({y: centerY + 51, viewport: .58, distance: lockEnd});
  commands.push(`H ${centerX}`, `V ${centerY + 84}`);
  let x = wide ? right : left;
  commands.push(`H ${x}`);
  nodes.replaceChildren();
  markers = [];
  for (const section of main.querySelectorAll(':scope > .section:not(#about)')) {
   const markerY = section.offsetTop + Math.min(96, section.offsetHeight * .25);
   commands.push(`V ${markerY}`);
   const node = document.createElementNS(line.namespaceURI, 'circle');
   node.setAttribute('class', 'scroll-line-node');
   node.setAttribute('cx', x);
   node.setAttribute('cy', markerY);
   node.setAttribute('r', wide ? 4 : 2.5);
   nodes.append(node);
   const markerDistance = distance();
   markers.push({node, distance: markerDistance});
   checkpoints.push({y: markerY, viewport: .66, distance: markerDistance});

   if (turnSections.has(section.id)) {
    const nextX = x === left ? right : left;
    const y = section.offsetTop + section.offsetHeight - 24;
    const radius = Math.min(22, Math.abs(nextX - x) / 2);
    const direction = Math.sign(nextX - x);
    commands.push(
     `V ${y - radius}`,
     `Q ${x} ${y} ${x + direction * radius} ${y}`,
     `H ${nextX - direction * radius}`,
     `Q ${nextX} ${y} ${nextX} ${y + radius}`
    );
    x = nextX;
   }
  }
  commands.push(`V ${end}`);
  const route = commands.join(' ');
  track.setAttribute('d', route);
  trace.setAttribute('d', route);
  length = trace.getTotalLength();
  snap = true;
  scheduleDraw();
 }

 function scheduleDraw() {
  if (!frame && motionEnabled) frame = requestAnimationFrame(draw);
 }

 window.addEventListener('scroll', scheduleDraw, {passive: true});
 window.addEventListener('resize', measure);
 new MutationObserver(() => {
  snap = true;
  scheduleDraw();
 }).observe(document.documentElement, {attributes: true, attributeFilter: ['data-motion']});
 if ('ResizeObserver' in window) new ResizeObserver(measure).observe(main);
 measure();
})();

// Keep the native pointer responsive while the decorative ring follows it.
const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');

// Track fine pointers over project artwork while leaving the card hit area fixed.
document.querySelectorAll('.project-art').forEach(art => {
 const reset = () => art.classList.remove('is-tracking');
 art.addEventListener('pointermove', event => {
  if (!motionEnabled || !finePointer.matches || event.pointerType !== 'mouse') return;
  const rect = art.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  art.style.setProperty('--glare-x', `${x * 100}%`);
  art.style.setProperty('--glare-y', `${y * 100}%`);
  art.style.setProperty('--tilt-x', `${(0.5 - y) * 12}deg`);
  art.style.setProperty('--tilt-y', `${(x - 0.5) * 12}deg`);
  art.classList.add('is-tracking');
 });
 art.addEventListener('pointerleave', reset);
 art.addEventListener('pointercancel', reset);
 motionButton.addEventListener('click', reset);
 motionQuery.addEventListener('change', reset);
 finePointer.addEventListener('change', reset);
});
const cursorRing = document.createElement('div');
cursorRing.className = 'cursor-ring';
cursorRing.setAttribute('aria-hidden', 'true');
document.body.append(cursorRing);

let pointerPosition = null;
let ringPosition = null;
let cursorFrame = 0;
let mistTime = -Infinity;

function leaveMist(event, previous) {
  if (!previous || event.timeStamp - mistTime < 65) return;
  const dx = event.clientX - previous.x;
  const dy = event.clientY - previous.y;
  if (Math.hypot(dx, dy) < 1) return;
  const section = event.target.closest('#main > section');
  if (!section) return;
  const bounds = section.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  // Keep expanding wisps inside the section without clipping sticky content.
  if (Math.min(x, bounds.width - x, y, bounds.height - y) < 76) return;
  mistTime = event.timeStamp;
  const mist = document.createElement('span');
  mist.className = 'pointer-mist';
  mist.setAttribute('aria-hidden', 'true');
  mist.style.left = x + 'px';
  mist.style.top = y + 'px';
  mist.style.setProperty('--direction', Math.atan2(dy, dx) + 'rad');
  section.append(mist);
  setTimeout(() => mist.remove(), 820);
}

function hideCursorRing() {
  cursorRing.classList.remove('is-visible');
  cancelAnimationFrame(cursorFrame);
  cursorFrame = 0;
  pointerPosition = ringPosition = null;
}

function moveCursorRing() {
  cursorFrame = 0;
  if (!motionEnabled || !finePointer.matches || !pointerPosition) {
    hideCursorRing();
    return;
  }
  ringPosition.x += (pointerPosition.x - ringPosition.x) * .22;
  ringPosition.y += (pointerPosition.y - ringPosition.y) * .22;
  cursorRing.style.transform = 'translate3d(' + ringPosition.x + 'px,' + ringPosition.y + 'px,0)';
  if (Math.hypot(pointerPosition.x - ringPosition.x, pointerPosition.y - ringPosition.y) > .2) {
    cursorFrame = requestAnimationFrame(moveCursorRing);
  }
}

window.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || !motionEnabled || !finePointer.matches) {
    hideCursorRing();
    return;
  }
  leaveMist(event, pointerPosition);
  pointerPosition = {x: event.clientX, y: event.clientY};
  if (!ringPosition) ringPosition = {...pointerPosition};
  cursorRing.classList.toggle('is-interactive', Boolean(event.target.closest('a, button, summary')));
  cursorRing.classList.add('is-visible');
  if (!cursorFrame) cursorFrame = requestAnimationFrame(moveCursorRing);
}, {passive: true});
document.documentElement.addEventListener('pointerleave', hideCursorRing);
window.addEventListener('blur', hideCursorRing);
finePointer.addEventListener('change', hideCursorRing);
new MutationObserver(hideCursorRing).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-motion'],
});

// Nested polar curves form the portrait's signal field. Drag to change their phase.
(() => {
  const canvas = document.querySelector('.signal-contours');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  let rotation = 0;
  let dragRotation = 0;
  let dragging = false;
  let lastX = 0;
  let dpr = 1;
  let rafId = 0;
  let running = false;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw() {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    ctx.clearRect(0, 0, rect.width, rect.height);
    const phase = rotation + dragRotation;
    const unit = Math.min(rect.width, rect.height);
    for (let ring = 0; ring < 26; ring++) {
      const spread = ring / 25;
      ctx.beginPath();
      for (let step = 0; step <= 160; step++) {
        const angle = step * Math.PI / 80;
        const ripple = Math.sin(3 * angle + phase + spread * 3) * .032
          + Math.cos(5 * angle - phase * .7 + spread * 2) * .019;
        const radius = unit * (.255 + spread * .21 + ripple * spread);
        const x = cx + Math.cos(angle) * radius * 1.09;
        const y = cy + Math.sin(angle) * radius;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = ring % 6 === 0 ? '#ffbd80' : 'rgba(205, 174, 237, .52)';
      ctx.stroke();
    }
    if (running) rafId = requestAnimationFrame(tick);
  }

  let lastTime = 0;
  function tick(time) {
    const delta = lastTime ? time - lastTime : 0;
    lastTime = time;
    if (!dragging) rotation += delta * 0.00018;
    draw();
  }

  function start() {
    if (running) return;
    running = true;
    lastTime = 0;
    resize();
    rafId = requestAnimationFrame(tick);
  }
  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(rafId);
  }

  canvas.addEventListener('pointerdown', event => {
    dragging = true;
    lastX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
    if (!running) { resize(); draw(); }
  });
  canvas.addEventListener('pointermove', event => {
    if (!dragging) return;
    dragRotation += (event.clientX - lastX) * 0.012;
    lastX = event.clientX;
    if (!running) draw();
  });
  function endDrag() { dragging = false; }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  let inView = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      inView = entries[0].isIntersecting;
      sync();
    }, {threshold: .05}).observe(canvas.closest('.hero'));
  }

  function sync() {
    const on = document.documentElement.dataset.motion === 'on';
    if (on && inView && !document.hidden) start(); else stop();
  }

  window.addEventListener('resize', () => { resize(); if (!running) draw(); });
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(document.documentElement, {attributes: true, attributeFilter: ['data-motion']});
  sync();
  if (!running) { resize(); draw(); }
})();

(() => {
  const terminal = document.querySelector('#terminal');
  if (!terminal) return;
  const log = terminal.querySelector('.terminal-log');
  const input = terminal.querySelector('input');
  const shortcuts = terminal.querySelector('.terminal-commands');
  const commands = new Map([
    ['help', 'Show all commands'],
    ['whoami', 'Meet Rawishka'],
    ['focus', 'See what I investigate'],
    ['projects', 'Explore my security work'],
    ['inspect', 'Read an example HTTP request'],
    ['learning', 'See what I’m studying'],
    ['contact', 'Find me online'],
    ['clear', 'Clear the terminal'],
  ]);

  const launcher = document.querySelector('.terminal-launch');
  const screen = terminal.querySelector('.terminal-screen');
  const history = [];
  let position = 0;
  let draft = '';

  function openTerminal() {
    if (!terminal.open) terminal.showModal();
    input.focus();
    screen.scrollTop = screen.scrollHeight;
  }
  launcher.addEventListener('click', openTerminal);
  terminal.querySelector('.terminal-close').addEventListener('click', () => terminal.close());
  terminal.addEventListener('close', () => launcher.focus({preventScroll: true}));

  input.addEventListener('keydown', event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (position === history.length) draft = input.value;
    const direction = event.key === 'ArrowUp' ? -1 : 1;
    position = Math.max(0, Math.min(history.length, position + direction));
    input.value = history[position] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  });

  function run(value) {
    const command = value.trim().toLowerCase();
    if (!command) return;
    history.push(value.trim());
    if (history.length > 100) history.shift();
    position = history.length;
    draft = '';
    input.value = '';
    if (command === 'clear') {
      log.replaceChildren();
      return;
    }
    const entry = document.createElement('div');
    const prompt = document.createElement('strong');
    prompt.textContent = 'rd@portfolio:~$ ' + value.trim();
    entry.append(prompt);
    if (command === 'help') {
      const list = document.createElement('pre');
      list.textContent = Array.from(commands, ([name, hint]) => name.padEnd(10) + hint).join('\n');
      entry.append(list);
    } else if (commands.has(command)) {
      const template = terminal.querySelector('template[data-command="' + command + '"]');
      entry.append(template.content.cloneNode(true));
    } else {
      entry.append(document.createTextNode('portfolio: ' + command + ': command not found. Try help.'));
    }
    log.append(entry);
    if (log.childElementCount > 40) log.firstElementChild.remove();
    screen.scrollTop = screen.scrollHeight;
  }

  for (const [name, hint] of commands) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.title = hint;
    button.addEventListener('click', () => { run(name); input.focus(); });
    shortcuts.append(button);
  }
  terminal.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    run(input.value);
    input.focus();
  });
  log.textContent = 'Portfolio shell · type help for commands.';
  if (location.hash === '#terminal') openTerminal();
})();
