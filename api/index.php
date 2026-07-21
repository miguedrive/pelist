<?php
header('Content-Type: application/json');
require 'config.php';

$action = $_GET['action'] ?? '';

function requireAuth($pdo) {
    $headers = getallheaders();
    $authHeader = $headers['Authorization'] ?? '';
    
    if (preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
        $token = $matches[1];
        $stmt = $pdo->prepare("SELECT id, username FROM users WHERE api_token = ?");
        $stmt->execute([$token]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        
        if ($user) return $user;
    }
    
    http_response_code(401);
    die(json_encode(['error' => 'No autorizado. Por favor inicie sesión.']));
}
// POST /api/?action=register
if ($action === 'register' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $username = trim($data['username'] ?? '');
    $password = $data['password'] ?? '';

    if (strlen($password) < 6) {
        echo json_encode(['success' => false, 'error' => 'La contraseña debe tener al menos 6 caracteres']);
        exit;
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    $token = bin2hex(random_bytes(32)); 

    try {
        $stmt = $pdo->prepare("INSERT INTO users (username, password_hash, api_token) VALUES (?, ?, ?)");
        $stmt->execute([$username, $hash, $token]);
        echo json_encode(['success' => true, 'token' => $token, 'username' => $username]);
    } catch(PDOException $e) {
        echo json_encode(['success' => false, 'error' => 'El nombre de usuario ya está en uso']);
    }
    exit;
}

// POST /api/?action=login
if ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $username = trim($data['username'] ?? '');
    $password = $data['password'] ?? '';

    $stmt = $pdo->prepare("SELECT id, username, password_hash FROM users WHERE username = ?");
    $stmt->execute([$username]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($user && password_verify($password, $user['password_hash'])) {
        $token = bin2hex(random_bytes(32));
        $pdo->prepare("UPDATE users SET api_token = ? WHERE id = ?")->execute([$token, $user['id']]);
        
        echo json_encode(['success' => true, 'token' => $token, 'username' => $user['username']]);
    } else {
        echo json_encode(['success' => false, 'error' => 'Usuario o contraseña incorrectos']);
    }
    exit;
}
// GET /api/?action=get_lists
if ($action === 'get_lists') {
    $stmt = $pdo->query("SELECT * FROM lists ORDER BY id DESC");
    $lists = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Para cada lista, traemos los primeros 4 ítems para armar el preview
    foreach ($lists as &$list) {
        $itemStmt = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = ? LIMIT 4");
        $itemStmt->execute([$list['id']]);
        $list['items'] = $itemStmt->fetchAll(PDO::FETCH_ASSOC);
    }
    
    echo json_encode($lists);
    exit;
}

// POST /api/?action=create_list
if ($action === 'create_list' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $title = $data['title'] ?? 'Nueva Lista';
    
    $stmt = $pdo->prepare("INSERT INTO lists (title) VALUES (:title)");
    $stmt->execute(['title' => $title]);
    echo json_encode(['success' => true, 'id' => $pdo->lastInsertId()]);
    exit;
}

// GET /api/?action=get_items&list_id=1
if ($action === 'get_items') {
    $list_id = $_GET['list_id'] ?? 0;
    $stmt = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = :list_id ORDER BY added_at DESC");
    $stmt->execute(['list_id' => $list_id]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

// POST /api/?action=add_item
if ($action === 'add_item' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $list_id = $data['list_id'];
    $tmdb_id = $data['tmdb_id'];
    $media_type = $data['media_type'];
    
    try {
        $stmt = $pdo->prepare("INSERT INTO list_items (list_id, tmdb_id, media_type) VALUES (?, ?, ?)");
        $stmt->execute([$list_id, $tmdb_id, $media_type]);
        echo json_encode(['success' => true]);
    } catch(PDOException $e) {
        // El código 23000 de MySQL significa "Violación de restricción única" (Duplicado)
        if ($e->getCode() == 23000) {
            echo json_encode(['success' => false, 'error' => 'duplicate']);
        } else {
            echo json_encode(['success' => false, 'error' => 'db_error']);
        }
    }
    exit;
}
// POST /api/?action=remove_item
if ($action === 'remove_item' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $list_id = $data['list_id'];
    $tmdb_id = $data['tmdb_id'];
    
    $stmt = $pdo->prepare("DELETE FROM list_items WHERE list_id = ? AND tmdb_id = ?");
    $stmt->execute([$list_id, $tmdb_id]);
    echo json_encode(['success' => true]);
    exit;
}
echo json_encode(['error' => 'Acción no válida']);
?>