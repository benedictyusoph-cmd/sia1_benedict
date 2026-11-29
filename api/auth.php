<?php
// Login / session endpoint: /api/auth.php
//   POST   {email, password}  -> log in   (200 + user, 401 wrong login, 422 missing fields)
//   GET                       -> who am I (200 + user, 401 not logged in)
//   DELETE                    -> log out
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

// A real bcrypt hash of a random password. Checked when the email is unknown, so a wrong email
// and a wrong password take the same time and the answer does not reveal which accounts exist.
const DUMMY_HASH = '$2y$12$YmUtZ.u9fqk7Vt05kDCRtOFEnVtdghY9o6ZC8Qhl17lYnQUo0aVc.';

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'POST':
        $in = json_in();
        $email = is_string($in['email'] ?? null) ? strtolower(trim($in['email'])) : '';
        $password = is_string($in['password'] ?? null) ? $in['password'] : '';
        $errors = [];
        if ($email === '')    $errors['email'] = 'is required';
        if ($password === '') $errors['password'] = 'is required';
        if ($errors) fail_validation($errors);

        $row = run(
            'SELECT id, name, email, role, department_id, password_hash FROM users WHERE email = ?',
            [$email]
        )->fetch();

        $ok = password_verify($password, $row ? $row['password_hash'] : DUMMY_HASH);
        if (!$row || !$ok) {
            usleep(250000);   // slow down password guessing a little
            json_out(['error' => 'Invalid email or password'], 401);
        }

        login_user((int)$row['id']);
        json_out(['user' => [
            'id'            => (int)$row['id'],
            'name'          => $row['name'],
            'email'         => $row['email'],
            'role'          => $row['role'],
            'department_id' => $row['department_id'] === null ? null : (int)$row['department_id'],
        ]]);

    case 'GET':
        json_out(['user' => require_login()]);

    case 'DELETE':
        logout_user();
        json_out(['ok' => true]);

    default:
        header('Allow: POST, GET, DELETE');
        json_out(['error' => 'Method not allowed'], 405);
}
