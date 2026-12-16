<?php
// Padel Greens API. All requests under /api/ come through this file.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/booking.php';
require __DIR__ . '/lib/auth.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/admin.php';
require __DIR__ . '/lib/setup.php';

date_default_timezone_set('UTC');
ini_set('display_errors', '0');
ini_set('serialize_precision', '-1');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$path = trim(preg_replace('#^/api(/index\.php)?#', '', $path), '/');

if ($path === 'setup') {
    setup_page($method);
    exit;
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function public_state(): array
{
    purge_expired_holds();
    $own = isset($_GET['hold']) && is_string($_GET['hold']) ? substr($_GET['hold'], 0, 32) : '';
    $today = business_today();
    // only when each court is taken: no names, references or prices
    $bookings = array_map(fn ($b) => [
        'date' => $b['date'], 'courtId' => (int) $b['court_id'], 'start' => (float) $b['start_h'], 'duration' => (float) $b['duration'], 'status' => 'confirmed',
    ], q("SELECT date, court_id, start_h, duration FROM bookings WHERE status <> 'cancelled' AND date >= ?", [$today])->fetchAll());
    $holds = [];
    foreach (q('SELECT * FROM holds WHERE id <> ? AND date >= ?', [$own, $today]) as $h) {
        $hours = [];
        for ($x = (float) $h['start_h']; $x < (float) $h['start_h'] + (float) $h['duration']; $x += 0.5) $hours[] = $x;
        $holds[] = ['date' => $h['date'], 'courtId' => (int) $h['court_id'], 'hours' => $hours, 'expiresAt' => (int) $h['expires_at']];
    }
    return ['settings' => booking_settings(), 'bookings' => $bookings, 'holds' => $holds];
}

function member_payload(array $customer): array
{
    $id = $customer['id'];
    $bookings = array_map('booking_out', q('SELECT * FROM bookings WHERE customer_id = ?', [$id])->fetchAll());
    $adjustments = array_map(fn ($a) => [
        'id' => 'adj-' . $a['id'], 'customerId' => $id, 'ref' => '—', 'delta' => (float) $a['delta'], 'reason' => $a['reason'], 'at' => (int) $a['at'],
    ], q('SELECT * FROM adjustments WHERE customer_id = ?', [$id])->fetchAll());
    return ['customer' => ['id' => $id, 'name' => $customer['name']], 'bookings' => $bookings, 'adjustments' => $adjustments];
}

function route(string $method, string $path): array
{
    if ($path === 'health') return ['ok' => true, 'configured' => app_config() !== null];
    if (!app_config()) fail('The booking system is not set up yet.', 503);

    // browsers do not let other websites add this header, which blocks cross-site form posts
    if ($method !== 'GET' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'fetch') fail('Invalid request.', 403);

    $key = "$method $path";
    switch ($key) {
        case 'GET state':
            return public_state();
        case 'POST holds':
            return create_hold(body());
        case 'POST holds/release':
            $id = str_in(body(), 'id', 32);
            tx(function () use ($id) { release_hold($id); });
            return ['ok' => true];
        case 'POST rewards/verify':
            $in = body();
            $phone = normalize_phone(str_in($in, 'phone', 32)) ?? 'invalid';
            rate_limit('verify-ip:' . client_ip(), 40, 900);
            rate_limit('verify:' . $phone, 10, 900);
            $c = verified_customer($phone, str_in($in, 'rewardsId', 16));
            if (!$c) fail('That Rewards ID does not match this WhatsApp number.', 404);
            return ['balance' => balance_of($c['id'])];
        case 'POST bookings':
            $made = create_online_booking(body());
            notify('received', $made['ref']);
            return $made;
        case 'POST bookings/view':
            $in = body();
            $row = q('SELECT * FROM bookings WHERE ref = ?', [str_in($in, 'ref', 20)])->fetch();
            if (!$row || $row['token_hash'] === '' || !hash_equals($row['token_hash'], hash('sha256', str_in($in, 'token', 64)))) fail('Booking not found.', 404);
            $b = booking_out($row);
            // somebody who booked with a number that already has a Rewards ID is not shown that ID
            if (!$row['reveal_id']) $b['customerId'] = null;
            return ['booking' => $b];
        case 'POST member/login':
            $in = body();
            $phone = normalize_phone(str_in($in, 'phone', 32)) ?? 'invalid';
            rate_limit('verify-ip:' . client_ip(), 40, 900);
            rate_limit('verify:' . $phone, 10, 900);
            $c = verified_customer($phone, str_in($in, 'code', 16));
            if (!$c) fail('No match. Check the WhatsApp number and the Rewards ID.', 401);
            start_session('member', $c['id']);
            return member_payload($c);
        case 'GET member':
            return member_payload(require_member());
        case 'POST member/logout':
            end_session('member');
            return ['ok' => true];

        case 'POST admin/login':
            return admin_login(body());
        case 'POST admin/logout':
            end_session('staff');
            return ['ok' => true];
        case 'GET admin/me':
            return ['staff' => staff_out(require_staff())];
        case 'GET admin/data':
            return admin_data();
        case 'POST admin/bookings':
            return admin_create_entry(body());
        case 'POST admin/adjustments':
            return admin_adjust_points(body());
        case 'POST admin/settings':
            return admin_save_settings(body());
        case 'POST admin/password':
            return admin_change_password(body());
        case 'GET admin/staff':
            return admin_staff_list();
        case 'POST admin/staff':
            return admin_staff_save(body());
        case 'GET admin/activity':
            return admin_activity();
        case 'GET admin/mail':
            return admin_mail();
        case 'POST admin/mail':
            return admin_mail_save(body());
        case 'POST admin/mail/test':
            return admin_mail_test();
        case 'GET admin/backup':
            return admin_backup();
        case 'GET cron':
            if (!hash_equals((string) (app_config()['cron_key'] ?? ''), (string) ($_GET['key'] ?? ''))) fail('Not found.', 404);
            foreach (q("SELECT ref, date, start_h FROM bookings WHERE status = 'confirmed' AND customer_id IS NOT NULL AND date >= ?", [business_today()])->fetchAll() as $b) {
                $in = slot_time($b['date'], (float) $b['start_h']) - time();
                if ($in > 0 && $in <= 7200) notify('reminder', $b['ref']);
            }
            flush_mail(20);
            return ['ok' => true];
    }

    if ($method === 'POST' && preg_match('#^member/bookings/(PG-BK-\d+)/(cancel|move)$#', $path, $m)) {
        $me = require_member();
        if ($m[2] === 'cancel') {
            $b = cancel_own_booking($m[1], $me['id']);
            notify('cancelled', $m[1]);
        } else {
            $b = reschedule_booking($m[1], body(), false, $me['id']);
            notify('rescheduled', $m[1]);
        }
        return member_payload($me);
    }
    if ($method === 'POST' && preg_match('#^admin/bookings/(PG-B[KL]-\d+)$#', $path, $m)) return admin_update_booking($m[1], body());
    if ($method === 'POST' && preg_match('#^admin/bookings/(PG-B[KL]-\d+)/move$#', $path, $m)) {
        $staff = require_staff();
        $b = reschedule_booking($m[1], body(), true);
        notify('rescheduled', $m[1]);
        audit($staff, 'booking moved', $m[1] . ' to ' . when_label($b) . ', court ' . $b['courtId']);
        return ['booking' => $b];
    }
    if ($method === 'POST' && preg_match('#^admin/mail/(\d+)/retry$#', $path, $m)) return admin_mail_retry((int) $m[1]);

    fail('Not found.', 404);
    return [];
}

try {
    echo json_encode(route($method, $path), JSON_UNESCAPED_UNICODE);
} catch (ApiError $e) {
    http_response_code($e->status);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('padelgreens api: ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine());
    http_response_code(500);
    echo json_encode(['error' => 'Something went wrong on our side. Please try again.']);
}

// send any queued email after the visitor already has their answer
if ($method === 'POST' && app_config()) {
    if (function_exists('litespeed_finish_request')) litespeed_finish_request();
    elseif (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    try {
        flush_mail(5);
    } catch (Throwable $e) {
        error_log('padelgreens mail: ' . $e->getMessage());
    }
}
