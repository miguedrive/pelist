<?php
error_reporting(E_ALL);
ini_set('display_errors', 1);

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$host = 'localhost';
$db   = 'l0090490_pelist';
$user = 'l0090490_pelist';
$pass = 'px*Eenm/ubr26gR'; 
$charset = 'utf8mb4';

// CORRECCIÓN 1: Se usa $db en lugar de $dbname para evitar el Fatal Error 500
$dsn = "mysql:host=$host;dbname=$db;charset=utf8mb4";
$options = [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    // CORRECCIÓN 2: Garantiza el soporte nativo a emojis para evitar los signos de interrogación '?'
    PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci"
];

try {
    $pdo = new PDO($dsn, $user, $pass, $options);
} catch (\PDOException $e) {
    echo json_encode(['success' => false, 'error' => 'Error de conexión a la base de datos: ' . $e->getMessage()]);
    exit;
}

// Función auxiliar para autenticar mediante Token Bearer
function requireAuth($pdo) {
    $authHeader = '';
    
    if (isset($_SERVER['Authorization'])) {
        $authHeader = $_SERVER['Authorization'];
    } elseif (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (function_exists('getallheaders')) {
        $headers = getallheaders();
        $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    
    // Fallback adicional por si el servidor web bloquea la cabecera con ciertos caracteres en la URL
    if (empty($authHeader) && isset($_POST['token'])) {
        $authHeader = 'Bearer ' . $_POST['token'];
    }

    if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
        echo json_encode(['success' => false, 'error' => 'No autorizado. Token faltante.']);
        exit;
    }
    
    $token = $matches[1];
    $stmt = $pdo->prepare("SELECT id, username FROM users WHERE token = ?");
    $stmt->execute([$token]);
    $user = $stmt->fetch();
    
    if (!$user) {
        echo json_encode(['success' => false, 'error' => 'Token inválido o expirado.']);
        exit;
    }
    
    return $user;
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$input = file_get_contents('php://input');
$data = json_decode($input, true) ?? [];

try {
    // --- 1. REGISTRO ---
    if ($action === 'register' && $method === 'POST') {
        $username = trim($data['username'] ?? '');
        $password = $data['password'] ?? '';

        if (!$username || !$password) {
            echo json_encode(['success' => false, 'error' => 'Usuario y contraseña requeridos.']);
            exit;
        }

        $stmt = $pdo->prepare("SELECT id FROM users WHERE username = ?");
        $stmt->execute([$username]);
        if ($stmt->fetch()) {
            echo json_encode(['success' => false, 'error' => 'El usuario ya existe.']);
            exit;
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $token = bin2hex(random_bytes(32));
        
        $stmt = $pdo->prepare("INSERT INTO users (username, password_hash, token) VALUES (?, ?, ?)");
        $stmt->execute([$username, $hash, $token]);
        
        echo json_encode(['success' => true, 'token' => $token, 'username' => $username]);
        exit;
    }

    // --- 2. LOGIN ---
    if ($action === 'login' && $method === 'POST') {
        $username = trim($data['username'] ?? '');
        $password = $data['password'] ?? '';

        $stmt = $pdo->prepare("SELECT id, username, password_hash FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($user && password_verify($password, $user['password_hash'])) {
            $token = bin2hex(random_bytes(32));
            $stmt = $pdo->prepare("UPDATE users SET token = ? WHERE id = ?");
            $stmt->execute([$token, $user['id']]);
            echo json_encode(['success' => true, 'token' => $token, 'username' => $user['username']]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Credenciales inválidas.']);
        }
        exit;
    }

    // --- 3. OBTENER LISTAS ---
    if ($action === 'get_lists' && $method === 'GET') {
        $headers = getallheaders();
        $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
        $currentUserId = null;
        
        if (preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
            $stmtUser = $pdo->prepare("SELECT id FROM users WHERE token = ?");
            $stmtUser->execute([$matches[1]]);
            $usr = $stmtUser->fetch();
            if ($usr) $currentUserId = $usr['id'];
        }

        $stmt = $pdo->query("SELECT l.*, u.username FROM lists l JOIN users u ON l.user_id = u.id ORDER BY l.id DESC");
        $lists = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($lists as &$list) {
            $stmtItems = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = ?");
            $stmtItems->execute([$list['id']]);
            $list['items'] = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

            $stmtLikes = $pdo->prepare("SELECT COUNT(*) FROM list_likes WHERE list_id = ?");
            $stmtLikes->execute([$list['id']]);
            $list['likes_count'] = $stmtLikes->fetchColumn();

            $list['user_liked'] = false;
            if ($currentUserId) {
                $stmtCheckLike = $pdo->prepare("SELECT 1 FROM list_likes WHERE list_id = ? AND user_id = ?");
                $stmtCheckLike->execute([$list['id'], $currentUserId]);
                if ($stmtCheckLike->fetch()) {
                    $list['user_liked'] = true;
                }
            }
        }

        echo json_encode($lists);
        exit;
    }

    // --- 4. CREAR LISTA ---
    if ($action === 'create_list' && $method === 'POST') {
        $user = requireAuth($pdo);
        $title = trim($data['title'] ?? '');
        $is_private = !empty($data['is_private']) ? 1 : 0;
        $tags = trim($data['tags'] ?? 'General');
        $allow_collaborate = !empty($data['allow_collaborate']) ? 1 : 0;

        if (!$title) {
            echo json_encode(['success' => false, 'error' => 'El título es obligatorio.']);
            exit;
        }

        $stmt = $pdo->prepare("INSERT INTO lists (user_id, title, is_private, tags, allow_collaborate) VALUES (?, ?, ?, ?, ?)");
        $stmt->execute([$user['id'], $title, $is_private, $tags, $allow_collaborate]);
        echo json_encode(['success' => true]);
        exit;
    }

    // --- 5. ELIMINAR LISTA ---
    if ($action === 'delete_list' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);

        $stmt = $pdo->prepare("SELECT user_id FROM lists WHERE id = ?");
        $stmt->execute([$list_id]);
        $list = $stmt->fetch();

        if (!$list || $list['user_id'] != $user['id']) {
            echo json_encode(['success' => false, 'error' => 'No tienes permisos para eliminar esta lista.']);
            exit;
        }

        $pdo->prepare("DELETE FROM list_items WHERE list_id = ?")->execute([$list_id]);
        $pdo->prepare("DELETE FROM list_likes WHERE list_id = ?")->execute([$list_id]);
        $pdo->prepare("DELETE FROM lists WHERE id = ?")->execute([$list_id]);

        echo json_encode(['success' => true]);
        exit;
    }

    // --- 6. OBTENER ITEMS DE UNA LISTA ---
    if ($action === 'get_items' && $method === 'GET') {
        $list_id = intval($_GET['list_id'] ?? 0);
        $stmt = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = ?");
        $stmt->execute([$list_id]);
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
        exit;
    }

    // --- 7. AÑADIR ITEM A LISTA (Soporta colaboración abierta) ---
    if ($action === 'add_item' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);
        $tmdb_id = intval($data['tmdb_id'] ?? 0);
        $media_type = trim($data['media_type'] ?? 'movie');

        if (!$list_id || !$tmdb_id) {
            echo json_encode(['success' => false, 'error' => 'Datos incompletos.']);
            exit;
        }

        $stmt = $pdo->prepare("SELECT user_id, COALESCE(allow_collaborate, 0) as allow_collaborate FROM lists WHERE id = ?");
        $stmt->execute([$list_id]);
        $list = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$list) {
            echo json_encode(['success' => false, 'error' => 'La lista no existe.']);
            exit;
        }

        if ($list['user_id'] != $user['id'] && $list['allow_collaborate'] != 1) {
            echo json_encode(['success' => false, 'error' => 'No tienes permisos para editar esta lista.']);
            exit;
        }

        $stmtCheck = $pdo->prepare("SELECT id FROM list_items WHERE list_id = ? AND tmdb_id = ? AND media_type = ?");
        $stmtCheck->execute([$list_id, $tmdb_id, $media_type]);
        if ($stmtCheck->fetch()) {
            echo json_encode(['success' => false, 'error' => 'duplicate']);
            exit;
        }

        $stmtInsert = $pdo->prepare("INSERT INTO list_items (list_id, tmdb_id, media_type) VALUES (?, ?, ?)");
        $stmtInsert->execute([$list_id, $tmdb_id, $media_type]);

        echo json_encode(['success' => true]);
        exit;
    }

    // --- 8. QUITAR ITEM DE LISTA ---
    if ($action === 'remove_item' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);
        $tmdb_id = intval($data['tmdb_id'] ?? 0);

        $stmt = $pdo->prepare("SELECT user_id, COALESCE(allow_collaborate, 0) as allow_collaborate FROM lists WHERE id = ?");
        $stmt->execute([$list_id]);
        $list = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$list || ($list['user_id'] != $user['id'] && $list['allow_collaborate'] != 1)) {
            echo json_encode(['success' => false, 'error' => 'Sin permisos']);
            exit;
        }

        $stmt = $pdo->prepare("DELETE FROM list_items WHERE list_id = ? AND tmdb_id = ?");
        $stmt->execute([$list_id, $tmdb_id]);
        echo json_encode(['success' => true]);
        exit;
    }

    // --- 9. TOGGLE LIKE ---
    if ($action === 'toggle_like' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);

        $stmt = $pdo->prepare("SELECT id FROM list_likes WHERE list_id = ? AND user_id = ?");
        $stmt->execute([$list_id, $user['id']]);
        
        $user_liked = false;
        if ($stmt->fetch()) {
            $pdo->prepare("DELETE FROM list_likes WHERE list_id = ? AND user_id = ?")->execute([$list_id, $user['id']]);
            $user_liked = false;
        } else {
            $pdo->prepare("INSERT INTO list_likes (list_id, user_id) VALUES (?, ?)")->execute([$list_id, $user['id']]);
            $user_liked = true;
        }

        $stmtCount = $pdo->prepare("SELECT COUNT(*) FROM list_likes WHERE list_id = ?");
        $stmtCount->execute([$list_id]);
        $likes_count = $stmtCount->fetchColumn();

        echo json_encode(['success' => true, 'user_liked' => $user_liked, 'likes_count' => $likes_count]);
        exit;
    }

    // --- 10. TOGGLE VISTO ---
    if ($action === 'toggle_watched' && $method === 'POST') {
        $user = requireAuth($pdo);
        $tmdb_id = intval($data['tmdb_id'] ?? 0);
        $media_type = trim($data['media_type'] ?? 'movie');

        $stmt = $pdo->prepare("SELECT id FROM user_watched WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
        $stmt->execute([$user['id'], $tmdb_id, $media_type]);
        if ($stmt->fetch()) {
            $pdo->prepare("DELETE FROM user_watched WHERE user_id = ? AND tmdb_id = ? AND media_type = ?")->execute([$user['id'], $tmdb_id, $media_type]);
        } else {
            $pdo->prepare("INSERT INTO user_watched (user_id, tmdb_id, media_type) VALUES (?, ?, ?)")->execute([$user['id'], $tmdb_id, $media_type]);
        }
        echo json_encode(['success' => true]);
        exit;
    }

    // --- 11. OBTENER VISTOS ---
    if ($action === 'get_watched' && $method === 'GET') {
        $user = requireAuth($pdo);
        $stmt = $pdo->prepare("SELECT tmdb_id, media_type FROM user_watched WHERE user_id = ?");
        $stmt->execute([$user['id']]);
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
        exit;
    }

    // --- 12. OBTENER RESEÑAS DE UNA PELÍCULA ---
    if ($action === 'get_reviews' && $method === 'GET') {
        $tmdb_id = intval($_GET['tmdb_id'] ?? 0);
        $media_type = trim($_GET['media_type'] ?? 'movie');

        $stmt = $pdo->prepare("SELECT r.*, u.username FROM movie_reviews r JOIN users u ON r.user_id = u.id WHERE r.tmdb_id = ? AND r.media_type = ? ORDER BY r.id DESC");
        $stmt->execute([$tmdb_id, $media_type]);
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
        exit;
    }

    // --- 13. GUARDAR RESEÑA ---
    if ($action === 'save_review' && $method === 'POST') {
        $user = requireAuth($pdo);
        $tmdb_id = intval($data['tmdb_id'] ?? 0);
        $media_type = trim($data['media_type'] ?? 'movie');
        $review_text = trim($data['review_text'] ?? '');
        $rating = !empty($data['rating']) ? intval($data['rating']) : null;

        $stmt = $pdo->prepare("SELECT id FROM movie_reviews WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
        $stmt->execute([$user['id'], $tmdb_id, $media_type]);
        if ($stmt->fetch()) {
            $stmtUp = $pdo->prepare("UPDATE movie_reviews SET review_text = ?, rating = ? WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
            $stmtUp->execute([$review_text, $rating, $user['id'], $tmdb_id, $media_type]);
        } else {
            $stmtIn = $pdo->prepare("INSERT INTO movie_reviews (user_id, tmdb_id, media_type, review_text, rating) VALUES (?, ?, ?, ?, ?)");
            $stmtIn->execute([$user['id'], $tmdb_id, $media_type, $review_text, $rating]);
        }
        echo json_encode(['success' => true]);
        exit;
    }

    // --- 14. OBTENER PERFIL ---
    if ($action === 'get_profile' && $method === 'GET') {
        $user = requireAuth($pdo);
        $stmt = $pdo->prepare("SELECT username, avatar_url, bio FROM users WHERE id = ?");
        $stmt->execute([$user['id']]);
        echo json_encode($stmt->fetch(PDO::FETCH_ASSOC));
        exit;
    }

    // --- 15. ACTUALIZAR PERFIL ---
    if ($action === 'update_profile' && $method === 'POST') {
        $user = requireAuth($pdo);
        $bio = trim($_POST['bio'] ?? '');
        
        $stmtCurrent = $pdo->prepare("SELECT avatar_url FROM users WHERE id = ?");
        $stmtCurrent->execute([$user['id']]);
        $currentUserData = $stmtCurrent->fetch();
        $avatar_url = $currentUserData['avatar_url'] ?? null;

        if (isset($_FILES['avatar']) && $_FILES['avatar']['error'] === UPLOAD_ERR_OK) {
            $file = $_FILES['avatar'];
            
            if ($file['size'] > 2 * 1024 * 1024) {
                echo json_encode(['success' => false, 'error' => 'La imagen es demasiado pesada. Máximo 2MB.']);
                exit;
            }

            $allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            $mimeType = finfo_file($finfo, $file['tmp_name']);
            finfo_close($finfo);

            if (!in_array($mimeType, $allowedTypes)) {
                echo json_encode(['success' => false, 'error' => 'Formato no válido. Solo JPG, PNG o WebP.']);
                exit;
            }

            $extension = pathinfo($file['name'], PATHINFO_EXTENSION);
            $fileName = 'avatar_' . $user['id'] . '_' . time() . '.' . strtolower($extension);
            $uploadDir = __DIR__ . '/../uploads/';
            
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0755, true);
            }

            $destination = $uploadDir . $fileName;

            if (move_uploaded_file($file['tmp_name'], $destination)) {
                $avatar_url = 'uploads/' . $fileName;
            }
        }

        $stmt = $pdo->prepare("UPDATE users SET avatar_url = ?, bio = ? WHERE id = ?");
        $stmt->execute([$avatar_url, $bio, $user['id']]);

        echo json_encode(['success' => true, 'avatar_url' => $avatar_url]);
        exit;
    }

    // --- 16. OBTENER PERFIL PÚBLICO Y SUS LISTAS ---
    if ($action === 'get_public_profile' && $method === 'GET') {
        $username = trim($_GET['username'] ?? '');
        
        $stmt = $pdo->prepare("SELECT id, username, avatar_url, bio FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $profileUser = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$profileUser) {
            echo json_encode(['error' => 'Usuario no encontrado']);
            exit;
        }

        $stmtLists = $pdo->prepare("SELECT * FROM lists WHERE user_id = ? AND is_private = 0 ORDER BY id DESC");
        $stmtLists->execute([$profileUser['id']]);
        $lists = $stmtLists->fetchAll(PDO::FETCH_ASSOC);

        foreach ($lists as &$list) {
            $stmtItems = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = ?");
            $stmtItems->execute([$list['id']]);
            $list['items'] = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

            $stmtLikes = $pdo->prepare("SELECT COUNT(*) FROM list_likes WHERE list_id = ?");
            $stmtLikes->execute([$list['id']]);
            $list['likes_count'] = $stmtLikes->fetchColumn();
            
            $list['username'] = $profileUser['username'];
        }

        echo json_encode([
            'user' => $profileUser,
            'lists' => $lists
        ]);
        exit;
    }

    // --- 17. ACTUALIZAR TÍTULO DE LISTA ---
    if ($action === 'update_list_title' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);
        $new_title = trim($data['new_title'] ?? '');

        if (!$list_id || !$new_title) {
            echo json_encode(['success' => false, 'error' => 'Datos incompletos.']);
            exit;
        }

        $stmt = $pdo->prepare("SELECT user_id FROM lists WHERE id = ?");
        $stmt->execute([$list_id]);
        $list = $stmt->fetch();

        if (!$list || $list['user_id'] != $user['id']) {
            echo json_encode(['success' => false, 'error' => 'No tienes permisos para modificar esta lista.']);
            exit;
        }

        $stmtUpdate = $pdo->prepare("UPDATE lists SET title = ? WHERE id = ?");
        $stmtUpdate->execute([$new_title, $list_id]);

        echo json_encode(['success' => true]);
        exit;
    }

    // --- 18. OBTENER RESEÑAS DE UN USUARIO ESPECÍFICO ---
    if ($action === 'get_user_reviews' && $method === 'GET') {
        $username = $_GET['username'] ?? '';
        
        if (!$username) {
            echo json_encode(['success' => false, 'error' => 'Usuario no especificado.']);
            exit;
        }

        $stmtUser = $pdo->prepare("SELECT id FROM users WHERE username = ?");
        $stmtUser->execute([$username]);
        $user = $stmtUser->fetch();

        if (!$user) {
            echo json_encode(['success' => false, 'error' => 'Usuario no encontrado.']);
            exit;
        }

        $stmtReviews = $pdo->prepare("
            SELECT tmdb_id, media_type, rating, review_text as review 
            FROM movie_reviews 
            WHERE user_id = ? 
            ORDER BY id DESC
        ");
        $stmtReviews->execute([$user['id']]);
        $reviews = $stmtReviews->fetchAll();

        echo json_encode(['success' => true, 'reviews' => $reviews]);
        exit;
    }

    // ==========================================
    // --- 19. OBTENER TODOS LOS HILOS DEL FORO ---
    // ==========================================
    if ($action === 'get_threads' && $method === 'GET') {
        $stmt = $pdo->query("
            SELECT t.*, 
                   (SELECT COUNT(*) FROM forum_messages m WHERE m.thread_id = t.id) as replies_count 
            FROM forum_threads t 
            ORDER BY t.created_at DESC
        ");
        $threads = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode($threads);
        exit;
    }

    // ==========================================
    // --- 20. CREAR UN NUEVO HILO (Requiere Auth) ---
    // ==========================================
    if ($action === 'create_thread' && $method === 'POST') {
        $user = requireAuth($pdo);
        
        $title = trim($data['title'] ?? '');
        $category = trim($data['category'] ?? 'General');
        $initialMessage = trim($data['message'] ?? '');

        if (empty($title)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'El título del hilo es obligatorio.']);
            exit;
        }

        try {
            $pdo->beginTransaction();

            $stmt = $pdo->prepare("INSERT INTO forum_threads (title, category, username) VALUES (?, ?, ?)");
            $stmt->execute([$title, $category, $user['username']]);
            $threadId = $pdo->lastInsertId();

            if (!empty($initialMessage)) {
                $stmtMsg = $pdo->prepare("INSERT INTO forum_messages (thread_id, username, message) VALUES (?, ?, ?)");
                $stmtMsg->execute([$threadId, $user['username'], $initialMessage]);
            }

            $pdo->commit();
            echo json_encode(['success' => true, 'thread_id' => $threadId]);
        } catch (Exception $e) {
            $pdo->rollBack();
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Error al crear el hilo en la base de datos.']);
        }
        exit;
    }

    // ==========================================
    // --- 21. OBTENER MENSAJES DE UN HILO ESPECÍFICO ---
    // ==========================================
    if ($action === 'get_thread_messages' && $method === 'GET') {
        $threadId = intval($_GET['thread_id'] ?? 0);

        if ($threadId <= 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'ID de hilo inválido.']);
            exit;
        }

        $stmtThread = $pdo->prepare("SELECT * FROM forum_threads WHERE id = ?");
        $stmtThread->execute([$threadId]);
        $thread = $stmtThread->fetch(PDO::FETCH_ASSOC);

        if (!$thread) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'El hilo no existe.']);
            exit;
        }

        $stmtMsg = $pdo->prepare("SELECT * FROM forum_messages WHERE thread_id = ? ORDER BY created_at ASC");
        $stmtMsg->execute([$threadId]);
        $messages = $stmtMsg->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            'success' => true,
            'thread' => $thread,
            'messages' => $messages
        ]);
        exit;
    }

    // ==========================================
    // --- 22. RESPONDER EN UN HILO (Requiere Auth) ---
    // ==========================================
    if ($action === 'post_message' && $method === 'POST') {
        $user = requireAuth($pdo);

        $threadId = intval($data['thread_id'] ?? 0);
        $message = trim($data['message'] ?? '');

        if ($threadId <= 0 || empty($message)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Faltan datos o el hilo es inválido.']);
            exit;
        }

        $stmtCheck = $pdo->prepare("SELECT id FROM forum_threads WHERE id = ?");
        $stmtCheck->execute([$threadId]);
        if (!$stmtCheck->fetch()) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'El hilo de destino no existe.']);
            exit;
        }

        $stmt = $pdo->prepare("INSERT INTO forum_messages (thread_id, username, message) VALUES (?, ?, ?)");
        $stmt->execute([$threadId, $user['username'], $message]);

        echo json_encode(['success' => true, 'message_id' => $pdo->lastInsertId()]);
        exit;
    }

    // ==========================================
    // --- 23. ENVIAR MENSAJE PRIVADO (Persistente) ---
    // ==========================================
    if ($action === 'send_message' && $method === 'POST') {
        $user = requireAuth($pdo);
        $receiver = trim($data['receiver_username'] ?? '');
        $message = trim($data['message'] ?? '');

        if (!$receiver || !$message) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Destinatario y mensaje son obligatorios.']);
            exit;
        }

        if ($user['username'] === $receiver) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'No puedes enviarte mensajes a ti mismo.']);
            exit;
        }

        $stmtCheck = $pdo->prepare("SELECT id FROM users WHERE username = ?");
        $stmtCheck->execute([$receiver]);
        if (!$stmtCheck->fetch()) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'El usuario destinatario no existe.']);
            exit;
        }

        $stmt = $pdo->prepare("INSERT INTO private_messages (sender_username, receiver_username, message) VALUES (?, ?, ?)");
        $stmt->execute([$user['username'], $receiver, $message]);

        echo json_encode(['success' => true]);
        exit;
    }

    // ==========================================
    // --- 24. OBTENER CONVERSACIONES ---
    // ==========================================
    if ($action === 'get_conversations' && $method === 'GET') {
        $user = requireAuth($pdo);
        $username = $user['username'];

        $stmt = $pdo->prepare("
            SELECT DISTINCT 
                IF(sender_username = ?, receiver_username, sender_username) as contact_user
            FROM private_messages 
            WHERE sender_username = ? OR receiver_username = ?
        ");
        $stmt->execute([$username, $username, $username]);
        $contacts = $stmt->fetchAll(PDO::FETCH_COLUMN);

        echo json_encode(['success' => true, 'conversations' => $contacts]);
        exit;
    }

    // ==========================================
    // --- 25. OBTENER MENSAJES CON UN USUARIO ---
    // ==========================================
    if ($action === 'get_messages_with' && $method === 'GET') {
        $user = requireAuth($pdo);
        $contact = trim($_GET['with'] ?? '');

        if (!$contact) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Contacto no especificado.']);
            exit;
        }

        $stmtRead = $pdo->prepare("UPDATE private_messages SET is_read = 1 WHERE sender_username = ? AND receiver_username = ?");
        $stmtRead->execute([$contact, $user['username']]);

        $stmt = $pdo->prepare("
            SELECT * FROM private_messages 
            WHERE (sender_username = ? AND receiver_username = ?) 
               OR (sender_username = ? AND receiver_username = ?) 
            ORDER BY created_at ASC
        ");
        $stmt->execute([$user['username'], $contact, $contact, $user['username']]);
        $messages = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['success' => true, 'messages' => $messages]);
        exit;
    }

    // ==========================================
    // --- 26. TOGGLE PRIVACIDAD DE LA LISTA ---
    // ==========================================
    if ($action === 'toggle_list_privacy' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);

        $stmt = $pdo->prepare("SELECT user_id, is_private FROM lists WHERE id = ?");
        $stmt->execute([$list_id]);
        $list = $stmt->fetch();

        if (!$list || $list['user_id'] != $user['id']) {
            echo json_encode(['success' => false, 'error' => 'Sin permisos']);
            exit;
        }

        $newPrivacy = $list['is_private'] ? 0 : 1;
        $stmtUp = $pdo->prepare("UPDATE lists SET is_private = ? WHERE id = ?");
        $stmtUp->execute([$newPrivacy, $list_id]);

        echo json_encode(['success' => true, 'is_private' => $newPrivacy]);
        exit;
    }

    // ==========================================
    // --- 27. TOGGLE COLABORACIÓN DE LA LISTA ---
    // ==========================================
    if ($action === 'toggle_list_collab' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);

        $stmt = $pdo->prepare("SELECT user_id, allow_collaborate FROM lists WHERE id = ?");
        $stmt->execute([$list_id]);
        $list = $stmt->fetch();

        if (!$list || $list['user_id'] != $user['id']) {
            echo json_encode(['success' => false, 'error' => 'Sin permisos']);
            exit;
        }

        $newCollab = ($list['allow_collaborate'] == 1) ? 0 : 1;
        $stmtUp = $pdo->prepare("UPDATE lists SET allow_collaborate = ? WHERE id = ?");
        $stmtUp->execute([$newCollab, $list_id]);

        echo json_encode(['success' => true, 'allow_collaborate' => $newCollab]);
        exit;
    }

    // --- FALLBACK (Bloque movido al final para no romper las peticiones previas) ---
    http_response_code(404);
    echo json_encode(['error' => 'Acción no encontrada.']);
    exit;

} catch (\Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Error en el servidor: ' . $e->getMessage()]);
}