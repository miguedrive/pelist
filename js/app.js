const TMDB_API_KEY = 'e0c06cbb60f5b64f4da817e0520d0c27'; // <-- Tu API Key activa
const MI_API_URL = 'api/index.php';

let currentListId = null;
let currentListOwner = '';
let currentSelectedMovie = null;
let isRegistering = false;
let isNewListPrivate = false;
let allLists = [];
let currentTab = 'public'; // Puede ser 'public' o 'private'

// Referencias DOM
const dashboardView = document.getElementById('dashboardView');
const listView = document.getElementById('listView');
const searchModal = document.getElementById('searchModal');
const authModal = document.getElementById('authModal');
const createListModal = document.getElementById('createListModal');
const movieDetailModal = document.getElementById('movieDetailModal');
const listsContainer = document.getElementById('listsContainer');
const moviesContainer = document.getElementById('moviesContainer');
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
const searchListsInput = document.getElementById('searchListsInput');
const newListTitleInput = document.getElementById('newListTitleInput');
const globalSearchInput = document.getElementById('globalSearchInput');
const globalSearchResults = document.getElementById('globalSearchResults');
const btnTabPublicas = document.getElementById('btnTabPublicas');
const btnTabPrivadas = document.getElementById('btnTabPrivadas');

// Elementos de Auth
const authForm = document.getElementById('authForm');
const authTitle = document.getElementById('authTitle');
const authSubtitle = document.getElementById('authSubtitle');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const authToggleMode = document.getElementById('authToggleMode');
const authError = document.getElementById('authError');
const userDisplay = document.getElementById('userDisplay');
const btnLogout = document.getElementById('btnLogout');
const btnLoginNav = document.getElementById('btnLoginNav');

// Elementos del Modal de Película
const modalPosterContainer = document.getElementById('modalPosterContainer');
const modalMediaType = document.getElementById('modalMediaType');
const modalTitle = document.getElementById('modalTitle');
const modalOverview = document.getElementById('modalOverview');
const modalReviewInput = document.getElementById('modalReviewInput');
const modalReviewsList = document.getElementById('modalReviewsList');

// Inicialización
updateHeaderUI();
loadDashboard();

function updateHeaderUI() {
    const username = localStorage.getItem('pelist_user');
    if (username) {
        userDisplay.innerText = `Hola, ${username}`;
        userDisplay.classList.remove('hidden');
        btnLogout.classList.remove('hidden');
        btnLoginNav.classList.add('hidden');
        // Mostramos la pestaña de privadas porque está logueado
        if (btnTabPrivadas) btnTabPrivadas.classList.remove('hidden');
    } else {
        userDisplay.classList.add('hidden');
        btnLogout.classList.add('hidden');
        btnLoginNav.classList.remove('hidden');
        // Ocultamos la pestaña de privadas porque es un invitado
        if (btnTabPrivadas) btnTabPrivadas.classList.add('hidden');
        // Si cierra sesión, forzamos a que vuelva a ver las públicas
        setTab('public');
    }
}

// Cierre de Modales
document.getElementById('btnCerrarAuth').addEventListener('click', () => authModal.classList.add('hidden'));
document.getElementById('btnCerrarCreateModal').addEventListener('click', () => createListModal.classList.add('hidden'));
document.getElementById('btnCerrarMovieModal').addEventListener('click', () => movieDetailModal.classList.add('hidden'));

// Alternar visibilidad de la lista pública/privada en el modal
function setListPrivacy(isPrivate) {
    isNewListPrivate = isPrivate;
    const btnPub = document.getElementById('btnOptPublic');
    const btnPriv = document.getElementById('btnOptPrivate');

    if (isPrivate) {
        btnPriv.className = "flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-brand bg-brand/20 text-white font-bold text-sm transition-all cursor-pointer";
        btnPub.className = "flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-white/10 bg-darker text-gray-400 font-semibold text-sm transition-all cursor-pointer hover:border-white/30";
    } else {
        btnPub.className = "flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-brand bg-brand/20 text-white font-bold text-sm transition-all cursor-pointer";
        btnPriv.className = "flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-white/10 bg-darker text-gray-400 font-semibold text-sm transition-all cursor-pointer hover:border-white/30";
    }
}

// Alternar entre Login y Registro
authToggleMode.addEventListener('click', () => {
    isRegistering = !isRegistering;
    authError.classList.add('hidden');
    if (isRegistering) {
        authTitle.innerText = "Crear Cuenta";
        authSubtitle.innerText = "Regístrate para empezar a crear tus listas.";
        authSubmitBtn.innerText = "Registrarse";
        authToggleMode.innerHTML = '¿Ya tienes cuenta? <span class="text-brand font-semibold">Inicia sesión</span>';
    } else {
        authTitle.innerText = "Iniciar Sesión";
        authSubtitle.innerText = "Ingresa para crear o gestionar listas.";
        authSubmitBtn.innerText = "Entrar";
        authToggleMode.innerHTML = '¿No tienes cuenta? <span class="text-brand font-semibold">Regístrate aquí</span>';
    }
});

// Manejo del Formulario de Auth
authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authError.classList.add('hidden');

    const username = document.getElementById('authUsername').value.trim();
    const password = document.getElementById('authPassword').value;
    const action = isRegistering ? 'register' : 'login';

    try {
        const res = await fetch(`${MI_API_URL}?action=${action}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();

        if (!data.success) {
            authError.innerText = data.error || 'Ocurrió un error inesperado';
            authError.classList.remove('hidden');
            return;
        }

        localStorage.setItem('pelist_token', data.token);
        localStorage.setItem('pelist_user', data.username);

        document.getElementById('authUsername').value = '';
        document.getElementById('authPassword').value = '';
        authModal.classList.add('hidden');
        updateHeaderUI();
        loadDashboard();

    } catch (err) {
        authError.innerText = 'Error de conexión con el servidor.';
        authError.classList.remove('hidden');
    }
});

// Cerrar sesión
btnLogout.addEventListener('click', () => {
    localStorage.removeItem('pelist_token');
    localStorage.removeItem('pelist_user');
    updateHeaderUI();
    loadDashboard();
});

// Petición con Autenticación
async function fetchWithAuth(url, options = {}, requireLogin = false) {
    const token = localStorage.getItem('pelist_token');
    
    if (requireLogin && !token) {
        authModal.classList.remove('hidden');
        throw new Error('Autenticación requerida');
    }

    if (token) {
        options.headers = {
            ...options.headers,
            'Authorization': `Bearer ${token}`
        };
    }

    const res = await fetch(url, options);
    if (res.status === 401 && requireLogin) {
        localStorage.clear();
        updateHeaderUI();
        authModal.classList.add('hidden');
        throw new Error('No autorizado');
    }
    return res;
}

// Navegación principal
document.getElementById('brand').addEventListener('click', loadDashboard);
document.getElementById('btnVolver').addEventListener('click', loadDashboard);
document.getElementById('btnCerrarBuscador').addEventListener('click', () => searchModal.classList.add('hidden'));

document.getElementById('btnAbrirBuscador').addEventListener('click', () => {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        authModal.classList.remove('hidden');
        return;
    }
    searchModal.classList.remove('hidden');
    searchInput.value = '';
    searchResults.innerHTML = '<p class="text-gray-500 text-center py-10">Empieza a escribir para buscar en TMDB...</p>';
    setTimeout(() => searchInput.focus(), 100);
});

// Abrir Modal de Nueva Lista
document.getElementById('btnNuevaLista').addEventListener('click', () => {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        authModal.classList.remove('hidden');
        return;
    }
    newListTitleInput.value = '';
    setListPrivacy(false);
    createListModal.classList.remove('hidden');
    setTimeout(() => newListTitleInput.focus(), 100);
});

// Enviar Formulario de Creación de Lista
document.getElementById('createListForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    // En el evento 'submit' de createListForm:
    const title = newListTitleInput.value.trim();
    const tags = document.getElementById('newListTagInput').value; // <-- Capturamos el tag
    
    if (!title) return;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=create_list`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                title: title, 
                is_private: isNewListPrivate ? 1 : 0, 
                tags: tags
            })
        }, true);

        const data = await res.json();
        if (data.success) {
            createListModal.classList.add('hidden');
            loadDashboard();
        } else {
            alert(data.error || 'No se pudo crear la lista.');
        }
    } catch (e) {
        console.error(e);
    }
});

// Invitar Colaborador
document.getElementById('btnInvitar').addEventListener('click', async () => {
    const usernameAInvitar = prompt('Ingresa el nombre de usuario exacto a invitar:');
    if (!usernameAInvitar) return;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=add_collaborator`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentListId, username: usernameAInvitar.trim() })
        }, true);

        const data = await res.json();
        if (data.success) {
            alert(`¡@${usernameAInvitar} ahora puede editar esta lista!`);
        } else {
            alert(data.error || 'No se pudo agregar al colaborador.');
        }
    } catch (e) {
        console.error(e);
    }
});

// Eliminar Lista Completa
document.getElementById('btnEliminarLista').addEventListener('click', async () => {
    if (!confirm('¿Estás seguro de que quieres eliminar esta lista por completo? Esta acción no se puede deshacer.')) return;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=delete_list`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentListId })
        }, true);

        const data = await res.json();
        if (data.success) {
            loadDashboard();
        } else {
            alert(data.error || 'No se pudo eliminar la lista.');
        }
    } catch (e) {
        console.error(e);
    }
});

// Dar / Quitar Like a una Lista
async function toggleLike(listId, event) {
    if (event) event.stopPropagation();

    const token = localStorage.getItem('pelist_token');
    if (!token) {
        authModal.classList.remove('hidden');
        return;
    }

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=toggle_like`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: listId })
        }, true);

        const data = await res.json();
        if (data.success) {
            const targetList = allLists.find(l => l.id === listId);
            if (targetList) {
                targetList.likes_count = data.likes_count;
                targetList.user_liked = data.liked;
            }
            renderLists(allLists);
        }
    } catch (e) {
        console.error(e);
    }
}

// Renderizar Listas en el Dashboard (Con diseño limpio y ordenado)
function renderLists(listas) {
    if (listas.length === 0) {
        listsContainer.innerHTML = '<p class="text-gray-500 col-span-full text-center py-10">No se encontraron colecciones.</p>';
        return;
    }

    listsContainer.innerHTML = listas.map(lista => {
        let postersHTML = '';
        if (lista.items && lista.items.length > 0) {
            postersHTML = `
                <div class="flex gap-2 mt-4 overflow-hidden h-20 items-center">
                    ${lista.items.map(item => `
                        <div class="w-12 h-16 bg-darker rounded overflow-hidden flex-shrink-0 border border-white/10 shadow">
                            <div class="poster-preview" data-type="${item.media_type}" data-id="${item.tmdb_id}"></div>
                        </div>
                    `).join('')}
                </div>
            `;
        } else {
            postersHTML = `<p class="text-xs text-gray-600 mt-4 italic">Colección vacía</p>`;
        }
        const tagBadge = lista.tags ? `<span class="text-[10px] bg-brand/10 text-brand border border-brand/20 px-2 py-0.5 rounded-full font-bold">${lista.tags}</span>` : '';
        const usernameText = lista.username ? `@${lista.username}` : '@anónimo';
        const privacyBadge = lista.is_private 
            ? `<span class="text-[10px] bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded-full font-bold">🔒 Privada</span>` 
            : `<span class="text-[10px] bg-white/5 text-gray-400 border border-white/10 px-2 py-0.5 rounded-full font-bold">🌐 Pública</span>`;
        
        const isLikedClass = lista.user_liked ? 'text-red-500 bg-red-500/10 border-red-500/30' : 'text-gray-400 bg-white/5 border-white/10 hover:text-white';
        
        const escapedTitle = lista.title.replace(/'/g, "\\'");
        const escapedOwner = (lista.username || '').replace(/'/g, "\\'");

        return `
            <div onclick="openList(${lista.id}, '${escapedTitle}', '${escapedOwner}')" class="group bg-surface border border-white/5 p-6 rounded-xl cursor-pointer hover:border-white/25 hover:bg-surface/80 transition-all shadow-lg hover:-translate-y-1 flex flex-col justify-between">
                <div>
                    <div class="flex items-center justify-between mb-2">
                        <span class="text-xs font-semibold text-brand tracking-wide">
                            ${usernameText}
                        </span>
                        <div class="flex items-center gap-2">
                            ${privacyBadge}
                            <button onclick="toggleLike(${lista.id}, event)" class="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition-all cursor-pointer ${isLikedClass}">
                                <span>❤️</span> <span>${lista.likes_count || 0}</span>
                            </button>
                        </div>
                    </div>
                    <h3 class="font-bold text-xl text-white group-hover:text-brand transition-colors">${lista.title}</h3>
                    <p class="text-xs text-gray-500 mt-1">Ver colección &rarr;</p>
                </div>
                ${postersHTML}
            </div>
        `;
    }).join('');

    document.querySelectorAll('.poster-preview').forEach(async el => {
        const type = el.dataset.type;
        const id = el.dataset.id;
        try {
            const res = await fetch(`https://api.themoviedb.org/3/${type}/${id}?api_key=${TMDB_API_KEY}&language=es-ES`);
            const info = await res.json();
            if (info && info.poster_path) {
                el.innerHTML = `<img src="https://image.tmdb.org/t/p/w200${info.poster_path}" class="w-full h-full object-cover" alt="Poster">`;
            } else {
                el.innerHTML = `<div class="w-full h-full flex items-center justify-center text-[9px] text-gray-500">N/A</div>`;
            }
        } catch(e) {
            el.innerHTML = `<div class="w-full h-full flex items-center justify-center text-[9px] text-gray-500">N/A</div>`;
        }
    });
}

// Cargar Dashboard
async function loadDashboard() {
    // 1. Ocultar vistas secundarias
    listView.classList.add('hidden');
    movieDetailModal.classList.add('hidden');
    searchModal.classList.add('hidden');
    authModal.classList.add('hidden');
    createListModal.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    
    // 2. Limpiar buscador global
    if (typeof globalSearchInput !== 'undefined') {
        globalSearchInput.value = '';
        globalSearchResults.classList.add('hidden');
    }
    initHeroCarousel();
    // 3. Mostrar mensaje de carga
    listsContainer.innerHTML = '<div class="col-span-full py-20 text-center text-gray-500 animate-pulse">Cargando colecciones...</div>';
    
    // 4. Hacer la petición al servidor
    try {
        const token = localStorage.getItem('pelist_token');
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`${MI_API_URL}?action=get_lists`, { headers });
        
        const data = await res.json();
        
        // Si data NO es un array (ej. devolvió un error de base de datos), detenemos el proceso
        if (!Array.isArray(data)) {
            throw new Error(data.error || 'El servidor no devolvió una lista válida.');
        }

        allLists = data;
        
        // Dependiendo de si ya declaramos applyFiltersAndRender o usamos renderLists directo
        if (typeof applyFiltersAndRender === 'function') {
            applyFiltersAndRender();
        } else {
            renderLists(allLists);
        }

    } catch (e) {
        listsContainer.innerHTML = `<p class="text-red-500 col-span-full text-center py-10">Error del servidor: ${e.message}</p>`;
    }
}

// Función maestra para aplicar filtros (Pestañas + Buscador de texto)
function applyFiltersAndRender() {
    const query = searchListsInput.value.toLowerCase();
    const currentUsername = localStorage.getItem('pelist_user');

    let listasFiltradas = allLists.filter(lista => {
        // 1. Filtrar por pestaña (Pública o Privada)
        let pasaFiltroPestana = false;
        if (currentTab === 'public') {
            pasaFiltroPestana = (lista.is_private == 0 || lista.is_private === false);
        } else if (currentTab === 'private') {
            pasaFiltroPestana = (lista.is_private == 1 || lista.is_private === true) && (lista.username === currentUsername);
        }

        // 2. Filtrar por texto del buscador
        let pasaFiltroTexto = lista.title.toLowerCase().includes(query);

        return pasaFiltroPestana && pasaFiltroTexto;
    });

    renderLists(listasFiltradas);
}

// Buscador local de listas
searchListsInput.addEventListener('input', applyFiltersAndRender);

// Cambiar a pestaña Públicas
btnTabPublicas.addEventListener('click', () => {
    setTab('public');
    applyFiltersAndRender();
});

// Cambiar a pestaña Privadas
btnTabPrivadas.addEventListener('click', () => {
    setTab('private');
    applyFiltersAndRender();
});

// Función para cambiar los estilos visuales de los botones
function setTab(tab) {
    currentTab = tab;
    if (tab === 'public') {
        btnTabPublicas.className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-brand text-white shadow-lg cursor-pointer border border-brand";
        btnTabPrivadas.className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer hover:border-white/30";
    } else {
        btnTabPrivadas.className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-brand text-white shadow-lg cursor-pointer border border-brand";
        btnTabPublicas.className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer hover:border-white/30";
    }
}

async function openList(id, title, ownerUsername) {
    currentListId = id;
    currentListOwner = ownerUsername;
    document.getElementById('currentListTitle').innerText = title;
    dashboardView.classList.add('hidden');
    listView.classList.remove('hidden');
    
    const currentUsername = localStorage.getItem('pelist_user');
    const token = localStorage.getItem('pelist_token');
    const btnEliminarLista = document.getElementById('btnEliminarLista');
    const btnInvitar = document.getElementById('btnInvitar');

    if (currentUsername && ownerUsername && currentUsername === ownerUsername) {
        btnEliminarLista.classList.remove('hidden');
        btnInvitar.classList.remove('hidden');
    } else {
        btnEliminarLista.classList.add('hidden');
        btnInvitar.classList.add('hidden');
    }

    moviesContainer.innerHTML = '<div class="col-span-full py-20 text-center text-gray-500 animate-pulse">Sincronizando base de datos...</div>';
    
    try {
        // 1. Pedir los ítems de la lista
        const resItems = await fetch(`${MI_API_URL}?action=get_items&list_id=${id}`);
        const items = await resItems.json();
        
        if (!Array.isArray(items)) {
            throw new Error(items.error || 'Error al obtener los ítems de la lista.');
        }

        // 2. Pedir los vistos solo si hay token, asegurando que devuelva un array seguro
        let watchedSet = new Set();
        if (token) {
            try {
                const watchedRes = await fetchWithAuth(`${MI_API_URL}?action=get_watched`);
                const watchedData = await watchedRes.json();
                if (Array.isArray(watchedData)) {
                    watchedSet = new Set(watchedData.map(w => `${w.media_type}_${w.tmdb_id}`));
                }
            } catch (err) {
                // Si falla el token, simplemente no marcamos nada como visto pero dejamos cargar la lista
                console.warn('No se pudieron cargar los marcados como vistos.');
            }
        }
        
        if (items.length === 0) {
            moviesContainer.innerHTML = `
                <div class="col-span-full py-20 flex flex-col items-center justify-center border-2 border-dashed border-white/10 rounded-xl">
                    <p class="text-gray-400 mb-4 text-lg">Esta colección está vacía.</p>
                </div>`;
            return;
        }
        
        const promesasTMDB = items.map(item => 
            fetch(`https://api.themoviedb.org/3/${item.media_type}/${item.tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`)
            .then(res => res.json())
            .catch(() => null)
        );
        
        const detallesTMDB = await Promise.all(promesasTMDB);
        
        moviesContainer.innerHTML = detallesTMDB.map(info => {
            if (!info || !info.id) return '';
            const mediaType = info.name ? 'tv' : 'movie';
            const isWatched = watchedSet.has(`${mediaType}_${info.id}`);
            const movieTitleEscaped = (info.title || info.name).replace(/'/g, "\\'");
            const posterUrl = info.poster_path ? `https://image.tmdb.org/t/p/w500${info.poster_path}` : 'https://via.placeholder.com/500x750?text=Sin+Imagen';
            const overviewEscaped = (info.overview || 'Sin sinopsis disponible.').replace(/'/g, "\\'");

            return `
                <div onclick="openMovieDetailModal(${info.id}, '${mediaType}', '${movieTitleEscaped}', '${posterUrl}', '${overviewEscaped}')" class="group relative aspect-[2/3] rounded-xl overflow-hidden shadow-xl bg-surface transition-all cursor-pointer ${isWatched ? 'opacity-60 ring-2 ring-emerald-500/50' : ''}">
                    <img src="${posterUrl}" alt="${info.title || info.name}" class="w-full h-full object-cover group-hover:scale-110 group-hover:opacity-40 transition-all duration-500">
                    
                    <button onclick="toggleWatched(${info.id}, '${mediaType}', event)" title="Marcar como visto" class="absolute top-2 left-2 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 z-10 font-bold text-sm cursor-pointer ${isWatched ? 'bg-emerald-600 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-black/60 hover:bg-emerald-600 text-gray-300 hover:text-white opacity-0 group-hover:opacity-100'}">
                        &#10003;
                    </button>

                    <button onclick="removeMovieFromList(${info.id}, event)" title="Quitar de la lista" class="absolute top-2 right-2 bg-black/70 hover:bg-brand text-white w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 z-10 font-bold text-lg cursor-pointer">
                        &times;
                    </button>

                    <div class="absolute inset-0 flex items-center justify-center p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                        <h4 class="text-white font-bold text-center text-lg drop-shadow-md">${info.title || info.name}</h4>
                    </div>
                </div>
            `;
        }).join('');

    } catch (e) {
        moviesContainer.innerHTML = `<p class="text-red-500 col-span-full text-center py-10">Error al cargar la lista: ${e.message}</p>`;
    }
}

// Abrir Modal Detalle de Película / Serie y sus Reseñas
async function openMovieDetailModal(tmdb_id, media_type, title, posterUrl, overview) {
    currentSelectedMovie = { tmdb_id, media_type, title };
    
    modalTitle.innerText = title;
    modalMediaType.innerText = media_type === 'movie' ? 'Película' : 'Serie';
    modalOverview.innerText = overview;
    modalPosterContainer.innerHTML = `<img src="${posterUrl}" class="w-full h-full object-cover" alt="${title}">`;
    modalReviewInput.value = '';
    document.getElementById('modalUserRating').value = '0';
    
    // Obtener la puntuación global de TMDB en tiempo real
    try {
        const tmdbRes = await fetch(`https://api.themoviedb.org/3/${media_type}/${tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`);
        const tmdbData = await tmdbRes.json();
        if (tmdbData && tmdbData.vote_average) {
            document.getElementById('modalTmdbRating').innerHTML = `⭐ TMDB: ${tmdbData.vote_average.toFixed(1)}/10`;
        } else {
            document.getElementById('modalTmdbRating').innerHTML = `⭐ TMDB: N/A`;
        }
    } catch (e) {
        document.getElementById('modalTmdbRating').innerHTML = `⭐ TMDB: N/A`;
    }

    modalReviewsList.innerHTML = '<p class="text-gray-500 text-sm text-center py-4 animate-pulse">Cargando reseñas...</p>';
    movieDetailModal.classList.remove('hidden');

    try {
        const res = await fetch(`${MI_API_URL}?action=get_reviews&tmdb_id=${tmdb_id}&media_type=${media_type}`);
        const reviews = await res.json();
        
        const currentUsername = localStorage.getItem('pelist_user');

        if (reviews.length === 0) {
            modalReviewsList.innerHTML = '<p class="text-gray-500 text-xs italic text-center py-4">Aún no hay reseñas para este título. ¡Sé el primero en dejar una!</p>';
            return;
        }

        modalReviewsList.innerHTML = reviews.map(rev => `
            <div class="bg-darker border border-white/5 rounded-xl p-4">
                <div class="flex items-center justify-between mb-2">
                    <div class="flex items-center gap-2">
                        <span class="font-bold text-brand text-xs">@${rev.username}</span>
                        ${rev.rating ? `<span class="bg-yellow-500/10 text-yellow-400 text-[10px] font-bold px-2 py-0.5 rounded border border-yellow-500/20">⭐ ${rev.rating}/10</span>` : ''}
                    </div>
                    <span class="text-[10px] text-gray-500">${new Date(rev.updated_at).toLocaleDateString()}</span>
                </div>
                <p class="text-gray-200 text-sm leading-relaxed">${rev.review_text}</p>
            </div>
        `).join('');

        const myReview = reviews.find(r => r.username === currentUsername);
        if (myReview) {
            modalReviewInput.value = myReview.review_text;
            if (myReview.rating) {
                document.getElementById('modalUserRating').value = myReview.rating;
            }
        }

    } catch (e) {
        modalReviewsList.innerHTML = '<p class="text-red-400 text-xs text-center py-4">Error al cargar reseñas.</p>';
    }
}

// Guardar Reseña y Puntuación Personal
document.getElementById('btnGuardarReviewModal').addEventListener('click', async () => {
    if (!currentSelectedMovie) return;
    const review_text = modalReviewInput.value.trim();
    const rating = parseInt(document.getElementById('modalUserRating').value) || null;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=save_review`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tmdb_id: currentSelectedMovie.tmdb_id,
                media_type: currentSelectedMovie.media_type,
                review_text,
                rating
            })
        }, true);

        const data = await res.json();
        if (data.success) {
            openMovieDetailModal(
                currentSelectedMovie.tmdb_id, 
                currentSelectedMovie.media_type, 
                currentSelectedMovie.title, 
                modalPosterContainer.querySelector('img').src, 
                modalOverview.innerText
            );
        } else {
            alert(data.error || 'No se pudo guardar la reseña.');
        }
    } catch (e) {
        console.error(e);
    }
});

// Visto
async function toggleWatched(tmdb_id, media_type, event) {
    if(event) event.stopPropagation();
    
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        authModal.classList.remove('hidden');
        return;
    }

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=toggle_watched`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tmdb_id, media_type })
        }, true);

        const data = await res.json();
        if (data.success) {
            openList(currentListId, document.getElementById('currentListTitle').innerText, currentListOwner);
        }
    } catch (e) {
        console.error(e);
    }
}

// Eliminar película
async function removeMovieFromList(tmdb_id, event) {
    if(event) event.stopPropagation();
    
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        authModal.classList.remove('hidden');
        return;
    }

    if (!confirm('¿Seguro que quieres quitar este título de la lista?')) return;
    
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=remove_item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentListId, tmdb_id })
        }, true);
        
        const data = await res.json();
        if (!data.success && data.error) {
            alert(data.error);
            return;
        }

        openList(currentListId, document.getElementById('currentListTitle').innerText, currentListOwner);
    } catch (e) {}
}

// Buscador de TMDB Definitivo (Sin cerrar buscador, con tilde verde y soporte adulto/regional)
let timeoutBuscador;
searchInput.addEventListener('input', (e) => {
    clearTimeout(timeoutBuscador);
    const query = e.target.value.trim();
    if (query.length < 2) return;
    
    searchResults.innerHTML = '<p class="text-gray-500 text-center py-4">Buscando en TMDB...</p>';
    
    timeoutBuscador = setTimeout(async () => {
        try {
            const urlTv = `https://api.themoviedb.org/3/search/tv?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}&include_adult=true`;
            const urlMovie = `https://api.themoviedb.org/3/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}&include_adult=true`;

            const [resTv, resMovie] = await Promise.all([
                fetch(urlTv),
                fetch(urlMovie)
            ]);

            const dataTv = await resTv.json();
            const dataMovie = await resMovie.json();

            const mapResultados = new Map();

            if (dataTv.results) {
                dataTv.results.forEach(item => {
                    mapResultados.set(`tv_${item.id}`, { ...item, media_type: 'tv' });
                });
            }

            if (dataMovie.results) {
                dataMovie.results.forEach(item => {
                    mapResultados.set(`movie_${item.id}`, { ...item, media_type: 'movie' });
                });
            }

            const listaResultados = Array.from(mapResultados.values());

            if (listaResultados.length === 0) {
                searchResults.innerHTML = '<p class="text-gray-500 text-center py-4">No se encontraron resultados.</p>';
                return;
            }

            searchResults.innerHTML = listaResultados.map(item => {
                const titulo = item.title || item.name;
                const año = (item.release_date || item.first_air_date || '').split('-')[0];
                const imagen = item.poster_path ? `https://image.tmdb.org/t/p/w92${item.poster_path}` : 'https://via.placeholder.com/92x138?text=N/A';
                const esSerie = item.media_type === 'tv';
                
                return `
                <div class="flex items-center justify-between hover:bg-white/5 p-3 rounded-lg transition-colors border border-transparent hover:border-white/10 group">
                    <div class="flex items-center gap-4">
                        <div class="w-12 h-16 bg-darker rounded overflow-hidden flex-shrink-0">
                            <img src="${imagen}" class="w-full h-full object-cover" alt="${titulo}">
                        </div>
                        <div>
                            <p class="font-bold text-gray-200 group-hover:text-white transition-colors">${titulo} <span class="text-gray-500 font-normal text-sm">(${año})</span></p>
                            <p class="text-xs tracking-widest uppercase ${esSerie ? 'text-blue-400' : 'text-brand'} mt-1 font-semibold">${esSerie ? 'Serie' : 'Película'}</p>
                        </div>
                    </div>
                    <button onclick="addMovieToList(${item.id}, '${item.media_type}', this)" class="bg-white/10 hover:bg-white text-white hover:text-black w-10 h-10 rounded-full flex items-center justify-center font-bold transition-colors cursor-pointer">
                        +
                    </button>
                </div>
                `;
            }).join('');
        } catch (err) {
            searchResults.innerHTML = '<p class="text-red-400 text-center py-4">Error al conectar con TMDB.</p>';
        }
    }, 400);
});

// Guardar Película o Serie en la lista (Sin cerrar el buscador y con feedback de tilde verde)
async function addMovieToList(tmdb_id, media_type, buttonElement) {
    if (!currentListId) return;
    
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=add_item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentListId, tmdb_id, media_type })
        }, true);
        
        const data = await res.json();
        
        if (!data.success) {
            if (data.error === 'duplicate') {
                alert('¡Este título ya está agregado a esta lista!');
            } else {
                alert(data.error || 'No tienes permisos para editar esta lista.');
            }
            return; 
        }
        
        if (buttonElement) {
            buttonElement.innerHTML = '&#10003;';
            buttonElement.classList.remove('bg-white/10', 'hover:bg-white', 'text-white', 'hover:text-black');
            buttonElement.classList.add('bg-emerald-600', 'text-white', 'cursor-default');
            buttonElement.disabled = true;
        }

    } catch (e) {
        console.error(e);
    }
}
// ==========================================
// LÓGICA DEL BUSCADOR GLOBAL GIGANTE
// ==========================================
let globalSearchTimeout;

globalSearchInput.addEventListener('input', (e) => {
    clearTimeout(globalSearchTimeout);
    const query = e.target.value.trim();
    
    if (query.length < 2) {
        globalSearchResults.classList.add('hidden');
        return;
    }
    
    globalSearchResults.classList.remove('hidden');
    globalSearchResults.innerHTML = '<div class="p-8 text-center text-gray-500 animate-pulse">Buscando...</div>';
    
    globalSearchTimeout = setTimeout(async () => {
        try {
            // Buscamos en TMDB
            const urlTv = `https://api.themoviedb.org/3/search/tv?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}&include_adult=true`;
            const urlMovie = `https://api.themoviedb.org/3/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}&include_adult=true`;

            const [resTv, resMovie] = await Promise.all([fetch(urlTv), fetch(urlMovie)]);
            const dataTv = await resTv.json();
            const dataMovie = await resMovie.json();

            const mapResultados = new Map();
            if (dataTv.results) dataTv.results.forEach(item => mapResultados.set(`tv_${item.id}`, { ...item, media_type: 'tv' }));
            if (dataMovie.results) dataMovie.results.forEach(item => mapResultados.set(`movie_${item.id}`, { ...item, media_type: 'movie' }));

            const listaResultados = Array.from(mapResultados.values())
                .sort((a, b) => b.popularity - a.popularity) // Ordenar por popularidad
                .slice(0, 10); // Mostrar los 10 mejores resultados

            if (listaResultados.length === 0) {
                globalSearchResults.innerHTML = '<div class="p-8 text-center text-gray-500">No se encontraron películas ni series.</div>';
                return;
            }

            // Filtrar mis listas (las que he creado yo) para el desplegable
            const currentUsername = localStorage.getItem('pelist_user');
            const misListas = allLists.filter(l => l.username === currentUsername);
            
            let opcionesListas = '<option value="">Selecciona tu lista...</option>';
            misListas.forEach(l => {
                opcionesListas += `<option value="${l.id}">${l.title}</option>`;
            });
            opcionesListas += `<option value="NEW_LIST" class="text-brand font-bold">+ Crear nueva lista...</option>`; // <-- Opción nueva

            globalSearchResults.innerHTML = listaResultados.map(item => {
                const titulo = item.title || item.name;
                const año = (item.release_date || item.first_air_date || '').split('-')[0];
                const imagen = item.poster_path ? `https://image.tmdb.org/t/p/w154${item.poster_path}` : 'https://via.placeholder.com/154x231?text=Sin+Imagen';
                const esSerie = item.media_type === 'tv';
                const sinopsis = item.overview ? (item.overview.substring(0, 120) + '...') : 'No hay sinopsis disponible en TMDB.';
                const nota = item.vote_average ? item.vote_average.toFixed(1) : 'N/A';
                
                return `
                <div class="flex flex-col sm:flex-row gap-4 p-4 hover:bg-white/5 transition-colors">
                    <!-- Póster -->
                    <div class="w-24 h-36 bg-darker rounded shadow-lg overflow-hidden flex-shrink-0">
                        <img src="${imagen}" class="w-full h-full object-cover" alt="${titulo}">
                    </div>
                    
                    <!-- Información -->
                    <div class="flex-grow flex flex-col justify-between">
                        <div>
                            <div class="flex items-start justify-between gap-2">
                                <h4 class="font-bold text-lg text-white">${titulo} <span class="text-gray-500 font-normal text-sm">(${año})</span></h4>
                                <span class="bg-yellow-500/10 text-yellow-400 border border-yellow-500/30 text-[10px] font-bold px-2 py-1 rounded whitespace-nowrap">⭐ ${nota}</span>
                            </div>
                            <span class="text-[10px] tracking-widest uppercase ${esSerie ? 'text-blue-400' : 'text-brand'} font-bold">${esSerie ? 'Serie' : 'Película'}</span>
                            <p class="text-sm text-gray-400 mt-2 leading-relaxed">${sinopsis}</p>
                        </div>
                        
                        <!-- Acciones -->
                        <div class="mt-4 flex items-center gap-2">
                            ${currentUsername ? `
                                <select id="select_global_${item.id}" class="bg-darker border border-white/10 text-white text-xs rounded-lg px-2 py-2 outline-none focus:border-brand flex-grow max-w-[250px]">
                                    ${opcionesListas}
                                </select>
                                <button onclick="addFromGlobal(${item.id}, '${item.media_type}', this)" class="bg-white/10 hover:bg-brand text-white text-xs font-bold px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap">
                                    + Añadir
                                </button>
                            ` : `
                                <span class="text-xs text-brand font-semibold italic">Inicia sesión para agregar a tus listas.</span>
                            `}
                        </div>
                    </div>
                </div>
                `;
            }).join('');
        } catch (err) {
            globalSearchResults.innerHTML = '<div class="p-8 text-center text-red-400">Error al conectar con TMDB.</div>';
        }
    }, 500);
});

// Función para guardar directamente desde el buscador global
async function addFromGlobal(tmdb_id, media_type, btnElement) {
    const selectElement = document.getElementById(`select_global_${tmdb_id}`);
    const list_id = selectElement.value;

    if (!list_id) {
        alert("Por favor, selecciona a qué lista quieres agregarlo.");
        return;
    }

    // SI ELIGIÓ CREAR NUEVA LISTA
    if (list_id === 'NEW_LIST') {
        createListModal.classList.remove('hidden');
        newListTitleInput.value = '';
        setTimeout(() => newListTitleInput.focus(), 100);
        return;
    }

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=add_item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: parseInt(list_id), tmdb_id, media_type })
        }, true);
        
        const data = await res.json();
        
        if (!data.success) {
            if (data.error === 'duplicate') alert('¡Este título ya está en esa lista!');
            else alert(data.error || 'No tienes permisos.');
            return; 
        }
        
        btnElement.innerHTML = '&#10003; Añadido';
        btnElement.classList.remove('bg-white/10', 'hover:bg-brand');
        btnElement.classList.add('bg-emerald-600', 'cursor-default');
        btnElement.disabled = true;

    } catch (e) {
        console.error(e);
    }
}

// Cerrar resultados globales si hacemos clic fuera de la barra
document.addEventListener('click', (e) => {
    if (!globalSearchInput.contains(e.target) && !globalSearchResults.contains(e.target)) {
        globalSearchResults.classList.add('hidden');
    }
});

// Volver a abrir resultados si hacemos clic en la barra y hay texto
globalSearchInput.addEventListener('focus', () => {
    if (globalSearchInput.value.trim().length >= 2) {
        globalSearchResults.classList.remove('hidden');
    }
});
// ==========================================
// ==========================================
// CARRUSEL / BANNER DINÁMICO DE TENDENCIAS (TMDB)
// ==========================================
let heroInterval = null;

// ==========================================
// CARRUSEL INTERACTIVO CON FLECHAS Y MODAL (TMDB)
// ==========================================
let heroItems = [];
let currentHeroIndex = 0;
let heroInterval = null;

async function initHeroCarousel() {
    const container = document.getElementById('heroCarouselContainer');
    const wrapper = document.getElementById('heroCarouselWrapper');
    if (!container || !wrapper) return;

    try {
        const res = await fetch(`https://api.themoviedb.org/3/trending/all/week?api_key=${TMDB_API_KEY}&language=es-ES`);
        const data = await res.json();

        if (!data.results || data.results.length === 0) return;

        // Guardamos los ítems globales que tengan backdrop
        heroItems = data.results.filter(item => item.backdrop_path).slice(0, 6);
        if (heroItems.length === 0) return;

        currentHeroIndex = 0;
        renderHeroSlide();
        startHeroInterval();

        // Pausar rotación automática cuando el mouse está encima
        wrapper.addEventListener('mouseenter', stopHeroInterval);
        wrapper.addEventListener('mouseleave', startHeroInterval);

    } catch (e) {
        container.innerHTML = `<div class="text-gray-600 text-xs text-center">No se pudieron cargar tendencias.</div>`;
    }
}

function renderHeroSlide() {
    const container = document.getElementById('heroCarouselContainer');
    if (!container || heroItems.length === 0) return;

    const item = heroItems[currentHeroIndex];
    const title = item.title || item.name;
    const backdrop = `https://image.tmdb.org/t/p/w780${item.backdrop_path}`;
    const poster = item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : 'https://via.placeholder.com/500x750?text=Sin+Imagen';
    const overview = item.overview || 'Sin sinopsis disponible.';
    const nota = item.vote_average ? item.vote_average.toFixed(1) : 'N/A';
    const mediaType = item.media_type === 'tv' ? 'tv' : 'movie';
    const mediaLabel = item.media_type === 'tv' ? 'Serie' : 'Película';

    const titleEscaped = title.replace(/'/g, "\\'");
    const overviewEscaped = overview.replace(/'/g, "\\'").substring(0, 150) + '...';

    // Al hacer clic en el slide, abrimos el modal de detalle existente
    container.onclick = () => {
        openMovieDetailModal(item.id, mediaType, titleEscaped, poster, overviewEscaped);
    };

    container.innerHTML = `
        <div class="absolute inset-0 transition-opacity duration-700">
            <img src="${backdrop}" class="w-full h-full object-cover opacity-40 hover:opacity-50 transition-opacity" alt="${title}">
            <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/60 to-transparent"></div>

            <div class="absolute bottom-0 left-0 right-0 p-4 flex flex-col justify-end pointer-events-none">
                <div class="flex items-center justify-between mb-1">
                    <span class="text-[10px] uppercase font-bold text-brand tracking-wider">Tendencia • ${mediaLabel}</span>
                    <span class="bg-yellow-500/20 text-yellow-400 text-[10px] font-bold px-2 py-0.5 rounded border border-yellow-500/30">⭐ ${nota}</span>
                </div>
                <h4 class="text-white font-bold text-base truncate pointer-events-auto hover:text-brand transition-colors">${title}</h4>
                <p class="text-gray-400 text-xs mt-1 line-clamp-1">${overview}</p>
            </div>
        </div>
    `;
}

function nextHeroSlide(e) {
    e.stopPropagation();
    if (heroItems.length === 0) return;
    currentHeroIndex = (currentHeroIndex + 1) % heroItems.length;
    renderHeroSlide();
}

function prevHeroSlide(e) {
    e.stopPropagation();
    if (heroItems.length === 0) return;
    currentHeroIndex = (currentHeroIndex - 1 + heroItems.length) % heroItems.length;
    renderHeroSlide();
}

function startHeroInterval() {
    stopHeroInterval();
    heroInterval = setInterval(() => {
        if (heroItems.length > 0) {
            currentHeroIndex = (currentHeroIndex + 1) % heroItems.length;
            renderHeroSlide();
        }
    }, 5000);
}

function stopHeroInterval() {
    if (heroInterval) {
        clearInterval(heroInterval);
        heroInterval = null;
    }
}
// ==========================================