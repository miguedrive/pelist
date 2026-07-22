// ==========================================
// CONFIGURACIÓN GLOBAL
// ==========================================
const MI_API_URL = 'api/index.php';
const TMDB_API_KEY = 'e0c06cbb60f5b64f4da817e0520d0c27'; // Tu API Key

let allLists = [];
let currentListId = null;
let currentListOwner = null;
let currentTab = 'public';
const btnTabPopulares = document.getElementById('btnTabPopulares');
// Caché de miniaturas para no saturar TMDB
const posterCache = {};

async function loadMiniPoster(tmdb_id, media_type, imgId) {
    const cacheKey = `${media_type}_${tmdb_id}`;
    const imgElement = document.getElementById(imgId);
    
    if (!imgElement) return;

    if (posterCache[cacheKey]) {
        imgElement.src = posterCache[cacheKey];
        imgElement.classList.remove('hidden');
        if(imgElement.nextElementSibling) imgElement.nextElementSibling.classList.add('hidden');
        return;
    }

    try {
        const res = await fetch(`https://api.themoviedb.org/3/${media_type}/${tmdb_id}?api_key=${TMDB_API_KEY}`);
        const data = await res.json();
        if (data.poster_path) {
            const url = `https://image.tmdb.org/t/p/w92${data.poster_path}`;
            posterCache[cacheKey] = url;
            imgElement.src = url;
            imgElement.classList.remove('hidden');
            if(imgElement.nextElementSibling) imgElement.nextElementSibling.classList.add('hidden');
        }
    } catch(e) {
        console.warn("No se pudo cargar miniatura:", e);
    }
}

// ==========================================
// REFERENCIAS DOM
// ==========================================
const dashboardView = document.getElementById('dashboardView');
const listView = document.getElementById('listView');
const listsContainer = document.getElementById('listsContainer');
const moviesContainer = document.getElementById('moviesContainer');
const searchListsInput = document.getElementById('searchListsInput');
const newListTitleInput = document.getElementById('newListTitleInput');
const createListModal = document.getElementById('createListModal');
const authModal = document.getElementById('authModal');
const movieDetailModal = document.getElementById('movieDetailModal');
const userDisplay = document.getElementById('userDisplay');
const btnLogout = document.getElementById('btnLogout');
const btnLoginNav = document.getElementById('btnLoginNav');

const globalSearchInput = document.getElementById('globalSearchInput');
const globalSearchResults = document.getElementById('globalSearchResults');
const btnTabPublicas = document.getElementById('btnTabPublicas');
const btnTabPrivadas = document.getElementById('btnTabPrivadas');

// ==========================================
// INICIALIZACIÓN Y AUTH
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    updateHeaderUI();
    loadDashboard();
});

async function updateHeaderUI() {
    const username = localStorage.getItem('pelist_user');
    const userContainer = document.getElementById('userDisplayContainer');
    const userDisplay = document.getElementById('userDisplay');
    const headerAvatar = document.getElementById('headerAvatarImg');

    if (username) {
        if (userDisplay) userDisplay.innerText = username;
        if (userContainer) userContainer.classList.remove('hidden');
        if (btnLogout) btnLogout.classList.remove('hidden');
        if (btnLoginNav) btnLoginNav.classList.add('hidden');
        if (btnTabPrivadas) btnTabPrivadas.classList.remove('hidden');

        // Cargar la foto de perfil en el header de forma segura
        try {
            const res = await fetchWithAuth(`${MI_API_URL}?action=get_profile`);
            const profileData = await res.json(); // <-- Variable corregida (ya no usa 'data' global)
            
            if (headerAvatar) {
                if (profileData && profileData.avatar_url) {
                    headerAvatar.src = profileData.avatar_url;
                } else {
                    headerAvatar.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=60';
                }
            }
        } catch (e) {
            if (headerAvatar) {
                headerAvatar.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=60';
            }
        }

    } else {
        if (userContainer) userContainer.classList.add('hidden');
        if (btnLogout) btnLogout.classList.add('hidden');
        if (btnLoginNav) btnLoginNav.classList.remove('hidden');
        if (btnTabPrivadas) btnTabPrivadas.classList.add('hidden');
        setTab('public');
    }
}

if (btnLoginNav) {
    btnLoginNav.addEventListener('click', (e) => {
        e.preventDefault();
        if (globalSearchResults) globalSearchResults.classList.add('hidden');
        if (authModal) authModal.classList.remove('hidden');
    });
}

function logout() {
    localStorage.removeItem('pelist_token');
    localStorage.removeItem('pelist_user');
    updateHeaderUI();
    loadDashboard();
}

async function fetchWithAuth(url, options = {}) {
    const token = localStorage.getItem('pelist_token');
    const headers = options.headers || {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    options.headers = headers;
    return fetch(url, options);
}

async function handleAuth(action) {
    const username = document.getElementById('authUsername').value.trim();
    const password = document.getElementById('authPassword').value;

    if (!username || !password) {
        alert("Comienza escribiendo tu usuario y contraseña.");
        return;
    }

    try {
        const res = await fetch(`${MI_API_URL}?action=${action}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        
        if (data.success) {
            localStorage.setItem('pelist_token', data.token);
            localStorage.setItem('pelist_user', data.username);
            authModal.classList.add('hidden');
            updateHeaderUI();
            loadDashboard();
        } else {
            alert(data.error || 'Error de autenticación.');
        }
    } catch (e) {
        alert("Error de conexión con el servidor.");
    }
}

// ==========================================
// DASHBOARD: CARGA, FILTROS Y TABS
// ==========================================
async function loadDashboard() {
    listView.classList.add('hidden');
    if (movieDetailModal) movieDetailModal.classList.add('hidden');
    if (authModal) authModal.classList.add('hidden');
    if (createListModal) createListModal.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    loadPersonalizedRecommendations();
    
    if (globalSearchInput) {
        globalSearchInput.value = '';
        if (globalSearchResults) globalSearchResults.classList.add('hidden');
    }

    listsContainer.innerHTML = '<div class="col-span-full py-20 text-center text-gray-500 animate-pulse">Cargando colecciones...</div>';
    
    try {
        const token = localStorage.getItem('pelist_token');
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`${MI_API_URL}?action=get_lists`, { headers });
        
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error(data.error || 'El servidor no devolvió una lista válida.');

        allLists = data;
        applyFiltersAndRender();
        initHeroCarousel();

    } catch (e) {
        listsContainer.innerHTML = `<p class="text-red-500 col-span-full text-center py-10">Error del servidor: ${e.message}</p>`;
    }
}

function applyFiltersAndRender() {
    if (!searchListsInput) return;
    const query = searchListsInput.value.toLowerCase();
    const currentUsername = localStorage.getItem('pelist_user');
    
    let listasFiltradas = allLists.filter(lista => {
        let pasaFiltroPestana = false;
        if (currentTab === 'public' || currentTab === 'popular') {
            pasaFiltroPestana = (lista.is_private == 0 || lista.is_private === false);
        } else if (currentTab === 'private') {
            pasaFiltroPestana = (lista.is_private == 1 || lista.is_private === true) && (lista.username === currentUsername);
        }

        let pasaFiltroTexto = (lista.title || '').toLowerCase().includes(query);
        
        // NUEVO: Filtro por etiqueta seleccionada
        let pasaFiltroTag = (currentSelectedTag === 'Todos' || lista.tags === currentSelectedTag);

        return pasaFiltroPestana && pasaFiltroTexto && pasaFiltroTag;
    });

    // Si estamos en la pestaña popular, ordenamos de mayor a menor según los likes
    if (currentTab === 'popular') {
        listasFiltradas.sort((a, b) => (b.likes_count || 0) - (a.likes_count || 0));
    }

    renderLists(listasFiltradas);
}

if (searchListsInput) searchListsInput.addEventListener('input', applyFiltersAndRender);

if (btnTabPublicas) {
    btnTabPublicas.addEventListener('click', () => {
        setTab('public');
        applyFiltersAndRender();
    });
}

if (btnTabPrivadas) {
    btnTabPrivadas.addEventListener('click', () => {
        setTab('private');
        applyFiltersAndRender();
    });
}
if (btnTabPopulares) {
    btnTabPopulares.addEventListener('click', () => {
        setTab('popular');
        applyFiltersAndRender();
    });
}

function setTab(tab) {
    currentTab = tab;
    if (!btnTabPublicas || !btnTabPopulares || !btnTabPrivadas) return;
    
    // Reseteamos estilos
    const activeClass = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-brand text-white shadow-lg cursor-pointer border border-brand";
    const inactiveClass = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer hover:border-white/30";

    btnTabPublicas.className = tab === 'public' ? activeClass : inactiveClass;
    btnTabPopulares.className = tab === 'popular' ? activeClass : inactiveClass;
    btnTabPrivadas.className = tab === 'private' ? activeClass : inactiveClass;
}

// Crear nueva Lista
if (document.getElementById('createListForm')) {
    document.getElementById('createListForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = newListTitleInput.value.trim();
        const tags = document.getElementById('newListTagInput').value;
        const visibilityRadios = document.getElementsByName('listVisibility');
        let isPrivate = 0;
        for (const radio of visibilityRadios) {
            if (radio.checked && radio.value === 'private') isPrivate = 1;
        }

        try {
            const res = await fetchWithAuth(`${MI_API_URL}?action=create_list`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, is_private: isPrivate, tags })
            });
            const allow_collaborate = document.getElementById('newAllowCollabInput').checked ? 1 : 0;
            const data = await res.json();
            if (data.success) {
                createListModal.classList.add('hidden');
                loadDashboard();
            } else {
                alert(data.error || 'No se pudo crear la lista');
            }
        } catch (e) {
            console.error(e);
        }
    });
}

function renderLists(lists) {
    if (lists.length === 0) {
        listsContainer.innerHTML = `
            <div class="col-span-full py-16 text-center border-2 border-dashed border-white/10 rounded-2xl">
                <p class="text-gray-400 text-lg mb-2">No se encontraron colecciones.</p>
                <p class="text-gray-600 text-sm">Crea una nueva lista o cambia de pestaña para explorar.</p>
            </div>`;
        return;
    }

    listsContainer.innerHTML = lists.map(lista => {
        const username = lista.username || 'Anónimo';
        const isPrivate = lista.is_private == 1 || lista.is_private === true;
        const tagBadge = lista.tags ? `<span class="text-[10px] bg-brand/10 text-brand border border-brand/20 px-2 py-0.5 rounded-full font-bold">${lista.tags}</span>` : '';
        const privacyBadge = isPrivate ? '<span class="text-[10px] bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded-full font-bold">Privada</span>' : '<span class="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-bold">Pública</span>';
        
        // Blindaje contra nulos
        const titleEscaped = (lista.title || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        const userEscaped = username.replace(/'/g, "\\'").replace(/"/g, '&quot;');

        let miniPosters = '';
        if (lista.items && lista.items.length > 0) {
            miniPosters = lista.items.slice(0, 4).map(item => {
                const imgId = `mini_${lista.id}_${item.tmdb_id}`;
                setTimeout(() => loadMiniPoster(item.tmdb_id, item.media_type, imgId), 50);
                
                return `
                <div class="w-10 h-14 bg-darker rounded overflow-hidden flex-shrink-0 border border-white/5 shadow relative flex items-center justify-center">
                    <img id="${imgId}" src="" class="w-full h-full object-cover hidden absolute inset-0 z-10" alt="Poster">
                    <span class="text-[10px] text-gray-600 relative z-0 font-bold">?</span>
                </div>`;
            }).join('');
        } else {
            miniPosters = `<span class="text-xs text-gray-500 italic">Sin elementos aún</span>`;
        }

        return `
            <div onclick="openList(${lista.id}, '${titleEscaped}', '${userEscaped}')" class="bg-surface border border-white/10 rounded-2xl p-6 hover:border-brand/50 transition-all duration-300 shadow-xl cursor-pointer group flex flex-col justify-between">
                <div>
                    <div class="flex items-center justify-between gap-2 mb-3">
                        <div class="flex items-center gap-2">
                            ${privacyBadge}
                            ${tagBadge}
                        </div>
                        <button onclick="toggleLike(${lista.id}, event)" class="flex items-center gap-1 text-xs font-semibold ${lista.user_liked ? 'text-red-500' : 'text-gray-400 hover:text-white'} transition-colors">
                            ❤️ <span>${lista.likes_count || 0}</span>
                        </button>
                    </div>
                    <h3 class="text-xl font-bold text-white group-hover:text-brand transition-colors mb-1">${lista.title || 'Sin título'}</h3>
                    <p class="text-xs text-gray-400">Por <span onclick="openPublicProfile('${username}', event)" class="text-brand font-medium hover:underline cursor-pointer">${username}</span></p>
                </div>
                
                <div class="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-gray-500">
                    <div class="flex gap-1">${miniPosters}</div>
                    <span>Ver colección &rarr;</span>
                </div>
            </div>
        `;
    }).join('');
}

async function toggleLike(listId, event) {
    event.stopPropagation();
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión para dar "Me gusta".');
        return;
    }
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=toggle_like`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: listId })
        });
        const data = await res.json();
        if (data.success) loadDashboard();
    } catch (e) { console.error('Error al dar like:', e); }
}

// ==========================================
// ABRIR LISTA Y DETALLES DE PELÍCULAS
// ==========================================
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
        if (btnEliminarLista) btnEliminarLista.classList.remove('hidden');
        if (btnInvitar) btnInvitar.classList.remove('hidden');
    } else {
        if (btnEliminarLista) btnEliminarLista.classList.add('hidden');
        if (btnInvitar) btnInvitar.classList.add('hidden');
    }

    moviesContainer.innerHTML = '<div class="col-span-full py-20 text-center text-gray-500 animate-pulse">Sincronizando base de datos...</div>';
    
    try {
        const resItems = await fetch(`${MI_API_URL}?action=get_items&list_id=${id}`);
        const items = await resItems.json();
        
        if (!Array.isArray(items)) throw new Error(items.error || 'Error al obtener los ítems.');

        let watchedSet = new Set();
        if (token) {
            try {
                const watchedRes = await fetchWithAuth(`${MI_API_URL}?action=get_watched`);
                const watchedData = await watchedRes.json();
                if (Array.isArray(watchedData)) watchedSet = new Set(watchedData.map(w => `${w.media_type}_${w.tmdb_id}`));
            } catch (err) { console.warn('Error al cargar marcados como vistos.'); }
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
        let totalMinutos = 0;
        detallesTMDB.forEach(info => {
            if (info) {
                if (info.runtime) {
                    totalMinutos += info.runtime; // Películas
                } else if (info.episode_run_time && info.episode_run_time.length > 0) {
                    totalMinutos += (info.episode_run_time[0] * (info.number_of_episodes || 1)); // Series estimado
                }
            }
        });

        const statsElement = document.getElementById('listStatsText');
        if (statsElement) {
            if (totalMinutos > 0) {
                const horas = Math.floor(totalMinutos / 60);
                const minutos = totalMinutos % 60;
                statsElement.innerText = `⏱️ Tiempo estimado de maratón: ${horas}h ${minutos}m`;
            } else {
                statsElement.innerText = '';
            }
        }
        
        moviesContainer.innerHTML = detallesTMDB.map(info => {
            if (!info || !info.id) return '';
            const mediaType = info.name ? 'tv' : 'movie';
            const isWatched = watchedSet.has(`${mediaType}_${info.id}`);
            
            // Blindaje total de textos para evitar romper HTML
            const rawTitle = info.title || info.name || 'Sin título';
            const rawOverview = info.overview || 'Sin sinopsis disponible en TMDB.';
            
            const movieTitleEscaped = rawTitle.replace(/'/g, "\\'").replace(/"/g, '&quot;');
            const overviewEscaped = rawOverview
                .replace(/'/g, "\\'")
                .replace(/"/g, '&quot;')
                .replace(/(\r\n|\n|\r)/gm, " "); // Quita saltos de línea
                
            const posterUrl = info.poster_path ? `https://image.tmdb.org/t/p/w500${info.poster_path}` : 'https://via.placeholder.com/500x750?text=Sin+Imagen';

            return `
                <div onclick="openMovieDetailModal(${info.id}, '${mediaType}', '${movieTitleEscaped}', '${posterUrl}', '${overviewEscaped}')" class="group relative aspect-[2/3] rounded-xl overflow-hidden shadow-xl bg-surface transition-all cursor-pointer ${isWatched ? 'opacity-60 ring-2 ring-emerald-500/50' : ''}">
                    <img src="${posterUrl}" alt="${rawTitle}" class="w-full h-full object-cover group-hover:scale-110 group-hover:opacity-40 transition-all duration-500">
                    
                    <button onclick="toggleWatched(${info.id}, '${mediaType}', event)" title="Marcar como visto" class="absolute top-2 left-2 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 z-10 font-bold text-sm cursor-pointer ${isWatched ? 'bg-emerald-600 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-black/60 hover:bg-emerald-600 text-gray-300 hover:text-white opacity-0 group-hover:opacity-100'}">
                        &#10003;
                    </button>

                    <button onclick="removeMovieFromList(${info.id}, event)" title="Quitar de la lista" class="absolute top-2 right-2 bg-black/70 hover:bg-brand text-white w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 z-10 font-bold text-lg cursor-pointer">
                        &times;
                    </button>

                    <div class="absolute inset-0 flex items-center justify-center p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                        <h4 class="text-white font-bold text-center text-lg drop-shadow-md">${rawTitle}</h4>
                    </div>
                </div>
            `;
        }).join('');
    } catch (e) {
        moviesContainer.innerHTML = `<p class="text-red-500 col-span-full text-center py-10">Error al cargar la lista: ${e.message}</p>`;
    }
}

async function deleteCurrentList() {
    if (!currentListId) return;
    if (!confirm('¿Estás seguro de que quieres eliminar esta lista para siempre?')) return;
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=delete_list`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentListId })
        });
        const data = await res.json();
        if (data.success) loadDashboard();
        else alert(data.error || 'No tienes permisos.');
    } catch (e) { console.error(e); }
}

async function removeMovieFromList(tmdbId, event) {
    event.stopPropagation();
    if (!confirm("¿Quitar de la lista?")) return;
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=remove_item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentListId, tmdb_id: tmdbId })
        });
        const data = await res.json();
        if (data.success) openList(currentListId, document.getElementById('currentListTitle').innerText, currentListOwner);
        else alert(data.error || 'Sin permisos');
    } catch (e) { console.error(e); }
}

async function toggleWatched(tmdbId, mediaType, event) {
    event.stopPropagation();
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=toggle_watched`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tmdb_id: tmdbId, media_type: mediaType })
        });
        const data = await res.json();
        if (data.success) openList(currentListId, document.getElementById('currentListTitle').innerText, currentListOwner);
    } catch (e) { console.error(e); }
}

// ==========================================
// MODAL DE DETALLE Y RESEÑAS
// ==========================================
async function openMovieDetailModal(tmdbId, mediaType, title, posterUrl, overview) {
    if (!movieDetailModal) return;
    movieDetailModal.classList.remove('hidden');
    
    // Inyectamos texto seguro usando textContent
    document.getElementById('modalMovieTitle').textContent = title;
    document.getElementById('modalMoviePoster').src = posterUrl;
    document.getElementById('modalMovieOverview').textContent = overview;
    
    const reviewsContainer = document.getElementById('modalReviewsContainer');
    if (reviewsContainer) reviewsContainer.innerHTML = '<p class="text-gray-500 text-xs animate-pulse">Cargando reseñas...</p>';

    try {
        const resReviews = await fetch(`${MI_API_URL}?action=get_reviews&tmdb_id=${tmdbId}&media_type=${mediaType}`);
        const reviews = await resReviews.json();

        if (reviewsContainer) {
            if (!Array.isArray(reviews) || reviews.length === 0) {
                reviewsContainer.innerHTML = '<p class="text-gray-500 text-xs italic">Aún no hay reseñas para este título. ¡Sé el primero en opinar!</p>';
            } else {
                reviewsContainer.innerHTML = reviews.map(r => `
                    <div class="bg-darker p-3 rounded-lg border border-white/5 mb-2">
                        <div class="flex items-center justify-between mb-1">
                            <span class="font-bold text-xs text-brand">${r.username}</span>
                            <span class="text-yellow-400 text-xs">${r.rating ? '⭐ ' + r.rating + '/10' : ''}</span>
                        </div>
                        <p class="text-gray-300 text-xs leading-relaxed">${r.review_text || '<span class="italic text-gray-500">Solo calificación.</span>'}</p>
                    </div>
                `).join('');
            }
        }

        const reviewForm = document.getElementById('modalReviewForm');
        if (reviewForm) {
            reviewForm.onsubmit = async (e) => {
                e.preventDefault();
                const reviewText = document.getElementById('modalReviewInput').value.trim();
                const rating = document.getElementById('modalRatingSelect').value;
                try {
                    const res = await fetchWithAuth(`${MI_API_URL}?action=save_review`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ tmdb_id: tmdbId, media_type: mediaType, review_text: reviewText, rating: rating ? parseInt(rating) : null })
                    });
                    const data = await res.json();
                    if (data.success) {
                        alert('¡Reseña guardada!');
                        openMovieDetailModal(tmdbId, mediaType, title, posterUrl, overview);
                    } else alert(data.error);
                } catch (err) { console.error(err); }
            };
        }
    } catch (e) {
        if (reviewsContainer) reviewsContainer.innerHTML = '<p class="text-red-400 text-xs">Error al cargar reseñas.</p>';
    }
}

function closeMovieDetailModal() {
    if (movieDetailModal) movieDetailModal.classList.add('hidden');
}

// ==========================================
// BUSCADOR GLOBAL GIGANTE CON ALTA DIRECTA
// ==========================================
let globalSearchTimeout;

if (globalSearchInput) {
    globalSearchInput.addEventListener('input', (e) => {
        clearTimeout(globalSearchTimeout);
        const query = e.target.value.trim();
        
        if (query.length < 2) {
            globalSearchResults.classList.add('hidden');
            return;
        }
        
        globalSearchResults.classList.remove('hidden');
        globalSearchResults.innerHTML = '<div class="p-8 text-center text-gray-500 animate-pulse">Buscando en TMDB...</div>';
        
        globalSearchTimeout = setTimeout(async () => {
            try {
                const urlTv = `https://api.themoviedb.org/3/search/tv?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}&include_adult=true`;
                const urlMovie = `https://api.themoviedb.org/3/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}&include_adult=true`;

                const [resTv, resMovie] = await Promise.all([fetch(urlTv), fetch(urlMovie)]);
                const dataTv = await resTv.json();
                const dataMovie = await resMovie.json();

                const mapResultados = new Map();
                if (dataTv.results) dataTv.results.forEach(item => mapResultados.set(`tv_${item.id}`, { ...item, media_type: 'tv' }));
                if (dataMovie.results) dataMovie.results.forEach(item => mapResultados.set(`movie_${item.id}`, { ...item, media_type: 'movie' }));

                const listaResultados = Array.from(mapResultados.values())
                    .sort((a, b) => b.popularity - a.popularity)
                    .slice(0, 10);

                if (listaResultados.length === 0) {
                    globalSearchResults.innerHTML = '<div class="p-8 text-center text-gray-500">No se encontraron películas ni series.</div>';
                    return;
                }

                const currentUsername = localStorage.getItem('pelist_user');
                const misListas = allLists.filter(l => l.username === currentUsername);
                let opcionesListas = '<option value="">Selecciona tu lista...</option>';
                misListas.forEach(l => {
                    opcionesListas += `<option value="${l.id}">${l.title}</option>`;
                });
                opcionesListas += `<option value="NEW_LIST" class="text-brand font-bold">+ Crear nueva lista...</option>`;

                globalSearchResults.innerHTML = listaResultados.map(item => {
                    const titulo = item.title || item.name;
                    const año = (item.release_date || item.first_air_date || '').split('-')[0];
                    const imagen = item.poster_path ? `https://image.tmdb.org/t/p/w154${item.poster_path}` : 'https://via.placeholder.com/154x231?text=Sin+Imagen';
                    const esSerie = item.media_type === 'tv';
                    const sinopsis = item.overview ? (item.overview.substring(0, 120) + '...') : 'No hay sinopsis disponible en TMDB.';
                    const nota = item.vote_average ? item.vote_average.toFixed(1) : 'N/A';
                    
                    return `
                    <div class="flex flex-col sm:flex-row gap-4 p-4 hover:bg-white/5 transition-colors">
                        <div class="w-24 h-36 bg-darker rounded shadow-lg overflow-hidden flex-shrink-0">
                            <img src="${imagen}" class="w-full h-full object-cover" alt="${titulo}">
                        </div>
                        <div class="flex-grow flex flex-col justify-between">
                            <div>
                                <div class="flex items-start justify-between gap-2">
                                    <h4 class="font-bold text-lg text-white">${titulo} <span class="text-gray-500 font-normal text-sm">(${año})</span></h4>
                                    <span class="bg-yellow-500/10 text-yellow-400 border border-yellow-500/30 text-[10px] font-bold px-2 py-1 rounded whitespace-nowrap">⭐ ${nota}</span>
                                </div>
                                <span class="text-[10px] tracking-widest uppercase ${esSerie ? 'text-blue-400' : 'text-brand'} font-bold">${esSerie ? 'Serie' : 'Película'}</span>
                                <p class="text-sm text-gray-400 mt-2 leading-relaxed">${sinopsis}</p>
                            </div>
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
}

async function addFromGlobal(tmdb_id, media_type, btnElement) {
    const selectElement = document.getElementById(`select_global_${tmdb_id}`);
    const list_id = selectElement.value;

    if (!list_id) {
        alert("Por favor, selecciona a qué lista quieres agregarlo.");
        return;
    }

    if (list_id === 'NEW_LIST') {
        if (createListModal) {
            createListModal.classList.remove('hidden');
            if (newListTitleInput) {
                newListTitleInput.value = '';
                setTimeout(() => newListTitleInput.focus(), 100);
            }
        }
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
    } catch (e) { console.error(e); }
}

document.addEventListener('click', (e) => {
    if (globalSearchInput && globalSearchResults) {
        if (!globalSearchInput.contains(e.target) && !globalSearchResults.contains(e.target)) {
            globalSearchResults.classList.add('hidden');
        }
    }
});

if (globalSearchInput) {
    globalSearchInput.addEventListener('focus', () => {
        if (globalSearchInput.value.trim().length >= 2) globalSearchResults.classList.remove('hidden');
    });
}

// ==========================================
// CARRUSEL INTERACTIVO (TMDB)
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

        heroItems = data.results.filter(item => item.backdrop_path).slice(0, 6);
        if (heroItems.length === 0) return;

        currentHeroIndex = 0;
        renderHeroSlide();
        startHeroInterval();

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
    const rawTitle = item.title || item.name || 'Tendencia';
    const backdrop = `https://image.tmdb.org/t/p/w780${item.backdrop_path}`;
    const poster = item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : 'https://via.placeholder.com/500x750?text=Sin+Imagen';
    const rawOverview = item.overview || 'Sin sinopsis disponible.';
    const nota = item.vote_average ? item.vote_average.toFixed(1) : 'N/A';
    const mediaType = item.media_type === 'tv' ? 'tv' : 'movie';
    const mediaLabel = item.media_type === 'tv' ? 'Serie' : 'Película';
    
    // Blindaje de textos
    const titleEscaped = rawTitle.replace(/'/g, "\\'").replace(/"/g, '&quot;');
    const overviewEscaped = rawOverview.replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/(\r\n|\n|\r)/gm, " ").substring(0, 150) + '...';

    container.onclick = () => { openMovieDetailModal(item.id, mediaType, titleEscaped, poster, overviewEscaped); };

    container.innerHTML = `
        <div class="absolute inset-0 transition-opacity duration-700">
            <img src="${backdrop}" class="w-full h-full object-cover opacity-40 hover:opacity-50 transition-opacity" alt="${rawTitle}">
            <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/60 to-transparent"></div>
            
            <div class="absolute bottom-0 left-0 right-0 p-4 flex flex-col justify-end pointer-events-none">
                <div class="flex items-center justify-between mb-1">
                    <span class="text-[10px] uppercase font-bold text-brand tracking-wider">Tendencia • ${mediaLabel}</span>
                    <span class="bg-yellow-500/20 text-yellow-400 text-[10px] font-bold px-2 py-0.5 rounded border border-yellow-500/30">⭐ ${nota}</span>
                </div>
                <h4 class="text-white font-bold text-base truncate pointer-events-auto hover:text-brand transition-colors">${rawTitle}</h4>
                <p class="text-gray-400 text-xs mt-1 line-clamp-1">${rawOverview}</p>
            </div>
        </div>
    `;
}

function nextHeroSlide(e) {
    if (e) e.stopPropagation();
    if (heroItems.length === 0) return;
    currentHeroIndex = (currentHeroIndex + 1) % heroItems.length;
    renderHeroSlide();
}

function prevHeroSlide(e) {
    if (e) e.stopPropagation();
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
// PERFIL DE USUARIO
// ==========================================
async function openProfile() {
    const profileModal = document.getElementById('profileModal');
    if (!profileModal) return;
    
    document.getElementById('profileUsernameDisplay').innerText = localStorage.getItem('pelist_user');
    profileModal.classList.remove('hidden');

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=get_profile`);
        const data = await res.json();
        
        document.getElementById('profileAvatarInput').value = data.avatar_url || '';
        document.getElementById('profileBioInput').value = data.bio || '';
        document.getElementById('profileAvatarPreview').src = data.avatar_url || 'https://via.placeholder.com/100?text=+';
    } catch (e) {
        console.error("Error cargando perfil", e);
    }
}

if (document.getElementById('profileForm')) {
    document.getElementById('profileForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const bio = document.getElementById('profileBioInput').value.trim();
        const fileInput = document.getElementById('profileAvatarFile');
        
        const formData = new FormData();
        formData.append('bio', bio);
        
        if (fileInput.files.length > 0) {
            formData.append('avatar', fileInput.files[0]);
        }

        try {
            const token = localStorage.getItem('pelist_token');
            const res = await fetch(`${MI_API_URL}?action=update_profile`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });
            
            const data = await res.json();
            if (data.success) {
                if (data.avatar_url) {
                    document.getElementById('profileAvatarPreview').src = data.avatar_url;
                }
                alert('¡Perfil actualizado con éxito!');
                document.getElementById('profileModal').classList.add('hidden');
                updateHeaderUI(); // Actualiza la foto miniatura del header al instante
                loadDashboard();
            } else {
                alert(data.error || 'No se pudo actualizar el perfil.');
            }
        } catch (e) {
            console.error(e);
            alert('Error de conexión al subir la imagen.');
        }
    });
}
// ==========================================
// PERFIL DE USUARIO
// ==========================================
async function openProfile() {
    const profileModal = document.getElementById('profileModal');
    if (!profileModal) return;
    
    const currentUsername = localStorage.getItem('pelist_user') || 'Usuario';
    document.getElementById('profileUsernameDisplay').innerText = currentUsername;
    profileModal.classList.remove('hidden');

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=get_profile`);
        const data = await res.json();
        
        document.getElementById('profileBioInput').value = data.bio || '';
        document.getElementById('profileAvatarPreview').src = data.avatar_url ? data.avatar_url : 'https://via.placeholder.com/150?text=Avatar';
        
        // Limpiar input file
        if(document.getElementById('profileAvatarFile')) {
            document.getElementById('profileAvatarFile').value = '';
        }
    } catch (e) {
        console.error("Error cargando perfil", e);
    }
}

const profileFormElement = document.getElementById('profileForm');
if (profileFormElement) {
    profileFormElement.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const bio = document.getElementById('profileBioInput').value.trim();
        const fileInput = document.getElementById('profileAvatarFile');
        
        const formData = new FormData();
        formData.append('bio', bio);
        
        if (fileInput.files.length > 0) {
            formData.append('avatar', fileInput.files[0]);
        }

        try {
            const token = localStorage.getItem('pelist_token');
            const res = await fetch(`${MI_API_URL}?action=update_profile`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                    // Nota: No se pone 'Content-Type' cuando se usa FormData, el navegador lo calcula solo.
                },
                body: formData
            });
            
            const data = await res.json();
            if (data.success) {
                if (data.avatar_url) {
                    document.getElementById('profileAvatarPreview').src = data.avatar_url;
                }
                alert('¡Perfil actualizado con éxito!');
                document.getElementById('profileModal').classList.add('hidden');
                loadDashboard();
            } else {
                alert(data.error || 'No se pudo actualizar el perfil.');
            }
        } catch (e) {
            console.error(e);
            alert('Error de conexión al subir la imagen.');
        }
    });
}
// ==========================================
// RECOMENDACIONES PERSONALIZADAS INTELIGENTES
// ==========================================
async function loadPersonalizedRecommendations() {
    const section = document.getElementById('recommendationsSection');
    const container = document.getElementById('recommendationsContainer');
    const token = localStorage.getItem('pelist_token');

    if (!token || !section || !container) {
        if(section) section.classList.add('hidden');
        return;
    }

    try {
        // 1. Obtenemos todas las listas del usuario logueado para ver qué películas tiene
        const resLists = await fetch(`${MI_API_URL}?action=get_lists`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const lists = await resLists.json();
        if (!Array.isArray(lists)) return;

        const currentUsername = localStorage.getItem('pelist_user');
        const userLists = lists.filter(l => l.username === currentUsername);
        
        if (userLists.length === 0) {
            section.classList.add('hidden');
            return;
        }

        // Recolectamos los IDs de las películas/series que el usuario ya guardó
        let userMovieIds = new Set();
        let sampleTmdbId = null;
        let sampleMediaType = 'movie';

        for (const l of userLists) {
            const resItems = await fetch(`${MI_API_URL}?action=get_items&list_id=${l.id}`);
            const items = await resItems.json();
            if (Array.isArray(items)) {
                items.forEach(i => {
                    userMovieIds.add(`${i.media_type}_${i.tmdb_id}`);
                    // Tomamos una de referencia para buscar similares
                    if (!sampleTmdbId) {
                        sampleTmdbId = i.tmdb_id;
                        sampleMediaType = i.media_type;
                    }
                });
            }
        }

        if (!sampleTmdbId) {
            section.classList.add('hidden');
            return;
        }

        // 2. Consultamos a TMDB por títulos similares a los que le gustan al usuario
        const resTmdb = await fetch(`https://api.themoviedb.org/3/${sampleMediaType}/${sampleTmdbId}/recommendations?api_key=${TMDB_API_KEY}&language=es-ES&page=1`);
        const dataTmdb = await resTmdb.json();

        if (!dataTmdb.results || dataTmdb.results.length === 0) {
            section.classList.add('hidden');
            return;
        }

        // Filtramos para no mostrar los títulos que el usuario ya tiene en sus listas
        const recomendaciones = dataTmdb.results
            .filter(item => !userMovieIds.has(`${sampleMediaType}_${item.id}`))
            .slice(0, 6);

        if (recomendaciones.length === 0) {
            section.classList.add('hidden');
            return;
        }

        section.classList.remove('hidden');
        container.innerHTML = recomendaciones.map(item => {
            const title = item.title || item.name;
            const poster = item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : 'https://via.placeholder.com/500x750?text=Sin+Imagen';
            const mediaType = item.name ? 'tv' : 'movie';
            const overview = (item.overview || 'Sin sinopsis.').replace(/'/g, "\\'").replace(/"/g, '&quot;');
            const titleEscaped = title.replace(/'/g, "\\'").replace(/"/g, '&quot;');

            return `
                <div onclick="openMovieDetailModal(${item.id}, '${mediaType}', '${titleEscaped}', '${poster}', '${overview}')" class="group relative aspect-[2/3] rounded-xl overflow-hidden shadow-xl bg-surface transition-all cursor-pointer border border-white/10 hover:border-brand">
                    <img src="${poster}" alt="${title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                        <span class="text-white text-xs font-bold truncate">${title}</span>
                    </div>
                </div>
            `;
        }).join('');

    } catch (e) {
        console.warn("No se pudieron cargar recomendaciones personalizadas", e);
    }
}
async function openPublicProfile(username, event) {
    if (event) event.stopPropagation();
    document.getElementById('publicUserAvatar').src = (data.user && data.user.avatar_url) ? data.user.avatar_url : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=60';
    dashboardView.classList.add('hidden');
    listView.classList.add('hidden');
    const profileView = document.getElementById('publicProfileView');
    if (profileView) profileView.classList.remove('hidden');

    document.getElementById('publicUserName').innerText = username;
    document.getElementById('publicUserBio').innerText = 'Cargando biografía...';
    document.getElementById('publicUserAvatar').src = 'https://via.placeholder.com/150?text=+';
    document.getElementById('publicUserListsContainer').innerHTML = '<div class="col-span-full py-10 text-center text-gray-500 animate-pulse">Cargando colecciones...</div>';

    try {
        const res = await fetch(`${MI_API_URL}?action=get_public_profile&username=${encodeURIComponent(username)}`);
        const data = await res.json();

        if (data.error) {
            alert(data.error);
            loadDashboard();
            return;
        }

        document.getElementById('publicUserName').innerText = data.user.username;
        document.getElementById('publicUserBio').innerText = data.user.bio || 'Este usuario aún no ha escrito una biografía.';
        document.getElementById('publicUserAvatar').src = data.user.avatar_url || 'https://via.placeholder.com/150?text=Avatar';

        // Reutilizamos la función de renderizado de tarjetas pasándole sus listas
        renderPublicUserLists(data.lists);

    } catch (e) {
        console.error(e);
    }
}

function renderPublicUserLists(lists) {
    const container = document.getElementById('publicUserListsContainer');
    if (!container) return;

    if (lists.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-sm col-span-full italic">Este usuario no tiene colecciones públicas.</p>';
        return;
    }

    container.innerHTML = lists.map(lista => {
        const tagBadge = lista.tags ? `<span class="text-[10px] bg-brand/10 text-brand border border-brand/20 px-2 py-0.5 rounded-full font-bold">${lista.tags}</span>` : '';
        const titleEscaped = (lista.title || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        const username = lista.username;

        let miniPosters = '';
        if (lista.items && lista.items.length > 0) {
            miniPosters = lista.items.slice(0, 4).map(item => {
                const imgId = `pub_mini_${lista.id}_${item.tmdb_id}`;
                setTimeout(() => loadMiniPoster(item.tmdb_id, item.media_type, imgId), 50);
                return `
                <div class="w-10 h-14 bg-darker rounded overflow-hidden flex-shrink-0 border border-white/5 shadow relative flex items-center justify-center">
                    <img id="${imgId}" src="" class="w-full h-full object-cover hidden absolute inset-0 z-10" alt="Poster">
                    <span class="text-[10px] text-gray-600 relative z-0 font-bold">?</span>
                </div>`;
            }).join('');
        } else {
            miniPosters = `<span class="text-xs text-gray-500 italic">Sin elementos aún</span>`;
        }

        return `
            <div onclick="openList(${lista.id}, '${titleEscaped}', '${username}')" class="bg-surface border border-white/10 rounded-2xl p-6 hover:border-brand/50 transition-all duration-300 shadow-xl cursor-pointer group flex flex-col justify-between">
                <div>
                    <div class="flex items-center justify-between gap-2 mb-3">
                        <div class="flex items-center gap-2">${tagBadge}</div>
                        <span class="text-xs font-semibold text-gray-400">❤️ ${lista.likes_count || 0}</span>
                    </div>
                    <h3 class="text-xl font-bold text-white group-hover:text-brand transition-colors mb-1">${lista.title}</h3>
                </div>
                <div class="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-gray-500">
                    <div class="flex gap-1">${miniPosters}</div>
                    <span>Ver colección &rarr;</span>
                </div>
            </div>
        `;
    }).join('');
}let currentSelectedTag = 'Todos';

function filterByTag(tag) {
    currentSelectedTag = tag;
    
    // Actualizar estilos visuales de los botones de género
    document.querySelectorAll('.tag-filter-btn').forEach(btn => {
        if (btn.innerText.includes(tag)) {
            btn.className = "tag-filter-btn px-4 py-1.5 rounded-full text-xs font-bold transition-all bg-white/10 text-white border border-white/10 whitespace-nowrap cursor-pointer hover:bg-white/20";
        } else {
            btn.className = "tag-filter-btn px-4 py-1.5 rounded-full text-xs font-bold transition-all bg-surface text-gray-400 border border-white/10 whitespace-nowrap cursor-pointer hover:border-white/30";
        }
    });

    applyFiltersAndRender();
}
let currentActiveListId = null;

// Modificamos ligeramente openList para recordar qué ID de lista está abierto actualmente
const originalOpenList = window.openList; // Si ya existe, aseguramos capturar el ID
function openList(listId, title, username) {
    currentActiveListId = listId; // Guardamos el ID activo
    // ... aquí continúa todo lo que ya hacía tu función openList original ...
}

function openAddContentModal() {
    if (!currentActiveListId) {
        alert('Error: No se ha identificado la lista actual.');
        return;
    }
    const modal = document.getElementById('addContentModal');
    if (modal) {
        modal.classList.remove('hidden');
        document.getElementById('quickSearchInput').value = '';
        document.getElementById('quickSearchResults').innerHTML = '<p class="text-xs text-gray-500 text-center py-6">Empieza a escribir para buscar en TMDB...</p>';
        setTimeout(() => document.getElementById('quickSearchInput').focus(), 100);
    }
}

function closeAddContentModal() {
    const modal = document.getElementById('addContentModal');
    if (modal) modal.classList.add('hidden');
}

// Búsqueda en tiempo real dentro del modal
let quickSearchTimeout = null;
const quickSearchInput = document.getElementById('quickSearchInput');
if (quickSearchInput) {
    quickSearchInput.addEventListener('input', (e) => {
        clearTimeout(quickSearchTimeout);
        const query = e.target.value.trim();
        
        if (query.length < 2) {
            document.getElementById('quickSearchResults').innerHTML = '<p class="text-xs text-gray-500 text-center py-6">Escribe al menos 2 caracteres...</p>';
            return;
        }

        quickSearchTimeout = setTimeout(async () => {
            try {
                const res = await fetch(`https://api.themoviedb.org/3/search/multi?api_key=${TMDB_API_KEY}&language=es-ES&query=${encodeURIComponent(query)}`);
                const data = await res.json();
                
                const resultsContainer = document.getElementById('quickSearchResults');
                const validResults = (data.results || []).filter(item => item.media_type === 'movie' || item.media_type === 'tv');

                if (validResults.length === 0) {
                    resultsContainer.innerHTML = '<p class="text-xs text-gray-500 text-center py-6">No se encontraron resultados.</p>';
                    return;
                }

                resultsContainer.innerHTML = validResults.map(item => {
                    const title = item.title || item.name;
                    const year = (item.release_date || item.first_air_date || '').split('-')[0];
                    const poster = item.poster_path ? `https://image.tmdb.org/t/p/w92${item.poster_path}` : 'https://via.placeholder.com/92x138?text=Sin+Img';
                    const mediaType = item.media_type;

                    return `
                        <div class="flex items-center justify-between bg-darker p-3 rounded-xl border border-white/5 hover:border-brand/40 transition-colors">
                            <div class="flex items-center gap-3">
                                <img src="${poster}" class="w-10 h-14 object-cover rounded shadow" alt="Poster">
                                <div>
                                    <h4 class="text-white text-sm font-bold">${title} <span class="text-gray-500 text-xs font-normal">(${year})</span></h4>
                                    <span class="text-[10px] bg-white/5 text-gray-400 px-2 py-0.5 rounded uppercase font-semibold">${mediaType}</span>
                                </div>
                            </div>
                            <button onclick="addMovieDirectly(${currentActiveListId}, ${item.id}, '${mediaType}')" class="bg-brand hover:bg-brand-dark text-white text-xs font-bold px-3 py-2 rounded-lg transition-colors cursor-pointer">
                                + Agregar
                            </button>
                        </div>
                    `;
                }).join('');

            } catch (err) {
                console.error("Error buscando en TMDB", err);
            }
        }, 350);
    });
}

async function addMovieDirectly(listId, tmdbId, mediaType) {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión.');
        return;
    }

    try {
        const res = await fetch(`${MI_API_URL}?action=add_item`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ list_id: listId, tmdb_id: tmdbId, media_type: mediaType })
        });

        const data = await res.json();
        if (data.success) {
            alert('¡Título agregado con éxito!');
            closeAddContentModal();
            // Recargamos la vista de la lista actual
            // (Asegúrate de pasar el título y username con los que abriste la lista, o recargar tu función openList)
            if (typeof reloadCurrentList === 'function') {
                reloadCurrentList();
            } else {
                loadDashboard();
            }
        } else {
            if (data.error === 'duplicate') {
                alert('Este título ya se encuentra en esta colección.');
            } else {
                alert(data.error || 'No se pudo agregar el contenido.');
            }
        }
    } catch (e) {
        console.error(e);
        alert('Error de conexión.');
    }
}