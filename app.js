const NAME_POOL = ['Osiris', 'Fire', 'Borg', 'Water', 'Falcon', 'Thunder', 'Golem', 'Phoenix', 'Kraken', 'Ember', 'Frost', 'Titan', 'Viper', 'Comet', 'Oracle', 'Anubis', 'Storm', 'Raven', 'Quartz', 'Nova', 'Hydra', 'Onyx', 'Zephyr', 'Lynx', 'Atlas'];

const MOVE_CLASS = 'rounded-xl bg-pink-500 px-6 py-4 text-lg font-extrabold text-indigo-950 shadow-[0_6px_0_#9d2453] active:translate-y-1 active:shadow-[0_2px_0_#9d2453] disabled:opacity-50';

let moves = ['Rock', 'Paper', 'Scissors']; 
let round = null; 
let token = 0; 

const $ = (id) => document.getElementById(id);

const toHex = (buffer) =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');


function randomInt(n) {
  const limit = Math.floor(2 ** 32 / n) * n;
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= limit);
  return a[0] % n;
}

async function hmacSha256(key, message) {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return toHex(await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(message)));
}

function judge(a, b, n) {
  const d = (a - b + n) % n;
  if (d === 0) return 0;
  return d <= (n - 1) / 2 ? 1 : -1;
}


function renderMoves(disabled) {
  $('moves').replaceChildren(
    ...moves.map((name, i) => {
      const btn = document.createElement('button');
      btn.className = MOVE_CLASS;
      btn.textContent = name;
      btn.disabled = disabled;
      btn.onclick = () => play(i);
      return btn;
    })
  );
}

async function newRound() {
  const current = ++token;
  round = null;
  $('you').textContent = '?';
  $('cpu').textContent = '?';
  $('result').textContent = 'Choose your move';
  $('hmac').textContent = 'generating...';
  $('reveal').hidden = true;
  $('next').hidden = true;
  renderMoves(true);


  const computer = randomInt(moves.length);
  const key = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const hmac = await hmacSha256(key, moves[computer]);

  if (current !== token) return; 
  round = { computer, key, hmac };
  $('hmac').textContent = hmac;
  renderMoves(false);
}

function play(i) {
  if (!round) return;
  const { computer, key } = round;
  round = null;

  const outcome = judge(i, computer, moves.length);
  $('you').textContent = moves[i];
  $('cpu').textContent = moves[computer];
  $('result').textContent = ['You lose', 'Draw', 'You win!'][outcome + 1];
  $('key').textContent = key;
  $('msg').textContent = moves[computer];
  $('reveal').hidden = false;
  $('next').hidden = false;
  renderMoves(true);
}

$('next').onclick = newRound;

const draftNames = () => [...$('list').querySelectorAll('input')].map((el) => el.value.trim());

function validate() {
  const names = draftNames();
  let error = '';
  if (names.some((n) => !n)) error = 'Every move needs a name.';
  else if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) error = 'Names must be unique.';
  else if (names.length < 3 || names.length % 2 === 0) error = 'Use an odd number of moves, at least 3.';
  $('error').textContent = error;
  $('save').disabled = Boolean(error);
}

function randomName() {
  const used = new Set(draftNames().map((n) => n.toLowerCase()));
  const free = NAME_POOL.filter((n) => !used.has(n.toLowerCase()));
  if (free.length) return free[randomInt(free.length)];

  const parts = ['ka', 'zor', 'mi', 'ra', 'ven', 'tu', 'lo', 'xa', 'dri', 'nex'];
  let name;
  do {
    name = Array.from({ length: 2 + randomInt(2) }, () => parts[randomInt(parts.length)]).join('');
    name = name[0].toUpperCase() + name.slice(1);
  } while (used.has(name.toLowerCase()));
  return name;
}

function addItem(name) {
  const li = document.createElement('li');
  li.className = 'flex items-center gap-2 rounded-lg bg-indigo-950 p-2';
  li.draggable = false;

  const handle = document.createElement('span');
  handle.className = 'handle cursor-grab select-none px-2 text-indigo-300';
  handle.textContent = '☰';
  handle.setAttribute('aria-hidden', 'true');
  handle.draggable = true;

  const input = document.createElement('input');
  input.className = 'min-w-0 flex-1 rounded-lg border border-white/30 bg-indigo-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-400';
  input.maxLength = 30;
  input.value = name;
  input.setAttribute('aria-label', 'Move name');
  input.oninput = validate;

  const remove = document.createElement('button');
  remove.className = 'rounded px-2 text-xl hover:bg-white/10';
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Remove move');
  remove.onclick = () => { li.remove(); validate(); };

  li.append(handle, input, remove);
  $('list').append(li);
}

$('list').addEventListener('dragstart', (event) => {
  const handle = event.target.closest('.handle');
  if (!handle) return;
  const item = handle.closest('li');
  item.dataset.dragging = 'true';
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', '');
});

$('list').addEventListener('dragover', (event) => {
  const dragging = $('list').querySelector('[data-dragging="true"]');
  const target = event.target.closest('li');
  if (!dragging || !target || dragging === target) return;
  event.preventDefault();
  const rect = target.getBoundingClientRect();
  const before = event.clientY < rect.top + rect.height / 2;
  $('list').insertBefore(dragging, before ? target : target.nextSibling);
});

$('list').addEventListener('drop', (event) => {
  event.preventDefault();
  validate();
});

$('list').addEventListener('dragend', (event) => {
  const handle = event.target.closest('.handle');
  handle?.closest('li')?.removeAttribute('data-dragging');
});

$('openSettings').onclick = () => {
  $('list').replaceChildren();
  moves.forEach(addItem);
  validate();
  $('settings').showModal();
};
$('add').onclick = () => { addItem(randomName()); validate(); };
$('cancel').onclick = () => $('settings').close();
$('save').onclick = () => {
  moves = draftNames(); 
  $('settings').close();
  newRound();
};

function say(text) {
  const line = document.createElement('div');
  line.textContent = text;
  $('log').append(line);
  $('log').scrollTop = $('log').scrollHeight;
}

async function ask() {
  const question = $('q').value.trim();
  if (!question || $('ask').disabled) return;
  say(`You: ${question}`);
  $('q').value = '';
  $('ask').disabled = true;
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, moves }),
    });
    if (!res.ok) throw new Error('Bad response');
    say(`Bot: ${(await res.json()).answer}`);
  } catch {
    say('Bot is unavailable right now. Try again in a moment.');
  }
  $('ask').disabled = false;
}

$('ask').onclick = ask;
$('q').onkeydown = (e) => { if (e.key === 'Enter') ask(); };

newRound();