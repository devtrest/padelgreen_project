<?php
// Email notifications: queued in the database, sent over SMTP after the response, retried by cron or by staff.

function mail_settings(): array
{
    return array_merge(['enabled' => false, 'host' => 'smtp.hostinger.com', 'port' => 465, 'user' => '', 'pass' => '', 'alertTo' => ''], setting('mail', []) ?: []);
}

function seal(string $plain): string
{
    $iv = random_bytes(12);
    $cipher = openssl_encrypt($plain, 'aes-256-gcm', hex2bin(app_config()['app_key']), OPENSSL_RAW_DATA, $iv, $tag);
    return base64_encode($iv . $tag . $cipher);
}

function unseal(string $sealed): string
{
    $raw = base64_decode($sealed, true);
    if ($raw === false || strlen($raw) < 28) return '';
    $plain = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', hex2bin(app_config()['app_key']), OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
    return $plain === false ? '' : $plain;
}

function queue_mail(string $key, string $to, string $subject, string $text): void
{
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return;
    q("INSERT IGNORE INTO mail_log (event_key, at, to_addr, subject, body, status) VALUES (?, ?, ?, ?, ?, 'queued')", [$key, now_ms(), $to, $subject, $text]);
}

// A failed or missing notification must never undo a valid booking.
function notify(string $event, string $ref): void
{
    try {
        $mail = mail_settings();
        if (!$mail['enabled']) return;
        $b = booking_out(find_booking($ref));
        if (!$b['customerId']) return;
        $c = q('SELECT * FROM customers WHERE id = ?', [$b['customerId']])->fetch();
        if (!$c) return;
        $titles = [
            'received' => 'We have your booking request',
            'confirmed' => 'Your game is confirmed',
            'cancelled' => 'Your booking was cancelled',
            'rescheduled' => 'Your booking has a new time',
            'paid' => 'We received your payment',
            'completed' => 'Thanks for playing',
            'reminder' => 'Your game starts soon',
        ];
        $title = $titles[$event];
        $lines = [
            "Hi {$c['name']},", '', $title . '.', '',
            "Court {$b['courtId']} | " . when_label($b),
            'Amount: PKR ' . number_format($b['total']),
            "Booking reference: {$b['ref']}",
            "Rewards ID: {$c['id']}",
            'Points balance: ' . (0 + balance_of($c['id'])),
            '', 'Padel Greens, The Green Country Club, Media Town, Islamabad',
        ];
        $once = $event === 'rescheduled' ? $b['date'] . $b['courtId'] . $b['start'] : '';
        queue_mail("$ref:$event:$once:customer", $c['email'], "$title ({$b['ref']})", implode("\n", $lines));
        if ($mail['alertTo'] !== '' && in_array($event, ['received', 'cancelled', 'rescheduled'], true)) {
            $alert = ["$title: {$b['ref']}", '', $b['name'] . ' | ' . $c['phone'], "Court {$b['courtId']} | " . when_label($b), 'Amount: PKR ' . number_format($b['total'])];
            queue_mail("$ref:$event:$once:club", $mail['alertTo'], "[Padel Greens] $title ({$b['ref']})", implode("\n", $alert));
        }
    } catch (Throwable $e) {
        error_log('padelgreens notify: ' . $e->getMessage());
    }
}

function smtp_send(array $mail, string $to, string $subject, string $text): void
{
    $port = (int) $mail['port'];
    $socket = @stream_socket_client(($port === 465 ? 'ssl://' : 'tcp://') . $mail['host'] . ':' . $port, $errno, $error, 12);
    if (!$socket) throw new RuntimeException("Could not reach the mail server: $error");
    stream_set_timeout($socket, 12);
    $say = function (?string $command, array $expect) use ($socket): void {
        if ($command !== null) fwrite($socket, $command . "\r\n");
        do {
            $line = fgets($socket, 1024);
            if ($line === false) throw new RuntimeException('The mail server stopped responding.');
        } while (isset($line[3]) && $line[3] === '-');
        if (!in_array((int) substr($line, 0, 3), $expect, true)) throw new RuntimeException('Mail server said: ' . trim($line));
    };
    try {
        $say(null, [220]);
        $say('EHLO padelgreens', [250]);
        if ($port !== 465) {
            $say('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('Could not start encryption with the mail server.');
            $say('EHLO padelgreens', [250]);
        }
        $say('AUTH LOGIN', [334]);
        $say(base64_encode($mail['user']), [334]);
        $say(base64_encode(unseal($mail['pass'])), [235]);
        $say('MAIL FROM:<' . $mail['user'] . '>', [250]);
        $say('RCPT TO:<' . $to . '>', [250, 251]);
        $say('DATA', [354]);
        $headers = [
            'From: Padel Greens <' . $mail['user'] . '>',
            'To: <' . $to . '>',
            'Subject: =?UTF-8?B?' . base64_encode($subject) . '?=',
            'Date: ' . gmdate('r'),
            'Message-ID: <' . bin2hex(random_bytes(16)) . '@padelgreens>',
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
        ];
        $say(implode("\r\n", $headers) . "\r\n\r\n" . rtrim(chunk_split(base64_encode($text))) . "\r\n.", [250]);
        fwrite($socket, "QUIT\r\n");
    } finally {
        fclose($socket);
    }
}

function flush_mail(int $limit = 5): void
{
    $mail = mail_settings();
    if (!$mail['enabled']) return;
    $rows = q("SELECT * FROM mail_log WHERE status IN ('queued', 'failed') AND attempts < 5 ORDER BY id LIMIT " . (int) $limit)->fetchAll();
    foreach ($rows as $row) {
        // claim the row first, so two requests cannot send the same message
        if (!q("UPDATE mail_log SET status = 'sending', attempts = attempts + 1 WHERE id = ? AND status = ?", [$row['id'], $row['status']])->rowCount()) continue;
        try {
            smtp_send($mail, $row['to_addr'], $row['subject'], $row['body']);
            q("UPDATE mail_log SET status = 'sent', error = '' WHERE id = ?", [$row['id']]);
        } catch (Throwable $e) {
            q("UPDATE mail_log SET status = 'failed', error = ? WHERE id = ?", [substr($e->getMessage(), 0, 500), $row['id']]);
        }
    }
}
