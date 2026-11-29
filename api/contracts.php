<?php
// Contracts: /api/contracts.php
//   GET                -> list, KEY FEATURE: contracts expiring within 30 days come first.
//                         Each row has days_left, expiry_state and its renewal history.
//                         Filters: ?q= ?status= ?supplier_id= ?department_id= (officer only) ?expiring=1
//                         Paging:  ?page= &per_page=   (default 20, max 100)
//                         A department head only ever gets their own department's contracts.
//   GET    ?id=        -> one contract with its renewal history (404 if it is not in the head's department)
//   POST   {supplier_id, department_id, title, start_date, end_date, amount, status} -> create (officer only, 201)
//   PUT    ?id= {fields} -> update (officer only; send only what changes)
//   DELETE ?id=        -> delete with its renewal history (officer only)
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

$user = require_login();

const CONTRACT_FIELDS = ['supplier_id', 'department_id', 'title', 'start_date', 'end_date', 'amount', 'status'];

$method = $_SERVER['REQUEST_METHOD'];
$id = id_param();

switch ($method) {
    case 'GET':
        sync_expired_contracts();

        // ---- one contract + renewal history ----
        if ($id !== null) {
            $c = fetch_contract($id, $user);
            if (!$c) json_out(['error' => 'Contract not found'], 404);
            $c['renewals'] = fetch_renewals_for([$c['id']])[$c['id']] ?? [];
            json_out($c);
        }

        // ---- list ----
        $today = today();
        $soon  = soon_limit();

        $where = ' WHERE 1 = 1';
        $params = [];

        // Department head: the filter comes from the logged-in user, any ?department_id= is ignored.
        [$scopeSql, $scopeParams] = contract_scope($user);
        $where .= $scopeSql;
        $params = array_merge($params, $scopeParams);

        if ($user['role'] === ROLE_OFFICER) {
            $dept = id_param('department_id');
            if ($dept !== null) { $where .= ' AND c.department_id = ?'; $params[] = $dept; }
        }
        $supplier = id_param('supplier_id');
        if ($supplier !== null) { $where .= ' AND c.supplier_id = ?'; $params[] = $supplier; }

        $status = query_str('status');
        if ($status !== '') {
            if (!in_array($status, CONTRACT_STATUSES, true)) json_out(['error' => 'Invalid status'], 400);
            $where .= ' AND c.status = ?';
            $params[] = $status;
        }

        $q = query_str('q');
        if ($q !== '') {
            $like = '%' . addcslashes($q, '%_\\') . '%';
            $where .= ' AND (c.title LIKE ? OR s.name LIKE ? OR d.name LIKE ?)';
            array_push($params, $like, $like, $like);
        }

        if (query_str('expiring') === '1') {
            $where .= " AND c.status <> 'terminated' AND c.end_date >= ? AND c.end_date <= ?";
            array_push($params, $today, $soon);
        }

        [$page, $per, $offset] = page_params();

        $total = (int)run(
            'SELECT COUNT(*)' . CONTRACT_FROM . $where,
            $params
        )->fetchColumn();

        // sort_group 0 = expiring within 30 days (soonest first)   <- the key feature
        //            1 = active, more than 30 days left (soonest first)
        //            2 = already expired (most recently lapsed first)
        //            3 = terminated
        // Placeholder order: days_left(today), sort_group(today, soon), WHERE params, LIMIT, OFFSET.
        $sql = 'SELECT * FROM (
                    SELECT ' . CONTRACT_COLS . ',
                        CASE WHEN c.status = \'terminated\' THEN 3
                             WHEN c.end_date < ? THEN 2
                             WHEN c.end_date <= ? THEN 0
                             ELSE 1 END AS sort_group'
                    . CONTRACT_FROM . $where . '
                ) t
                ORDER BY t.sort_group ASC,
                         CASE WHEN t.sort_group >= 2 THEN -t.days_left ELSE t.days_left END ASC,
                         t.id ASC
                LIMIT ? OFFSET ?';
        $rows = run($sql, array_merge([$today, $today, $soon], $params, [$per, $offset]))->fetchAll();

        $list = array_map('format_contract', $rows);
        $history = fetch_renewals_for(array_column($list, 'id'));
        foreach ($list as &$c) $c['renewals'] = $history[$c['id']] ?? [];
        unset($c);

        json_out(['data' => $list, 'meta' => page_meta($page, $per, $total)]);

    case 'POST':
        require_officer($user);
        [$clean, $errors] = validate_contract(json_in());
        if ($errors) fail_validation($errors);
        run(
            'INSERT INTO contracts (supplier_id, department_id, title, start_date, end_date, amount, status)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$clean['supplier_id'], $clean['department_id'], $clean['title'], $clean['start_date'],
             $clean['end_date'], $clean['amount'], $clean['status']]
        );
        $new = fetch_contract((int)db()->lastInsertId(), $user);
        $new['renewals'] = [];
        json_out($new, 201);

    case 'PUT':
        require_officer($user);
        if ($id === null) json_out(['error' => 'Missing id'], 400);
        $current = fetch_contract($id, $user);
        if (!$current) json_out(['error' => 'Contract not found'], 404);

        $base = array_intersect_key($current, array_flip(CONTRACT_FIELDS));
        $sent = array_intersect_key(json_in(), array_flip(CONTRACT_FIELDS));
        [$clean, $errors] = validate_contract(array_merge($base, $sent));
        if ($errors) fail_validation($errors);

        run(
            'UPDATE contracts SET supplier_id = ?, department_id = ?, title = ?, start_date = ?,
                    end_date = ?, amount = ?, status = ? WHERE id = ?',
            [$clean['supplier_id'], $clean['department_id'], $clean['title'], $clean['start_date'],
             $clean['end_date'], $clean['amount'], $clean['status'], $id]
        );
        $updated = fetch_contract($id, $user);
        $updated['renewals'] = fetch_renewals_for([$id])[$id] ?? [];
        json_out($updated);

    case 'DELETE':
        require_officer($user);
        if ($id === null) json_out(['error' => 'Missing id'], 400);
        $current = fetch_contract($id, $user);
        if (!$current) json_out(['error' => 'Contract not found'], 404);
        run('DELETE FROM contracts WHERE id = ?', [$id]);   // its renewals are deleted with it (ON DELETE CASCADE)
        json_out(['ok' => true, 'deleted_renewals' => $current['renewals_count']]);

    default:
        header('Allow: GET, POST, PUT, DELETE');
        json_out(['error' => 'Method not allowed'], 405);
}
