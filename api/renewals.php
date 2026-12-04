<?php
// Renewals: /api/renewals.php
//   GET                  -> list renewals you may see (?contract_id= &page= &per_page=), newest first
//   GET    ?id=          -> one renewal
//   POST   {contract_id, new_end_date, amount, renewed_on?, remarks?} -> renew a contract (officer only, 201)
//   PUT    ?id= {renewed_on, new_end_date, amount, remarks} -> correct a renewal (officer only)
//   DELETE ?id=          -> remove the LATEST renewal of a contract (officer only)
//
// A department head can read the renewal history of their own department's contracts only.
//
// RULE: new_end_date must be later than the contract's current end_date (422 otherwise).
//       When a renewal is accepted, PHP moves the contract's end_date to new_end_date.
//       previous_end_date is copied from the contract by the server; the client cannot set it.
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

$user = require_login();

const RENEWAL_FIELDS = ['renewed_on', 'new_end_date', 'amount', 'remarks'];

$method = $_SERVER['REQUEST_METHOD'];
$id = id_param();

switch ($method) {
    case 'GET':
        sync_expired_contracts();

        if ($id !== null) {
            $r = fetch_renewal($id, $user);
            if (!$r) json_out(['error' => 'Renewal not found'], 404);
            json_out($r);
        }

        [$scopeSql, $scopeParams] = contract_scope($user);
        $where = ' WHERE 1 = 1' . $scopeSql;
        $params = $scopeParams;

        $contractId = id_param('contract_id');
        if ($contractId !== null) {
            if (!fetch_contract($contractId, $user)) json_out(['error' => 'Contract not found'], 404);
            $where .= ' AND r.contract_id = ?';
            $params[] = $contractId;
        }

        [$page, $per, $offset] = page_params();
        $total = (int)run(
            'SELECT COUNT(*) FROM renewals r JOIN contracts c ON c.id = r.contract_id' . $where,
            $params
        )->fetchColumn();
        $rows = run(
            'SELECT r.id, r.contract_id, r.renewed_on, r.previous_end_date, r.new_end_date, r.amount, r.remarks
             FROM renewals r JOIN contracts c ON c.id = r.contract_id' . $where . '
             ORDER BY r.renewed_on DESC, r.id DESC LIMIT ? OFFSET ?',
            array_merge($params, [$per, $offset])
        )->fetchAll();

        json_out(['data' => array_map('format_renewal', $rows), 'meta' => page_meta($page, $per, $total)]);

    case 'POST':
        require_officer($user);
        $in = json_in();

        $contractId = to_int($in['contract_id'] ?? null);
        [$clean, $errors] = validate_renewal($in);
        if ($contractId === null) $errors['contract_id'] = 'is required';
        if ($errors) fail_validation($errors);

        $pdo = db();
        $pdo->beginTransaction();
        try {
            // Lock the contract row so two renewals at the same moment cannot both pass the date rule.
            $contract = run('SELECT id, end_date, status FROM contracts WHERE id = ? FOR UPDATE', [$contractId])->fetch();
            if (!$contract) {
                $pdo->rollBack();
                json_out(['error' => 'Contract not found'], 404);
            }
            if ($contract['status'] === 'terminated') {
                $pdo->rollBack();
                json_out(['error' => 'A terminated contract cannot be renewed'], 409);
            }

            $previousEnd = $contract['end_date'];
            $ruleErrors = [];
            rule_renewal_date($clean['new_end_date'], $previousEnd, $ruleErrors);   // RULE: new_end_date > current end_date
            if ($ruleErrors) {
                $pdo->rollBack();
                fail_validation($ruleErrors);
            }

            run(
                'INSERT INTO renewals (contract_id, renewed_on, previous_end_date, new_end_date, amount, remarks)
                 VALUES (?, ?, ?, ?, ?, ?)',
                [$contractId, $clean['renewed_on'], $previousEnd, $clean['new_end_date'], $clean['amount'], $clean['remarks']]
            );
            $newId = (int)$pdo->lastInsertId();

            // The accepted renewal moves the contract's end_date. An expired contract becomes active again.
            run(
                "UPDATE contracts SET end_date = ?, status = CASE WHEN status = 'expired' THEN 'active' ELSE status END WHERE id = ?",
                [$clean['new_end_date'], $contractId]
            );
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

        $out = fetch_renewal($newId, $user);
        $out['contract'] = fetch_contract($contractId, $user);
        json_out($out, 201);

    case 'PUT':
        require_officer($user);
        if ($id === null) json_out(['error' => 'Missing id'], 400);
        $current = fetch_renewal($id, $user);
        if (!$current) json_out(['error' => 'Renewal not found'], 404);

        $base = array_intersect_key($current, array_flip(RENEWAL_FIELDS));
        $sent = array_intersect_key(json_in(), array_flip(RENEWAL_FIELDS));
        [$clean, $errors] = validate_renewal(array_merge($base, $sent));
        if ($errors) fail_validation($errors);

        $pdo = db();
        $pdo->beginTransaction();
        try {
            run('SELECT id FROM contracts WHERE id = ? FOR UPDATE', [$current['contract_id']]);
            $changesEnd = $clean['new_end_date'] !== $current['new_end_date'];

            if ($changesEnd) {
                // Changing an end date is only allowed on the newest renewal, otherwise the history would not add up.
                $latestId = (int)run('SELECT MAX(id) FROM renewals WHERE contract_id = ?', [$current['contract_id']])->fetchColumn();
                if ($latestId !== $id) {
                    $pdo->rollBack();
                    json_out(['error' => 'Only the latest renewal of a contract can change its new_end_date'], 409);
                }
                $ruleErrors = [];
                rule_renewal_date($clean['new_end_date'], $current['previous_end_date'], $ruleErrors);   // RULE again
                if ($ruleErrors) {
                    $pdo->rollBack();
                    fail_validation($ruleErrors);
                }
            }

            run(
                'UPDATE renewals SET renewed_on = ?, new_end_date = ?, amount = ?, remarks = ? WHERE id = ?',
                [$clean['renewed_on'], $clean['new_end_date'], $clean['amount'], $clean['remarks'], $id]
            );
            if ($changesEnd) {
                run('UPDATE contracts SET end_date = ? WHERE id = ?', [$clean['new_end_date'], $current['contract_id']]);
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

        $out = fetch_renewal($id, $user);
        $out['contract'] = fetch_contract($current['contract_id'], $user);
        json_out($out);

    case 'DELETE':
        require_officer($user);
        if ($id === null) json_out(['error' => 'Missing id'], 400);
        $current = fetch_renewal($id, $user);
        if (!$current) json_out(['error' => 'Renewal not found'], 404);

        $pdo = db();
        $pdo->beginTransaction();
        try {
            $contract = run('SELECT id, end_date FROM contracts WHERE id = ? FOR UPDATE', [$current['contract_id']])->fetch();
            $latestId = (int)run('SELECT MAX(id) FROM renewals WHERE contract_id = ?', [$current['contract_id']])->fetchColumn();
            if ($latestId !== $id) {
                $pdo->rollBack();
                json_out(['error' => 'Only the latest renewal of a contract can be deleted'], 409);
            }
            run('DELETE FROM renewals WHERE id = ?', [$id]);
            // Undo the extension, but only if the contract still ends where this renewal put it.
            if ($contract && $contract['end_date'] === $current['new_end_date']) {
                run('UPDATE contracts SET end_date = ? WHERE id = ?', [$current['previous_end_date'], $current['contract_id']]);
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

        json_out(['ok' => true, 'contract' => fetch_contract($current['contract_id'], $user)]);

    default:
        header('Allow: GET, POST, PUT, DELETE');
        json_out(['error' => 'Method not allowed'], 405);
}
