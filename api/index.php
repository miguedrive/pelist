<?php
header('Content-Type: application/json');
require 'config.php';

$action = $_GET['action'] ?? '';

// GET /api/?action=get_lists
if ($action === 'get_lists') {
    $stmt = $pdo->query("SELECT * FROM lists ORDER BY created_at DESC");
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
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