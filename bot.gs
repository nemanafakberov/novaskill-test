// Бот @iloyou676bot: записывает присланный email на лист «Задача 2».
// Свойства скрипта: BOT_TOKEN (токен от @BotFather), WEBAPP_URL (адрес веб-приложения, .../exec).

const SHEET_NAME = 'Задача 2';
// Находит адреса внутри текста. Адрес начинается с буквы, цифры или _, поэтому таблица не примет его за формулу.
const EMAIL = /(?<![\p{L}\p{N}_.@+=\-!#$%&\/?^{|}~])[\p{L}\p{N}_][\p{L}\p{N}_!#$%&'*+=^`{|}~-]*(?:\.[\p{L}\p{N}_!#$%&'*+=^`{|}~-]+)*@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:xn--[a-z0-9-]*[a-z0-9]|\p{L}{2,})(?![\p{L}\p{N}@_-])/giu;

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

/** Запустить вручную, если бот молчит: покажет адрес вебхука (без ключа) и последнюю ошибку Telegram. */
function check() {
  const info = JSON.parse(api_('getWebhookInfo', {})).result;
  const error = info.last_error_message
    ? info.last_error_message + ' (' + new Date(info.last_error_date * 1000).toLocaleString('ru-RU') + ')'
    : 'нет';
  Logger.log('Вебхук: ' + (info.url ? info.url.split('?')[0] : 'не установлен, запустите setup()'));
  Logger.log('В очереди: ' + info.pending_update_count + ', последняя ошибка: ' + error);
}

function doPost(e) {
  // HtmlService, а не ContentService: тот отвечает редиректом, и Telegram шлёт сообщение повторно.
  const ok = HtmlService.createHtmlOutput('ok');
  if (!e || !e.postData || e.parameter.key !== PropertiesService.getScriptProperties().getProperty('KEY')) return ok;

  let update;
  try {
    update = JSON.parse(e.postData.contents);
  } catch (err) {
    console.error(err);
    return ok;
  }
  const message = update && update.message;
  if (!message || !message.chat) return ok;

  const emails = [...new Set((message.text || '').match(EMAIL) || [])];
  let reply = 'Пришлите email одним сообщением, например name@example.com';

  try {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const cache = CacheService.getScriptCache();
      if (cache.get('u' + update.update_id)) return ok;

      if (emails.length) {
        const sheet = getSheet_();
        emails.forEach(email => sheet.appendRow([new Date(), email]));
        SpreadsheetApp.flush();
        reply = 'Готово, записал ' + emails.join(', ') + ' в таблицу.';
      }
      cache.put('u' + update.update_id, '1', 21600);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    console.error(err);
    reply = 'Не получилось записать. Пришлите email ещё раз через минуту.';
  }

  send_(message.chat.id, reply);
  return ok;
}

/** Ответ пользователю: при сбое одна повторная попытка. Запись в таблицу от неё не зависит. */
function send_(chatId, text) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      api_('sendMessage', { chat_id: chatId, text: text });
      return;
    } catch (err) {
      console.error(err);
      if (attempt === 1) Utilities.sleep(1000);
    }
  }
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
