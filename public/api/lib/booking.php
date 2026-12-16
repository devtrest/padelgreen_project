<?php
// Booking and rewards rules. Prices and availability are decided here, never by the browser.

function business_today(): string
{
    return gmdate('Y-m-d', time() + PKT - 3 * 3600);
}

function slot_time(string $date, float $hour): int
{
    return (int) (strtotime($date . ' 00:00:00 UTC') + $hour * 3600 - PKT);
}

function hour_label(float $h): string
{
    $whole = (int) floor($h);
    return (($whole % 12) ?: 12) . ':' . (fmod($h, 1.0) ? '30' : '00') . ' ' . ($whole % 24 < 12 ? 'AM' : 'PM');
}

function when_label(array $b): string
{
    $day = strtotime($b['date'] . ' 00:00:00 UTC') + ($b['start'] >= 24 ? 86400 : 0);
    return gmdate('D j M', $day) . ', ' . hour_label($b['start']) . ' to ' . hour_label($b['start'] + $b['duration']);
}

function normalize_phone(string $value): ?string
{
    $digits = preg_replace('/\D/', '', $value);
    $digits = preg_replace('/^0092/', '0', $digits);
    $digits = preg_replace('/^92/', '0', $digits);
    return preg_match('/^03\d{9}$/', $digits) ? $digits : null;
}

function read_slot(array $in): array
{
    $date = str_in($in, 'date', 10);
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) fail('Choose a valid date.');
    $court = (int) ($in['courtId'] ?? 0);
    if (!in_array($court, [1, 2], true)) fail('Choose a court.');
    if (!is_numeric($in['start'] ?? null)) fail('Choose a start time.');
    return ['date' => $date, 'courtId' => $court, 'start' => (float) $in['start']];
}

function check_range(float $start, float $duration): void
{
    if (fmod($start * 2, 1.0) != 0 || fmod($duration * 2, 1.0) != 0) fail('Times are booked in half hours.');
    if ($duration < MIN_DURATION) fail('The minimum booking is 1 hour.');
    if ($duration > MAX_DURATION) fail('One booking can be up to 4 hours.');
    if ($start < OPEN_H || $start + $duration > CLOSE_H) fail('That time is outside opening hours.');
}

function check_public_window(string $date, float $start, array $settings): void
{
    $today = business_today();
    $last = gmdate('Y-m-d', strtotime($today . ' 00:00:00 UTC') + ($settings['windowDays'] - 1) * 86400);
    if ($date < $today || $date > $last) fail('That date is not open for booking.');
    if (slot_time($date, $start) <= time()) fail('That time has already started. Please choose another.', 409);
}

function rate_at(array $settings, float $h): int
{
    foreach ($settings['rates'] as $r) {
        if ($h >= $r['from'] && $h < $r['to']) return (int) $r['price'];
    }
    fail('No price is set for that hour.', 500);
    return 0;
}

function quote(array $settings, float $start, float $duration, bool $redeem = false): array
{
    $top = max(array_column($settings['rates'], 'price'));
    $halves = [];
    $eligible = [];
    for ($h = $start; $h < $start + $duration; $h += 0.5) {
        $rate = rate_at($settings, $h);
        if (!$settings['redeemOffPeakOnly'] || $rate < $top) $eligible[] = count($halves);
        $halves[] = ['h' => $h, 'hours' => 0.5, 'rate' => $rate, 'free' => false];
    }
    $canRedeem = count($eligible) >= 2;
    if ($redeem && $canRedeem) {
        $halves[$eligible[0]]['free'] = true;
        $halves[$eligible[1]]['free'] = true;
    }
    $lines = [];
    foreach ($halves as $half) {
        $i = count($lines) - 1;
        if ($i >= 0 && $lines[$i]['hours'] < 1 && $lines[$i]['rate'] === $half['rate'] && $lines[$i]['free'] === $half['free']) $lines[$i]['hours'] += 0.5;
        else $lines[] = $half;
    }
    $items = [];
    $total = 0;
    foreach ($lines as $l) {
        $price = (int) round($l['rate'] * $l['hours']);
        $items[] = ['h' => $l['h'], 'hours' => $l['hours'], 'price' => $price, 'free' => $l['free']];
        if (!$l['free']) $total += $price;
    }
    return ['items' => $items, 'total' => $total, 'canRedeem' => $canRedeem];
}

function hours_in(array $items, bool $free): float
{
    $sum = 0.0;
    foreach ($items as $i) {
        if (!empty($i['free']) === $free) $sum += (float) ($i['hours'] ?? 1);
    }
    return $sum;
}

// The shape the website already works with.
function booking_out(array $row): array
{
    return [
        'ref' => $row['ref'],
        'customerId' => $row['customer_id'],
        'name' => $row['name'],
        'date' => $row['date'],
        'courtId' => (int) $row['court_id'],
        'start' => (float) $row['start_h'],
        'duration' => (float) $row['duration'],
        'items' => json_decode($row['items'], true) ?: [],
        'total' => (int) $row['total'],
        'status' => $row['status'],
        'source' => $row['source'],
        'payment' => ['method' => $row['pay_method'], 'status' => $row['pay_status'], 'amount' => (int) $row['pay_amount'], 'reference' => $row['pay_reference']],
        'createdAt' => (int) $row['created_at'],
    ];
}

function find_booking(string $ref, bool $lock = false): array
{
    $row = q('SELECT * FROM bookings WHERE ref = ?' . ($lock ? ' FOR UPDATE' : ''), [$ref])->fetch();
    if (!$row) fail('Booking not found.', 404);
    return $row;
}

function purge_expired_holds(): void
{
    $ids = q('SELECT id FROM holds WHERE expires_at <= ?', [now_ms()])->fetchAll(PDO::FETCH_COLUMN);
    foreach ($ids as $id) {
        q('DELETE FROM slot_locks WHERE hold_id = ?', [$id]);
        q('DELETE FROM holds WHERE id = ?', [$id]);
    }
}

function lock_slots(string $date, int $court, float $start, float $duration, ?string $ref, ?string $holdId): void
{
    for ($s = (int) ($start * 2); $s < (int) (($start + $duration) * 2); $s++) {
        try {
            q('INSERT INTO slot_locks (date, court_id, slot, booking_ref, hold_id) VALUES (?, ?, ?, ?, ?)', [$date, $court, $s, $ref, $holdId]);
        } catch (PDOException $e) {
            if (($e->errorInfo[1] ?? 0) === 1062) fail('That time was just taken. Please choose another.', 409);
            throw $e;
        }
    }
}

function next_ref(string $prefix): string
{
    q('INSERT INTO ref_seq () VALUES ()');
    return $prefix . db()->lastInsertId();
}

function random_code(int $n): string
{
    $letters = 'ACDEFGHJKLMNPQRTUVWXY2346789';
    $out = '';
    for ($i = 0; $i < $n; $i++) $out .= $letters[random_int(0, strlen($letters) - 1)];
    return $out;
}

function balance_of(string $customerId): float
{
    $target = booking_settings()['pointsTarget'];
    $sum = (float) q('SELECT COALESCE(SUM(delta), 0) FROM adjustments WHERE customer_id = ?', [$customerId])->fetchColumn();
    foreach (q('SELECT items, status, pay_status FROM bookings WHERE customer_id = ?', [$customerId]) as $b) {
        $items = json_decode($b['items'], true) ?: [];
        if ($b['status'] === 'completed' && $b['pay_status'] === 'paid') $sum += hours_in($items, false);
        if ($b['status'] !== 'cancelled') $sum -= $target * hours_in($items, true);
    }
    return $sum;
}

function verified_customer(string $phone, string $rewardsId): ?array
{
    $number = normalize_phone($phone);
    $id = strtoupper(trim($rewardsId));
    if (!$number || $id === '') return null;
    $row = q('SELECT * FROM customers WHERE phone = ? AND id = ?', [$number, $id])->fetch();
    return $row ?: null;
}

// Returns [customer row, true when the customer was created just now]
function customer_for_phone(string $phone, string $name, string $email): array
{
    $row = q('SELECT * FROM customers WHERE phone = ? FOR UPDATE', [$phone])->fetch();
    if ($row) return [$row, false];
    do {
        $id = 'PG-' . random_code(6);
    } while (q('SELECT 1 FROM customers WHERE id = ?', [$id])->fetchColumn());
    q('INSERT INTO customers (id, name, phone, email, created_at) VALUES (?, ?, ?, ?, ?)', [$id, $name, $phone, $email, now_ms()]);
    return [['id' => $id, 'name' => $name, 'phone' => $phone, 'email' => $email], true];
}

function create_hold(array $in): array
{
    $slot = read_slot($in);
    $duration = (float) ($in['duration'] ?? 0);
    check_range($slot['start'], $duration);
    $settings = booking_settings();
    check_public_window($slot['date'], $slot['start'], $settings);
    $previous = str_in($in, 'replaces', 32);
    rate_limit('hold:' . client_ip(), 60, 600);

    return tx(function () use ($slot, $duration, $settings, $previous) {
        purge_expired_holds();
        if ($previous !== '') release_hold($previous);
        if ((int) q('SELECT COUNT(*) FROM holds WHERE ip = ?', [client_ip()])->fetchColumn() >= 8) fail('Too many unfinished bookings from this connection. Please try again in a few minutes.', 429);
        $id = bin2hex(random_bytes(16));
        $expires = now_ms() + $settings['holdMinutes'] * 60000;
        q('INSERT INTO holds (id, date, court_id, start_h, duration, ip, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [$id, $slot['date'], $slot['courtId'], $slot['start'], $duration, client_ip(), $expires]);
        lock_slots($slot['date'], $slot['courtId'], $slot['start'], $duration, null, $id);
        return ['id' => $id, 'expiresAt' => $expires];
    });
}

function release_hold(string $id): void
{
    q('DELETE FROM slot_locks WHERE hold_id = ?', [$id]);
    q('DELETE FROM holds WHERE id = ?', [$id]);
}

function create_online_booking(array $in): array
{
    $contact = is_array($in['contact'] ?? null) ? $in['contact'] : [];
    $name = str_in($contact, 'name', 120);
    $phone = normalize_phone(str_in($contact, 'phone', 32));
    $email = str_in($contact, 'email', 190);
    if (strlen($name) < 2) fail('Please enter your full name.');
    if (!$phone) fail('Enter a mobile number like 0300 1234567.');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Please enter a valid email address.');
    $method = str_in($in, 'method', 12);
    if (!in_array($method, ['reception', 'bank'], true)) fail('Choose a payment method.');
    $holdId = str_in($in, 'holdId', 32);
    $rewardsId = str_in($in, 'rewardsId', 16);
    $redeem = !empty($in['redeem']);
    rate_limit('book:' . client_ip(), 20, 3600);
    if ($rewardsId !== '') rate_limit('verify:' . $phone, 10, 900);

    $settings = booking_settings();
    $token = bin2hex(random_bytes(24));

    return tx(function () use ($name, $phone, $email, $method, $holdId, $rewardsId, $redeem, $settings, $token) {
        $hold = q('SELECT * FROM holds WHERE id = ? FOR UPDATE', [$holdId])->fetch();
        if (!$hold || (int) $hold['expires_at'] <= now_ms()) fail('Your hold has expired. Please pick your time again.', 410);
        $start = (float) $hold['start_h'];
        $duration = (float) $hold['duration'];

        $verified = null;
        if ($rewardsId !== '') {
            $verified = verified_customer($phone, $rewardsId);
            if (!$verified) fail('That Rewards ID does not match this WhatsApp number. Correct it or leave it blank.');
        }
        [$customer, $isNew] = customer_for_phone($phone, $name, $email);

        if ((int) q("SELECT COUNT(*) FROM bookings WHERE customer_id = ? AND status = 'pending' AND date >= ?", [$customer['id'], business_today()])->fetchColumn() >= 6)
            fail('This number already has several bookings waiting for confirmation. Please message the club on WhatsApp.', 429);

        $price = quote($settings, $start, $duration, $redeem);
        if ($redeem) {
            if (!$verified) fail('Verify your Rewards ID before using a free hour.');
            if (!$price['canRedeem']) fail('Free hours can only be used in non-prime time.');
            if (balance_of($customer['id']) < $settings['pointsTarget']) fail('Not enough points for a free hour.');
        }

        $ref = next_ref('PG-BK-');
        q('INSERT INTO bookings (ref, customer_id, name, date, court_id, start_h, duration, items, total, status, source, pay_method, pay_status, token_hash, reveal_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [$ref, $customer['id'], $name, $hold['date'], $hold['court_id'], $start, $duration, json_encode($price['items']), $price['total'],
           'pending', 'online', $method, $price['total'] === 0 ? 'paid' : 'unpaid', hash('sha256', $token), ($isNew || $verified) ? 1 : 0, now_ms()]);
        $moved = q('UPDATE slot_locks SET booking_ref = ?, hold_id = NULL WHERE hold_id = ?', [$ref, $holdId])->rowCount();
        if ($moved !== (int) ($duration * 2)) fail('That time is no longer available.', 409);
        q('DELETE FROM holds WHERE id = ?', [$holdId]);
        return ['ref' => $ref, 'token' => $token];
    });
}

function reschedule_booking(string $ref, array $in, bool $staff, ?string $customerId = null): array
{
    $slot = read_slot($in);
    $settings = booking_settings();

    return tx(function () use ($ref, $slot, $settings, $staff, $customerId) {
        purge_expired_holds();
        $row = find_booking($ref, true);
        if (!$staff) {
            if ($row['customer_id'] !== $customerId) fail('Booking not found.', 404);
            assert_changeable($row, $settings);
            check_public_window($slot['date'], $slot['start'], $settings);
        }
        if ($row['status'] === 'cancelled') fail('A cancelled booking cannot be moved.');
        $duration = (float) $row['duration'];
        check_range($slot['start'], $duration);

        q('DELETE FROM slot_locks WHERE booking_ref = ?', [$ref]);
        lock_slots($slot['date'], $slot['courtId'], $slot['start'], $duration, $ref, null);

        $items = json_decode($row['items'], true) ?: [];
        $total = (int) $row['total'];
        $payStatus = $row['pay_status'];
        $payAmount = (int) $row['pay_amount'];
        if ($row['status'] !== 'blocked') {
            $hadFree = hours_in($items, true) > 0;
            $next = quote($settings, $slot['start'], $duration, $hadFree);
            if ($hadFree && !$next['canRedeem']) fail('The free hour can only be used in non-prime hours.');
            $paid = $payStatus === 'paid' ? $total : ($payStatus === 'partial' ? $payAmount : 0);
            $items = $next['items'];
            $total = $next['total'];
            if ($paid && $paid < $total) {
                $payStatus = 'partial';
                $payAmount = $paid;
            }
        }
        q('UPDATE bookings SET date = ?, court_id = ?, start_h = ?, items = ?, total = ?, pay_status = ?, pay_amount = ? WHERE ref = ?',
          [$slot['date'], $slot['courtId'], $slot['start'], json_encode($items), $total, $payStatus, $payAmount, $ref]);
        return booking_out(find_booking($ref));
    });
}

function assert_changeable(array $row, array $settings): void
{
    if (!in_array($row['status'], ['pending', 'confirmed'], true)) fail('This booking can no longer be changed.');
    if (slot_time($row['date'], (float) $row['start_h']) - time() < $settings['cutoffHours'] * 3600)
        fail("Changes are possible up to {$settings['cutoffHours']} hours before the game. Please contact the club.");
}

function cancel_own_booking(string $ref, string $customerId): array
{
    return tx(function () use ($ref, $customerId) {
        $row = find_booking($ref, true);
        if ($row['customer_id'] !== $customerId) fail('Booking not found.', 404);
        assert_changeable($row, booking_settings());
        q("UPDATE bookings SET status = 'cancelled' WHERE ref = ?", [$ref]);
        q('DELETE FROM slot_locks WHERE booking_ref = ?', [$ref]);
        return booking_out(find_booking($ref));
    });
}
