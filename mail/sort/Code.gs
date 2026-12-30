/**
 * Files the mail about cards into folders (Gmail labels) and takes it out of the inbox. See MAIL.md.
 *
 * It runs in the owner's own Google account, apart from ../Code.gs. Its permission is wide, reading and
 * sending included, because Google has no narrower one that can move mail. The code asks only for headers
 * and Gmail's short preview, and has no line that sends, deletes or marks anything as read or spam.
 * Mail that is not about cards is left as it is, and so is every label that is not in FOLDERS.
 * The scores come from what the app publishes. Addresses of shops that write from a mailbox of their own
 * (Gmail and such) are kept in the script's properties, never in this file.
 */
const SHOPS = 'https://raw.githubusercontent.com/Almogma/NT/live-data/cards.json';
const RELIABLE = 70;
const TOP = 'קלפים';
const ORDERS = 'הזמנות ותשלומים';
const STOCK = 'חזר למלאי';
const DEALS = 'מבצעים וניוזלטרים';
const ACCOUNTS = 'הרשמות ואישורים אוטומטיים';
const TRUST = { yes: 'חנויות אמינות', no: 'חנויות לא אמינות', unknown: 'חנויות שעוד לא נבדקו' };
const ANSWER = { yes: 'ענו', no: 'לא ענו' };
const LETTERS = Object.values(TRUST).flatMap((t) => Object.values(ANSWER).map((a) => t + '/' + a));
const FOLDERS = [ORDERS, STOCK, DEALS, ACCOUNTS].concat(LETTERS);
const DAY = 86400000;

const CARDS = /naruto|one ?piece|\btcg\b|card game|\b(nt|op|eb|st|dp)-?\d{2}\b|booster/i;
// Notices of social networks name accounts, not products.
const SOCIAL = /[@.](instagram|facebookmail|x|twitter|tiktok|youtube|reddit|redditmail|discord|telegram)\.(com|org)$/;
const ORDER = /\border\s*(#|no\b|number)?\s*#?\d|order (confirm|shipped|update|cancel)|your (order|payment|invoice|refund|shipment)|\b(invoice|receipt|refund|tracking|shipped|out for delivery)\b|אישור הזמנה/i;
const ACCOUNT = /is your code|your (\S+ )?code\b|(verification|login|access|security|sign.?in) code|verif|passwor|has[łl]|sign.?in|log.?in\b|welcome to|bienvenid|witaj|account|registration|confirm your (\S+ ){0,3}subscription|portfolio export/i;
const NOTICE = /back in stock|re-?stock|in stock|now (available|live)|notif|on the (\w+ )?list|aanmelding|produktinformation|naskladn|disponible|de retour|verfügbar|auf lager|skladem|入荷|pre-?orders? (is |are )?(now )?open/i;
const AUTOMATIC = /auto(matic|matisch|-)?[ -]?(reply|response|antwoord|antwort)|réponse automatique|(request|ticket|email|message) received|received your (e-?mail|message|request)|accusé de réception|demande reçue|assistenza ordini/i;
// The start of a receipt that a help desk sends by itself. Its headers don't tell: the same desk marks people's answers as automatic too.
const RECEIPT = /(we('|’)?ve|we have|has been|was) (successfully )?received|out of (the )?office|(aim|try|do our best) to (get back|respond|reply)|automat(ic|ed) (reply|response|message)|avons bien reçu/i;
const ANSWERS = /^\s*(re|aw|sv|vs|r|antw)\s*:/i;

/** Where a conversation belongs, or null to leave it alone. `thread`: { labels: [names], mails: [{ from, to, reply, subject, auto, mine, at }] }. */
function folderOf(thread, shops, known, now) {
  const { mails, labels } = thread;
  if (!mails.length) return null;
  // What the owner filed by hand stays there. Only the folders of letters follow the shop.
  const already = [ORDERS, STOCK, DEALS, ACCOUNTS].find((f) => labels.indexOf(TOP + '/' + f) >= 0);
  if (already) return already;
  const subject = mails[0].subject;
  const theirs = mails.filter((m) => !m.mine);
  const wrote = mails.some((m) => m.mine);
  if (SOCIAL.test(address_(mails[0].from))) return null;
  const shop = shopOf_(mails, shops, known);
  if (!shop && !CARDS.test(subject)) return null;
  if (wrote) {
    if (mails.every((m) => m.mine && !address_(m.to))) return null;
    // An owner's note to themselves about cards, such as a deal that the daily pass found.
    if (!shop && mails.every((m) => m.mine && m.toMe)) return DEALS;
    if (!mails[0].mine && ORDER.test(subject)) return ORDERS;
    return letters_(shop, theirs.some((m) => !m.auto));
  }
  if (mails[0].auto) return ACCOUNTS;
  if (ANSWERS.test(subject)) return letters_(shop, true);
  if (ORDER.test(subject)) return ORDERS;
  // A code is needed at once, so these stay in the inbox for a day.
  if (ACCOUNT.test(subject)) return now - mails[mails.length - 1].at > DAY ? ACCOUNTS : null;
  return NOTICE.test(subject) ? STOCK : DEALS;
}

function letters_(shop, answered) {
  const score = shop ? shop.credibility : null;
  const trust = score === null || score === undefined ? TRUST.unknown : score >= RELIABLE ? TRUST.yes : TRUST.no;
  return trust + '/' + (answered ? ANSWER.yes : ANSWER.no);
}

function address_(text) {
  const found = /([^\s<>",;]+@[a-z0-9.-]+\.[a-z0-9-]{2,})/i.exec(text || '');
  return found ? found[1].toLowerCase() : '';
}
const plain_ = (name) => name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const host_ = (url) => url.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0].toLowerCase();
/** A page inside a marketplace is no site of its own. */
const own_ = (url) => /^https?:\/\/[^/]+(\/([a-z]{2}([-_][a-z]{2})?\/?)?)?$/i.test(url);

/** The shop on the other side: by an address the owner named, by its site, or by its exact name. */
function shopOf_(mails, shops, known) {
  const others = mails.map((m) => (m.mine ? [m.to] : [m.from, m.reply])).flat().filter(Boolean);
  for (const other of others) {
    const id = known[address_(other)];
    if (id === '-') return { id, credibility: 0 }; // the owner knows it as a danger
    if (id) return shops.find((s) => s.id === id) || { id, credibility: null };
  }
  for (const other of others) {
    const domain = address_(other).split('@')[1];
    if (!domain) continue;
    const found = shops.filter((s) => s.url && own_(s.url) && (domain === host_(s.url) || domain.endsWith('.' + host_(s.url)) || host_(s.url).endsWith('.' + domain)));
    if (found.length === 1) return found[0];
  }
  for (const other of others) {
    const name = plain_(other.replace(/<[^<>]*>\s*$/, '').replace(/"/g, ''));
    const found = name ? shops.filter((s) => plain_(s.name) === name) : [];
    if (found.length === 1) return found[0];
  }
  return null;
}

/** Run once by hand: files what is there already, then goes on by itself. */
function install() {
  remove();
  ScriptApp.newTrigger('sortNew').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('sortAll').timeBased().everyDays(1).atHour(4).create();
  sort_('newer_than:1y', false);
}

/** Stops it. */
function remove() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
}

/** What came or was sent lately. Mail is looked at again only when its conversation changed. */
function sortNew() {
  sort_('newer_than:2d', true);
}

/** All that is in the folders, once a day: scores change without any new mail. */
function sortAll() {
  sort_('{newer_than:4d ' + FOLDERS.map((f) => 'label:"' + TOP + '/' + f + '"').join(' ') + '}', false);
}

/** Run by hand to see what would move, without moving it. */
function preview() {
  sort_('newer_than:1y', false, true);
}

function sort_(query, changedOnly, dry) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const shops = JSON.parse(UrlFetchApp.fetch(SHOPS).getContentText()).suppliers;
    if (!shops || shops.length < 100) throw new Error('The list of shops looks wrong, so nothing was moved');
    const known = JSON.parse(props.getProperty('KNOWN') || '{}');
    const me = Gmail.Users.getProfile('me').emailAddress.toLowerCase();
    const labels = labels_(dry);
    const seen = JSON.parse(props.getProperty('SEEN') || '{}');
    const next = {};
    const moved = {};
    const strangers = {};
    let page;
    do {
      // Spam and trash are left out by default.
      const list = Gmail.Users.Threads.list('me', { q: query, maxResults: 100, pageToken: page });
      for (const { id, historyId } of list.threads || []) {
        if (changedOnly) {
          const settled = seen[id] === historyId;
          next[id] = historyId;
          if (settled) continue;
        }
        const thread = read_(id, me, labels.names);
        const folder = folderOf(thread, shops, known, Date.now());
        if (!folder) continue; // sortAll looks again, for a code that is a day old by then
        if (/לא נבדקו/.test(folder)) thread.mails.forEach((m) => (strangers[address_(m.mine ? m.to : m.from)] = 1));
        const want = TOP + '/' + folder;
        const extra = thread.labels.filter((l) => l !== want && FOLDERS.indexOf(l.replace(TOP + '/', '')) >= 0);
        if (thread.labels.indexOf(want) >= 0 && !extra.length && !thread.inbox) continue;
        moved[folder] = (moved[folder] || 0) + 1;
        if (dry) {
          console.log(folder + ' | ' + thread.mails[0].subject);
          continue;
        }
        patient_(() => Gmail.Users.Threads.modify({ addLabelIds: [labels.ids[want]], removeLabelIds: ['INBOX'].concat(extra.map((l) => labels.ids[l])) }, 'me', id));
      }
      page = list.nextPageToken;
    } while (page);
    if (changedOnly && !dry) props.setProperty('SEEN', JSON.stringify(next).length < 9000 ? JSON.stringify(next) : '{}');
    console.log(JSON.stringify(moved));
    if (!changedOnly) console.log('No shop was found for: ' + Object.keys(strangers).join(', '));
  } finally {
    lock.releaseLock();
  }
}

/** Gmail limits how much is asked in a minute. */
function patient_(ask) {
  for (let again = 0; ; again++) {
    try {
      return ask();
    } catch (error) {
      if (again > 3 || !/quota|rate/i.test(String(error))) throw error;
      Utilities.sleep(20000);
    }
  }
}

function read_(id, me, names) {
  const metadataHeaders = ['From', 'To', 'Reply-To', 'Subject', 'Auto-Submitted', 'X-Autoreply'];
  const thread = patient_(() => Gmail.Users.Threads.get('me', id, { format: 'metadata', metadataHeaders }));
  const raw = (thread.messages || []).filter((m) => (m.labelIds || []).indexOf('DRAFT') < 0);
  const ids = new Set(raw.flatMap((m) => m.labelIds || []));
  return {
    inbox: ids.has('INBOX'),
    labels: [...ids].map((l) => names[l]).filter(Boolean),
    mails: raw.map((m) => {
      const h = (name) => ((m.payload.headers || []).find((x) => x.name.toLowerCase() === name) || { value: '' }).value;
      const from = h('from');
      const subject = h('subject');
      return {
        from,
        to: h('to'),
        toMe: address_(h('to')) === me,
        reply: h('reply-to'),
        subject,
        mine: address_(from) === me,
        auto: /^auto-replied/i.test(h('auto-submitted')) || !!h('x-autoreply') || AUTOMATIC.test(subject) || RECEIPT.test((m.snippet || '').replace(/&#39;/g, "'")) || /^(mailer-daemon|postmaster)@|^auto-?reply@/.test(address_(from)),
        at: Number(m.internalDate),
      };
    }),
  };
}

function labels_(dry) {
  const ids = {};
  const names = {};
  for (const l of Gmail.Users.Labels.list('me').labels || []) {
    ids[l.name] = l.id;
    names[l.id] = l.name;
  }
  for (const folder of FOLDERS) {
    const name = TOP + '/' + folder;
    if (ids[name] || dry) continue;
    const made = Gmail.Users.Labels.create({ name, labelListVisibility: 'labelShow', messageListVisibility: 'show' }, 'me');
    ids[name] = made.id;
    names[made.id] = name;
  }
  return { ids, names };
}
