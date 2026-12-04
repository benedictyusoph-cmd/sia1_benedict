<?php
// Suppliers: /api/suppliers.php        (procurement officer only, every method)
//   GET                  -> list  (?q=search &service_type= &page= &per_page=)
//   GET    ?id=          -> one supplier
//   POST   {name, service_type, contact_person, contact_number, email} -> create (201)
//   PUT    ?id= {fields} -> update (send only what changes)
//   DELETE ?id=          -> delete (409 while the supplier still has contracts)
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

$user = require_login();
require_officer($user);   // department heads get 403 on every method, including GET

const SUPPLIER_FIELDS = ['name', 'service_type', 'contact_person', 'contact_number', 'email'];
const SUPPLIER_SELECT = 'SELECT s.id, s.name, s.service_type, s.contact_person, s.contact_number, s.email,
        (SELECT COUNT(*) FROM contracts c WHERE c.supplier_id = s.id) AS contracts_count
    FROM suppliers s';

function format_supplier(array $r): array {
    return [
        'id'              => (int)$r['id'],
        'name'            => $r['name'],
        'service_type'    => $r['service_type'],
        'contact_person'  => $r['contact_person'],
        'contact_number'  => $r['contact_number'],
        'email'           => $r['email'],
        'contracts_count' => (int)$r['contracts_count'],
    ];
}

function fetch_supplier(int $id): ?array {
    $row = run(SUPPLIER_SELECT . ' WHERE s.id = ?', [$id])->fetch();
    return $row ? format_supplier($row) : null;
}

$method = $_SERVER['REQUEST_METHOD'];
$id = id_param();

switch ($method) {
    case 'GET':
        if ($id !== null) {
            $s = fetch_supplier($id);
            if (!$s) json_out(['error' => 'Supplier not found'], 404);
            json_out($s);
        }

        $where = ' WHERE 1 = 1';
        $params = [];
        $q = query_str('q');
        if ($q !== '') {
            $like = '%' . addcslashes($q, '%_\\') . '%';
            $where .= ' AND (s.name LIKE ? OR s.contact_person LIKE ? OR s.email LIKE ?)';
            array_push($params, $like, $like, $like);
        }
        $type = query_str('service_type');
        if ($type !== '') {
            if (!in_array($type, SERVICE_TYPES, true)) json_out(['error' => 'Invalid service_type'], 400);
            $where .= ' AND s.service_type = ?';
            $params[] = $type;
        }

        [$page, $per, $offset] = page_params();
        $total = (int)run('SELECT COUNT(*) FROM suppliers s' . $where, $params)->fetchColumn();
        $rows = run(
            SUPPLIER_SELECT . $where . ' ORDER BY s.name ASC, s.id ASC LIMIT ? OFFSET ?',
            array_merge($params, [$per, $offset])
        )->fetchAll();

        json_out(['data' => array_map('format_supplier', $rows), 'meta' => page_meta($page, $per, $total)]);

    case 'POST':
        [$clean, $errors] = validate_supplier(json_in());
        if ($errors) fail_validation($errors);
        run(
            'INSERT INTO suppliers (name, service_type, contact_person, contact_number, email) VALUES (?, ?, ?, ?, ?)',
            [$clean['name'], $clean['service_type'], $clean['contact_person'], $clean['contact_number'], $clean['email']]
        );
        json_out(fetch_supplier((int)db()->lastInsertId()), 201);

    case 'PUT':
        if ($id === null) json_out(['error' => 'Missing id'], 400);
        $current = fetch_supplier($id);
        if (!$current) json_out(['error' => 'Supplier not found'], 404);

        $base = array_intersect_key($current, array_flip(SUPPLIER_FIELDS));
        $sent = array_intersect_key(json_in(), array_flip(SUPPLIER_FIELDS));
        [$clean, $errors] = validate_supplier(array_merge($base, $sent));
        if ($errors) fail_validation($errors);

        run(
            'UPDATE suppliers SET name = ?, service_type = ?, contact_person = ?, contact_number = ?, email = ? WHERE id = ?',
            [$clean['name'], $clean['service_type'], $clean['contact_person'], $clean['contact_number'], $clean['email'], $id]
        );
        json_out(fetch_supplier($id));

    case 'DELETE':
        if ($id === null) json_out(['error' => 'Missing id'], 400);
        if (!fetch_supplier($id)) json_out(['error' => 'Supplier not found'], 404);

        // RULE: a supplier that still has contracts cannot be deleted.
        $count = supplier_contract_count($id);
        if ($count > 0) {
            json_out(['error' => 'Cannot delete: this supplier still has contracts', 'contracts_count' => $count], 409);
        }
        try {
            run('DELETE FROM suppliers WHERE id = ?', [$id]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {   // a contract was added a moment ago: the foreign key blocked the delete
                json_out(['error' => 'Cannot delete: this supplier still has contracts'], 409);
            }
            throw $e;
        }
        json_out(['ok' => true]);

    default:
        header('Allow: GET, POST, PUT, DELETE');
        json_out(['error' => 'Method not allowed'], 405);
}
