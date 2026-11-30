<?php
/*
 * Parametric Academy — сервер редактора сайта.
 *
 * Хранит живые настройки в data/live-config.json (этот файл не лежит в git, поэтому деплой
 * из репозитория его не перезаписывает). site-config.js остаётся значениями по умолчанию.
 *
 * Защита: пароль (PBKDF2), сессия с HttpOnly/SameSite=Strict cookie, CSRF-токен на каждую запись,
 * проверка Origin, ограничение попыток входа, серверная проверка всех полей, атомарная запись,
 * резервная копия перед каждым сохранением, защита от одновременной перезаписи (rev).
 */
declare(strict_types=1);
define('PARAMETRIC_API', true);

const DATA_DIR = __DIR__ . '/data';
const PRIVATE_DIR = DATA_DIR . '/private';
const BACKUP_DIR = PRIVATE_DIR . '/backups';
const UPLOAD_DIR = DATA_DIR . '/uploads';
const LIVE_FILE = DATA_DIR . '/live-config.json';
const ATTEMPTS_FILE = PRIVATE_DIR . '/attempts.php';
const GUARD = "<?php http_response_code(404); exit; ?>\n";
const SESSION_IDLE = 4 * 3600;
const MAX_ATTEMPTS = 5;            // неудачных попыток с одного адреса…
const ATTEMPT_WINDOW = 15 * 60;    // …за 15 минут
const MAX_BACKUPS = 40;
const MAX_UPLOAD = 8 * 1024 * 1024;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

set_exception_handler(function (Throwable $e) {
  error_log('[parametric api] ' . $e->getMessage());
  respond(500, ['error' => 'Ошибка сервера. Попробуйте ещё раз или сообщите разработчику.']);
});

function respond(int $status, array $body): never {
  http_response_code($status);
  echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

function ensure_dirs(): void {
  foreach ([DATA_DIR, PRIVATE_DIR, BACKUP_DIR, UPLOAD_DIR] as $dir) {
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) respond(500, ['error' => 'Нет прав на запись в папку data/. Проверьте права в Plesk.']);
  }
}

function is_https(): bool {
  return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
    || (($_SERVER['SERVER_PORT'] ?? '') === '443');
}

function start_session(): void {
  $path = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
  session_name('pa_editor');
  session_set_cookie_params(['lifetime' => 0, 'path' => $path, 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Strict']);
  session_start();
  if (!empty($_SESSION['auth']) && time() - (int)($_SESSION['seen'] ?? 0) > SESSION_IDLE) {
    $_SESSION = [];
    session_regenerate_id(true);
  }
  if (!empty($_SESSION['auth'])) $_SESSION['seen'] = time();
}

function authed(): bool { return !empty($_SESSION['auth']); }

function require_auth(): void {
  if (!authed()) respond(401, ['error' => 'Сессия истекла. Войдите снова.']);
  $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
  if (!is_string($token) || empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $token)) respond(403, ['error' => 'Запрос отклонён. Обновите страницу и попробуйте снова.']);
}

function same_origin(): void {
  $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
  if ($origin === '') return; // старые браузеры; CSRF-токен всё равно обязателен
  $host = $_SERVER['HTTP_HOST'] ?? '';
  if (parse_url($origin, PHP_URL_HOST) . (parse_url($origin, PHP_URL_PORT) ? ':' . parse_url($origin, PHP_URL_PORT) : '') !== $host) respond(403, ['error' => 'Запрос с другого сайта отклонён.']);
}

function read_guarded(string $file): array {
  if (!is_file($file)) return [];
  $raw = (string)file_get_contents($file);
  if (str_starts_with($raw, GUARD)) $raw = substr($raw, strlen(GUARD));
  $data = json_decode($raw, true);
  return is_array($data) ? $data : [];
}

function write_atomic(string $file, string $content): void {
  $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
  if (file_put_contents($tmp, $content, LOCK_EX) === false || !rename($tmp, $file)) {
    @unlink($tmp);
    respond(500, ['error' => 'Не удалось записать файл. Проверьте права на папку data/ в Plesk.']);
  }
  @chmod($file, 0644);
}

function client_key(): string { return hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|parametric'); }

function attempts_blocked(): int {
  $now = time();
  $all = array_filter(read_guarded(ATTEMPTS_FILE), fn($list) => is_array($list));
  $mine = array_values(array_filter($all[client_key()] ?? [], fn($t) => $now - (int)$t < ATTEMPT_WINDOW));
  if (count($mine) < MAX_ATTEMPTS) return 0;
  return ATTEMPT_WINDOW - ($now - (int)min($mine));
}

function record_attempt(bool $failed): void {
  $now = time();
  $all = array_filter(read_guarded(ATTEMPTS_FILE), fn($list) => is_array($list));
  foreach ($all as $k => $list) {
    $all[$k] = array_values(array_filter($list, fn($t) => $now - (int)$t < ATTEMPT_WINDOW));
    if (!$all[$k]) unset($all[$k]);
  }
  if ($failed) $all[client_key()][] = $now; else unset($all[client_key()]);
  write_atomic(ATTEMPTS_FILE, GUARD . json_encode($all));
}

function body_json(): array {
  $raw = file_get_contents('php://input', false, null, 0, 512 * 1024);
  $data = json_decode((string)$raw, true);
  return is_array($data) ? $data : [];
}

function live(): array {
  if (!is_file(LIVE_FILE)) return [];
  $data = json_decode((string)file_get_contents(LIVE_FILE), true);
  return is_array($data) ? $data : [];
}

/* ---------- проверка настроек ---------- */

function text($value, int $max, string $label, bool $required = false): string {
  if ($value === null) $value = '';
  if (!is_string($value)) throw new InvalidArgumentException("$label: неверный формат.");
  $value = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value) ?? '');
  $value = preg_replace("/[ \t]+/u", ' ', $value) ?? $value;
  if ($required && $value === '') throw new InvalidArgumentException("$label: заполните поле.");
  if ((function_exists('mb_strlen') ? mb_strlen($value) : strlen(utf8_decode_safe($value))) > $max) throw new InvalidArgumentException("$label: не длиннее $max символов.");
  return $value;
}

function utf8_decode_safe(string $s): string { return (string)preg_replace('/[\x80-\xBF]/', '', $s); } // длина без mbstring

function https_url($value, string $label): string {
  $value = text($value, 300, $label);
  if ($value === '') return '';
  $parts = parse_url($value);
  if (!$parts || ($parts['scheme'] ?? '') !== 'https' || empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])) throw new InvalidArgumentException("$label: нужна ссылка, начинающаяся с https://");
  return $value;
}

function validate_config($input): array {
  if (!is_array($input)) throw new InvalidArgumentException('Неверный формат настроек.');
  $b = is_array($input['topBanner'] ?? null) ? $input['topBanner'] : [];
  $c = is_array($input['contacts'] ?? null) ? $input['contacts'] : [];
  $anchors = ['#hero', '#courses', '#about', '#advantages', '#pricing', '#contact'];
  $href = text($b['linkHref'] ?? '#courses', 20, 'Ссылка объявления');
  $wa = preg_replace('/\D/', '', (string)($c['whatsappNumber'] ?? ''));
  if (strlen($wa) === 11 && $wa[0] === '8') $wa = '7' . substr($wa, 1);
  if (!preg_match('/^7[67]\d{9}$/', $wa)) throw new InvalidArgumentException('WhatsApp: 11 цифр, например 77078207161.');

  $courses = $input['courses'] ?? null;
  if (!is_array($courses) || !array_is_list($courses) || count($courses) < 1) throw new InvalidArgumentException('Должен остаться хотя бы один курс.');
  if (count($courses) > 12) throw new InvalidArgumentException('Не больше 12 курсов.');
  $out = [];
  foreach ($courses as $i => $course) {
    if (!is_array($course)) throw new InvalidArgumentException('Неверный формат курса ' . ($i + 1) . '.');
    $n = 'Курс ' . ($i + 1);
    $image = text($course['image'] ?? '', 200, "$n, изображение");
    if (!preg_match('#^(public/images/parametric|data/uploads)/[a-z0-9_-]+\.(jpe?g|png|webp)$#i', $image)) $image = 'public/images/parametric/course-ar.jpg';
    $id = text($course['id'] ?? '', 60, "$n, id");
    if (!preg_match('/^[a-z0-9-]{1,60}$/', $id)) $id = 'course-' . bin2hex(random_bytes(3));
    $out[] = [
      'id' => $id,
      'title' => text($course['title'] ?? '', 80, "$n, название", true),
      'focus' => text($course['focus'] ?? '', 120, "$n, направление"),
      'description' => text($course['description'] ?? '', 600, "$n, описание"),
      'duration' => text($course['duration'] ?? '', 40, "$n, длительность", true),
      'price' => text($course['price'] ?? '', 40, "$n, цена", true),
      'oldPrice' => text($course['oldPrice'] ?? '', 40, "$n, старая цена"),
      'discountLabel' => text($course['discountLabel'] ?? '', 60, "$n, подпись скидки"),
      'image' => $image,
      'imageAlt' => text($course['imageAlt'] ?? '', 200, "$n, описание фото"),
    ];
  }
  return [
    'topBanner' => [
      'enabled' => ($b['enabled'] ?? false) === true,
      'text' => text($b['text'] ?? '', 200, 'Текст объявления'),
      'promoCode' => text($b['promoCode'] ?? '', 40, 'Промокод'),
      'linkText' => text($b['linkText'] ?? '', 60, 'Текст ссылки объявления'),
      'linkHref' => in_array($href, $anchors, true) ? $href : '#courses',
    ],
    'contacts' => [
      'brand' => text($c['brand'] ?? '', 60, 'Название', true),
      'phoneDisplay' => text($c['phoneDisplay'] ?? '', 30, 'Телефон', true),
      'whatsappNumber' => $wa,
      'instagramAcademy' => https_url($c['instagramAcademy'] ?? '', 'Instagram Академии'),
      'instagramStudio' => https_url($c['instagramStudio'] ?? '', 'Instagram студии'),
      'location' => text($c['location'] ?? '', 80, 'Локация'),
      'format' => text($c['format'] ?? '', 40, 'Формат'),
    ],
    'courses' => $out,
  ];
}

function backup_current(string $label): void {
  if (!is_file(LIVE_FILE)) return;
  $id = date('Ymd-His') . '-' . bin2hex(random_bytes(2));
  $data = live();
  $data['backupLabel'] = $label;
  write_atomic(BACKUP_DIR . "/$id.php", GUARD . json_encode($data, JSON_UNESCAPED_UNICODE));
  $files = glob(BACKUP_DIR . '/*.php') ?: [];
  rsort($files);
  foreach (array_slice($files, MAX_BACKUPS) as $old) @unlink($old);
}

function save_live(array $config, string $label): array {
  backup_current($label);
  $doc = ['rev' => bin2hex(random_bytes(6)), 'savedAt' => gmdate('c'), 'config' => $config];
  write_atomic(LIVE_FILE, json_encode($doc, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
  return $doc;
}

/* ---------- маршруты ---------- */

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['action'] ?? '');
start_session();

if ($method === 'GET' && $action === 'session') {
  if (authed() && empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
  $doc = live();
  respond(200, ['authenticated' => authed(), 'csrf' => authed() ? $_SESSION['csrf'] : null, 'rev' => $doc['rev'] ?? null, 'savedAt' => $doc['savedAt'] ?? null]);
}

if ($method !== 'POST' && !($method === 'GET' && $action === 'history')) respond(405, ['error' => 'Метод не поддерживается.']);
if ($method === 'POST') same_origin();
ensure_dirs();

switch ($action) {
  case 'login': {
    if ($wait = attempts_blocked()) respond(429, ['error' => 'Слишком много попыток. Повторите через ' . max(1, (int)ceil($wait / 60)) . ' мин.']);
    $password = body_json()['password'] ?? '';
    $secret = require __DIR__ . '/admin-password.php';
    $ok = is_string($password) && $password !== '' && strlen($password) < 200
      && hash_equals($secret['hash'], hash_pbkdf2('sha256', $password, $secret['salt'], (int)$secret['iterations'], 64));
    usleep(random_int(150000, 350000));
    record_attempt(!$ok);
    if (!$ok) respond(401, ['error' => 'Неверный пароль.']);
    session_regenerate_id(true);
    $_SESSION = ['auth' => true, 'seen' => time(), 'csrf' => bin2hex(random_bytes(32))];
    respond(200, ['ok' => true, 'csrf' => $_SESSION['csrf']]);
  }
  case 'logout': {
    $_SESSION = [];
    session_destroy();
    respond(200, ['ok' => true]);
  }
  case 'save': {
    require_auth();
    $body = body_json();
    $current = live();
    if (($current['rev'] ?? null) !== ($body['rev'] ?? null)) respond(409, ['error' => 'Настройки только что изменили в другой вкладке или с другого устройства. Обновите страницу, чтобы не затереть чужие правки.']);
    try { $config = validate_config($body['config'] ?? null); }
    catch (InvalidArgumentException $e) { respond(422, ['error' => $e->getMessage()]); }
    $doc = save_live($config, 'Перед сохранением');
    respond(200, ['ok' => true, 'rev' => $doc['rev'], 'savedAt' => $doc['savedAt'], 'config' => $config]);
  }
  case 'upload': {
    require_auth();
    $file = $_FILES['image'] ?? null;
    if (!$file || !is_array($file) || ($file['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) respond(400, ['error' => 'Файл не загрузился. Попробуйте ещё раз.']);
    if ($file['size'] > MAX_UPLOAD) respond(413, ['error' => 'Файл больше 8 МБ. Уменьшите фото.']);
    $types = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    $info = @getimagesize($file['tmp_name']);
    $mime = class_exists('finfo') ? (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']) : ($info['mime'] ?? '');
    if (!isset($types[$mime]) || !$info || $info[0] < 200 || $info[1] < 120 || $info[0] > 8000 || $info[1] > 8000) respond(415, ['error' => 'Нужна картинка JPG, PNG или WebP не меньше 200×120 пикселей.']);
    $name = 'course-' . date('Ymd') . '-' . bin2hex(random_bytes(5)) . '.' . $types[$mime];
    if (!move_uploaded_file($file['tmp_name'], UPLOAD_DIR . '/' . $name)) respond(500, ['error' => 'Не удалось сохранить фото. Проверьте права на папку data/uploads.']);
    @chmod(UPLOAD_DIR . '/' . $name, 0644);
    respond(200, ['ok' => true, 'path' => 'data/uploads/' . $name]);
  }
  case 'history': {
    if (!authed()) respond(401, ['error' => 'Сессия истекла. Войдите снова.']);
    $files = glob(BACKUP_DIR . '/*.php') ?: [];
    rsort($files);
    $list = [];
    foreach (array_slice($files, 0, MAX_BACKUPS) as $f) {
      $d = read_guarded($f);
      if (!isset($d['config'])) continue;
      $list[] = ['id' => basename($f, '.php'), 'savedAt' => $d['savedAt'] ?? null, 'courses' => count($d['config']['courses'] ?? []), 'titles' => array_map(fn($c) => ($c['title'] ?? '') . ' — ' . ($c['price'] ?? ''), $d['config']['courses'] ?? [])];
    }
    respond(200, ['items' => $list]);
  }
  case 'restore': {
    require_auth();
    $id = (string)(body_json()['id'] ?? '');
    if (!preg_match('/^\d{8}-\d{6}-[a-f0-9]{4}$/', $id) || !is_file(BACKUP_DIR . "/$id.php")) respond(404, ['error' => 'Версия не найдена.']);
    $d = read_guarded(BACKUP_DIR . "/$id.php");
    try { $config = validate_config($d['config'] ?? null); }
    catch (InvalidArgumentException $e) { respond(422, ['error' => 'Версия повреждена: ' . $e->getMessage()]); }
    $doc = save_live($config, 'Перед восстановлением');
    respond(200, ['ok' => true, 'rev' => $doc['rev'], 'savedAt' => $doc['savedAt'], 'config' => $config]);
  }
  default:
    respond(404, ['error' => 'Неизвестное действие.']);
}
