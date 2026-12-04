<?php
// HELPER (never called directly by React or Postman).
// Login session + role checks. The role is ALWAYS read from the database on the
// server; nothing the browser sends can change who the user is or what role they have.

require_once __DIR__ . '/_db.php';

const ROLE_OFFICER = 'procurement_officer';
const ROLE_HEAD    = 'department_head';

function start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
          || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('KONTRATALUMINA');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

// The logged-in user (id, name, email, role, department_id) or null.
function current_user(): ?array {
    static $loaded = false;
    static $user = null;
    if ($loaded) return $user;
    $loaded = true;
    start_session();
    $uid = $_SESSION['uid'] ?? null;
    if (is_int($uid)) {
        $row = run('SELECT id, name, email, role, department_id FROM users WHERE id = ?', [$uid])->fetch();
        if ($row) {
            $row['id'] = (int)$row['id'];
            $row['department_id'] = $row['department_id'] === null ? null : (int)$row['department_id'];
            $user = $row;
        } else {
            unset($_SESSION['uid']);   // the account was deleted
        }
    }
    return $user;
}

function login_user(int $userId): void {
    start_session();
    session_regenerate_id(true);       // new session id after login (prevents session fixation)
    $_SESSION['uid'] = $userId;
}

function logout_user(): void {
    start_session();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 42000,
            'path'     => $p['path'],
            'domain'   => $p['domain'],
            'secure'   => $p['secure'],
            'httponly' => $p['httponly'],
            'samesite' => 'Lax',
        ]);
    }
    session_destroy();
}

// 401 when nobody is logged in.
function require_login(): array {
    $user = current_user();
    if (!$user) json_out(['error' => 'Login required'], 401);
    return $user;
}

// 403 unless the user is a procurement officer. Used by every write (POST/PUT/DELETE).
function require_officer(array $user): void {
    if ($user['role'] !== ROLE_OFFICER) {
        json_out(['error' => 'Forbidden: only the procurement officer can do this'], 403);
    }
}
