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
    $user = requireAuth($pdo); // Validamos que esté logueado
    $data = json_decode(file_get_contents('php://input'), true);
    $title = trim($data['title'] ?? '');

    if (empty($title)) {
        echo json_encode(['success' => false, 'error' => 'Título requerido']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO lists (title, user_id) VALUES (?, ?)");
        $stmt->execute([$title, $user['id']]);
        echo json_encode(['success' => true, 'id' => $pdo->lastInsertId()]);
    } catch(PDOException $e) {
        echo json_encode(['success' => false, 'error' => 'Error al crear la lista']);
    }
    exit;
}

// GET /api/?action=get_lists
if ($action === 'get_lists') {
    // Hacemos un LEFT JOIN para traer el nombre de usuario del creador
    $stmt = $pdo->query("
        SELECT lists.*, users.username 
        FROM lists 
        LEFT JOIN users ON lists.user_id = users.id 
        ORDER BY lists.id DESC
    ");
    $lists = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    foreach ($lists as &$list) {
        $itemStmt = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = ? LIMIT 4");
        $itemStmt->execute([$list['id']]);
        $list['items'] = $itemStmt->fetchAll(PDO::FETCH_ASSOC);
    }
    
    echo json_encode($lists);
    exit;
}

// POST /api/?action=add_item
if ($action === 'add_item' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo); // Exige que esté logueado
    $data = json_decode(file_get_contents('php://input'), true);
    
    $list_id = $data['list_id'] ?? 0;
    $tmdb_id = $data['tmdb_id'] ?? 0;
    $media_type = $data['media_type'] ?? '';

    // Validamos que tenga permisos de edición (dueño o colaborador)
    if (!canEditList($pdo, $list_id, $user['id'])) {
        http_response_code(403);
        echo json_encode(['success' => false, 'error' => 'No tienes permisos para editar esta lista.']);
        exit;
    }

    if (empty($list_id) || empty($tmdb_id) || empty($media_type)) {
        echo json_encode(['success' => false, 'error' => 'Datos incompletos']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO list_items (list_id, tmdb_id, media_type) VALUES (?, ?, ?)");
        $stmt->execute([$list_id, $tmdb_id, $media_type]);
        echo json_encode(['success' => true]);
    } catch(PDOException $e) {
        // Código 23000 corresponde a entrada duplicada (UNIQUE KEY)
        if ($e->getCode() == 23000) {
            echo json_encode(['success' => false, 'error' => 'duplicate']);
        } else {
            echo json_encode(['success' => false, 'error' => 'Error al guardar en la base de datos']);
        }
    }
    exit;
}
// POST /api/?action=remove_item
if ($action === 'remove_item' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo); // Exige que esté logueado
    $data = json_decode(file_get_contents('php://input'), true);
    
    $list_id = $data['list_id'] ?? 0;
    $tmdb_id = $data['tmdb_id'] ?? 0;

    // Validamos que tenga permisos de edición sobre la lista
    if (!canEditList($pdo, $list_id, $user['id'])) {
        http_response_code(403);
        echo json_encode(['success' => false, 'error' => 'No tienes permisos para editar esta lista.']);
        exit;
    }

    if (empty($list_id) || empty($tmdb_id)) {
        echo json_encode(['success' => false, 'error' => 'Datos incompletos']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("DELETE FROM list_items WHERE list_id = ? AND tmdb_id = ?");
        $stmt->execute([$list_id, $tmdb_id]);
        echo json_encode(['success' => true]);
    } catch(PDOException $e) {
        echo json_encode(['success' => false, 'error' => 'Error al eliminar el elemento']);
    }
    exit;
}
echo json_encode(['error' => 'Acción no válida']);

function canEditList($pdo, $list_id, $user_id) {
    // Verificar si es el dueño de la lista
    $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
    $stmt->execute([$list_id, $user_id]);
    if ($stmt->fetch()) return true;

    // Verificar si es un colaborador autorizado
    $stmt = $pdo->prepare("SELECT id FROM list_collaborators WHERE list_id = ? AND user_id = ?");
    $stmt->execute([$list_id, $user_id]);
    if ($stmt->fetch()) return true;

    return false;
}
// POST /api/?action=add_collaborator (Solo el dueño de la lista puede invitar)
if ($action === 'add_collaborator' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    $list_id = $data['list_id'] ?? 0;
    $target_username = trim($data['username'] ?? '');

    // Verificar que el usuario actual sea el dueño
    $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
    $stmt->execute([$list_id, $user['id']]);
    if (!$stmt->fetch()) {
        echo json_encode(['success' => false, 'error' => 'No tienes permisos para invitar a esta lista.']);
        exit;
    }

    // Buscar el ID del usuario a invitar por su nombre
    $stmt = $pdo->prepare("SELECT id FROM users WHERE username = ?");
    $stmt->execute([$target_username]);
    $target_user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$target_user) {
        echo json_encode(['success' => false, 'error' => 'El usuario no existe.']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO list_collaborators (list_id, user_id) VALUES (?, ?)");
        $stmt->execute([$list_id, $target_user['id']]);
        echo json_encode(['success' => true]);
    } catch(PDOException $e) {
        echo json_encode(['success' => false, 'error' => 'El usuario ya es colaborador de esta lista.']);
    }
    exit;
}

?>