/**
 * Tells the bot of new mail under one Gmail label, such as a shop's "back in stock".
 *
 * It runs in the owner's own Google account. Its permission is for headers only: it cannot open
 * the text of a mail, send, change or delete one. It asks only for mail under LABEL, where a filter
 * puts what speaks of Naruto or of blisters. Of these it passes on the sender, the subject and the
 * time. Letters, orders and sign-in codes stay in Google, and so do answers to the owner's mails.
 * The address and the key are kept in the script's properties, never in this file.
 */
const LABEL = 'TCG';
const MOST = 20; // mails in one run
// A shop that asks to confirm a signup, or thanks for one, has nothing to sell yet.
const SIGNUP =
  /confirm (your|my|the|e-?mail|sub|sign)|please confirm|bestätig|bevestig|potvr|potwierd|bekräft|bekræft|conferma (la|il|l|iscr)|confirma (tu|su)|confirme[rz]|on (the|our) (\w+ )?list|notification list|welcome to|willkommen bei|unsubscri|subscription|survey|\breview\b/i;
const PRIVATE =
  /^\s*(re|aw|sv|vs|r|antw|fwd?|wg|tr|rif)\s*:|(security|verification|login|access|one.?time|sign.?in|your) code|code is|verif|sign.?in|log.?in\b|passwor|\botp\b|(^|\D)\d{6}(\D|$)|your order|order (#|no|confirm)|invoice|your account/i;

/**
 * Run once by hand, after ADDRESS was saved. What is there already is not told. It makes the key
 * itself, so that nobody sees or copies it, and logs only the key's fingerprint, for the bot.
 */
function install() {
  const props = PropertiesService.getScriptProperties();
  if (!/^https:\/\//.test(props.getProperty('ADDRESS') || '')) {
    throw new Error('Save ADDRESS in the script properties first');
  }
  props.setProperty('LABEL_ID', labelId_()); // fails here when there is no such label
  if (!props.getProperty('KEY')) props.setProperty('KEY', [1, 2, 3].map(() => Utilities.getUuid()).join(''));
  props.setProperty('SINCE', String(Date.now()));
  props.deleteProperty('TOLD');
  remove();
  ScriptApp.newTrigger('look').timeBased().everyMinutes(1).create();
  console.log('Send this to the bot: /mail ' + fingerprint_(props.getProperty('KEY')));
}

/** Run by hand after install: an invented mail, to see that a push arrives. */
function test() {
  tell_({
    id: 'test-' + Date.now(),
    from: 'TCG MA <test@example.com>',
    subject: 'הודעת בדיקה: ככה יגיע מייל של חנות',
    at: new Date().toISOString(),
  });
}

/** Stops it. */
function remove() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
}

/** Every minute. What the bot did not confirm is sent again on the next run. */
function look() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the last run is still at work
  try {
    const props = PropertiesService.getScriptProperties();
    const since = Number(props.getProperty('SINCE'));
    const told = JSON.parse(props.getProperty('TOLD') || '[]');
    const listed = Gmail.Users.Messages.list('me', { labelIds: [props.getProperty('LABEL_ID')], maxResults: MOST });
    const fresh = (listed.messages || []).filter((m) => told.indexOf(m.id) < 0).reverse();
    for (const { id } of fresh) {
      const mail = Gmail.Users.Messages.get('me', id, {
        format: 'metadata',
        metadataHeaders: ['From', 'Reply-To', 'Subject', 'In-Reply-To'],
      });
      const at = Number(mail.internalDate);
      const subject = header_(mail, 'Subject');
      const letter = header_(mail, 'In-Reply-To') || PRIVATE.test(subject) || SIGNUP.test(subject);
      if (at >= since && !letter) {
        const [from, reply] = [header_(mail, 'From'), header_(mail, 'Reply-To')];
        tell_({ id, from, reply, subject, at: new Date(at).toISOString() });
      }
      told.push(id);
      props.setProperty('TOLD', JSON.stringify(told.slice(-5 * MOST)));
    }
  } finally {
    lock.releaseLock();
  }
}

function fingerprint_(key) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key);
  return bytes.map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function labelId_() {
  const labels = Gmail.Users.Labels.list('me').labels || [];
  const found = labels.find((l) => l.name === LABEL);
  if (!found) throw new Error('There is no Gmail label called ' + LABEL);
  return found.id;
}

function header_(mail, name) {
  const found = (mail.payload.headers || []).find((h) => h.name.toLowerCase() === name.toLowerCase());
  return found ? found.value.slice(0, 300) : '';
}

function tell_(news) {
  const props = PropertiesService.getScriptProperties();
  const answer = UrlFetchApp.fetch(props.getProperty('ADDRESS'), {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + props.getProperty('KEY') },
    payload: JSON.stringify(news),
    muteHttpExceptions: true, // an error would write the address into Google's log
  });
  const code = answer.getResponseCode();
  if (code === 400) return console.warn('The bot could not read this mail, so it is left out');
  if (code === 401) throw new Error('The bot does not know this key. Run install and send it the fingerprint');
  if (code !== 200) throw new Error('The bot answered ' + code + ', so this is sent again');
}
