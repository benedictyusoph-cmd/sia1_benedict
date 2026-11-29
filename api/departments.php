<?php
// /api/departments.php   (read only, any logged-in user)
//   GET -> officer: all departments;  department head: only their own department
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

$user = require_login();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    json_out(['error' => 'Method not allowed'], 405);
}

if ($user['role'] === ROLE_HEAD) {
    $rows = run('SELECT id, name FROM departments WHERE id = ?', [(int)($user['department_id'] ?? 0)])->fetchAll();
} else {
    $rows = run('SELECT id, name FROM departments ORDER BY name')->fetchAll();
}
foreach ($rows as &$r) $r['id'] = (int)$r['id'];
unset($r);
json_out($rows);
