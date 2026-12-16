<?php
// Staff panel endpoints. Every one checks the signed-in role on the server.

function staff_out(array $s): array
{
    return ['id' => (int) $s['id'], 'username' => $s['username'], 'name' => $s['name'], 'role' => $s['role']];
}

function admin_login(array $in): array
{
    $username = strtolower(str_in($in, 'username', 64));
    $password = is_string($in['password'] ?? null) ? $in['password'] : '';
    rate_limit('login-ip:' . client_ip(), 30, 900);
    rate_limit('login:' . $username, 10, 900);
    $row = q('SELECT * FROM staff WHERE username = ? AND active = 1', [$username])->fetch();
    if (!$row || !password_verify($password, $row['pass_hash'])) fail('Wrong username or password.', 401);
    q('DELETE FROM rate_limits WHERE k = ?', ['login:' . $username]);
    start_session('staff', (string) $row['id']);
    return ['staff' => staff_out($row)];
}

function admin_data(): array
{
    require_staff();
    purge_expired_holds();
    $from = gmdate('Y-m-d', time() - 400 * 86400);
    $bookings = array_map('booking_out', q('SELECT * FROM bookings WHERE date >= ? ORDER BY date, start_h', [$from])->fetchAll());
    $customers = q('SELECT id, name, phone, email FROM customers ORDER BY created_at DESC')->fetchAll();
    $adjustments = array_map(fn ($a) => [
        'id' => 'adj-' . $a['id'], 'customerId' => $a['customer_id'], 'ref' => '—', 'delta' => (float) $a['delta'],
        'reason' => $a['reason'], 'by' => $a['by_name'], 'at' => (int) $a['at'],
    ], q('SELECT * FROM adjustments')->fetchAll());
    $holds = array_map(function ($h) {
        $hours = [];
        for ($x = (float) $h['start_h']; $x < (float) $h['start_h'] + (float) $h['duration']; $x += 0.5) $hours[] = $x;
        return ['date' => $h['date'], 'courtId' => (int) $h['court_id'], 'hours' => $hours, 'expiresAt' => (int) $h['expires_at']];
    }, q('SELECT * FROM holds')->fetchAll());
    return ['settings' => booking_settings(), 'bookings' => $bookings, 'customers' => $customers, 'adjustments' => $adjustments, 'holds' => $holds];
}

function admin_create_entry(array $in): array
{
    $staff = require_staff();
    $slot = read_slot($in);
    $duration = (float) ($in['duration'] ?? 0);
    check_range($slot['start'], $duration);
    $block = str_in($in, 'type', 10) === 'block';

    $name = str_in($in, 'name', 120);
    $phone = null;
    $method = 'reception';
    if ($block) {
        $name = str_in($in, 'note', 120) ?: 'Maintenance';
    } else {
        $phone = normalize_phone(str_in($in, 'phone', 32));
        if (strlen($name) < 2 || !$phone) fail('Enter a name and a mobile number like 0300 1234567.');
        $method = str_in($in, 'method', 12);
        if (!in_array($method, ['reception', 'bank', 'online'], true)) fail('Choose a payment method.');
    }

    $ref = tx(function () use ($slot, $duration, $block, $name, $phone, $method) {
        purge_expired_holds();
        $settings = booking_settings();
        $customerId = null;
        $items = [];
        $total = 0;
        if (!$block) {
            [$customer] = customer_for_phone($phone, $name, '');
            $customerId = $customer['id'];
            $price = quote($settings, $slot['start'], $duration);
            $items = $price['items'];
            $total = $price['total'];
        }
        $ref = next_ref($block ? 'PG-BL-' : 'PG-BK-');
        q('INSERT INTO bookings (ref, customer_id, name, date, court_id, start_h, duration, items, total, status, source, pay_method, pay_status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [$ref, $customerId, $name, $slot['date'], $slot['courtId'], $slot['start'], $duration, json_encode($items), $total,
           $block ? 'blocked' : 'confirmed', $block ? 'block' : 'walkin', $method, 'unpaid', now_ms()]);
        lock_slots($slot['date'], $slot['courtId'], $slot['start'], $duration, $ref, null);
        return $ref;
    });
    audit($staff, $block ? 'block created' : 'walk-in created', $ref);
    return ['ref' => $ref];
}

function admin_update_booking(string $ref, array $in): array
{
    $staff = require_staff();
    $status = isset($in['status']) ? str_in($in, 'status', 12) : null;
    $pay = is_array($in['payment'] ?? null) ? $in['payment'] : [];
    if ($status !== null && !in_array($status, ['pending', 'confirmed', 'completed', 'cancelled', 'noshow'], true)) fail('Unknown booking status.');
    if (isset($pay['status']) && !in_array($pay['status'], ['unpaid', 'partial', 'paid', 'failed', 'refunded'], true)) fail('Unknown payment status.');
    if (isset($pay['method']) && !in_array($pay['method'], ['reception', 'bank', 'online'], true)) fail('Unknown payment method.');

    $before = tx(function () use ($ref, $status, $pay) {
        purge_expired_holds();
        $row = find_booking($ref, true);
        if ($row['status'] === 'blocked' && $status !== null && $status !== 'cancelled') fail('A maintenance block can only be removed.');
        $next = $status ?? $row['status'];
        if ($next === 'cancelled' && $row['status'] !== 'cancelled') q('DELETE FROM slot_locks WHERE booking_ref = ?', [$ref]);
        if ($next !== 'cancelled' && $row['status'] === 'cancelled') {
            // restoring takes the slot again, which fails if somebody else has it by now
            lock_slots($row['date'], (int) $row['court_id'], (float) $row['start_h'], (float) $row['duration'], $ref, null);
            $free = hours_in(json_decode($row['items'], true) ?: [], true);
            if ($free > 0) {
                q('SELECT id FROM customers WHERE id = ? FOR UPDATE', [$row['customer_id']]);
                if (balance_of($row['customer_id']) < booking_settings()['pointsTarget'] * $free) fail('The player no longer has the points for this free hour.');
            }
        }
        q('UPDATE bookings SET status = ?, pay_status = ?, pay_method = ?, pay_amount = ?, pay_reference = ? WHERE ref = ?', [
            $next, $pay['status'] ?? $row['pay_status'], $pay['method'] ?? $row['pay_method'],
            array_key_exists('amount', $pay) ? max(0, (int) $pay['amount']) : (int) $row['pay_amount'],
            array_key_exists('reference', $pay) ? str_in($pay, 'reference') : $row['pay_reference'], $ref,
        ]);
        return $row;
    });

    if ($status !== null && $status !== $before['status'] && in_array($status, ['confirmed', 'cancelled', 'completed'], true)) notify($status, $ref);
    if (($pay['status'] ?? null) === 'paid' && $before['pay_status'] !== 'paid') notify('paid', $ref);
    audit($staff, 'booking updated', $ref . ' ' . json_encode(array_filter(['status' => $status, 'payment' => $pay ?: null]), JSON_UNESCAPED_UNICODE));
    return ['booking' => booking_out(find_booking($ref))];
}

function admin_adjust_points(array $in): array
{
    $staff = require_staff(['owner', 'manager']);
    $id = str_in($in, 'customerId', 12);
    $delta = $in['delta'] ?? null;
    $reason = str_in($in, 'reason', 255);
    if (!is_numeric($delta) || (int) $delta != $delta || (int) $delta === 0 || abs((int) $delta) > 1000) fail('Enter a whole number of points.');
    if ($reason === '') fail('Please give a reason.');
    tx(function () use ($id, $delta, $reason, $staff) {
        if (!q('SELECT id FROM customers WHERE id = ? FOR UPDATE', [$id])->fetchColumn()) fail('Customer not found.', 404);
        if (balance_of($id) + (int) $delta < 0) fail('The balance cannot go below zero.');
        q('INSERT INTO adjustments (customer_id, delta, reason, by_name, at) VALUES (?, ?, ?, ?, ?)', [$id, (int) $delta, $reason, $staff['name'], now_ms()]);
    });
    audit($staff, 'points adjusted', "$id $delta: $reason");
    return ['ok' => true];
}

function admin_save_settings(array $in): array
{
    $staff = require_staff(['owner', 'manager']);
    $next = booking_settings();
    foreach ($next['rates'] as $i => $rate) {
        foreach (is_array($in['rates'] ?? null) ? $in['rates'] : [] as $sent) {
            if (($sent['id'] ?? '') === $rate['id']) {
                if (!is_numeric($sent['price'] ?? null) || $sent['price'] < 0 || $sent['price'] > 1000000) fail('Enter a valid price.');
                $next['rates'][$i]['price'] = (int) $sent['price'];
            }
        }
    }
    foreach (['windowDays' => [1, 365], 'holdMinutes' => [1, 120], 'cutoffHours' => [0, 720]] as $key => [$min, $max]) {
        if (isset($in[$key])) $next[$key] = min($max, max($min, (int) $in[$key]));
    }
    if (isset($in['redeemOffPeakOnly'])) $next['redeemOffPeakOnly'] = (bool) $in['redeemOffPeakOnly'];
    save_setting('booking', $next);
    audit($staff, 'settings changed', json_encode(['prices' => array_column($next['rates'], 'price', 'id'), 'windowDays' => $next['windowDays'], 'holdMinutes' => $next['holdMinutes'], 'cutoffHours' => $next['cutoffHours']]));
    return ['settings' => $next];
}

function check_new_password($password): string
{
    if (!is_string($password) || strlen($password) < 10) fail('Use a password of at least 10 characters.');
    return password_hash($password, PASSWORD_DEFAULT);
}

function admin_change_password(array $in): array
{
    $staff = require_staff();
    rate_limit('password:' . $staff['id'], 10, 900);
    $hash = q('SELECT pass_hash FROM staff WHERE id = ?', [$staff['id']])->fetchColumn();
    if (!password_verify(is_string($in['current'] ?? null) ? $in['current'] : '', $hash)) fail('Your current password is not right.');
    q('UPDATE staff SET pass_hash = ? WHERE id = ?', [check_new_password($in['next'] ?? null), $staff['id']]);
    q("DELETE FROM sessions WHERE kind = 'staff' AND subject = ?", [(string) $staff['id']]);
    start_session('staff', (string) $staff['id']);
    audit($staff, 'password changed');
    return ['ok' => true];
}

function admin_staff_list(): array
{
    require_staff(['owner']);
    return ['staff' => array_map(fn ($s) => staff_out($s) + ['active' => (bool) $s['active']], q('SELECT * FROM staff ORDER BY id')->fetchAll())];
}

function admin_staff_save(array $in): array
{
    $me = require_staff(['owner']);
    $role = str_in($in, 'role', 20);
    if (!in_array($role, ROLES, true)) fail('Choose a role.');
    $name = str_in($in, 'name', 120);
    if ($name === '') fail('Enter the staff member’s name.');
    $id = (int) ($in['id'] ?? 0);
    if ($id) {
        $active = !empty($in['active']);
        if ($id === (int) $me['id'] && ($role !== 'owner' || !$active)) fail('You cannot remove your own owner access.');
        if (!q('SELECT id FROM staff WHERE id = ?', [$id])->fetchColumn()) fail('Staff member not found.', 404);
        q('UPDATE staff SET name = ?, role = ?, active = ? WHERE id = ?', [$name, $role, $active ? 1 : 0, $id]);
        if (($in['password'] ?? '') !== '') {
            q('UPDATE staff SET pass_hash = ? WHERE id = ?', [check_new_password($in['password']), $id]);
            if ($id !== (int) $me['id']) q("DELETE FROM sessions WHERE kind = 'staff' AND subject = ?", [(string) $id]);
        }
        if (!$active) q("DELETE FROM sessions WHERE kind = 'staff' AND subject = ?", [(string) $id]);
        audit($me, 'staff updated', "$name ($role)" . ($active ? '' : ', disabled'));
    } else {
        $username = strtolower(str_in($in, 'username', 64));
        if (!preg_match('/^[a-z0-9._-]{3,64}$/', $username)) fail('Usernames use 3 or more letters, numbers, dots or dashes.');
        if (q('SELECT 1 FROM staff WHERE username = ?', [$username])->fetchColumn()) fail('That username is taken.');
        q('INSERT INTO staff (username, name, role, pass_hash, created_at) VALUES (?, ?, ?, ?, ?)', [$username, $name, $role, check_new_password($in['password'] ?? null), now_ms()]);
        audit($me, 'staff added', "$name ($role)");
    }
    return admin_staff_list();
}

function admin_activity(): array
{
    require_staff(['owner', 'manager']);
    return ['rows' => q('SELECT id, at, staff_name AS staff, action, details FROM audit ORDER BY id DESC LIMIT 300')->fetchAll()];
}

function admin_mail(): array
{
    $staff = require_staff(['owner', 'manager']);
    $m = mail_settings();
    return [
        'settings' => $staff['role'] === 'owner' ? ['enabled' => (bool) $m['enabled'], 'host' => $m['host'], 'port' => (int) $m['port'], 'user' => $m['user'], 'alertTo' => $m['alertTo'], 'hasPassword' => $m['pass'] !== ''] : null,
        'rows' => q('SELECT id, at, to_addr AS `to`, subject, status, error, attempts FROM mail_log ORDER BY id DESC LIMIT 200')->fetchAll(),
    ];
}

function admin_mail_save(array $in): array
{
    $staff = require_staff(['owner']);
    $m = mail_settings();
    $m['enabled'] = !empty($in['enabled']);
    $m['host'] = str_in($in, 'host') ?: 'smtp.hostinger.com';
    $m['port'] = (int) ($in['port'] ?? 465);
    $m['user'] = str_in($in, 'user');
    $m['alertTo'] = str_in($in, 'alertTo');
    if (!in_array($m['port'], [465, 587], true)) fail('Use port 465 or 587.');
    if (!preg_match('/^[a-z0-9.-]+$/i', $m['host'])) fail('Enter a valid mail server name.');
    if ($m['enabled'] && !filter_var($m['user'], FILTER_VALIDATE_EMAIL)) fail('Enter the full email address of the mailbox.');
    if ($m['alertTo'] !== '' && !filter_var($m['alertTo'], FILTER_VALIDATE_EMAIL)) fail('Enter a valid address for booking alerts.');
    if (is_string($in['password'] ?? null) && $in['password'] !== '') $m['pass'] = seal($in['password']);
    if ($m['enabled'] && $m['pass'] === '') fail('Enter the mailbox password.');
    save_setting('mail', $m);
    audit($staff, 'email settings changed', $m['enabled'] ? 'on' : 'off');
    return admin_mail();
}

function admin_mail_test(): array
{
    require_staff(['owner']);
    $m = mail_settings();
    $to = $m['alertTo'] ?: $m['user'];
    try {
        smtp_send($m, $to, 'Padel Greens test email', 'If you can read this, booking emails are working.');
    } catch (Throwable $e) {
        fail($e->getMessage());
    }
    return ['sentTo' => $to];
}

function admin_mail_retry(int $id): array
{
    require_staff(['owner', 'manager']);
    q("UPDATE mail_log SET status = 'queued', attempts = 0, error = '' WHERE id = ? AND status <> 'sent'", [$id]);
    flush_mail(5);
    return admin_mail();
}

function admin_backup(): array
{
    $staff = require_staff(['owner']);
    audit($staff, 'backup downloaded');
    return [
        'createdAt' => gmdate('c'),
        'settings' => booking_settings(),
        'customers' => q('SELECT * FROM customers')->fetchAll(),
        'bookings' => array_map('booking_out', q('SELECT * FROM bookings')->fetchAll()),
        'adjustments' => q('SELECT * FROM adjustments')->fetchAll(),
        'activity' => q('SELECT * FROM audit')->fetchAll(),
    ];
}
