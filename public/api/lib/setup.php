<?php
// One-time setup page: asks for the database details and the owner's login, then locks itself.

function setup_page(string $method): void
{
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Frame-Options: DENY');
    $e = fn ($s) => htmlspecialchars((string) $s, ENT_QUOTES);
    $error = '';
    $done = false;

    if (app_config()) {
        setup_html('<h1>Setup is already done</h1><p>The booking system is connected. <a href="/admin">Open the admin panel</a></p>');
        return;
    }
    if ($method === 'POST') {
        $f = array_map(fn ($v) => is_string($v) ? $v : '', $_POST);
        $db = ['host' => 'localhost', 'name' => trim($f['db_name'] ?? ''), 'user' => trim($f['db_user'] ?? ''), 'pass' => $f['db_pass'] ?? ''];
        $username = strtolower(trim($f['username'] ?? ''));
        $name = trim($f['name'] ?? '');
        $password = $f['password'] ?? '';
        try {
            if (!preg_match('/^[A-Za-z0-9_]+$/', $db['name']) || $db['user'] === '') throw new RuntimeException('Enter the database name and database user from Hostinger.');
            if (!preg_match('/^[a-z0-9._-]{3,64}$/', $username)) throw new RuntimeException('Choose a username of 3 or more letters or numbers.');
            if ($name === '') throw new RuntimeException('Enter your name.');
            if (strlen($password) < 10) throw new RuntimeException('Choose an admin password of at least 10 characters.');
            try {
                $pdo = connect($db);
            } catch (PDOException $x) {
                throw new RuntimeException('Could not connect to the database. Check the name, user and password.');
            }
            foreach (schema() as $sql) $pdo->exec($sql);
            if ((int) $pdo->query('SELECT COUNT(*) FROM staff')->fetchColumn() === 0) {
                $pdo->prepare("INSERT INTO staff (username, name, role, pass_hash, created_at) VALUES (?, ?, 'owner', ?, ?)")
                    ->execute([$username, $name, password_hash($password, PASSWORD_DEFAULT), now_ms()]);
            }
            $code = "<?php\nreturn " . var_export(['db' => $db, 'app_key' => bin2hex(random_bytes(32)), 'cron_key' => bin2hex(random_bytes(16))], true) . ";\n";
            $saved = false;
            foreach (config_paths() as $path) {
                if (@file_put_contents($path, $code, LOCK_EX) !== false) {
                    @chmod($path, 0600);
                    $saved = true;
                    break;
                }
            }
            if (!$saved) throw new RuntimeException('The database works, but the server would not let us save the settings file.');
            $done = true;
        } catch (Throwable $x) {
            $error = $x->getMessage();
        }
    }

    if ($done) {
        setup_html('<h1>All set</h1><p>The database is connected and your owner login is ready.</p><p><a class="btn" href="/admin">Open the admin panel</a></p>');
        return;
    }
    $v = fn ($k) => $e($_POST[$k] ?? '');
    setup_html('<h1>Connect the booking system</h1>'
        . ($error ? '<p class="error">' . $e($error) . '</p>' : '')
        . '<form method="post" autocomplete="off">
            <h2>1. Database from Hostinger</h2>
            <label>Database name<input name="db_name" required placeholder="u123456789_padel" value="' . $v('db_name') . '"></label>
            <label>Database user<input name="db_user" required placeholder="u123456789_padel" value="' . $v('db_user') . '"></label>
            <label>Database password<input name="db_pass" type="password" required></label>
            <h2>2. Your admin login</h2>
            <label>Your name<input name="name" required value="' . $v('name') . '"></label>
            <label>Username<input name="username" required placeholder="owner" value="' . $v('username') . '"></label>
            <label>Password (10 characters or more)<input name="password" type="password" minlength="10" required autocomplete="new-password"></label>
            <button class="btn">Finish setup</button>
          </form>');
}

function setup_html(string $inner): void
{
    echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
    <title>Padel Greens setup</title>
    <style>
      body{margin:0;background:#f8f6f0;color:#14210f;font:15px/1.6 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px;box-sizing:border-box}
      main{width:min(440px,100%);background:#fff;border:1px solid #e1e5da;border-radius:14px;padding:28px;box-sizing:border-box}
      h1{font-size:22px;margin:0 0 14px;color:#0a3f10} h2{font-size:13px;margin:22px 0 4px;color:#4f880c}
      label{display:block;margin-top:12px;font-size:13px;font-weight:600}
      input{display:block;width:100%;box-sizing:border-box;margin-top:5px;height:44px;padding:0 12px;border:1px solid #cfd6c6;border-radius:8px;font:inherit}
      .btn{display:block;width:100%;box-sizing:border-box;margin-top:22px;padding:12px;border:0;border-radius:8px;background:#0a3f10;color:#fff;font:600 15px system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer}
      .error{background:#fdecea;color:#8a1c12;border-radius:8px;padding:10px 12px}
    </style><main>' . $inner . '</main></html>';
}
