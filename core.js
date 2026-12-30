// The thinking part, without the page: what a chat line says, and when chat goes wild.
const WINDOW = 10; // seconds that count as "now"
const MEMORY = 300; // seconds the usual pace of the chat is measured over
const WARMUP = 60; // no replay before that much chat was heard
const BOTS = new Set(['nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'sery_bot', 'botrixoficial', 'soundalerts', 'kofistreambot']);

// min: messages within WINDOW. k: how far above the usual pace. people: how many different people it takes.
const LEVELS = {
  high: { min: 5, k: 4, people: 3 },
  normal: { min: 7, k: 5, people: 4 },
  low: { min: 12, k: 7, people: 6 },
};

/** "name", "@name" or "twitch.tv/name" -> "name", or '' */
function channelOf(text) {
  const m = /^(?:(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/|@)?([a-z0-9_]{1,25})(?:[/?#].*)?$/i.exec(String(text).trim());
  return m ? m[1].toLowerCase() : '';
}

/** One raw line of Twitch chat -> { user, text, mod }, or null when it is no chat message. mod is also true for the streamer. */
function parseChat(line) {
  const m = /^(?:@(\S+) )?:([^!\s]+)!\S+ PRIVMSG #\S+ :(.*)$/.exec(line);
  if (!m) return null;
  const tags = Object.fromEntries((m[1] || '').split(';').map((t) => {
    const i = t.indexOf('=');
    return [t.slice(0, i), t.slice(i + 1)];
  }));
  const badges = (tags.badges || '').split(',').map((b) => b.split('/')[0]);
  const mod = tags.mod === '1' || ['broadcaster', 'moderator', 'lead_moderator'].some((b) => badges.includes(b));
  return { user: m[2].toLowerCase(), text: m[3].trim(), mod };
}

/** Says when chat jumps above its own usual pace. Times are seconds. feed() returns true at the message that makes the jump. */
function spikeFinder(level) {
  const L = LEVELS[level] || LEVELS.normal;
  let seen = [];
  let first = null;
  return {
    feed(user, text, now) {
      // Commands and bots are no reaction: a giveaway would look like the moment of the year.
      if (BOTS.has(user) || text.startsWith('!')) return false;
      if (first === null) first = now;
      seen.push({ user, now });
      seen = seen.filter((m) => m.now > now - MEMORY);
      const perPerson = new Map();
      let old = 0;
      for (const m of seen) {
        if (m.now > now - WINDOW) perPerson.set(m.user, Math.min(2, (perPerson.get(m.user) || 0) + 1)); // one person can't make a jump
        else old += 1;
      }
      const heard = Math.min(now - first, MEMORY) - WINDOW;
      if (heard < WARMUP - WINDOW) return false;
      const usual = (old / heard) * WINDOW;
      const count = [...perPerson.values()].reduce((a, b) => a + b, 0);
      return perPerson.size >= L.people && count >= Math.max(L.min, usual + L.k * Math.sqrt(Math.max(usual, 0.5)));
    },
    perMinute(now) { return seen.filter((m) => m.now > now - 60).length; },
  };
}

/** The answer obs-websocket 5 wants instead of the password itself. */
async function obsAuth(password, { salt, challenge }) {
  const hash = async (text) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))));
  return hash((await hash(password + salt)) + challenge);
}
