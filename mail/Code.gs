/**
 * Tells the bot of new mail under one Gmail label, such as a shop's "back in stock".
 *
 * It runs in the owner's own Google account. Its permission is for headers only: it cannot open
 * the text of a mail, send, change or delete one. It asks only for mail under LABEL. Of those whose
 * subject reads like news of stock it passes on the sender, the subject and the time. Letters and
 * sign-in codes from the same shops stay in Google. The address and the key are kept in the
 * script's properties, never in this file.
 */
const LABEL = 'TCG';
const MOST = 20; // mails in one run
const STOCK =
  /in stock|re-?stock|available|pre-?orders?\b|wait-?list|now live|naruto|one piece|disponib|de retour|precommande|précommande|preordin|verfügbar|auf lager|vorbestell|i lager|dostępn/i;
const PRIVATE =
  /^\s*(re|aw|sv|vs|r|antw|fwd?|wg|tr|rif)\s*:|\bcode\b|verif|sign.?in|log.?in|passwor|\botp\b|\d{6}|your order|order #|invoice|account/i;

/** Run once by hand, after ADDRESS and KEY were saved. What is there already is not told. */
function install() {
  const props = PropertiesService.getScriptProperties();
  if (!/^https:\/\//.test(props.getProperty('ADDRESS') || '') || !props.getProperty('KEY')) {
    throw new Error('Save ADDRESS and KEY in the script properties first');
  }
  props.setProperty('LABEL_ID', labelId_()); // fails here when there is no such label
  props.setProperty('SINCE', String(Date.now()));
  props.deleteProperty('TOLD');
  remove();
  ScriptApp.newTrigger('look').timeBased().everyMinutes(1).create();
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
        metadataHeaders: ['From', 'Subject'],
      });
      const at = Number(mail.internalDate);
      const subject = header_(mail, 'Subject');
      if (at >= since && STOCK.test(subject) && !PRIVATE.test(subject)) {
        tell_({ id, from: header_(mail, 'From'), subject, at: new Date(at).toISOString() });
      }
      told.push(id);
      props.setProperty('TOLD', JSON.stringify(told.slice(-5 * MOST)));
    }
  } finally {
    lock.releaseLock();
  }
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
  if (code === 401) throw new Error('The bot does not know this key. Ask it for one with /mail new');
  if (code !== 200) throw new Error('The bot answered ' + code + ', so this is sent again');
}
