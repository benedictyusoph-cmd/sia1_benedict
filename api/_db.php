<?php
// HELPER (never called directly by React or Postman).
// Database connection + JSON in/out + small request helpers.
//
// Database settings are loaded from ONE of these (first one found):
//   1. ../../config.php   -> created for you on the server (staging and production).
//   2. config.local.php   -> YOUR laptop. Copy config.local.example.php to config.local.php
//                            and edit it. It is in .gitignore, so it never gets pushed.

declare(strict_types=1);

date_default_timezone_set('Asia/Manila');
ini_set('display_errors', '0');   // never print PHP warnings into the JSON; they go to the error log

function load_config(): array {
    $server = __DIR__ . '/../../config.php';
    if (is_file($server)) return require $server;
    $local = __DIR__ . '/config.local.php';
    if (is_file($local)) return require $local;
    json_out(['error' => 'No database config. Copy api/config.local.example.php to api/config.local.php'], 500);
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = load_config();
    $pdo = new PDO(
        "mysql:host={$c['db_host']};dbname={$c['db_name']};charset=utf8mb4",
        $c['db_user'], $c['db_pass'],
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,   // real prepared statements
        ]
    );
    return $pdo;
}

// Prepared statement runner: every value goes through a ? placeholder, never into the SQL text.
function run(string $sql, array $params = []): PDOStatement {
    $stmt = db()->prepare($sql);
    foreach (array_values($params) as $i => $v) {
        if (is_int($v))       $type = PDO::PARAM_INT;
        elseif ($v === null)  $type = PDO::PARAM_NULL;
        else                  $type = PDO::PARAM_STR;
        $stmt->bindValue($i + 1, $v, $type);
    }
    $stmt->execute();
    return $stmt;
}

function json_out($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
    exit;
}

function json_in(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') return [];
    $data = json_decode($raw, true);
    if (!is_array($data)) json_out(['error' => 'Request body must be valid JSON'], 400);
    return $data;
}

// ?page=2&per_page=20  ->  [page, per_page, offset]   (per_page is capped at 100)
function page_params(int $defaultPer = 20, int $maxPer = 100): array {
    $page = isset($_GET['page']) && is_string($_GET['page']) ? (int)$_GET['page'] : 1;
    $per  = isset($_GET['per_page']) && is_string($_GET['per_page']) ? (int)$_GET['per_page'] : $defaultPer;
    if ($page < 1) $page = 1;
    if ($per < 1)  $per = $defaultPer;
    if ($per > $maxPer) $per = $maxPer;
    return [$page, $per, ($page - 1) * $per];
}

function page_meta(int $page, int $per, int $total): array {
    return [
        'page'        => $page,
        'per_page'    => $per,
        'total'       => $total,
        'total_pages' => max(1, (int)ceil($total / $per)),
    ];
}

// A trimmed text value from the query string ('' when missing or not text).
function query_str(string $key): string {
    $v = $_GET[$key] ?? '';
    return is_string($v) ? trim($v) : '';
}

// Turn any uncaught error into a JSON 500. The details go to the PHP error log
// (on the server: your private log page), not to the browser.
set_exception_handler(function (Throwable $e) {
    error_log($e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    json_out(['error' => 'Server error'], 500);
});
