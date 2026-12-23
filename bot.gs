// Бот @iloyou676bot: записывает присланный email на лист «Задача 2».
// Свойства скрипта: BOT_TOKEN (токен от @BotFather), WEBAPP_URL (адрес веб-приложения, .../exec).

const SHEET_NAME = 'Задача 2';
// Любой адрес, кроме начинающегося с = + - @: такое таблица приняла бы за формулу.
const EMAIL = /^(?![=+\-@])[^\s@<>()\[\],;:\x22]+@[^\s@<>()\[\],;:\x22]+\.[^\s@.\d]{2,}$/;

/** Запустить вручную один раз после развёртывания. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('WEBAPP_URL');
  if (!url || !/\/exec$/.test(url)) throw new Error('Заполните WEBAPP_URL: адрес должен кончаться на /exec');
  let key = props.getProperty('KEY');
  if (!key) {
    key = Utilities.getUuid();
    props.setProperty('KEY', key);
  }
  getSheet_();
  Logger.log(api_('setWebhook', {
    url: url + '?key=' + key,
    allowed_updates: ['message'],
    drop_pending_updates: true
  }));
}

/** Запустить вручную, если бот молчит: покажет последнюю ошибку Telegram. */
function check() {
  const info = JSON.parse(api_('getWebhookInfo', {})).result;
  Logger.log('В очереди: ' + info.pending_update_count + ', ошибка: ' + (info.last_error_message || 'нет'));
}

function doPost(e) {
  // HtmlService, а не ContentService: тот отвечает редиректом, и Telegram шлёт сообщение повторно.
  const ok = HtmlService.createHtmlOutput('ok');
  if (e.parameter.key !== PropertiesService.getScriptProperties().getProperty('KEY')) return ok;

  const update = JSON.parse(e.postData.contents);
  const message = update.message;
  if (!message || !message.chat) return ok;

  const text = (message.text || '').trim();
  let reply = 'Пришлите email одним сообщением, например name@example.com';

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get('u' + update.update_id)) return ok;

    if (EMAIL.test(text)) {
      getSheet_().appendRow([new Date(), text]);
      SpreadsheetApp.flush();
      reply = 'Готово, записал ' + text + ' в таблицу.';
    }
    cache.put('u' + update.update_id, '1', 21600);
  } finally {
    lock.releaseLock();
  }

  api_('sendMessage', { chat_id: message.chat.id, text: reply });
  return ok;
}

function getSheet_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(['Дата и время', 'Email']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function api_(method, payload) {
  const token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  if (!token) throw new Error('Заполните свойство BOT_TOKEN');
  return UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload)
  }).getContentText();
}
