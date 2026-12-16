<?php
// Cookie sessions for staff and for players who verified their Rewards ID.

const SESSION_KINDS = [
    'staff' => ['cookie' => 'pg_staff', 'seconds' => 43200],
    'member' => ['cookie' => 'pg_member', 'seconds' => 1800],
];
const ROLES = ['owner', 'manager', 'reception'];

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

function set_session_cookie(string $kind, string $value, int $expires): void
{
    setcookie(SESSION_KINDS[$kind]['cookie'], $value, [
        'expires' => $expires, 'path' => '/api', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax',
    ]);
}

function start_session(string $kind, string $subject): void
{
    q('DELETE FROM sessions WHERE expires_at < ?', [time()]);
    $token = bin2hex(random_bytes(32));
    $expires = time() + SESSION_KINDS[$kind]['seconds'];
    q('INSERT INTO sessions (token_hash, kind, subject, expires_at) VALUES (?, ?, ?, ?)', [hash('sha256', $token), $kind, $subject, $expires]);
    set_session_cookie($kind, $token, $expires);
}

function session_subject(string $kind): ?string
{
    $token = $_COOKIE[SESSION_KINDS[$kind]['cookie']] ?? '';
    if (!is_string($token) || $token === '') return null;
    $subject = q('SELECT subject FROM sessions WHERE token_hash = ? AND kind = ? AND expires_at > ?', [hash('sha256', $token), $kind, time()])->fetchColumn();
    return $subject === false ? null : (string) $subject;
}

function end_session(string $kind): void
{
    $token = $_COOKIE[SESSION_KINDS[$kind]['cookie']] ?? '';
    if (is_string($token) && $token !== '') q('DELETE FROM sessions WHERE token_hash = ?', [hash('sha256', $token)]);
    set_session_cookie($kind, '', 1);
}

function current_staff(): ?array
{
    $id = session_subject('staff');
    if ($id === null) return null;
    $row = q('SELECT id, username, name, role FROM staff WHERE id = ? AND active = 1', [(int) $id])->fetch();
    return $row ?: null;
}

function require_staff(array $roles = ROLES): array
{
    $staff = current_staff();
    if (!$staff) fail('Please sign in.', 401);
    if (!in_array($staff['role'], $roles, true)) fail('Your role does not allow this.', 403);
    return $staff;
}

function require_member(): array
{
    $id = session_subject('member');
    if ($id === null) fail('Please enter your number and Rewards ID again.', 401);
    $row = q('SELECT * FROM customers WHERE id = ?', [$id])->fetch();
    if (!$row) fail('Please enter your number and Rewards ID again.', 401);
    return $row;
}

function audit(array $staff, string $action, string $details = ''): void
{
    q('INSERT INTO audit (at, staff_name, action, details) VALUES (?, ?, ?, ?)', [now_ms(), $staff['name'], $action, substr($details, 0, 500)]);
}
