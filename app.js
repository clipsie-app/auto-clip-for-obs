// Reads the public Twitch chat (without an account) and tells the OBS on this computer to save its replay buffer when chat
// jumps or somebody types the word. It talks to Twitch chat and to your OBS, to nobody else. The password stays in this browser.
const $ = (id) => document.getElementById(id);
const KEY = 'autoClip';
const FIELDS = ['channel', 'password', 'port', 'level', 'word', 'who'];
const AFTER = 6; // seconds to wait, so the reaction is in the replay too
const PAUSE = 45; // seconds without a second save

if (new URLSearchParams(location.search).has('dock')) document.documentElement.classList.add('is-dock');
const isDock = document.documentElement.classList.contains('is-dock');

let run = null; // what belongs to one press on Start

function say(id, text, bad) {
  $(id).textContent = text;
  $(id).classList.toggle('is-bad', Boolean(bad));
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const f of FIELDS) if (saved[f] != null) $(f).value = saved[f];
    return Boolean(saved.on);
  } catch (_) { return false; }
}

function store(on) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(FIELDS.map((f) => [f, $(f).value])), on })); } catch (_) {}
}

function log(why, file) {
  const li = document.createElement('li'), time = document.createElement('b'), text = document.createElement('div');
  time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  text.textContent = why;
  if (file) { const s = document.createElement('small'); s.textContent = file; text.append(s); }
  li.append(time, text);
  $('log').prepend(li);
  while ($('log').children.length > 30) $('log').lastChild.remove();
}

function save(r, why, wait) {
  const now = Date.now() / 1000;
  if (!r.ready || now < r.quietUntil) return;
  r.quietUntil = now + wait + PAUSE;
  r.why = why;
  r.timers.push(setTimeout(() => r.ask('SaveReplayBuffer'), wait * 1000));
}

// Chrome asks before a page may talk to a program on the same computer. OBS itself says yes for its panels.
async function mayReachObs() {
  if (window.obsstudio || / OBS\//.test(navigator.userAgent)) return 'granted';
  try { return (await navigator.permissions.query({ name: 'loopback-network' })).state; } catch (_) { return 'granted'; }
}

// obs-websocket 5: https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md
async function connectObs(r) {
  const may = await mayReachObs();
  if (run !== r) return;
  if (may === 'denied') { say('obs', 'Your browser blocks the way to OBS. Click the icon left of the address, allow apps on this device and reload.', true); return; }
  say('obs', may === 'prompt' ? 'Your browser is asking about apps on this device. Choose Allow.' : 'Connecting');
  const noObs = 'Can’t reach OBS. Is it open, with the WebSocket server on?';
  const noBuffer = 'Turn on the replay buffer in OBS first: Settings, Output.';
  const badPassword = 'Wrong password. Press Stop and type it again.';

  let ws, opened = false, refused = false;
  try { ws = new WebSocket(`ws://127.0.0.1:${r.port}`); } catch (_) { say('obs', noObs, true); return; }
  r.obs = ws;
  r.ask = (requestType) => { if (ws.readyState === 1) ws.send(JSON.stringify({ op: 6, d: { requestType, requestId: requestType } })); };
  const replayRuns = (on) => { r.ready = on; say('obs', on ? 'Connected, replay buffer is running' : 'The replay buffer is stopped', !on); };

  ws.onmessage = async (e) => {
    const { op, d } = JSON.parse(e.data);
    if (op === 0) { // hello
      opened = true;
      if (d.authentication && !r.password) { refused = true; ws.close(); return; }
      const me = { rpcVersion: 1, eventSubscriptions: 64 }; // 64: only what happens to recordings and replays
      if (d.authentication) me.authentication = await obsAuth(r.password, d.authentication);
      ws.send(JSON.stringify({ op: 1, d: me }));
    } else if (op === 2) r.ask('GetReplayBufferStatus'); // we are in
    else if (op === 7) { // the answer to a request
      const ok = d.requestStatus.result;
      if (d.requestType === 'GetReplayBufferStatus') {
        if (!ok) { r.ready = false; say('obs', noBuffer, true); } // not switched on in the OBS settings
        else if (d.responseData.outputActive) replayRuns(true);
        else r.ask('StartReplayBuffer');
      } else if (!ok && d.requestType === 'StartReplayBuffer') { r.ready = false; say('obs', noBuffer, true); }
      else if (!ok && d.requestType === 'SaveReplayBuffer') log('OBS couldn’t save this one');
    } else if (op === 5) { // something happened
      if (d.eventType === 'ReplayBufferStateChanged' && !/ING$/.test(d.eventData.outputState || '')) replayRuns(d.eventData.outputActive);
      if (d.eventType === 'ReplayBufferSaved') { log(r.why || 'Saved by you', (d.eventData.savedReplayPath || '').split(/[\\/]/).pop()); r.why = ''; }
    }
  };

  ws.onclose = async (e) => {
    r.ready = false;
    const asked = may === 'prompt' && !opened;
    const now = asked ? await mayReachObs() : may;
    if (run !== r) return;
    if (asked && now !== 'prompt') { connectObs(r); return; } // answered just now
    if (refused || e.code === 4009) { say('obs', badPassword, true); return; }
    say('obs', opened ? 'OBS is gone. Trying again.' : asked ? 'Your browser is asking about apps on this device. Choose Allow.' : noObs, true);
    r.timers.push(setTimeout(() => run === r && connectObs(r), 5000));
  };
}

const showPace = (r) => { if (r.chatOn) say('chat', `Connected, ${r.meter.perMinute(Date.now() / 1000)} messages in the last minute`); };

function connectChat(r) {
  say('chat', 'Connecting');
  const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
  r.chat = ws;
  let last = Date.now();
  ws.onopen = () => {
    ws.send('CAP REQ :twitch.tv/tags');
    ws.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000))); // Twitch's name for reading without an account
    ws.send('JOIN #' + r.channel);
  };
  ws.onmessage = (e) => {
    last = Date.now();
    for (const line of e.data.split('\r\n')) {
      if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
      if (/ 366 /.test(line)) { r.chatOn = true; showPace(r); } // we are in the chat
      const m = parseChat(line);
      if (!m) continue;
      const now = Date.now() / 1000;
      if (r.word && m.text.toLowerCase().split(/\s+/)[0] === r.word) {
        if (r.who === 'all' || m.mod) save(r, `${m.user} asked for it`, 0);
      } else if (r.meter.feed(m.user, m.text, now) && r.level !== 'off') save(r, 'Chat went wild', AFTER);
    }
  };
  ws.onclose = () => {
    r.chatOn = false;
    if (run !== r) return;
    say('chat', 'Chat is gone. Trying again.', true);
    r.timers.push(setTimeout(() => run === r && connectChat(r), 5000));
  };
  // Twitch pings every few minutes. Silence for longer means the line is dead without a close.
  r.checkChat = () => { if (Date.now() - last > 11 * 60000) ws.close(); };
}

function start() {
  const channel = channelOf($('channel').value);
  if (!channel) { say('message', 'Type a Twitch channel name.'); return; }
  say('message', '');
  const level = $('level').value;
  const r = {
    channel, level,
    password: $('password').value,
    port: Number($('port').value) || 4455,
    word: $('word').value.trim().toLowerCase().split(/\s+/)[0],
    who: $('who').value,
    meter: spikeFinder(level),
    ready: false, quietUntil: 0, timers: [], ask() {},
  };
  run = r;
  store(true);
  $('settings').hidden = true;
  $('live').hidden = false;
  connectObs(r);
  connectChat(r);
  r.tick = setInterval(() => { showPace(r); r.checkChat(); }, 5000);
}

function stop() {
  const r = run;
  run = null;
  if (r) {
    r.timers.forEach(clearTimeout);
    clearInterval(r.tick);
    if (r.obs) r.obs.close();
    if (r.chat) r.chat.close();
  }
  $('live').hidden = true;
  $('settings').hidden = false;
}

$('settings').addEventListener('submit', (e) => { e.preventDefault(); start(); });
$('stop').addEventListener('click', () => { stop(); store(false); });
$('now').addEventListener('click', () => { if (run && run.ready) { run.why = 'Saved by you'; run.ask('SaveReplayBuffer'); } });

// The panel inside OBS starts by itself once it has been set up.
if (load() && isDock) start();
