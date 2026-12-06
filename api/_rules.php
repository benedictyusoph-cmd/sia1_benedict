<?php
// HELPER (never called directly by React or Postman).
// The rules from README.md, written once so every endpoint uses the same checks,
// plus the contract queries shared by contracts.php and renewals.php.
//
// Status codes used by the API:
//   401 not logged in            403 wrong role
//   404 not found (also: a department head asking for another department's contract)
//   405 method not allowed       409 conflict with current data (supplier still has contracts, ...)
//   422 invalid input / a README rule about dates is broken

require_once __DIR__ . '/_auth.php';

const EXPIRY_WARNING_DAYS = 30;
const SERVICE_TYPES       = ['internet', 'security_guard', 'janitorial', 'other'];
const CONTRACT_STATUSES   = ['active', 'expired', 'terminated'];

function today(): string      { return date('Y-m-d'); }
function soon_limit(): string { return date('Y-m-d', strtotime('+' . EXPIRY_WARNING_DAYS . ' days')); }

function fail_validation(array $errors): void {
    json_out(['error' => 'Validation failed', 'fields' => $errors], 422);
}

// ---------------------------------------------------------------------
// Small parsers
// ---------------------------------------------------------------------

// Positive whole number from an int or a digit string, otherwise null.
function to_int($v): ?int {
    if (is_int($v)) return $v > 0 ? $v : null;
    if (is_string($v) && ctype_digit($v) && (int)$v > 0) return (int)$v;
    return null;
}

// ?id=5 -> 5.  null when the parameter is missing.  400 when it is there but not a valid id.
function id_param(string $key = 'id'): ?int {
    if (!isset($_GET[$key])) return null;
    $id = to_int($_GET[$key]);
    if ($id === null) json_out(['error' => "Invalid $key"], 400);
    return $id;
}

// Real calendar date in YYYY-MM-DD form, otherwise null (rejects 2026-02-31, "tomorrow", ...).
function parse_date($v): ?string {
    if (!is_string($v)) return null;
    $v = trim($v);
    $d = DateTime::createFromFormat('!Y-m-d', $v);
    $err = DateTime::getLastErrors();
    if (!$d || ($err && ($err['warning_count'] > 0 || $err['error_count'] > 0))) return null;
    return $d->format('Y-m-d') === $v ? $v : null;
}

// Money as a "1234.50" string between 0 and 9,999,999,999.99, otherwise null.
function parse_money($v): ?string {
    if (is_bool($v) || !is_numeric($v)) return null;
    $n = (float)$v;
    if ($n < 0 || $n > 9999999999.99) return null;
    return number_format($n, 2, '.', '');
}

// Trimmed text. Records a message in $errors[$key] when it is missing/too long/not text.
function clean_text(array $in, string $key, int $max, bool $required, array &$errors): ?string {
    $v = $in[$key] ?? null;
    if ($v === null || (is_string($v) && trim($v) === '')) {
        if ($required) $errors[$key] = 'is required';
        return null;
    }
    if (!is_string($v)) { $errors[$key] = 'must be text'; return null; }
    $v = trim($v);
    if (mb_strlen($v) > $max) { $errors[$key] = "must be at most $max characters"; return null; }
    return $v;
}

function record_exists(string $table, int $id): bool {
    if (!in_array($table, ['suppliers', 'departments', 'contracts'], true)) {
        throw new InvalidArgumentException('Unknown table');   // $table is only ever a fixed name from this code
    }
    return (bool)run("SELECT 1 FROM $table WHERE id = ?", [$id])->fetchColumn();
}

// ---------------------------------------------------------------------
// README rules
// ---------------------------------------------------------------------

// RULE: a contract's end_date cannot be earlier than its start_date.
function rule_contract_dates(?string $start, ?string $end, array &$errors): void {
    if ($start !== null && $end !== null && $end < $start) {
        $errors['end_date'] = 'end_date cannot be earlier than start_date';
    }
}

// RULE: a renewal's new_end_date must be later than the contract's current end_date.
function rule_renewal_date(?string $newEnd, string $currentEnd, array &$errors): void {
    if ($newEnd !== null && $newEnd <= $currentEnd) {
        $errors['new_end_date'] = "must be later than the contract's current end_date ($currentEnd)";
    }
}

// RULE: a supplier that still has contracts cannot be deleted.
function supplier_contract_count(int $supplierId): int {
    return (int)run('SELECT COUNT(*) FROM contracts WHERE supplier_id = ?', [$supplierId])->fetchColumn();
}

// RULE: a department head only ever sees their own department's contracts.
// The department comes from the SESSION user (loaded from the database), never from the request.
// Returns [extra SQL, extra params] to append to a WHERE clause that uses the alias c for contracts.
function contract_scope(array $user): array {
    if ($user['role'] === ROLE_HEAD) {
        return [' AND c.department_id = ?', [(int)($user['department_id'] ?? 0)]];   // no department -> sees nothing
    }
    return ['', []];
}

// ---------------------------------------------------------------------
// Input validators (return [clean values, errors])
// ---------------------------------------------------------------------

function validate_supplier(array $in): array {
    $e = [];
    $name = clean_text($in, 'name', 120, true, $e);
    $type = $in['service_type'] ?? null;
    if (!is_string($type) || !in_array($type, SERVICE_TYPES, true)) {
        $e['service_type'] = 'must be one of: ' . implode(', ', SERVICE_TYPES);
        $type = null;
    }
    $person = clean_text($in, 'contact_person', 100, false, $e);
    $number = clean_text($in, 'contact_number', 30, false, $e);
    if ($number !== null && !isset($e['contact_number']) && !preg_match('/^[0-9+\-() ]{5,30}$/', $number)) {
        $e['contact_number'] = 'may only contain digits, spaces, + - ( )';
    }
    $email = clean_text($in, 'email', 120, false, $e);
    if ($email !== null && !isset($e['email']) && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $e['email'] = 'must be a valid email address';
    }
    return [[
        'name' => $name, 'service_type' => $type, 'contact_person' => $person,
        'contact_number' => $number, 'email' => $email,
    ], $e];
}

function validate_contract(array $in): array {
    $e = [];

    $supplierId = to_int($in['supplier_id'] ?? null);
    if ($supplierId === null) $e['supplier_id'] = 'is required';
    elseif (!record_exists('suppliers', $supplierId)) $e['supplier_id'] = 'supplier does not exist';

    $departmentId = to_int($in['department_id'] ?? null);
    if ($departmentId === null) $e['department_id'] = 'is required';
    elseif (!record_exists('departments', $departmentId)) $e['department_id'] = 'department does not exist';

    $title = clean_text($in, 'title', 150, true, $e);

    $start = parse_date($in['start_date'] ?? null);
    if ($start === null) $e['start_date'] = 'must be a valid date (YYYY-MM-DD)';
    $end = parse_date($in['end_date'] ?? null);
    if ($end === null) $e['end_date'] = 'must be a valid date (YYYY-MM-DD)';
    rule_contract_dates($start, $end, $e);

    $amount = parse_money($in['amount'] ?? null);
    if ($amount === null) $e['amount'] = 'must be a number from 0 to 9999999999.99';

    $status = $in['status'] ?? 'active';
    if (!is_string($status) || !in_array($status, CONTRACT_STATUSES, true)) {
        $e['status'] = 'must be one of: ' . implode(', ', CONTRACT_STATUSES);
        $status = null;
    }

    return [[
        'supplier_id' => $supplierId, 'department_id' => $departmentId, 'title' => $title,
        'start_date' => $start, 'end_date' => $end, 'amount' => $amount, 'status' => $status,
    ], $e];
}

// Fields a client may send for a renewal (previous_end_date is decided by the server, not the client).
function validate_renewal(array $in): array {
    $e = [];
    $newEnd = parse_date($in['new_end_date'] ?? null);
    if ($newEnd === null) $e['new_end_date'] = 'must be a valid date (YYYY-MM-DD)';

    $renewedOn = parse_date($in['renewed_on'] ?? today());
    if ($renewedOn === null) $e['renewed_on'] = 'must be a valid date (YYYY-MM-DD)';

    $amount = parse_money($in['amount'] ?? null);
    if ($amount === null) $e['amount'] = 'must be a number from 0 to 9999999999.99';

    $remarks = clean_text($in, 'remarks', 500, false, $e);

    return [[
        'new_end_date' => $newEnd, 'renewed_on' => $renewedOn, 'amount' => $amount, 'remarks' => $remarks,
    ], $e];
}

// ---------------------------------------------------------------------
// Shared contract queries (used by contracts.php and renewals.php)
// ---------------------------------------------------------------------

// First ? in CONTRACT_COLS is "today" (for days_left).
const CONTRACT_COLS = 'c.id, c.supplier_id, s.name AS supplier_name, c.department_id, d.name AS department_name,
    c.title, c.start_date, c.end_date, c.amount, c.status,
    DATEDIFF(c.end_date, ?) AS days_left,
    (SELECT COUNT(*) FROM renewals r WHERE r.contract_id = c.id) AS renewals_count';

const CONTRACT_FROM = ' FROM contracts c
    JOIN suppliers s ON s.id = c.supplier_id
    JOIN departments d ON d.id = c.department_id';

// Keep status in step with end_date (terminated ones stay terminated):
//   active  + end_date in the past   -> expired
//   expired + end_date today/future  -> active again (for example after the officer corrects the end date)
function sync_expired_contracts(): void {
    run("UPDATE contracts SET status = 'expired' WHERE status = 'active' AND end_date < ?", [today()]);
    run("UPDATE contracts SET status = 'active' WHERE status = 'expired' AND end_date >= ?", [today()]);
}

function format_contract(array $r): array {
    $days = (int)$r['days_left'];
    if ($r['status'] === 'terminated')            $state = 'terminated';
    elseif ($days < 0)                            $state = 'expired';
    elseif ($days <= EXPIRY_WARNING_DAYS)         $state = 'expiring_soon';
    else                                          $state = 'active';
    return [
        'id'              => (int)$r['id'],
        'supplier_id'     => (int)$r['supplier_id'],
        'supplier_name'   => $r['supplier_name'],
        'department_id'   => (int)$r['department_id'],
        'department_name' => $r['department_name'],
        'title'           => $r['title'],
        'start_date'      => $r['start_date'],
        'end_date'        => $r['end_date'],
        'amount'          => (float)$r['amount'],
        'status'          => $r['status'],
        'days_left'       => $days,
        'expiry_state'    => $state,
        'renewals_count'  => (int)$r['renewals_count'],
    ];
}

// One contract the user is allowed to see, or null (a department head asking for another
// department's contract gets null too, so the API answers 404 and does not reveal that it exists).
function fetch_contract(int $id, array $user): ?array {
    [$scopeSql, $scopeParams] = contract_scope($user);
    $row = run(
        'SELECT ' . CONTRACT_COLS . CONTRACT_FROM . ' WHERE c.id = ?' . $scopeSql,
        array_merge([today(), $id], $scopeParams)
    )->fetch();
    return $row ? format_contract($row) : null;
}

function format_renewal(array $r): array {
    return [
        'id'                => (int)$r['id'],
        'contract_id'       => (int)$r['contract_id'],
        'renewed_on'        => $r['renewed_on'],
        'previous_end_date' => $r['previous_end_date'],
        'new_end_date'      => $r['new_end_date'],
        'amount'            => (float)$r['amount'],
        'remarks'           => $r['remarks'],
    ];
}

// Renewal history for several contracts at once: [contract_id => [renewal, renewal, ...]], newest first.
function fetch_renewals_for(array $contractIds): array {
    if (!$contractIds) return [];
    $marks = implode(',', array_fill(0, count($contractIds), '?'));   // only "?,?,?" is built here
    $rows = run(
        "SELECT id, contract_id, renewed_on, previous_end_date, new_end_date, amount, remarks
         FROM renewals WHERE contract_id IN ($marks) ORDER BY renewed_on DESC, id DESC",
        array_values($contractIds)
    )->fetchAll();
    $out = [];
    foreach ($rows as $r) $out[(int)$r['contract_id']][] = format_renewal($r);
    return $out;
}

// One renewal the user is allowed to see (through the contract's department), or null.
function fetch_renewal(int $id, array $user): ?array {
    [$scopeSql, $scopeParams] = contract_scope($user);
    $row = run(
        'SELECT r.id, r.contract_id, r.renewed_on, r.previous_end_date, r.new_end_date, r.amount, r.remarks
         FROM renewals r JOIN contracts c ON c.id = r.contract_id WHERE r.id = ?' . $scopeSql,
        array_merge([$id], $scopeParams)
    )->fetch();
    return $row ? format_renewal($row) : null;
}
