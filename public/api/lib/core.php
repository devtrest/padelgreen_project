<?php
// Configuration, database access and small HTTP helpers.

const OPEN_H = 11;
const CLOSE_H = 27;               // hours past midnight: 27 = 3 AM
const MIN_DURATION = 1.0;
const MAX_DURATION = 4.0;
const PKT = 18000;                // Pakistan time is UTC+5 all year

const DEFAULT_SETTINGS = [
    'rates' => [
        ['id' => 'day', 'label' => 'Daytime', 'time' => '11 AM – 6 PM', 'from' => 11, 'to' => 18, 'price' => 3000],
        ['id' => 'prime', 'label' => 'Prime floodlit', 'time' => '6 PM – 12 AM', 'from' => 18, 'to' => 24, 'price' => 4000],
        ['id' => 'late', 'label' => 'Late night', 'time' => '12 AM – 3 AM', 'from' => 24, 'to' => 27, 'price' => 3000],
    ],
    'holdMinutes' => 10,
    'windowDays' => 14,
    'cutoffHours' => 6,
    'pointsTarget' => 8,
    'redeemOffPeakOnly' => true,
];

class ApiError extends Exception
{
    public int $status;

    public function __construct(string $message, int $status = 400)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function fail(string $message, int $status = 400): void
{
    throw new ApiError($message, $status);
}

// The preferred place is one level above public_html, where the web server never serves files.
function config_paths(): array
{
    return [dirname(__DIR__, 3) . '/padelgreens-config.php', __DIR__ . '/config.local.php'];
}

function app_config(): ?array
{
    static $config = false;
    if ($config === false) {
        $config = null;
        foreach (config_paths() as $path) {
            if (@is_file($path)) {
                $config = require $path;
                break;
            }
        }
    }
    return $config;
}

function connect(array $c): PDO
{
    $pdo = new PDO("mysql:host={$c['host']};dbname={$c['name']};charset=utf8mb4", $c['user'], $c['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    // every statement sees what other requests have already committed
    $pdo->exec('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
    return $pdo;
}

function db(): PDO
{
    static $pdo = null;
    if (!$pdo) {
        $config = app_config();
        if (!$config) fail('The booking system is not set up yet.', 503);
        $pdo = connect($config['db']);
    }
    return $pdo;
}

function q(string $sql, array $args = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($args);
    return $st;
}

function tx(callable $work)
{
    for ($try = 1; ; $try++) {
        db()->beginTransaction();
        try {
            $result = $work();
            db()->commit();
            return $result;
        } catch (Throwable $e) {
            if (db()->inTransaction()) db()->rollBack();
            $deadlock = $e instanceof PDOException && in_array($e->errorInfo[1] ?? 0, [1213, 1205], true);
            if (!$deadlock || $try >= 3) throw $e;
            usleep(random_int(20000, 120000));
        }
    }
}

function schema(): array
{
    $end = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';
    return [
        "CREATE TABLE IF NOT EXISTS settings (k VARCHAR(64) PRIMARY KEY, v TEXT NOT NULL) $end",
        "CREATE TABLE IF NOT EXISTS staff (
            id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(64) NOT NULL UNIQUE, name VARCHAR(120) NOT NULL,
            role VARCHAR(20) NOT NULL, pass_hash VARCHAR(255) NOT NULL, active TINYINT NOT NULL DEFAULT 1, created_at BIGINT NOT NULL) $end",
        "CREATE TABLE IF NOT EXISTS sessions (
            token_hash CHAR(64) PRIMARY KEY, kind VARCHAR(10) NOT NULL, subject VARCHAR(64) NOT NULL, expires_at BIGINT NOT NULL,
            INDEX (kind, subject), INDEX (expires_at)) $end",
        "CREATE TABLE IF NOT EXISTS customers (
            id VARCHAR(12) PRIMARY KEY, name VARCHAR(120) NOT NULL, phone VARCHAR(16) NOT NULL UNIQUE,
            email VARCHAR(190) NOT NULL DEFAULT '', created_at BIGINT NOT NULL) $end",
        "CREATE TABLE IF NOT EXISTS ref_seq (id INT AUTO_INCREMENT PRIMARY KEY) $end AUTO_INCREMENT=1025",
        "CREATE TABLE IF NOT EXISTS bookings (
            ref VARCHAR(20) PRIMARY KEY, customer_id VARCHAR(12) NULL, name VARCHAR(120) NOT NULL,
            date DATE NOT NULL, court_id TINYINT NOT NULL, start_h DECIMAL(4,1) NOT NULL, duration DECIMAL(3,1) NOT NULL,
            items TEXT NOT NULL, total INT NOT NULL, status VARCHAR(12) NOT NULL, source VARCHAR(10) NOT NULL,
            pay_method VARCHAR(12) NOT NULL, pay_status VARCHAR(10) NOT NULL, pay_amount INT NOT NULL DEFAULT 0,
            pay_reference VARCHAR(190) NOT NULL DEFAULT '', token_hash CHAR(64) NOT NULL DEFAULT '', reveal_id TINYINT NOT NULL DEFAULT 0,
            created_at BIGINT NOT NULL, INDEX (date), INDEX (customer_id)) $end",
        "CREATE TABLE IF NOT EXISTS holds (
            id CHAR(32) PRIMARY KEY, date DATE NOT NULL, court_id TINYINT NOT NULL, start_h DECIMAL(4,1) NOT NULL,
            duration DECIMAL(3,1) NOT NULL, ip VARCHAR(64) NOT NULL, expires_at BIGINT NOT NULL, INDEX (expires_at), INDEX (ip)) $end",
        // one row per taken half hour: the primary key is what makes a double booking impossible
        "CREATE TABLE IF NOT EXISTS slot_locks (
            date DATE NOT NULL, court_id TINYINT NOT NULL, slot SMALLINT NOT NULL,
            booking_ref VARCHAR(20) NULL, hold_id CHAR(32) NULL,
            PRIMARY KEY (date, court_id, slot), INDEX (booking_ref), INDEX (hold_id)) $end",
        "CREATE TABLE IF NOT EXISTS adjustments (
            id INT AUTO_INCREMENT PRIMARY KEY, customer_id VARCHAR(12) NOT NULL, delta DECIMAL(8,1) NOT NULL,
            reason VARCHAR(255) NOT NULL, by_name VARCHAR(120) NOT NULL, at BIGINT NOT NULL, INDEX (customer_id)) $end",
        "CREATE TABLE IF NOT EXISTS audit (
            id INT AUTO_INCREMENT PRIMARY KEY, at BIGINT NOT NULL, staff_name VARCHAR(120) NOT NULL,
            action VARCHAR(64) NOT NULL, details VARCHAR(500) NOT NULL) $end",
        "CREATE TABLE IF NOT EXISTS mail_log (
            id INT AUTO_INCREMENT PRIMARY KEY, event_key VARCHAR(190) NOT NULL UNIQUE, at BIGINT NOT NULL,
            to_addr VARCHAR(190) NOT NULL, subject VARCHAR(255) NOT NULL, body TEXT NOT NULL,
            status VARCHAR(10) NOT NULL, error VARCHAR(500) NOT NULL DEFAULT '', attempts INT NOT NULL DEFAULT 0, INDEX (status)) $end",
        "CREATE TABLE IF NOT EXISTS rate_limits (k VARCHAR(190) PRIMARY KEY, hits INT NOT NULL, reset_at BIGINT NOT NULL) $end",
    ];
}

function setting(string $key, $default = null)
{
    $v = q('SELECT v FROM settings WHERE k = ?', [$key])->fetchColumn();
    return $v === false ? $default : json_decode($v, true);
}

function save_setting(string $key, $value): void
{
    q('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$key, json_encode($value, JSON_UNESCAPED_UNICODE)]);
}

function booking_settings(): array
{
    return array_merge(DEFAULT_SETTINGS, setting('booking', []) ?: []);
}

function now_ms(): int
{
    return (int) floor(microtime(true) * 1000);
}

function body(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 65536);
    if ($raw === '' || $raw === false) return [];
    $data = json_decode($raw, true);
    if (!is_array($data)) fail('Invalid request.');
    return $data;
}

function str_in(array $data, string $key, int $max = 190): string
{
    $v = $data[$key] ?? '';
    if (!is_string($v) && !is_numeric($v)) return '';
    $v = trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', (string) $v) ?? '');
    return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
}

function client_ip(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 0, 64);
}

function rate_limit(string $key, int $max, int $seconds, string $message = 'Too many attempts. Please wait a few minutes and try again.'): void
{
    $now = time();
    q('INSERT INTO rate_limits (k, hits, reset_at) VALUES (?, 1, ?)
       ON DUPLICATE KEY UPDATE hits = IF(reset_at < ?, 1, hits + 1), reset_at = IF(reset_at < ?, ?, reset_at)',
      [$key, $now + $seconds, $now, $now, $now + $seconds]);
    if ((int) q('SELECT hits FROM rate_limits WHERE k = ?', [$key])->fetchColumn() > $max) fail($message, 429);
}
