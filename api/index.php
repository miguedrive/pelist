<?php
// ==========================================
// CONFIGURACIÓN Y CORS
// ==========================================
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS, DELETE, PUT');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// ==========================================
// CONEXIÓN A LA BASE DE DATOS
// ==========================================
// ATENCIÓN: Cambia estos datos por los de tu servidor / phpMyAdmin
$db_host = 'localhost';
$db_name = 'l0090490_pelist';
$db_user = 'l0090490_pelist';
$db_pass = 'px*Eenm/ubr26gR';

try {
    $pdo = new PDO("mysql:host=$db_host;dbname=$db_name;charset=utf8", $db_user, $db_pass);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    echo json_encode(['success' => false, 'error' => 'Error de conexión a la base de datos.']);
    exit;
}

// ==========================================
// FUNCIONES DE AUTENTICACIÓN
// ==========================================
function getOptionalUser($pdo) {
    $headers = getallheaders();
    if (isset($headers['Authorization'])) {
        $token = str_replace('Bearer ', '', $headers['Authorization']);
        $stmt = $pdo->prepare("SELECT id, username FROM users WHERE token = ?");
        $stmt->execute([$token]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }
    return null;
}

function requireAuth($pdo) {
    $headers = getallheaders();
    $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
        echo json_encode(['success' => false, 'error' => 'No autorizado']);
        exit;
    }
    $token = $matches[1];
    $stmt = $pdo->prepare("SELECT id, username FROM users WHERE token = ?");
    $stmt->execute([$token]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$user) {
        echo json_encode(['success' => false, 'error' => 'Token inválido o expirado']);
        exit;
    }
    return $user;
}

// ==========================================
// ENRUTADOR DE ACCIONES (API)
// ==========================================
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$data = json_decode(file_get_contents('php://input'), true);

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
        
        // CORRECCIÓN: Insertamos en la columna 'password_hash'
        $stmt = $pdo->prepare("INSERT INTO users (username, password_hash, token) VALUES (?, ?, ?)");
        $stmt->execute([$username, $hash, $token]);
        
        echo json_encode(['success' => true, 'token' => $token, 'username' => $username]);
        exit;
    }

    // --- 2. LOGIN ---
    if ($action === 'login' && $method === 'POST') {
        $username = trim($data['username'] ?? '');
        $password = $data['password'] ?? '';

        // CORRECCIÓN: Seleccionamos la columna 'password_hash'
        $stmt = $pdo->prepare("SELECT id, username, password_hash FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        // CORRECCIÓN: Verificamos contra 'password_hash'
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

    // --- 3. OBTENER LISTAS (El backend ahora protege las listas privadas) ---
    if ($action === 'get_lists' && $method === 'GET') {
        $currentUser = getOptionalUser($pdo);
        $currentUserId = $currentUser ? $currentUser['id'] : 0;

        // CONSULTA SEGURA: Solo trae públicas (0) o las privadas del usuario actual
        $sql = "SELECT l.*, u.username 
                FROM lists l 
                LEFT JOIN users u ON l.user_id = u.id 
                WHERE l.is_private = 0 OR l.user_id = :user_id 
                ORDER BY l.created_at DESC";
                
        $stmt = $pdo->prepare($sql);
        $stmt->execute(['user_id' => $currentUserId]);
        $allLists = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Añadir items (para miniatura) y likes a cada lista
        foreach ($allLists as &$list) {
            // Últimos 4 items para los posters miniatura
            $stmtItems = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = ? ORDER BY added_at DESC LIMIT 4");
            $stmtItems->execute([$list['id']]);
            $list['items'] = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

            // Likes totales
            $stmtLikes = $pdo->prepare("SELECT COUNT(*) FROM list_likes WHERE list_id = ?");
            $stmtLikes->execute([$list['id']]);
            $list['likes_count'] = intval($stmtLikes->fetchColumn());

            // Saber si yo le di like
            $list['user_liked'] = false;
            if ($currentUserId) {
                $stmtMyLike = $pdo->prepare("SELECT id FROM list_likes WHERE list_id = ? AND user_id = ?");
                $stmtMyLike->execute([$list['id'], $currentUserId]);
                if ($stmtMyLike->fetch()) $list['user_liked'] = true;
            }
        }

        echo json_encode($allLists);
        exit;
    }

    // --- 4. CREAR LISTA (Actualizado con tags) ---
   if ($action === 'create_list' && $method === 'POST') {
        $user = requireAuth($pdo);
        $title = trim($data['title'] ?? '');
        $is_private = !empty($data['is_private']) ? 1 : 0;
        $tags = trim($data['tags'] ?? 'General');
        $allow_collaborate = !empty($data['allow_collaborate']) ? 1 : 0; // NUEVO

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

        $stmt = $pdo->prepare("DELETE FROM lists WHERE id = ? AND user_id = ?");
        $stmt->execute([$list_id, $user['id']]);
        echo json_encode(['success' => true]);
        exit;
    }

    // --- 6. TOGGLE LIKE (Sistema de Likes) ---
    if ($action === 'toggle_like' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);

        $stmtCheck = $pdo->prepare("SELECT id FROM list_likes WHERE list_id = ? AND user_id = ?");
        $stmtCheck->execute([$list_id, $user['id']]);
        $existingLike = $stmtCheck->fetch(PDO::FETCH_ASSOC);

        if ($existingLike) {
            $pdo->prepare("DELETE FROM list_likes WHERE id = ?")->execute([$existingLike['id']]);
            $liked = false;
        } else {
            $pdo->prepare("INSERT INTO list_likes (list_id, user_id) VALUES (?, ?)")->execute([$list_id, $user['id']]);
            $liked = true;
        }

        $countData = $pdo->prepare("SELECT COUNT(*) FROM list_likes WHERE list_id = ?");
        $countData->execute([$list_id]);
        $total = $countData->fetchColumn();

        echo json_encode(['success' => true, 'liked' => $liked, 'likes_count' => intval($total)]);
        exit;
    }

    // --- 7. AÑADIR ITEM A LA LISTA ---
    if ($action === 'add_item' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);
        $tmdb_id = intval($data['tmdb_id'] ?? 0);
        $media_type = $data['media_type'] ?? 'movie';
        // Verificar si el usuario es el dueño O si la lista permite colaboración abierta
        $stmt = $pdo->prepare("SELECT user_id, allow_collaborate FROM lists WHERE id = ?");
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

        // Validar si la lista es suya (o si es colaborador, aquí simplificamos a dueño)
        $stmtOwn = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
        $stmtOwn->execute([$list_id, $user['id']]);
        if (!$stmtOwn->fetch()) {
            echo json_encode(['success' => false, 'error' => 'No tienes permisos para editar esta lista.']);
            exit;
        }

        // Verificar duplicados
        $stmtDup = $pdo->prepare("SELECT id FROM list_items WHERE list_id = ? AND tmdb_id = ? AND media_type = ?");
        $stmtDup->execute([$list_id, $tmdb_id, $media_type]);
        if ($stmtDup->fetch()) {
            echo json_encode(['success' => false, 'error' => 'duplicate']);
            exit;
        }

        $stmt = $pdo->prepare("INSERT INTO list_items (list_id, tmdb_id, media_type) VALUES (?, ?, ?)");
        $stmt->execute([$list_id, $tmdb_id, $media_type]);
        echo json_encode(['success' => true]);
        exit;
    }

    // --- 8. OBTENER ITEMS DE UNA LISTA ---
    if ($action === 'get_items' && $method === 'GET') {
        $list_id = intval($_GET['list_id'] ?? 0);
        $stmt = $pdo->prepare("SELECT tmdb_id, media_type FROM list_items WHERE list_id = ? ORDER BY added_at DESC");
        $stmt->execute([$list_id]);
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
        exit;
    }

    // --- 9. QUITAR ITEM DE LA LISTA ---
    if ($action === 'remove_item' && $method === 'POST') {
        $user = requireAuth($pdo);
        $list_id = intval($data['list_id'] ?? 0);
        $tmdb_id = intval($data['tmdb_id'] ?? 0);
// Verificar si el usuario es el dueño O si la lista permite colaboración abierta
        $stmt = $pdo->prepare("SELECT user_id, allow_collaborate FROM lists WHERE id = ?");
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
        // Validar dueño
        $stmtOwn = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
        $stmtOwn->execute([$list_id, $user['id']]);
        if ($stmtOwn->fetch()) {
            $stmt = $pdo->prepare("DELETE FROM list_items WHERE list_id = ? AND tmdb_id = ?");
            $stmt->execute([$list_id, $tmdb_id]);
            echo json_encode(['success' => true]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Sin permisos']);
        }
        exit;
    }

    // --- 10. MARCAR/DESMARCAR COMO VISTO ---
    if ($action === 'toggle_watched' && $method === 'POST') {
        $user = requireAuth($pdo);
        $tmdb_id = intval($data['tmdb_id'] ?? 0);
        $media_type = $data['media_type'] ?? 'movie';

        $stmtCheck = $pdo->prepare("SELECT id FROM watched WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
        $stmtCheck->execute([$user['id'], $tmdb_id, $media_type]);
        
        if ($row = $stmtCheck->fetch()) {
            $pdo->prepare("DELETE FROM watched WHERE id = ?")->execute([$row['id']]);
        } else {
            $pdo->prepare("INSERT INTO watched (user_id, tmdb_id, media_type) VALUES (?, ?, ?)")->execute([$user['id'], $tmdb_id, $media_type]);
        }
        echo json_encode(['success' => true]);
        exit;
    }

    // --- 11. OBTENER VISTOS DEL USUARIO ---
    if ($action === 'get_watched' && $method === 'GET') {
        $user = requireAuth($pdo);
        $stmt = $pdo->prepare("SELECT tmdb_id, media_type FROM watched WHERE user_id = ?");
        $stmt->execute([$user['id']]);
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
        exit;
    }

    // --- 12. OBTENER RESEÑAS DE UN TÍTULO ---
    if ($action === 'get_reviews' && $method === 'GET') {
        $tmdb_id = intval($_GET['tmdb_id'] ?? 0);
        $media_type = $_GET['media_type'] ?? 'movie';

        $stmt = $pdo->prepare("
            SELECT r.review_text, r.rating, r.updated_at, u.username 
            FROM reviews r 
            JOIN users u ON r.user_id = u.id 
            WHERE r.tmdb_id = ? AND r.media_type = ? 
            ORDER BY r.updated_at DESC
        ");
        $stmt->execute([$tmdb_id, $media_type]);
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
        exit;
    }

    // --- 13. GUARDAR RESEÑA Y PUNTUACIÓN ---
    if ($action === 'save_review' && $method === 'POST') {
        $user = requireAuth($pdo);
        $tmdb_id = intval($data['tmdb_id'] ?? 0);
        $media_type = $data['media_type'] ?? 'movie';
        $review_text = trim($data['review_text'] ?? '');
        $rating = isset($data['rating']) ? intval($data['rating']) : null;
        if ($rating === 0) $rating = null; // Si mandan "0" es "Sin calificar"

        $stmtCheck = $pdo->prepare("SELECT id FROM reviews WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
        $stmtCheck->execute([$user['id'], $tmdb_id, $media_type]);
        
        if ($row = $stmtCheck->fetch()) {
            if ($review_text === '' && $rating === null) {
                // Borrar si lo vació
                $pdo->prepare("DELETE FROM reviews WHERE id = ?")->execute([$row['id']]);
            } else {
                $pdo->prepare("UPDATE reviews SET review_text = ?, rating = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")->execute([$review_text, $rating, $row['id']]);
            }
        } else {
            if ($review_text !== '' || $rating !== null) {
                $pdo->prepare("INSERT INTO reviews (user_id, tmdb_id, media_type, review_text, rating) VALUES (?, ?, ?, ?, ?)")->execute([$user['id'], $tmdb_id, $media_type, $review_text, $rating]);
            }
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

    // --- 15. ACTUALIZAR PERFIL CON SUBIDA SEGURA DE IMAGEN ---
    if ($action === 'update_profile' && $method === 'POST') {
        $user = requireAuth($pdo);
        $bio = trim($_POST['bio'] ?? '');
        $avatar_url = null;

        // Verificar si se subió un archivo de imagen
        if (isset($_FILES['avatar']) && $_FILES['avatar']['error'] === UPLOAD_ERR_OK) {
            $file = $_FILES['avatar'];
            
            // Seguridad: Validar tamaño máximo (Ej: 2 Megabytes)
            if ($file['size'] > 2 * 1024 * 1024) {
                echo json_encode(['success' => false, 'error' => 'La imagen es demasiado pesada. Máximo 2MB.']);
                exit;
            }

            // Seguridad: Validar tipo real de imagen (anti-bots / archivos falsos)
            $allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            $mimeType = finfo_file($finfo, $file['tmp_name']);
            finfo_close($finfo);

            if (!in_array($mimeType, $allowedTypes)) {
                echo json_encode(['success' => false, 'error' => 'Formato no válido. Solo se permiten JPG, PNG o WebP.']);
                exit;
            }

            // Generar nombre único y seguro para evitar sobrescrituras
            $extension = pathinfo($file['name'], PATHINFO_EXTENSION);
            $fileName = 'avatar_' . $user['id'] . '_' . time() . '.' . strtolower($extension);
            $uploadDir = __DIR__ . '/../uploads/';
            
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0755, true);
            }

            $destination = $uploadDir . $fileName;

            if (move_uploaded_file($file['tmp_name'], $destination)) {
                // Ruta relativa pública que se guarda en la base de datos
                $avatar_url = 'uploads/' . $fileName;
            }
        }

        // Actualizar en base de datos
        if ($avatar_url) {
            $stmt = $pdo->prepare("UPDATE users SET avatar_url = ?, bio = ? WHERE id = ?");
            $stmt->execute([$avatar_url, $bio, $user['id']]);
        } else {
            // Si no subió foto nueva, solo actualizamos la bio
            $stmt = $pdo->prepare("UPDATE users SET bio = ? WHERE id = ?");
            $stmt->execute([$bio, $user['id']]);
        }

        echo json_encode(['success' => true, 'avatar_url' => $avatar_url]);
        exit;
    }
    // --- 16. OBTENER PERFIL PÚBLICO Y SUS LISTAS ---
    if ($action === 'get_public_profile' && $method === 'GET') {
        $username = trim($_GET['username'] ?? '');
        
        // Buscar usuario
        $stmt = $pdo->prepare("SELECT id, username, avatar_url, bio FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $profileUser = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$profileUser) {
            echo json_encode(['error' => 'Usuario no encontrado']);
            exit;
        }

        // Buscar sus listas públicas
        $stmtLists = $pdo->prepare("SELECT * FROM lists WHERE user_id = ? AND is_private = 0 ORDER BY id DESC");
        $stmtLists->execute([$profileUser['id']]);
        $lists = $stmtLists->fetchAll(PDO::FETCH_ASSOC);

        // Añadir items y likes a cada lista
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
    // Acción no encontrada
    http_response_code(404);
    echo json_encode(['success' => false, 'error' => 'Endpoint no válido']);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}