// ==========================================
// CONFIGURACIÓN GLOBAL
// ==========================================
const MI_API_URL = 'api/index.php';
const TMDB_API_KEY = 'e0c06cbb60f5b64f4da817e0520d0c27'; // Reemplaza esto con tu API Key real de TMDB si no la tienes global

let allLists = [];
let currentListId = null;
let currentListOwner = null;
let currentTab = 'public'; // 'public' o 'private'

// ==========================================
// REFERENCIAS DOM
// ==========================================
const dashboardView = document.getElementById('dashboardView');
const listView = document.getElementById('listView');
const listsContainer = document.getElementById('listsContainer');
const moviesContainer = document.getElementById('moviesContainer');
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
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
// INICIALIZACIÓN
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    updateHeaderUI();
    loadDashboard();
});

// Actualizar barra de navegación según sesión
function updateHeaderUI() {
    const username = localStorage.getItem('pelist_user');
    if (username) {
        userDisplay.innerText = `Hola, ${username}`;
        userDisplay.classList.remove('hidden');
        btnLogout.classList.remove('hidden');
        btnLoginNav.classList.add('hidden');
        if (btnTabPrivadas) btnTabPrivadas.classList.remove('hidden');
    } else {
        userDisplay.classList.add('hidden');
        btnLogout.classList.add('hidden');
        btnLoginNav.classList.remove('hidden');
        if (btnTabPrivadas) btnTabPrivadas.classList.add('hidden');
        setTab('public');
    }
}

// Abrir modal de Login
if (btnLoginNav) {
    btnLoginNav.addEventListener('click', (e) => {
        e.preventDefault();
        if (typeof globalSearchResults !== 'undefined') {
            globalSearchResults.classList.add('hidden');
        }
        if (authModal) authModal.classList.remove('hidden');
    });
}

// ==========================================
// CARGAR DASHBOARD Y FILTROS DE LISTAS
// ==========================================
async function loadDashboard() {
    listView.classList.add('hidden');
    if (movieDetailModal) movieDetailModal.classList.add('hidden');
    if (searchModal) searchModal.classList.add('hidden');
    if (authModal) authModal.classList.add('hidden');
    if (createListModal) createListModal.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    
    if (typeof globalSearchInput !== 'undefined' && globalSearchInput) {
        globalSearchInput.value = '';
        if (globalSearchResults) globalSearchResults.classList.add('hidden');
    }

    listsContainer.innerHTML = '<div class="col-span-full py-20 text-center text-gray-500 animate-pulse">Cargando colecciones...</div>';
    
    try {
        const token = localStorage.getItem('pelist_token');
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`${MI_API_URL}?action=get_lists`, { headers });
        
        const data = await res.json();
        
        if (!Array.isArray(data)) {
            throw new Error(data.error || 'El servidor no devolvió una lista válida.');
        }

        allLists = data;
        applyFiltersAndRender();
        initHeroCarousel();

    } catch (e) {
        listsContainer.innerHTML = `<p class="text-red-500 col-span-full text-center py-10">Error del servidor: ${e.message}</p>`;
    }
}

// Función maestra para aplicar filtros (Pestañas Públicas/Privadas + Buscador local de texto)
function applyFiltersAndRender() {
    if (!searchListsInput) return;
    const query = searchListsInput.value.toLowerCase();
    const currentUsername = localStorage.getItem('pelist_user');
    
    let listasFiltradas = allLists.filter(lista => {
        let pasaFiltroPestana = false;
        if (currentTab === 'public') {
            pasaFiltroPestana = (lista.is_private == 0 || lista.is_private === false);
        } else if (currentTab === 'private') {
            pasaFiltroPestana = (lista.is_private == 1 || lista.is_private === true) && (lista.username === currentUsername);
        }

        let pasaFiltroTexto = lista.title.toLowerCase().includes(query);
        return pasaFiltroPestana && pasaFiltroTexto;
    });

    renderLists(listasFiltradas);
}

if (searchListsInput) {
    searchListsInput.addEventListener('input', applyFiltersAndRender);
}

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

function setTab(tab) {
    currentTab = tab;
    if (!btnTabPublicas || !btnTabPrivadas) return;
    if (tab === 'public') {
        btnTabPublicas.className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-brand text-white shadow-lg cursor-pointer border border-brand";
        btnTabPrivadas.className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer hover:border-white/30";
    } else {
        btnTabPrivadas.className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-brand text-white shadow-lg cursor-pointer border border-brand";
        btnTabPublicas.className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer hover:border-white/30";
    }
}

// Renderizar las tarjetas de listas en el Dashboard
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
        
        let miniPosters = '';
        if (lista.items && lista.items.length > 0) {
            miniPosters = lista.items.map(item => {
                // Generamos un placeholder o URL si se requiere
                return `<div class="bg-darker h-full"></div>`;
            }).join('');
        }

        const titleEscaped = lista.title.replace(/'/g, "\\'");
        const userEscaped = username.replace(/'/g, "\\'");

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
                    <h3 class="text-xl font-bold text-white group-hover:text-brand transition-colors mb-1">${lista.title}</h3>
                    <p class="text-xs text-gray-400">Por <span class="text-gray-300 font-medium">${username}</span></p>
                </div>
                
                <div class="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-gray-500">
                    <span>Ver colección &rarr;</span>
                </div>
            </div>
        `;
    }).join('');
}

// ==========================================
// ABRIR LISTA Y VER SUS ÍTEMS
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
        
        if (!Array.isArray(items)) {
            throw new Error(items.error || 'Error al obtener los ítems de la lista.');
        }

        let watchedSet = new Set();
        if (token) {
            try {
                const watchedRes = await fetchWithAuth(`${MI_API_URL}?action=get_watched`);
                const watchedData = await watchedRes.json();
                if (Array.isArray(watchedData)) {
                    watchedSet = new Set(watchedData.map(w => `${w.media_type}_${w.tmdb_id}`));
                }
            } catch (err) {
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

// ==========================================
// BUSCADOR GLOBAL GIGANTE CON ALTA DIRECTA Y CREACIÓN AL VUELO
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

    } catch (e) {
        console.error(e);
    }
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
        if (globalSearchInput.value.trim().length >= 2) {
            globalSearchResults.classList.remove('hidden');
        }
    });
}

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
    const title = item.title || item.name;
    const backdrop = `https://image.tmdb.org/t/p/w780${item.backdrop_path}`;
    const poster = item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : 'https://via.placeholder.com/500x750?text=Sin+Imagen';
    const overview = item.overview || 'Sin sinopsis disponible.';
    const nota = item.vote_average ? item.vote_average.toFixed(1) : 'N/A';
    const mediaType = item.media_type === 'tv' ? 'tv' : 'movie';
    const mediaLabel = item.media_type === 'tv' ? 'Serie' : 'Película';
    
    const titleEscaped = title.replace(/'/g, "\\'");
    const overviewEscaped = overview.replace(/'/g, "\\'").substring(0, 150) + '...';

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
// FUNCIONES AUXILIARES DE AUTH Y PETICIONES
// ==========================================
async function fetchWithAuth(url, options = {}, isJson = false) {
    const token = localStorage.getItem('pelist_token');
    const headers = options.headers || {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    options.headers = headers;
    return fetch(url, options);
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
        if (data.success) {
            loadDashboard();
        }
    } catch (e) {
        console.error('Error al dar like:', e);
    }
}