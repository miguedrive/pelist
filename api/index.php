<?php
header('Content-Type: application/json; charset=utf-8');
require_once 'config.php';

$action = $_GET['action'] ?? '';

// Función de autenticación básica por Bearer Token
function requireAuth($pdo) {
    $headers = [];
    if (function_exists('getallheaders')) {
        $headers = getallheaders();
    }
    
    $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    
    if (preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
        $token = $matches[1];
        $stmt = $pdo->prepare("SELECT id, username FROM users WHERE api_token = ?");
        $stmt->execute([$token]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        
        if ($user) return $user;
    }
    
    http_response_code(401);
    echo json_encode(['error' => 'No autorizado. Por favor inicie sesión.']);
    exit;
}

// Función para verificar si un usuario puede editar una lista (Dueño o Colaborador)
function canEditList($pdo, $list_id, $user_id) {
    $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
    $stmt->execute([$list_id, $user_id]);
    if ($stmt->fetch()) return true;

    $stmt = $pdo->prepare("SELECT id FROM list_collaborators WHERE list_id = ? AND user_id = ?");
    $stmt->execute([$list_id, $user_id]);
    if ($stmt->fetch()) return true;

    return false;
}
// Nueva función auxiliar para verificar si un usuario puede ver una lista
function canViewList($pdo, $list, $user_id) {
    if (!$list['is_private']) return true; // Si es pública, la ve cualquiera
    if (!$user_id) return false;          // Si es privada y no está logueado, no la ve
    
    // Si es el dueño o colaborador, sí la ve
    return canEditList($pdo, $list['id'], $user_id);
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
    $current_user_id = null;
    // Conteo total de likes
$likeStmt = $pdo->prepare("SELECT COUNT(*) FROM list_likes WHERE list_id = ?");
$likeStmt->execute([$list['id']]);
$list['likes_count'] = intval($likeStmt->fetchColumn());

// Saber si el usuario actual le dio like
$userLiked = false;
if ($current_user_id) {
    $myLikeStmt = $pdo->prepare("SELECT id FROM list_likes WHERE list_id = ? AND user_id = ?");
    $myLikeStmt->execute([$list['id'], $current_user_id]);
    if ($myLikeStmt->fetch()) $userLiked = true;
}
$list['user_liked'] = $userLiked;
    $headers = function_exists('getallheaders') ? getallheaders() : [];
    $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    
    if (preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
        $stmtUser = $pdo->prepare("SELECT id FROM users WHERE api_token = ?");
        $stmtUser->execute([$matches[1]]);
        $uData = $stmtUser->fetch(PDO::FETCH_ASSOC);
        if ($uData) $current_user_id = $uData['id'];
    }

    $stmt = $pdo->query("
        SELECT lists.*, users.username 
        FROM lists 
        LEFT JOIN users ON lists.user_id = users.id 
        ORDER BY lists.id DESC
    ");
    $allLists = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    $lists = [];
    foreach ($allLists as $list) {
        if (canViewList($pdo, $list, $current_user_id)) {
            $itemStmt = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = ? LIMIT 4");
            $itemStmt->execute([$list['id']]);
            $list['items'] = $itemStmt->fetchAll(PDO::FETCH_ASSOC);
            $lists[] = $list;
        }
    }
    
    echo json_encode($lists);
    exit;
}

// POST /api/?action=create_list
if ($action === 'create_list' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    $title = trim($data['title'] ?? '');
    $is_private = !empty($data['is_private']) ? 1 : 0;

    if (empty($title)) {
        echo json_encode(['success' => false, 'error' => 'Título requerido']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO lists (title, user_id, is_private) VALUES (?, ?, ?)");
        $stmt->execute([$title, $user['id'], $is_private]);
        echo json_encode(['success' => true, 'id' => $pdo->lastInsertId()]);
    } catch(PDOException $e) {
        echo json_encode(['success' => false, 'error' => 'Error al crear la lista']);
    }
    exit;
}

// POST /api/?action=delete_list
if ($action === 'delete_list' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    $list_id = $data['list_id'] ?? 0;

    $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
    $stmt->execute([$list_id, $user['id']]);
    if (!$stmt->fetch()) {
        http_response_code(403);
        echo json_encode(['success' => false, 'error' => 'No tienes permisos para eliminar esta lista.']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("DELETE FROM lists WHERE id = ?");
        $stmt->execute([$list_id]);
        echo json_encode(['success' => true]);
    } catch(PDOException $e) {
        echo json_encode(['success' => false, 'error' => 'Error al eliminar la lista']);
    }
    exit;
}

// POST /api/?action=add_collaborator
if ($action === 'add_collaborator' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    $list_id = $data['list_id'] ?? 0;
    $target_username = trim($data['username'] ?? '');

    $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
    $stmt->execute([$list_id, $user['id']]);
    if (!$stmt->fetch()) {
        echo json_encode(['success' => false, 'error' => 'No tienes permisos para invitar a esta lista.']);
        exit;
    }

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

// GET /api/?action=get_items
if ($action === 'get_items') {
    $list_id = $_GET['list_id'] ?? 0;
    $stmt = $pdo->prepare("SELECT * FROM list_items WHERE list_id = ? ORDER BY id DESC");
    $stmt->execute([$list_id]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

// POST /api/?action=add_item
if ($action === 'add_item' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    
    $list_id = $data['list_id'] ?? 0;
    $tmdb_id = $data['tmdb_id'] ?? 0;
    $media_type = $data['media_type'] ?? '';

    if (!canEditList($pdo, $list_id, $user['id'])) {
        http_response_code(403);
        echo json_encode(['success' => false, 'error' => 'No tienes permisos para editar esta lista.']);
        exit;
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO list_items (list_id, tmdb_id, media_type) VALUES (?, ?, ?)");
        $stmt->execute([$list_id, $tmdb_id, $media_type]);
        echo json_encode(['success' => true]);
    } catch(PDOException $e) {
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
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    
    $list_id = $data['list_id'] ?? 0;
    $tmdb_id = $data['tmdb_id'] ?? 0;

    if (!canEditList($pdo, $list_id, $user['id'])) {
        http_response_code(403);
        echo json_encode(['success' => false, 'error' => 'No tienes permisos para editar esta lista.']);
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
// GET /api/?action=get_watched
if ($action === 'get_watched') {
    $user = requireAuth($pdo);
    $stmt = $pdo->prepare("SELECT tmdb_id, media_type FROM user_watched WHERE user_id = ?");
    $stmt->execute([$user['id']]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

// POST /api/?action=toggle_watched
if ($action === 'toggle_watched' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    
    $tmdb_id = $data['tmdb_id'] ?? 0;
    $media_type = $data['media_type'] ?? '';

    if (empty($tmdb_id) || empty($media_type)) {
        echo json_encode(['success' => false, 'error' => 'Datos incompletos']);
        exit;
    }

    // Verificar si ya está marcado como visto
    $stmt = $pdo->prepare("SELECT id FROM user_watched WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
    $stmt->execute([$user['id'], $tmdb_id, $media_type]);
    $watched = $stmt->fetch();

    if ($watched) {
        // Si ya lo vio, lo borramos (desmarcar)
        $del = $pdo->prepare("DELETE FROM user_watched WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
        $del->execute([$user['id'], $tmdb_id, $media_type]);
        echo json_encode(['success' => true, 'status' => 'unwatched']);
    } else {
        // Si no lo vio, lo insertamos (marcar como visto)
        $ins = $pdo->prepare("INSERT INTO user_watched (user_id, tmdb_id, media_type) VALUES (?, ?, ?)");
        $ins->execute([$user['id'], $tmdb_id, $media_type]);
        echo json_encode(['success' => true, 'status' => 'watched']);
    }
    exit;
}
// GET /api/?action=get_reviews
if ($action === 'get_reviews') {
    $list_id = $_GET['list_id'] ?? 0;
    $tmdb_id = $_GET['tmdb_id'] ?? 0;
    $media_type = $_GET['media_type'] ?? '';

    if (!empty($tmdb_id) && !empty($media_type)) {
        // Traer reseñas específicas de una película/serie
        $stmt = $pdo->prepare("
            SELECT r.review_text, r.user_id, u.username, r.updated_at
            FROM user_reviews r
            JOIN users u ON r.user_id = u.id
            WHERE r.tmdb_id = ? AND r.media_type = ?
            ORDER BY r.updated_at DESC
        ");
        $stmt->execute([$tmdb_id, $media_type]);
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    } else {
        // Traer las de toda la lista (para el dashboard o previews si hiciera falta)
        $stmt = $pdo->prepare("
            SELECT r.tmdb_id, r.media_type, r.review_text, u.username, u.id as user_id
            FROM user_reviews r
            JOIN users u ON r.user_id = u.id
            WHERE r.tmdb_id IN (SELECT tmdb_id FROM list_items WHERE list_id = ?)
        ");
        $stmt->execute([$list_id]);
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    }
    exit;
}
// POST /api/?action=save_review (Guardar o actualizar reseña)
if ($action === 'save_review' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    
    $tmdb_id = $data['tmdb_id'] ?? 0;
    $media_type = $data['media_type'] ?? '';
    $review_text = trim($data['review_text'] ?? '');

    if (empty($tmdb_id) || empty($media_type)) {
        echo json_encode(['success' => false, 'error' => 'Datos incompletos']);
        exit;
    }

    try {
        if (empty($review_text)) {
            // Si el texto está vacío, borramos la reseña si existía
            $stmt = $pdo->prepare("DELETE FROM user_reviews WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
            $stmt->execute([$user['id'], $tmdb_id, $media_type]);
        } else {
            // Insertamos o actualizamos (MySQL ON DUPLICATE KEY UPDATE)
            $stmt = $pdo->prepare("
                INSERT INTO user_reviews (user_id, tmdb_id, media_type, review_text) 
                VALUES (?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE review_text = VALUES(review_text)
            ");
            $stmt->execute([$user['id'], $tmdb_id, $media_type, $review_text]);
        }
        echo json_encode(['success' => true]);
    } catch(PDOException $e) {
        echo json_encode(['success' => false, 'error' => 'Error al guardar la reseña']);
    }
    exit;
}
// POST /api/?action=toggle_like
if ($action === 'toggle_like' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = requireAuth($pdo);
    $data = json_decode(file_get_contents('php://input'), true);
    $list_id = intval($data['list_id'] ?? 0);

    if (!$list_id) {
        echo json_encode(['success' => false, 'error' => 'ID de lista inválido']);
        exit;
    }

    try {
        // Verificar si ya existe el like
        $stmtCheck = $pdo->prepare("SELECT id FROM list_likes WHERE list_id = ? AND user_id = ?");
        $stmtCheck->execute([$list_id, $user['id']]);
        $existingLike = $stmtCheck->fetch(PDO::FETCH_ASSOC);

        if ($existingLike) {
            // Si ya existe, lo borramos (quitar like)
            $stmtDel = $pdo->prepare("DELETE FROM list_likes WHERE id = ?");
            $stmtDel->execute([$existingLike['id']]);
            $liked = false;
        } else {
            // Si no existe, lo creamos (dar like)
            $stmtIns = $pdo->prepare("INSERT INTO list_likes (list_id, user_id) VALUES (?, ?)");
            $stmtIns->execute([$list_id, $user['id']]);
            $liked = true;
        }

        // Obtener el conteo actualizado de likes
        $stmtCount = $pdo->prepare("SELECT COUNT(*) as total FROM list_likes WHERE list_id = ?");
        $stmtCount->execute([$list_id]);
        $countData = $stmtCount->fetch(PDO::FETCH_ASSOC);

        echo json_encode([
            'success' => true, 
            'liked' => $liked, 
            'likes_count' => intval($countData['total'])
        ]);
    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'error' => 'Error al procesar el like']);
    }
    exit;
}