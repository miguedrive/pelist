const MI_API_URL = 'api/index.php';
const TMDB_API_KEY = 'e0c06cbb60f5b64f4da817e0520d0c27'; // Reemplaza con tu clave de TMDB

let allLists = [];
let currentTab = 'public';
let currentSelectedTag = 'Todos';
let currentActiveListId = null;
let activeListTitle = '';
let activeListUsername = '';
let isLoginMode = true;
let globalCommunityLists = [];

// ==========================================
// INICIALIZACIÓN Y EVENTOS
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    updateNavUserUI();
    updateHeaderUI();
    loadDashboard();
    setupEventListeners();
    checkUrlInviteParam();
    loadHeroTrending();
});

function setupEventListeners() {
    const btnPublicas = document.getElementById('btnTabPublicas');
    const btnPopulares = document.getElementById('btnTabPopulares');
    const btnPrivadas = document.getElementById('btnTabPrivadas');
    const searchListsInput = document.getElementById('searchListsInput');

    if (btnPublicas) btnPublicas.addEventListener('click', () => { setTab('public'); applyFiltersAndRender(); });
    if (btnPopulares) btnPopulares.addEventListener('click', () => { setTab('popular'); applyFiltersAndRender(); });
    if (btnPrivadas) btnPrivadas.addEventListener('click', () => { setTab('private'); applyFiltersAndRender(); });
    if (searchListsInput) searchListsInput.addEventListener('input', () => applyFiltersAndRender());
}

async function fetchWithAuth(url, options = {}) {
    const token = localStorage.getItem('pelist_token');
    options.headers = options.headers || {};
    if (token) {
        options.headers['Authorization'] = `Bearer ${token}`;
    }
    return fetch(url, options);
}

// ==========================================
// HEADER Y UI DE USUARIO
// ==========================================
async function updateHeaderUI() {
    const username = localStorage.getItem('pelist_user');
    const userContainer = document.getElementById('userDisplayContainer');
    const userDisplay = document.getElementById('userDisplay');
    const headerAvatar = document.getElementById('headerAvatarImg');
    const btnLogout = document.getElementById('btnLogout');
    const btnLoginNav = document.getElementById('btnLoginNav');
    const btnTabPrivadas = document.getElementById('btnTabPrivadas');

    if (username) {
        if (userDisplay) userDisplay.innerText = username;
        if (userContainer) userContainer.classList.remove('hidden');
        if (btnLogout) btnLogout.classList.remove('hidden');
        if (btnLoginNav) btnLoginNav.classList.add('hidden');
        if (btnTabPrivadas) btnTabPrivadas.classList.remove('hidden');

        try {
            const res = await fetchWithAuth(`${MI_API_URL}?action=get_profile`);
            const profileData = await res.json();
            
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

function setTab(tab) {
    currentTab = tab;
    const btnPublicas = document.getElementById('btnTabPublicas');
    const btnPopulares = document.getElementById('btnTabPopulares');
    const btnPrivadas = document.getElementById('btnTabPrivadas');
    if (!btnPublicas || !btnPopulares || !btnPrivadas) return;
    
    const activeClass = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-brand text-white shadow-lg cursor-pointer border border-brand";
    const inactiveClass = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer hover:border-white/30";

    btnPublicas.className = tab === 'public' ? activeClass : inactiveClass;
    btnPopulares.className = tab === 'popular' ? activeClass : inactiveClass;
    btnPrivadas.className = tab === 'private' ? activeClass : inactiveClass;
}

// ==========================================
// DASHBOARD Y CARGA DE LISTAS
// ==========================================
// Aseguramos que la variable global exista desde el principio
window.globalCommunityLists = [];

async function loadDashboard() {
    try {
        // 0. MOSTRAR SKELETONS MIENTRAS SE ESPERA LA RESPUESTA
        renderSkeletons(8); // Dibuja 8 tarjetas fantasma inicialmente
        
        // Llama a tu backend (asegúrate de que MI_API_URL esté definida)
        const res = await fetch(`${MI_API_URL}?action=get_lists`);
        const data = await res.json();

        // 1. CRÍTICO: Guardar la data en la variable global
        // Verificamos si data es un array, o si viene dentro de un objeto (ej. data.lists)
        window.globalCommunityLists = Array.isArray(data) ? data : (data.lists || []);

        // 2. Renderizar todas las listas inicialmente (Esto reemplazará los esqueletos)
        renderLists(window.globalCommunityLists);

        // 3. Asegurar que el botón "Todos" empiece seleccionado
        const buttons = document.querySelectorAll('.tag-filter-btn');
        buttons.forEach(btn => {
            if (btn.innerText.trim().toUpperCase() === 'TODOS') {
                btn.className = "tag-filter-btn px-4 py-1.5 rounded-full text-xs font-bold transition-all bg-white/10 text-white border border-white/10 shadow cursor-pointer";
            } else {
                btn.className = "tag-filter-btn px-4 py-1.5 rounded-full text-xs font-bold transition-all bg-surface text-gray-400 border border-white/10 hover:text-white cursor-pointer";
            }
        });

    } catch (error) {
        console.error("Error al cargar el dashboard:", error);
        
        // Limpiar los esqueletos y mostrar un mensaje amigable si falla la conexión
        const container = document.getElementById('listsContainer');
        if (container) {
            container.innerHTML = '<p class="text-red-500 text-sm col-span-full py-8 text-center w-full">Ocurrió un error al cargar las colecciones. Intenta recargar la página.</p>';
        }
    }
}
// ==========================================
// FILTRAR LISTAS POR GÉNERO / ETIQUETA
// ==========================================
function filterByTag(tag) {
    // Si no hay datos cargados en memoria, abortar para no dar error
    if (!window.globalCommunityLists || window.globalCommunityLists.length === 0) {
        console.warn("No hay colecciones cargadas en la memoria global todavía.");
        return;
    }

    // 1. Manejo visual de los botones (marcar el activo)
    const buttons = document.querySelectorAll('.tag-filter-btn');
    buttons.forEach(btn => {
        if (btn.innerText.trim().toUpperCase() === tag.toUpperCase()) {
            btn.className = "tag-filter-btn px-4 py-1.5 rounded-full text-xs font-bold transition-all bg-white/10 text-white border border-white/10 shadow cursor-pointer";
        } else {
            btn.className = "tag-filter-btn px-4 py-1.5 rounded-full text-xs font-bold transition-all bg-surface text-gray-400 border border-white/10 hover:text-white cursor-pointer";
        }
    });

    // 2. Si el botón es 'Todos', mostrar todo el array original
    if (tag.toUpperCase() === 'TODOS' || tag.toUpperCase() === 'ALL') {
        renderLists(window.globalCommunityLists);
        return;
    }

    // 3. Función normalizadora: quita tildes, espacios extra y pasa a minúsculas
    // Ej: "Acción" -> "accion"
    const normalizeText = (str) => {
        if (!str) return "";
        return str.toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    };

    const targetTag = normalizeText(tag);

    // 4. Filtrar el array en memoria
    const filteredLists = window.globalCommunityLists.filter(lista => {
        // Si la lista no tiene la propiedad tags, se omite
        if (!lista.tags) return false;

        // Caso A: Si los tags en tu BD son un array (ej. ["Terror", "Sci-Fi"])
        if (Array.isArray(lista.tags)) {
            return lista.tags.some(t => normalizeText(t) === targetTag || normalizeText(t).includes(targetTag));
        }

        // Caso B: Si los tags en tu BD son un string (ej. "Terror, Sci-Fi")
        if (typeof lista.tags === 'string') {
            const listTagsArray = lista.tags.split(',').map(t => normalizeText(t));
            return listTagsArray.some(t => t === targetTag || t.includes(targetTag));
        }

        return false;
    });

    // 5. Renderizar el resultado del filtro
    renderLists(filteredLists);
}

function applyFiltersAndRender() {
    const searchListsInput = document.getElementById('searchListsInput');
    const query = searchListsInput ? searchListsInput.value.toLowerCase() : '';
    const currentUsername = localStorage.getItem('pelist_user');
    
    let listasFiltradas = allLists.filter(lista => {
        let pasaFiltroPestana = false;
        if (currentTab === 'public' || currentTab === 'popular') {
            pasaFiltroPestana = (lista.is_private == 0 || lista.is_private === false);
        } else if (currentTab === 'private') {
            pasaFiltroPestana = (lista.is_private == 1 || lista.is_private === true) && (lista.username === currentUsername);
        }

        let pasaFiltroTexto = (lista.title || '').toLowerCase().includes(query);
        let pasaFiltroTag = (currentSelectedTag === 'Todos' || lista.tags === currentSelectedTag);

        return pasaFiltroPestana && pasaFiltroTexto && pasaFiltroTag;
    });

    if (currentTab === 'popular') {
        listasFiltradas.sort((a, b) => (b.likes_count || 0) - (a.likes_count || 0));
    }

    renderLists(listasFiltradas);
}
// ==========================================
// RENDERIZAR LAS TARJETAS EN EL DASHBOARD (CON PÓSTERS REALES DESDE TMDB)
// ==========================================
function renderLists(lists) {
    const container = document.getElementById('listsContainer');
    if (!container) return;

    container.innerHTML = '';

    if (!lists || lists.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-sm italic col-span-full py-8 text-center w-full">No se encontraron colecciones.</p>';
        return;
    }

    lists.forEach(lista => {
        const displayTag = lista.tags ? lista.tags.trim() : 'General';
        const listId = lista.id;
        const title = lista.title || 'Lista sin título';
        const author = lista.username || lista.author || 'Anónimo';
        const titleEscaped = title.replace(/'/g, "\\'").replace(/"/g, '&quot;');
        const isLiked = lista.user_liked ? '❤️' : '🤍';
        const likesCount = lista.likes_count || 0;

        let items = [];
        try {
            items = typeof lista.items === 'string' ? JSON.parse(lista.items) : (lista.items || []);
        } catch(e) { 
            items = []; 
        }

        let previewsHTML = '';
        if (items.length > 0) {
            const previewItems = items.slice(0, 4);
            previewsHTML = `<div class="flex gap-2 mt-4 overflow-hidden items-center pointer-events-none">`;
            
            previewItems.forEach((item, index) => {
                // Si la BD ya trae el póster de alguna forma, lo usamos, sino generamos un ID único para buscarlo asíncronamente
                let posterUrl = '';
                const path = item.poster_path || item.poster || item.image; 
                
                if (path) {
                    posterUrl = path.includes('http') ? path : `https://image.tmdb.org/t/p/w200${path.startsWith('/') ? '' : '/'}${path}`;
                } else if (item.tmdb_id) {
                    // ID único para actualizar la imagen de forma asíncrona abajo
                    const imgId = `preview-img-${listId}-${index}`;
                    const mediaType = item.media_type || 'movie';
                    
                    // Llamamos a TMDB en segundo plano para traer el póster real
                    fetch(`https://api.themoviedb.org/3/${mediaType}/${item.tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`)
                        .then(res => res.json())
                        .then(data => {
                            if (data && data.poster_path) {
                                const el = document.getElementById(imgId);
                                if (el) el.src = `https://image.tmdb.org/t/p/w200${data.poster_path}`;
                            }
                        })
                        .catch(err => {}); // Silenciar error si falla una petición puntual

                    // Imagen temporal transparente mientras carga la API
                    posterUrl = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='300' style='background:%231a1a1a'%3E%3C/svg%3E";
                    
                    previewsHTML += `
                        <img id="${imgId}" src="${posterUrl}" 
                             class="w-12 h-16 md:w-14 md:h-20 object-cover rounded-md shadow-md border border-white/10 bg-surface transition-opacity duration-300" 
                             alt="poster">
                    `;
                    return;
                }

                previewsHTML += `
                    <img src="${posterUrl || 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=200&auto=format&fit=crop&q=60'}" 
                         class="w-12 h-16 md:w-14 md:h-20 object-cover rounded-md shadow-md border border-white/10 bg-surface" 
                         alt="poster">
                `;
            });

            if (items.length > 4) {
                 previewsHTML += `
                    <div class="w-12 h-16 md:w-14 md:h-20 flex items-center justify-center bg-white/5 rounded-md border border-white/10 text-xs text-gray-400 font-bold">
                        +${items.length - 4}
                    </div>
                 `;
            }
            previewsHTML += `</div>`;
        } else {
            previewsHTML = `<div class="mt-4 h-16 md:h-20 flex items-center"><p class="text-xs text-gray-500 italic pointer-events-none">Lista vacía</p></div>`;
        }

        const card = document.createElement('div');
        card.className = "bg-surface border border-white/10 rounded-xl p-4 flex flex-col transition-all hover:border-white/25 hover:shadow-xl relative overflow-hidden group";

        card.innerHTML = `
            <div class="flex justify-between items-start z-10 relative">
                <span class="px-2.5 py-0.5 bg-white/5 border border-white/10 text-gray-400 text-[9px] font-bold uppercase tracking-wider rounded-md pointer-events-none">
                    ${displayTag}
                </span>
                
                <div class="flex items-center gap-3 relative z-20">
                    <span onclick="shareList(${listId}, event)" class="text-xs font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer flex items-center gap-1">
                        🔗 Compartir
                    </span>
                    <span onclick="toggleLike(${listId}, event)" class="text-xs font-semibold text-gray-400 hover:text-brand transition-colors cursor-pointer flex items-center gap-1">
                        ${isLiked} <span id="likes-count-${listId}">${likesCount}</span>
                    </span>
                </div>
            </div>

            <div class="z-10 relative mt-3 cursor-pointer flex-grow" onclick="openList(${listId}, '${titleEscaped}', '${author}')">
                <h3 class="text-xl font-bold text-white mb-1 group-hover:text-brand transition-colors line-clamp-2">
                    ${title}
                </h3>
                <p class="text-sm text-gray-400">Por <span onclick="openPublicProfile('${author}', event)" class="text-brand font-semibold hover:underline cursor-pointer">${author}</span></p>
                ${previewsHTML}
            </div>
        `;

        container.appendChild(card);
    });
}
async function loadMiniPoster(tmdbId, mediaType, imgElementId) {
    try {
        const res = await fetch(`https://api.themoviedb.org/3/${mediaType}/${tmdbId}?api_key=${TMDB_API_KEY}&language=es-ES`);
        const data = await res.json();
        const imgEl = document.getElementById(imgElementId);
        if (imgEl && data.poster_path) {
            imgEl.src = `https://image.tmdb.org/t/p/w200${data.poster_path}`;
            imgEl.classList.remove('hidden');
        }
    } catch (e) {
        // Silenciar error
    }
}

// ==========================================
// ABRIR VISTA DE DETALLE DE LISTA (NATURAL Y LIMPIA)
// ==========================================
async function openList(listId, title, username) {
    currentActiveListId = listId;
    activeListTitle = title;
    activeListUsername = username;

    const dashboardView = document.getElementById('dashboardView');
    const listView = document.getElementById('listView');
    const publicProfileView = document.getElementById('publicProfileView');

    // Ocultar dashboard y perfil, mostrar exclusivamente la vista de la lista
    if (dashboardView) dashboardView.classList.add('hidden');
    if (publicProfileView) publicProfileView.classList.add('hidden');
    if (listView) listView.classList.remove('hidden');

    // Limpiar el contenedor de lista activa por si quedó basura del intento anterior
    const activeListContainer = document.getElementById('profileActiveListContainer');
    if (activeListContainer) activeListContainer.remove();

    const titleEl = document.getElementById('currentListTitle');
    if (titleEl) {
        // Título limpio y debajo el "Creado por @usuario" interactivo
        titleEl.innerHTML = `
            ${title}
            <div class="text-sm font-normal text-gray-400 mt-2">
                Creado por <span onclick="openPublicProfile('${username}', event)" class="text-brand font-semibold hover:underline cursor-pointer">@${username}</span>
            </div>
        `;
    }
    
    const currentUsername = localStorage.getItem('pelist_user');
    const btnEliminar = document.getElementById('btnEliminarLista');
    const btnAgregarContenido = document.getElementById('btnAgregarContenido');
    const btnInvitar = document.getElementById('btnInvitar');

    // Permisos de dueño de lista
    if (currentUsername && currentUsername === username) {
        if (btnEliminar) btnEliminar.classList.remove('hidden');
        if (btnAgregarContenido) btnAgregarContenido.classList.remove('hidden');
        if (btnInvitar) btnInvitar.classList.remove('hidden');
    } else {
        if (btnEliminar) btnEliminar.classList.add('hidden');
        if (btnAgregarContenido) btnAgregarContenido.classList.add('hidden');
        if (btnInvitar) btnInvitar.classList.add('hidden');
    }

    // Botón de retorno natural al inicio
    const backButton = document.querySelector('#listView a');
    if (backButton) {
        backButton.innerHTML = `&larr; Volver al Inicio`;
        backButton.onclick = null; // Resetea eventos extra
    }

    await loadListItems(listId);
}

// Función para cerrar la lista activa y volver a ver las colecciones generales del perfil
function closeProfileActiveList() {
    const activeListContainer = document.getElementById('profileActiveListContainer');
    if (activeListContainer) {
        activeListContainer.classList.add('hidden');
        activeListContainer.innerHTML = '';
    }
    currentActiveListId = null;
}

// Versión adaptada de carga de items para el perfil
async function loadListItemsIntoProfile(listId) {
    const container = document.getElementById('profileMoviesContainer');
    if (!container) return;

    try {
        const res = await fetch(`${MI_API_URL}?action=get_items&list_id=${listId}`);
        const items = await res.json();

        if (!Array.isArray(items) || items.length === 0) {
            container.innerHTML = '<div class="col-span-full py-10 text-center border border-dashed border-white/10 rounded-2xl"><p class="text-gray-400 text-xs">Esta colección está vacía.</p></div>';
            return;
        }

        const promesasTMDB = items.map(async item => {
            try {
                const r = await fetch(`https://api.themoviedb.org/3/${item.media_type}/${item.tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`);
                return await r.json();
            } catch (err) {
                return null;
            }
        });

        const detallesTMDB = await Promise.all(promesasTMDB);

        let totalMinutos = 0;
        detallesTMDB.forEach(info => {
            if (info && info.runtime) totalMinutos += info.runtime;
        });

        const statsElement = document.getElementById('profileListStatsText');
        if (statsElement && totalMinutos > 0) {
            const horas = Math.floor(totalMinutos / 60);
            const minutos = totalMinutos % 60;
            statsElement.innerText = `⏱️ Tiempo estimado de maratón: ${horas}h ${minutos}m`;
        }

        container.innerHTML = detallesTMDB.map((info, idx) => {
            if (!info || info.success === false) return '';
            const title = info.title || info.name;
            const poster = info.poster_path ? `https://image.tmdb.org/t/p/w500${info.poster_path}` : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=60';
            const year = (info.release_date || info.first_air_date || '').split('-')[0];
            const mediaType = items[idx].media_type;
            const tmdbId = items[idx].tmdb_id;

            return `
                <div onclick="openTitleDetails(${tmdbId}, '${mediaType}', event)" class="group relative aspect-[2/3] rounded-xl overflow-hidden shadow-xl bg-surface border border-white/10 hover:border-brand transition-all cursor-pointer">
                    <img src="${poster}" alt="${title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                        <span class="text-[10px] bg-brand text-white font-bold uppercase px-2 py-0.5 rounded-full w-fit mb-1">${mediaType}</span>
                        <h4 class="text-white font-bold text-xs truncate">${title}</h4>
                        <span class="text-[10px] text-gray-400">${year}</span>
                    </div>
                </div>
            `;
        }).join('');

    } catch (e) {
        console.error("Error cargando items en perfil", e);
    }
}

function reloadCurrentList() {
    if (currentActiveListId) {
        openList(currentActiveListId, activeListTitle, activeListUsername);
    }
}

async function loadListItems(listId) {
    const container = document.getElementById('moviesContainer');
    if (!container) return;

    container.innerHTML = '<p class="text-xs text-gray-500 col-span-full py-10 text-center animate-pulse">Cargando elementos de la colección...</p>';

    try {
        const res = await fetch(`${MI_API_URL}?action=get_items&list_id=${listId}`);
        const items = await res.json();

        if (!Array.isArray(items) || items.length === 0) {
            container.innerHTML = '<div class="col-span-full py-16 text-center border border-dashed border-white/10 rounded-2xl"><p class="text-gray-400 text-sm">Esta colección está vacía.</p></div>';
            document.getElementById('listStatsText').innerText = '';
            return;
        }

        const promesasTMDB = items.map(async item => {
            try {
                const r = await fetch(`https://api.themoviedb.org/3/${item.media_type}/${item.tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`);
                return await r.json();
            } catch (err) {
                return null;
            }
        });

        const detallesTMDB = await Promise.all(promesasTMDB);

        let totalMinutos = 0;
        detallesTMDB.forEach(info => {
            if (info) {
                if (info.runtime) {
                    totalMinutos += info.runtime;
                } else if (info.episode_run_time && info.episode_run_time.length > 0) {
                    totalMinutos += (info.episode_run_time[0] * (info.number_of_episodes || 1));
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

        container.innerHTML = detallesTMDB.map((info, idx) => {
            if (!info || info.success === false) return '';
            const title = info.title || info.name;
            const poster = info.poster_path ? `https://image.tmdb.org/t/p/w500${info.poster_path}` : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=60';
            const year = (info.release_date || info.first_air_date || '').split('-')[0];
            const mediaType = items[idx].media_type;
            const tmdbId = items[idx].tmdb_id;
            const storageKey = `pelist_watched_${listId}`;
            let watchedMap = JSON.parse(localStorage.getItem(storageKey) || '{}');
            const isWatched = items[idx].watched == 1 || items[idx].watched === true || watchedMap[tmdbId] === true;

            // AQUí AGREGAMOS EL ONCLICK PARA QUE ABRA EL MODAL DE RESEÑA Y DETALLE AL HACER CLIC EN LA TARJETA
           return `
                <div onclick="openTitleDetails(${tmdbId}, '${mediaType}', event)" class="group relative aspect-[2/3] rounded-xl overflow-hidden shadow-xl bg-surface border ${isWatched ? 'border-green-500/50' : 'border-white/10'} hover:border-brand transition-all cursor-pointer">
                    <img src="${poster}" alt="${title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
                    
                    <div class="absolute top-2 left-2 z-20">
                        <button onclick="toggleWatched(${listId}, ${tmdbId}, event)" class="${isWatched ? 'bg-green-500 text-white' : 'bg-black/60 text-gray-400 hover:text-white'} w-7 h-7 rounded-full flex items-center justify-center text-xs shadow transition-colors cursor-pointer" title="${isWatched ? 'Marcado como visto' : 'Marcar como visto'}">
                            ✓
                        </button>
                    </div>

                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-4">
                        <div class="flex justify-end">
                            <button onclick="removeItemFromList(${listId}, ${tmdbId}, event)" class="bg-red-500/80 hover:bg-red-600 text-white w-7 h-7 rounded-full flex items-center justify-center text-xs shadow cursor-pointer">&times;</button>
                        </div>
                        <div>
                            <span class="text-[10px] bg-brand text-white font-bold uppercase px-2 py-0.5 rounded-full">${mediaType}</span>
                            <h4 class="text-white font-bold text-sm mt-1 truncate">${title}</h4>
                            <span class="text-xs text-gray-400">${year} ${isWatched ? '<span class="text-green-400 font-semibold">• Visto</span>' : ''}</span>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        
        updateListProgress(listId, items.length);
    } catch (e) {
        console.error("Error cargando items de lista", e);
    }
}

// ==========================================
// PERFIL PÚBLICO
// ==========================================
async function openPublicProfile(username, event) {
    if (event) event.stopPropagation();

    const dashboardView = document.getElementById('dashboardView');
    const listView = document.getElementById('listView');
    const publicProfileView = document.getElementById('publicProfileView');

    // Ocultar vistas principales y mostrar la del perfil
    if (dashboardView) dashboardView.classList.add('hidden');
    if (listView) listView.classList.add('hidden');
    if (publicProfileView) publicProfileView.classList.remove('hidden');

    // Forzar que el contenedor principal del perfil sea visible y tenga display block/flex si es necesario
    publicProfileView.style.display = 'block';

    const nameEl = document.getElementById('publicUserName');
    const bioEl = document.getElementById('publicUserBio');
    const avatarEl = document.getElementById('publicUserAvatar');
    const container = document.getElementById('publicUserListsContainer');
    const statListsEl = document.getElementById('statUserListsCount');
    const statItemsEl = document.getElementById('statUserItemsCount');
    const btnEdit = document.getElementById('btnEditProfileInView');

    if (nameEl) nameEl.innerText = username;
    
    const savedBio = localStorage.getItem(`pelist_bio_${username}`);
    const savedAvatar = localStorage.getItem(`pelist_avatar_${username}`);
    
    if (bioEl) bioEl.innerText = savedBio || 'Entusiasta del cine y creador de listas en Pelist.';
    if (avatarEl && savedAvatar) avatarEl.src = savedAvatar;

    const currentLoggedUser = localStorage.getItem('pelist_user');
    if (btnEdit) {
        if (currentLoggedUser === username) {
            btnEdit.classList.remove('hidden');
        } else {
            btnEdit.classList.add('hidden');
        }
    }

    if (container) container.innerHTML = '<p class="text-xs text-gray-500 py-4">Cargando colecciones del usuario...</p>';
    if (statListsEl) statListsEl.innerText = '...';
    if (statItemsEl) statItemsEl.innerText = '...';

    try {
        const res = await fetch(`${MI_API_URL}?action=get_lists`);
        const lists = await res.json();

        if (Array.isArray(lists)) {
            const userLists = lists.filter(l => l.username === username);
            if (statListsEl) statListsEl.innerText = userLists.length;

            if (userLists.length === 0) {
                container.innerHTML = '<p class="text-xs text-gray-500 italic py-4">Este usuario aún no tiene colecciones públicas.</p>';
                if (statItemsEl) statItemsEl.innerText = '0';
                return;
            }

            let totalItemsCount = 0;
            for (const lista of userLists) {
                try {
                    const resItems = await fetch(`${MI_API_URL}?action=get_items&list_id=${lista.id}`);
                    const items = await resItems.json();
                    if (Array.isArray(items)) {
                        totalItemsCount += items.length;
                    }
                } catch (err) {}
            }
            if (statItemsEl) statItemsEl.innerText = totalItemsCount;

            container.innerHTML = userLists.map(lista => `
    <div onclick="openProfileListInline(${lista.id}, '${lista.title.replace(/'/g, "\\'")}')" class="bg-surface border border-white/10 rounded-2xl p-6 shadow-xl hover:border-brand transition-all cursor-pointer flex flex-col justify-between group">
        <div>
            <div class="flex items-center justify-between mb-3">
                <span class="text-[10px] bg-brand text-white font-bold uppercase px-2.5 py-1 rounded-full">${lista.tags || 'General'}</span>
            </div>
            <h4 class="text-white font-bold text-lg mb-2 group-hover:text-brand transition-colors">${lista.title}</h4>
            <p class="text-gray-400 text-xs line-clamp-2 leading-relaxed">${lista.description || 'Sin descripción.'}</p>
        </div>
        <div class="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-gray-400">
            <span>Ver contenido &rarr;</span>
        </div>
    </div>
`).join('');
        }
    } catch (e) {
        console.error("Error cargando perfil público", e);
    }
}

// 2. Función para actualizar la barra superior con el nombre de usuario real
function updateNavUserUI() {
    const currentUsername = localStorage.getItem('pelist_user');
    const nameDisplay = document.getElementById('navUsernameDisplay');
    const avatarDisplay = document.getElementById('navUserAvatar');

    if (currentUsername) {
        // Si hay sesión activa, muestra el nombre y el avatar guardado
        if (nameDisplay) nameDisplay.innerText = currentUsername;
        
        const savedAvatar = localStorage.getItem(`pelist_avatar_${currentUsername}`);
        if (avatarDisplay && savedAvatar) {
            avatarDisplay.src = savedAvatar;
        }
    } else {
        // Si NO hay sesión, muestra un texto claro para invitar al login
        if (nameDisplay) nameDisplay.innerText = 'Iniciar Sesión';
        if (avatarDisplay) {
            // Imagen genérica por defecto o icono de invitado
            avatarDisplay.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=60';
        }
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
                    <span>Ver colección &rarr;</span>
                </div>
            </div>
        `;
    }).join('');
}

// ==========================================
// AUTENTICACIÓN Y PERFIL PROPIO
// ==========================================
function openAuthModal() {
    document.getElementById('authModal').classList.remove('hidden');
}

function closeAuthModal() {
    document.getElementById('authModal').classList.add('hidden');
}

function toggleAuthMode() {
    isLoginMode = !isLoginMode;
    document.getElementById('authTitle').innerText = isLoginMode ? 'Iniciar Sesión' : 'Registro';
    document.getElementById('authToggleText').innerText = isLoginMode ? '¿No tienes cuenta? Regístrate aquí' : '¿Ya tienes cuenta? Inicia sesión';
}

const authForm = document.getElementById('authForm');
if (authForm) {
    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('authUsername').value.trim();
        const password = document.getElementById('authPassword').value;
        const action = isLoginMode ? 'login' : 'register';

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
                closeAuthModal();
                updateHeaderUI();
                updateNavUserUI();
                loadDashboard();
            } else {
                alert(data.error || 'Ocurrió un error.');
            }
        } catch (err) {
            console.error(err);
        }
    });
}

function logout() {
    localStorage.removeItem('pelist_token');
    localStorage.removeItem('pelist_user');
    updateHeaderUI();
    loadDashboard();
}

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
        document.getElementById('profileAvatarPreview').src = data.avatar_url ? data.avatar_url : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=60';
        const fileInput = document.getElementById('profileAvatarFile');
        if(fileInput) fileInput.value = '';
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
        if (fileInput && fileInput.files.length > 0) {
            formData.append('avatar', fileInput.files[0]);
        }

        try {
            const token = localStorage.getItem('pelist_token');
            const res = await fetch(`${MI_API_URL}?action=update_profile`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });
            const data = await res.json();
            if (data.success) {
                if (data.avatar_url) {
                    document.getElementById('profileAvatarPreview').src = data.avatar_url;
                }
                alert('¡Perfil actualizado con éxito!');
                document.getElementById('profileModal').classList.add('hidden');
                updateHeaderUI();
                loadDashboard();
            } else {
                alert(data.error || 'No se pudo actualizar el perfil.');
            }
        } catch (e) {
            console.error(e);
            alert('Error de conexión.');
        }
    });
}

// ==========================================
// CREAR NUEVA LISTA
// ==========================================
function openCreateListModal() {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión para crear una colección.');
        openAuthModal();
        return;
    }
    document.getElementById('createListModal').classList.remove('hidden');
}

function closeCreateListModal() {
    document.getElementById('createListModal').classList.add('hidden');
}

const createListForm = document.getElementById('createListForm');
if (createListForm) {
    createListForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = document.getElementById('newListTitle').value.trim();
        const tags = document.getElementById('newListTag').value;
        const is_private = document.getElementById('newListPrivate').checked ? 1 : 0;
        const allow_collaborate = document.getElementById('newListCollaborate').checked ? 1 : 0;

        try {
            const token = localStorage.getItem('pelist_token');
            const res = await fetch(`${MI_API_URL}?action=create_list`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ title, tags, is_private, allow_collaborate })
            });
            const data = await res.json();
            if (data.success) {
                closeCreateListModal();
                document.getElementById('newListTitle').value = '';
                loadDashboard();
            } else {
                alert(data.error || 'No se pudo crear la lista.');
            }
        } catch (e) {
            console.error(e);
        }
    });
}

// ==========================================
// MODAL DE BÚSQUEDA RÁPIDA Y ACCIONES DE LISTA
// ==========================================
function openAddContentModal() {
    if (!currentActiveListId) {
        alert('Error: No se ha identificado la lista actual.');
        return;
    }

    // Doble validación de seguridad por si intentan forzarlo
    const currentUsername = localStorage.getItem('pelist_user');
    if (currentUsername !== activeListUsername) {
        alert('No tienes permisos para editar esta lista.');
        return;
    }

    const modal = document.getElementById('addContentModal');
    if (modal) {
        modal.classList.remove('hidden');
        const searchInput = document.getElementById('quickSearchInput');
        if (searchInput) {
            searchInput.value = '';
            setTimeout(() => searchInput.focus(), 100);
        }
        const results = document.getElementById('quickSearchResults');
        if (results) {
            results.innerHTML = '<p class="text-xs text-gray-500 text-center py-6">Empieza a escribir para buscar en TMDB...</p>';
        }
    }
}

function closeAddContentModal() {
    const modal = document.getElementById('addContentModal');
    if (modal) modal.classList.add('hidden');
}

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
            showToast('¡Título agregado con éxito!');
            closeAddContentModal();
            reloadCurrentList();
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

async function removeItemFromList(listId, tmdbId, event) {
    if (event) event.stopPropagation();
    if (!confirm('¿Seguro que deseas quitar este elemento de la colección?')) return;

    try {
        const res = await fetch(`${MI_API_URL}?action=remove_item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: listId, tmdb_id: tmdbId })
        });
        const data = await res.json();
        if (data.success) {
            reloadCurrentList();
        } else {
            alert(data.error || 'No se pudo quitar el elemento.');
        }
    } catch (e) {
        console.error(e);
    }
}

// ==========================================
// COMPARTIR E INVITAR
// ==========================================
function openInviteModal() {
    if (!currentActiveListId) {
        alert('Error: No se ha identificado la lista actual.');
        return;
    }
    const modal = document.getElementById('inviteModal');
    const input = document.getElementById('inviteLinkInput');
    const inviteUrl = `${window.location.origin}${window.location.pathname}?list=${currentActiveListId}`;
    if (input) input.value = inviteUrl;
    if (modal) modal.classList.remove('hidden');
}

function copyInviteLink() {
    const input = document.getElementById('inviteLinkInput');
    if (input) {
        input.select();
        navigator.clipboard.writeText(input.value);
        alert('¡Enlace copiado al portapapeles!');
    }
}

function shareList(listId, event) {
    if (event) event.stopPropagation();
    const shareUrl = `${window.location.origin}${window.location.pathname}?list=${listId}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
        alert('¡Enlace de la lista copiado al portapapeles!');
    }).catch(err => {
        console.error('No se pudo copiar el enlace', err);
    });
}

function shareCurrentList() {
    if (currentActiveListId) {
        shareList(currentActiveListId);
    }
}

function checkUrlInviteParam() {
    const urlParams = new URLSearchParams(window.location.search);
    const listIdToOpen = urlParams.get('list');
    if (listIdToOpen) {
        setTimeout(async () => {
            try {
                const res = await fetch(`${MI_API_URL}?action=get_lists`);
                const lists = await res.json();
                const targetList = lists.find(l => l.id == listIdToOpen);
                if (targetList) {
                    openList(targetList.id, targetList.title, targetList.username);
                }
            } catch (e) {
                console.error("No se pudo abrir la lista por invitación", e);
            }
        }, 500);
    }
}

// ==========================================
// LIKES Y RECOMENDACIONES
// ==========================================
// ==========================================
// DAR O QUITAR LIKE A UNA LISTA
// ==========================================
async function toggleLike(listId, event) {
    if (event) event.stopPropagation();

    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión para dar "Me gusta".');
        return;
    }

    try {
        // Petición al backend para alternar el like
        const res = await fetch(`${MI_API_URL}?action=toggle_like`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ list_id: listId })
        });

        const data = await res.json();

        if (res.ok && data.success !== false) {
            // Actualizar en el array global para mantener la consistencia
            if (typeof globalCommunityLists !== 'undefined' && Array.isArray(globalCommunityLists)) {
                const targetList = globalCommunityLists.find(l => l.id == listId);
                if (targetList) {
                    targetList.user_liked = data.user_liked;
                    targetList.likes_count = data.likes_count;
                }
            }

            // Actualizar visualmente el botón en el DOM al instante
            const countSpan = document.getElementById(`likes-count-${listId}`);
            const containerSpan = countSpan ? countSpan.closest('span') : null;

            if (countSpan) countSpan.innerText = data.likes_count;
            if (containerSpan) {
                // Reemplazar el icono del corazón según el estado
                const textContent = containerSpan.innerHTML;
                if (data.user_liked) {
                    containerSpan.innerHTML = textContent.replace('🤍', '❤️').replace('❤️', '❤️');
                    if (!containerSpan.innerHTML.includes('❤️')) {
                        containerSpan.innerHTML = `❤️ <span id="likes-count-${listId}">${data.likes_count}</span>`;
                    }
                } else {
                    containerSpan.innerHTML = textContent.replace('❤️', '🤍');
                }
            }
        } else {
            console.error("Error al procesar el like", data);
        }
    } catch (e) {
        console.error("Error de red al dar like", e);
    }
}

async function loadPersonalizedRecommendations() {
    const section = document.getElementById('recommendationsSection');
    const container = document.getElementById('recommendationsContainer');
    const token = localStorage.getItem('pelist_token');

    if (!token || !section || !container) {
        if(section) section.classList.add('hidden');
        return;
    }

    try {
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

        let userMovieIds = new Set();
        let sampleTmdbId = null;
        let sampleMediaType = 'movie';

        for (const l of userLists) {
            const resItems = await fetch(`${MI_API_URL}?action=get_items&list_id=${l.id}`);
            const items = await resItems.json();
            if (Array.isArray(items)) {
                items.forEach(i => {
                    userMovieIds.add(`${i.media_type}_${i.tmdb_id}`);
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

        const resTmdb = await fetch(`https://api.themoviedb.org/3/${sampleMediaType}/${sampleTmdbId}/recommendations?api_key=${TMDB_API_KEY}&language=es-ES&page=1`);
        const dataTmdb = await resTmdb.json();

        if (!dataTmdb.results || dataTmdb.results.length === 0) {
            section.classList.add('hidden');
            return;
        }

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
            const poster = item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=60';
            const mediaType = item.name ? 'tv' : 'movie';
            const titleEscaped = (title || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');

            // Al hacer clic, si estás en el inicio, te pedirá elegir entre tus listas o abrir una tuya
            return `
                <div onclick="promptAddRecommended(${item.id}, '${mediaType}', '${titleEscaped}')" class="group relative aspect-[2/3] rounded-xl overflow-hidden shadow-xl bg-surface transition-all cursor-pointer border border-white/10 hover:border-brand">
                    <img src="${poster}" alt="${title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                        <span class="text-white text-xs font-bold truncate">${title}</span>
                        <span class="text-[10px] text-brand font-semibold mt-1">+ Agregar a una lista</span>
                    </div>
                </div>
            `;
        }).join('');

    } catch (e) {
        console.warn("No se pudieron cargar recomendaciones", e);
    }
}

// Función auxiliar para seleccionar a qué lista tuya agregar la recomendación
async function promptAddRecommended(tmdbId, mediaType, title) {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión.');
        return;
    }

    try {
        const resLists = await fetch(`${MI_API_URL}?action=get_lists`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const lists = await resLists.json();
        const currentUsername = localStorage.getItem('pelist_user');
        const myLists = lists.filter(l => l.username === currentUsername);

        if (myLists.length === 0) {
            alert('No tienes listas creadas para agregar contenido.');
            return;
        }

        let listaNombres = myLists.map((l, index) => `${index + 1}. ${l.title}`).join('\n');
        let seleccion = prompt(`¿A qué lista deseas agregar "${title}"?\n\nEscribe el número de tu lista:\n${listaNombres}`);
        
        if (!seleccion) return;
        let indexSeleccionado = parseInt(seleccion) - 1;

        if (myLists[indexSeleccionado]) {
            const targetListId = myLists[indexSeleccionado].id;
            addMovieDirectly(targetListId, tmdbId, mediaType);
        } else {
            alert('Selección inválida.');
        }
    } catch (e) {
        console.error(e);
    }
}

async function deleteCurrentList() {
    if (!currentActiveListId) return;
    if (!confirm('¿Estás seguro de eliminar por completo esta colección?')) return;

    try {
        const token = localStorage.getItem('pelist_token');
        const res = await fetch(`${MI_API_URL}?action=delete_list`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}` 
            },
            body: JSON.stringify({ list_id: currentActiveListId })
        });
        const data = await res.json();
        if (data.success) {
            alert('Lista eliminada.');
            loadDashboard();
        } else {
            alert(data.error || 'No se pudo eliminar.');
        }
    } catch (e) {
        console.error(e);
        alert('Error de conexión.');
    }
}
// ==========================================
// CARRUSEL DE TENDENCIAS EN HERO
// ==========================================
let trendingItems = [];
let currentTrendingIndex = 0;

async function loadHeroTrending() {
    try {
        const res = await fetch(`https://api.themoviedb.org/3/trending/all/day?api_key=${TMDB_API_KEY}&language=es-ES`);
        const data = await res.json();
        if (data.results && data.results.length > 0) {
            trendingItems = data.results.filter(item => item.backdrop_path);
            currentTrendingIndex = 0;
            updateHeroCard();
        }
    } catch (e) {
        console.error("Error cargando tendencias", e);
    }
}

function updateHeroCard() {
    if (trendingItems.length === 0) return;
    const item = trendingItems[currentTrendingIndex];
    
    const title = item.title || item.name || 'Sin título';
    const overview = item.overview || 'Sin sinopsis disponible.';
    const rating = item.vote_average ? item.vote_average.toFixed(1) : '0.0';
    const backdrop = `https://image.tmdb.org/t/p/w780${item.backdrop_path}`;
    const mediaType = item.media_type === 'tv' ? 'Serie' : 'Película';

    document.getElementById('heroTitle').innerText = title;
    document.getElementById('heroOverview').innerText = overview;
    document.getElementById('heroRating').innerText = `★ ${rating}`;
    document.getElementById('heroBackdrop').src = backdrop;
    document.getElementById('heroMediaType').innerText = mediaType;
}

function nextTrending(event) {
    if (event) event.stopPropagation();
    if (trendingItems.length === 0) return;
    currentTrendingIndex = (currentTrendingIndex + 1) % trendingItems.length;
    updateHeroCard();
}

function prevTrending(event) {
    if (event) event.stopPropagation();
    if (trendingItems.length === 0) return;
    currentTrendingIndex = (currentTrendingIndex - 1 + trendingItems.length) % trendingItems.length;
    updateHeroCard();
}
// ==========================================
// BUSCADOR GLOBAL DE TMDB
// ==========================================
let globalSearchTimeout = null;
const tmdbGlobalInput = document.getElementById('tmdbGlobalSearchInput');
const tmdbGlobalResults = document.getElementById('tmdbGlobalSearchResults');

if (tmdbGlobalInput && tmdbGlobalResults) {
    tmdbGlobalInput.addEventListener('input', (e) => {
        clearTimeout(globalSearchTimeout);
        const query = e.target.value.trim();

        if (query.length < 2) {
            tmdbGlobalResults.classList.add('hidden');
            tmdbGlobalResults.innerHTML = '';
            return;
        }

        globalSearchTimeout = setTimeout(async () => {
            try {
                const res = await fetch(`https://api.themoviedb.org/3/search/multi?api_key=${TMDB_API_KEY}&language=es-ES&query=${encodeURIComponent(query)}`);
                const data = await res.json();
                
                const validResults = (data.results || []).filter(item => item.media_type === 'movie' || item.media_type === 'tv');

                if (validResults.length === 0) {
                    tmdbGlobalResults.innerHTML = '<p class="text-xs text-gray-500 text-center py-4">No se encontraron resultados.</p>';
                    tmdbGlobalResults.classList.remove('hidden');
                    return;
                }

                tmdbGlobalResults.innerHTML = validResults.map(item => {
                    const title = item.title || item.name;
                    const year = (item.release_date || item.first_air_date || '').split('-')[0];
                    const poster = item.poster_path ? `https://image.tmdb.org/t/p/w92${item.poster_path}` : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=92&auto=format&fit=crop&q=60';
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
                            <button onclick="openAddContentModal(); document.getElementById('quickSearchInput').value='${title.replace(/'/g, "\\'")}'; document.getElementById('quickSearchInput').dispatchEvent(new Event('input'));" class="bg-brand hover:bg-brand-dark text-white text-xs font-bold px-3 py-2 rounded-lg transition-colors cursor-pointer">
                                + Agregar a lista
                            </button>
                        </div>
                    `;
                }).join('');

                tmdbGlobalResults.classList.remove('hidden');
            } catch (err) {
                console.error("Error en buscador global TMDB", err);
            }
        }, 350);
    });

    // Ocultar resultados al hacer clic fuera
    document.addEventListener('click', (e) => {
        if (!tmdbGlobalInput.contains(e.target) && !tmdbGlobalResults.contains(e.target)) {
            tmdbGlobalResults.classList.add('hidden');
        }
    });
}
// ==========================================
// MODAL DE DETALLE Y SELECCIÓN DE LISTA
// ==========================================
let selectedMediaForAdd = null;

async function promptAddRecommended(tmdbId, mediaType, title) {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión.');
        openAuthModal();
        return;
    }

    try {
        // Obtenemos los detalles de TMDB para mostrar la reseña y puntuación
        const resTmdb = await fetch(`https://api.themoviedb.org/3/${mediaType}/${tmdbId}?api_key=${TMDB_API_KEY}&language=es-ES`);
        const info = await resTmdb.json();

        selectedMediaForAdd = { tmdbId, mediaType, title };

        document.getElementById('detailModalTitle').innerText = info.title || info.name || title;
        document.getElementById('detailModalOverview').innerText = info.overview || 'Sinopsis no disponible.';
        document.getElementById('detailModalRating').innerText = `★ ${info.vote_average ? info.vote_average.toFixed(1) : '0.0'}`;
        document.getElementById('detailModalYear').innerText = (info.release_date || info.first_air_date || '').split('-')[0];
        document.getElementById('detailModalMediaType').innerText = mediaType === 'tv' ? 'Serie' : 'Película';
        document.getElementById('detailModalPoster').src = info.poster_path ? `https://image.tmdb.org/t/p/w500${info.poster_path}` : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=60';

        // Cargamos las listas del usuario dentro del modal
        await loadUserListsIntoModal(token);

        document.getElementById('mediaDetailModal').classList.remove('hidden');
    } catch (e) {
        console.error("Error abriendo detalle", e);
    }
}

async function loadUserListsIntoModal(token) {
    const container = document.getElementById('detailModalListsContainer');
    container.innerHTML = '<p class="text-xs text-gray-500 py-2 text-center animate-pulse">Cargando tus listas...</p>';

    try {
        const resLists = await fetch(`${MI_API_URL}?action=get_lists`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const lists = await resLists.json();
        const currentUsername = localStorage.getItem('pelist_user');
        const myLists = lists.filter(l => l.username === currentUsername);

        if (myLists.length === 0) {
            container.innerHTML = '<p class="text-xs text-gray-500 py-2 italic text-center">Aún no tienes colecciones creadas.</p>';
            return;
        }

        container.innerHTML = myLists.map(lista => `
            <div class="flex items-center justify-between bg-darker p-3 rounded-xl border border-white/5 hover:border-brand/40 transition-colors">
                <div>
                    <h4 class="text-white text-sm font-bold">${lista.title}</h4>
                    <span class="text-[10px] text-gray-400 uppercase">${lista.tags || 'General'}</span>
                </div>
                <button onclick="addMovieDirectly(${lista.id}, ${selectedMediaForAdd.tmdbId}, '${selectedMediaForAdd.mediaType}'); closeMediaDetailModal();" class="bg-brand hover:bg-brand-dark text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-colors cursor-pointer">
                    + Agregar
                </button>
            </div>
        `).join('');

    } catch (e) {
        console.error(e);
    }
}

function closeMediaDetailModal() {
    document.getElementById('mediaDetailModal').classList.add('hidden');
    selectedMediaForAdd = null;
}

function createListFromModal() {
    closeMediaDetailModal();
    openCreateListModal();
}
// ==========================================
// MARCAR COMO VISTO / TILDAR PELÍCULA O SERIE
// ==========================================
// ==========================================
// MARCAR COMO VISTO (LOCAL Y AL INSTANTE)
// ==========================================
// ==========================================
// MARCAR COMO VISTO AL INSTANTE (SIN RECARGA VISUAL)
// ==========================================
function toggleWatched(listId, tmdbId, event) {
    if (event) event.stopPropagation();
    
    const storageKey = `pelist_watched_${listId}`;
    let watchedMap = JSON.parse(localStorage.getItem(storageKey) || '{}');
    
    // Invertir estado
    const newState = !watchedMap[tmdbId];
    watchedMap[tmdbId] = newState;
    localStorage.setItem(storageKey, JSON.stringify(watchedMap));
    
    // Buscar la tarjeta actual en el DOM para actualizar sus clases visuales al instante
    const card = event.currentTarget.closest('.group');
    if (card) {
        const btn = event.currentTarget;
        const yearSpan = card.querySelector('span.text-xs.text-gray-400');
        
        if (newState) {
            // Activar estado visto
            card.classList.remove('border-white/10');
            card.classList.add('border-green-500/50');
            
            btn.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs shadow transition-colors cursor-pointer bg-green-500 text-white";
            btn.title = "Marcado como visto";
            
            if (yearSpan && !yearSpan.innerHTML.includes('Visto')) {
                yearSpan.innerHTML += ' <span class="text-green-400 font-semibold">• Visto</span>';
            }
        } else {
            // Desactivar estado visto
            card.classList.remove('border-green-500/50');
            card.classList.add('border-white/10');
            
            btn.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs shadow transition-colors cursor-pointer bg-black/60 text-gray-400 hover:text-white";
            btn.title = "Marcar como visto";
            
            if (yearSpan) {
                yearSpan.innerHTML = yearSpan.innerHTML.replace(' <span class="text-green-400 font-semibold">• Visto</span>', '');
            }
            
            // Actualizar barra de progreso al vuelo
    const totalCards = document.querySelectorAll('#moviesContainer > div').length;
    updateListProgress(listId, totalCards);
        }
    }
}
// ==========================================
// CALCULAR Y ACTUALIZAR PROGRESO DE VISTA
// ==========================================
function updateListProgress(listId, totalItems) {
    const container = document.getElementById('listProgressBarContainer');
    const fill = document.getElementById('listProgressBarFill');
    const text = document.getElementById('listProgressText');

    if (!container || !fill || !text) return;

    if (!totalItems || totalItems === 0) {
        container.classList.add('hidden');
        return;
    }

    const storageKey = `pelist_watched_${listId}`;
    let watchedMap = JSON.parse(localStorage.getItem(storageKey) || '{}');

    // Contar cuántos elementos de esta lista específica están marcados como vistos
    let watchedCount = 0;
    // Recorremos las tarjetas actuales en el DOM o el mapa local
    const cards = document.querySelectorAll('#moviesContainer > div');
    
    // Si tenemos elementos en pantalla, contamos cuántos tienen el borde verde de visto
    cards.forEach(card => {
        if (card.classList.contains('border-green-500/50')) {
            watchedCount++;
        }
    });

    const percentage = Math.round((watchedCount / totalItems) * 100);

    fill.style.width = `${percentage}%`;
    text.innerText = `${percentage}% visto (${watchedCount}/${totalItems})`;
    container.classList.remove('hidden');
}
function openEditProfileModal() {
    const currentUsername = localStorage.getItem('pelist_user');
    if (!currentUsername) return;

    const savedBio = localStorage.getItem(`pelist_bio_${currentUsername}`) || '';
    document.getElementById('editBioInput').value = savedBio;
    
    // Limpiar input de archivo al abrir
    const fileInput = document.getElementById('editAvatarFile');
    if (fileInput) fileInput.value = '';

    document.getElementById('editProfileModal').classList.remove('hidden');
}

function closeEditProfileModal() {
    document.getElementById('editProfileModal').classList.add('hidden');
}

function saveUserProfile() {
    const currentUsername = localStorage.getItem('pelist_user');
    if (!currentUsername) return;

    const bio = document.getElementById('editBioInput').value;
    const fileInput = document.getElementById('editAvatarFile');

    localStorage.setItem(`pelist_bio_${currentUsername}`, bio);

    if (fileInput && fileInput.files && fileInput.files[0]) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const base64Image = e.target.result;
            localStorage.setItem(`pelist_avatar_${currentUsername}`, base64Image);
            
            updateNavUserUI();
            alert('¡Perfil e imagen actualizados con éxito!');
            closeEditProfileModal();
            
            // Si estás actualmente en tu propio perfil público, recárgalo para ver el cambio
            if (typeof openPublicProfile === 'function') {
                const nameEl = document.getElementById('publicUserName');
                if (nameEl && nameEl.innerText === currentUsername) {
                    openPublicProfile(currentUsername);
                }
            }
        };
        reader.readAsDataURL(fileInput.files[0]);
    } else {
        updateNavUserUI();
        alert('¡Perfil actualizado con éxito!');
        closeEditProfileModal();
    }
}
function showPopularLists() {
    // Cambiar estilos activos de pestañas
    document.getElementById('btnTabPopulares').className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-brand text-white shadow-lg cursor-pointer border border-brand";
    document.getElementById('btnTabPublicas').className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer hover:border-white/30";
    
    // Ordenar de mayor a menor según los likes
    const sortedLists = [...globalCommunityLists].sort((a, b) => (b.likes_count || 0) - (a.likes_count || 0));
    renderLists(sortedLists);
}

function showPublicLists() {
    document.getElementById('btnTabPublicas').className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-brand text-white shadow-lg cursor-pointer border border-brand";
    document.getElementById('btnTabPopulares').className = "px-5 py-2 rounded-full text-sm font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer hover:border-white/30";
    
    renderLists(globalCommunityLists);
}
function openUserOwnProfile() {
    const currentUsername = localStorage.getItem('pelist_user');
    if (!currentUsername) {
        // Abrir el modal de inicio de sesión de tu aplicación
        const loginModal = document.getElementById('authModal') || document.getElementById('loginModal');
        if (loginModal) {
            loginModal.classList.remove('hidden');
        } else {
            // Si tu app usa otra función para abrir el modal, ponla aquí
            console.log("No se encontró el modal de auth");
        }
        return;
    }
    openPublicProfile(currentUsername);
}
// ==========================================
// ACTUALIZAR ESTADO DE LA BARRA SUPERIOR
// ==========================================
function updateNavUserUI() {
    const currentUsername = localStorage.getItem('pelist_user');
    const nameDisplay = document.getElementById('navUsernameDisplay');
    const avatarDisplay = document.getElementById('navUserAvatar');

    if (currentUsername) {
        // Si hay sesión activa
        if (nameDisplay) nameDisplay.innerText = currentUsername;
        
        const savedAvatar = localStorage.getItem(`pelist_avatar_${currentUsername}`);
        if (avatarDisplay && savedAvatar) {
            avatarDisplay.src = savedAvatar;
        }
    } else {
        // Si NO hay sesión activa
        if (nameDisplay) nameDisplay.innerText = 'Iniciar Sesión';
        if (avatarDisplay) {
            avatarDisplay.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=60';
        }
    }
}
document.addEventListener('DOMContentLoaded', () => {
    updateNavUserUI();
});
updateNavUserUI();
// ==========================================
// SISTEMA DE NOTIFICACIONES MODERNAS (TOAST)
// ==========================================
function showToast(message) {
    // 1. Crear el contenedor principal si no existe (abajo a la derecha)
    let toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.className = 'fixed bottom-5 right-5 z-[9999] flex flex-col gap-3 pointer-events-none';
        document.body.appendChild(toastContainer);
    }

    // 2. Crear el elemento de la notificación
    const toast = document.createElement('div');
    // Estilos Tailwind: fondo oscuro, borde sutil, sombra y transiciones fluidas
    toast.className = 'flex items-center gap-3 bg-[#121212] border border-white/10 text-white px-4 py-3 rounded-2xl shadow-2xl transform transition-all duration-300 translate-y-10 opacity-0 pointer-events-auto';

    // 3. Insertar el icono de Tilde Verde y el mensaje
    toast.innerHTML = `
        <div class="bg-green-500/20 text-green-400 p-1.5 rounded-full flex-shrink-0">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
            </svg>
        </div>
        <span class="text-sm font-semibold">${message}</span>
    `;

    toastContainer.appendChild(toast);

    // 4. Animar la entrada (pequeño delay para que el navegador procese el CSS)
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            toast.classList.remove('translate-y-10', 'opacity-0');
        });
    });

    // 5. Animar la salida y eliminar del DOM después de 3 segundos
    setTimeout(() => {
        toast.classList.add('translate-y-10', 'opacity-0');
        setTimeout(() => {
            toast.remove();
        }, 300); // Espera a que termine la animación de salida
    }, 3000);
}
// ==========================================
// MOSTRAR SKELETON LOADERS (CARGA FANTASMA)
// ==========================================
function renderSkeletons(cantidad = 8) {
    const container = document.getElementById('listsContainer');
    if (!container) return;

    // Limpiamos el contenedor
    container.innerHTML = '';

    // Generamos la cantidad de tarjetas fantasma solicitadas
    for (let i = 0; i < cantidad; i++) {
        const skeleton = document.createElement('div');
        // Usamos la misma estructura base que tu tarjeta original, más 'animate-pulse'
        skeleton.className = "bg-surface border border-white/10 rounded-xl p-4 flex flex-col gap-3 animate-pulse h-[120px]";
        
        skeleton.innerHTML = `
            <!-- Cabecera fantasma -->
            <div class="flex justify-between items-start">
                <!-- Simula la etiqueta 'General' -->
                <div class="w-16 h-6 bg-white/10 rounded-full"></div>
                <!-- Simula los botones de compartir y like -->
                <div class="flex gap-3">
                    <div class="w-16 h-4 bg-white/10 rounded"></div>
                    <div class="w-10 h-4 bg-white/10 rounded"></div>
                </div>
            </div>
            <!-- Cuerpo fantasma (Título y autor) -->
            <div class="mt-auto flex flex-col gap-2">
                <div class="w-3/4 h-6 bg-white/10 rounded"></div>
                <div class="w-1/3 h-4 bg-white/10 rounded"></div>
            </div>
        `;
        
        container.appendChild(skeleton);
    }
}
// ==========================================
// MODAL DE DETALLE Y RESEÑA DE UN TÍTULO
// ==========================================
async function openTitleDetails(tmdbId, mediaType, event) {
    if (event) event.stopPropagation();

    const token = localStorage.getItem('pelist_token');
    
    try {
        const resTmdb = await fetch(`https://image.tmdb.org/3/${mediaType}/${tmdbId}?api_key=${TMDB_API_KEY}&language=es-ES`); // Nota: Mantén tu URL original de TMDB aquí
        const resTmdbReal = await fetch(`https://api.themoviedb.org/3/${mediaType}/${tmdbId}?api_key=${TMDB_API_KEY}&language=es-ES`);
        const info = await resTmdbReal.json();

        selectedMediaForAdd = { tmdbId, mediaType, title: info.title || info.name };

        const titleEl = document.getElementById('detailModalTitle');
        const overviewEl = document.getElementById('detailModalOverview');
        const ratingEl = document.getElementById('detailModalRating');
        const yearEl = document.getElementById('detailModalYear');
        const typeEl = document.getElementById('detailModalMediaType');
        const posterEl = document.getElementById('detailModalPoster');

        if (titleEl) titleEl.innerText = info.title || info.name || 'Sin título';
        if (overviewEl) overviewEl.innerText = info.overview || 'Sinopsis o reseña oficial no disponible.';
        if (ratingEl) ratingEl.innerText = `★ ${info.vote_average ? info.vote_average.toFixed(1) : '0.0'}`;
        if (yearEl) yearEl.innerText = (info.release_date || info.first_air_date || '').split('-')[0];
        if (typeEl) typeEl.innerText = mediaType === 'tv' ? 'Serie' : 'Película';
        if (posterEl) {
            posterEl.src = info.poster_path 
                ? `https://image.tmdb.org/t/p/w500${info.poster_path}` 
                : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=60';
        }

        // Manejo de la reseña e input de puntuación según el estado de sesión
        const reviewInput = document.getElementById('userPersonalReviewInput');
        const reviewBtn = reviewInput ? reviewInput.nextElementSibling : null;
        
        const ratingSelect = document.getElementById('userPersonalRatingSelect');
        const ratingBtn = ratingSelect ? ratingSelect.nextElementSibling : null;

        if (token) {
            if (reviewInput) {
                reviewInput.disabled = false;
                reviewInput.placeholder = 'Escribe una breve opinión...';
            }
            if (reviewBtn) reviewBtn.style.display = 'block';

            if (ratingSelect) ratingSelect.disabled = false;
            if (ratingBtn) ratingBtn.style.display = 'block';
            
            const savedReviews = JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}');
            reviewInput.value = savedReviews[tmdbId] || '';

            const savedRatings = JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}');
            ratingSelect.value = savedRatings[tmdbId] || '0';
            
            await loadUserListsIntoModal(token);
        } else {
            if (reviewInput) {
                reviewInput.value = '';
                reviewInput.disabled = true;
                reviewInput.placeholder = 'Inicia sesión para escribir una reseña...';
            }
            if (reviewBtn) reviewBtn.style.display = 'none';

            if (ratingSelect) {
                ratingSelect.value = '0';
                ratingSelect.disabled = true;
            }
            if (ratingBtn) ratingBtn.style.display = 'none';

            const container = document.getElementById('detailModalListsContainer');
            if (container) {
                container.innerHTML = '<p class="text-xs text-yellow-500 py-2 text-center">Inicia sesión para agregar este título a tus colecciones.</p>';
            }
        }

        const modal = document.getElementById('mediaDetailModal');
        if (modal) modal.classList.remove('hidden');

    } catch (e) {
        console.error("Error al abrir los detalles del título", e);
    }
    // Cargar reseñas de la comunidad para este tmdbId
        loadCommunityReviewsForModal(tmdbId);
}
function savePersonalRating() {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión para calificar un título.');
        openAuthModal();
        return;
    }

    if (!selectedMediaForAdd) return;
    const ratingSelect = document.getElementById('userPersonalRatingSelect');
    if (!ratingSelect) return;

    const ratingValue = ratingSelect.value;
    const tmdbId = selectedMediaForAdd.tmdbId;

    let savedRatings = JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}');
    savedRatings[tmdbId] = ratingValue;
    localStorage.setItem('pelist_user_ratings', JSON.stringify(savedRatings));

    showToast('¡Puntuación guardada con éxito!');
}

// Función para guardar la reseña personal
function savePersonalReview() {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión para guardar una reseña.');
        openAuthModal();
        return;
    }

    if (!selectedMediaForAdd) return;
    const reviewInput = document.getElementById('userPersonalReviewInput');
    if (!reviewInput) return;

    const reviewText = reviewInput.value.trim();
    const tmdbId = selectedMediaForAdd.tmdbId;

    let savedReviews = JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}');
    savedReviews[tmdbId] = reviewText;
    localStorage.setItem('pelist_user_reviews', JSON.stringify(savedReviews));

    showToast('¡Reseña personal guardada con éxito!');
}
// Cerrar el modal de detalles al hacer clic fuera de la caja blanca/gris
const mediaDetailModal = document.getElementById('mediaDetailModal');
if (mediaDetailModal) {
    mediaDetailModal.addEventListener('click', (e) => {
        // Si el objetivo exacto del clic es el fondo oscuro y no la tarjeta interior
        if (e.target === mediaDetailModal) {
            closeMediaDetailModal();
        }
    });
}
// ==========================================
// CAMBIAR ENTRE PESTAÑAS DEL PERFIL (Listas / Reseñas)
// ==========================================
function switchProfileTab(tab) {
    const listsTabBtn = document.getElementById('btnProfileListsTab');
    const reviewsTabBtn = document.getElementById('btnProfileReviewsTab');
    const listsSection = document.getElementById('profileListsSection');
    const reviewsSection = document.getElementById('profileReviewsSection');

    const activeStyle = "px-5 py-2 rounded-full text-xs font-bold transition-all bg-brand text-white shadow-lg cursor-pointer";
    const inactiveStyle = "px-5 py-2 rounded-full text-xs font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer";

    if (tab === 'lists') {
        if (listsTabBtn) listsTabBtn.className = activeStyle;
        if (reviewsTabBtn) reviewsTabBtn.className = inactiveStyle;
        if (listsSection) listsSection.classList.remove('hidden');
        if (reviewsSection) reviewsSection.classList.add('hidden');
    } else {
        if (listsTabBtn) listsTabBtn.className = inactiveStyle;
        if (reviewsTabBtn) reviewsTabBtn.className = activeStyle;
        if (listsSection) listsSection.classList.add('hidden');
        if (reviewsSection) reviewsSection.classList.remove('hidden');
        
        loadUserReviewsIntoProfile();
    }
}

// Cargar las reseñas escritas por el usuario actual en su perfil
function loadUserReviewsIntoProfile() {
    const container = document.getElementById('publicUserReviewsContainer');
    if (!container) return;

    const savedReviews = JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}');
    const reviewIds = Object.keys(savedReviews);

    if (reviewIds.length === 0) {
        container.innerHTML = '<p class="text-xs text-gray-500 italic col-span-full py-8 text-center">Este usuario aún no ha escrito reseñas personales.</p>';
        return;
    }

    container.innerHTML = '<p class="text-xs text-gray-500 col-span-full py-2 animate-pulse">Cargando reseñas...</p>';

    // Consultamos la info de TMDB para cada película reseñada
    Promise.all(reviewIds.map(async tmdbId => {
        try {
            // Intentamos como película primero, si falla como serie
            let res = await fetch(`https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${TMDB_API_KEY}&language=es-ES`);
            let data = await res.json();
            if (!data.title) {
                res = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${TMDB_API_KEY}&language=es-ES`);
                data = await res.json();
            }
            return {
                tmdbId,
                title: data.title || data.name || 'Título desconocido',
                poster: data.poster_path ? `https://image.tmdb.org/t/p/w200${data.poster_path}` : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=60',
                review: savedReviews[tmdbId]
            };
        } catch(e) {
            return null;
        }
    })).then(results => {
        const validReviews = results.filter(r => r !== null && r.review);
        
        if (validReviews.length === 0) {
            container.innerHTML = '<p class="text-xs text-gray-500 italic col-span-full py-8 text-center">No hay reseñas disponibles.</p>';
            return;
        }

        container.innerHTML = validReviews.map(item => `
            <div class="bg-surface border border-white/10 rounded-2xl p-4 flex gap-4 items-start shadow-xl">
                <img src="${item.poster}" class="w-16 h-24 object-cover rounded-xl border border-white/10 flex-shrink-0" alt="Poster">
                <div class="flex flex-col justify-between h-full">
                    <div>
                        <h4 class="text-white font-bold text-base mb-1">${item.title}</h4>
                        <p class="text-gray-300 text-xs italic leading-relaxed bg-darker p-3 rounded-xl border border-white/5 mt-2">"${item.review}"</p>
                    </div>
                </div>
            </div>
        `).join('');
    });
}
// ==========================================
// MOSTRAR CONTENIDO DE LISTA DENTRO DEL PERFIL (ABAJO DE TODO)
// ==========================================
async function openProfileListInline(listId, title) {
    // Buscamos o creamos el contenedor inferior dentro de la vista de perfil
    let inlineContainer = document.getElementById('profileInlineListWrapper');
    
    if (!inlineContainer) {
        inlineContainer = document.createElement('div');
        inlineContainer.id = 'profileInlineListWrapper';
        inlineContainer.className = "mt-12 pt-8 border-t border-white/10 w-full animate-fadeIn";
        
        // Lo inyectamos al final del todo dentro de la vista de perfil público
        const publicProfileView = document.getElementById('publicProfileView');
        if (publicProfileView) publicProfileView.appendChild(inlineContainer);
    }

    inlineContainer.classList.remove('hidden');
    inlineContainer.innerHTML = `
        <div class="flex items-center justify-between mb-6 bg-surface/80 border border-white/10 p-6 rounded-2xl shadow-xl">
            <div>
                <span class="text-[10px] bg-brand text-white font-bold uppercase px-2 py-0.5 rounded-full">Visualizando Lista</span>
                <h3 class="text-2xl font-black text-white tracking-tight mt-1">${title}</h3>
                <p id="inlineListStats" class="text-xs text-brand font-bold uppercase mt-1"></p>
            </div>
            <button onclick="document.getElementById('profileInlineListWrapper').remove()" class="bg-white/10 hover:bg-brand text-white text-xs font-bold px-4 py-2 rounded-xl transition-colors cursor-pointer border border-white/10">
                ✕ Cerrar vista
            </button>
        </div>
        <div id="inlineMoviesContainer" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            <p class="text-xs text-gray-500 col-span-full py-8 text-center animate-pulse">Cargando películas de la lista...</p>
        </div>
    `;

    // Desplazamos la pantalla suavemente hacia abajo para que el usuario vea el contenido desplegado
    inlineContainer.scrollIntoView({ behavior: 'smooth' });

    // Cargamos los elementos
    try {
        const res = await fetch(`${MI_API_URL}?action=get_items&list_id=${listId}`);
        const items = await res.json();
        const container = document.getElementById('inlineMoviesContainer');

        if (!Array.isArray(items) || items.length === 0) {
            container.innerHTML = '<div class="col-span-full py-12 text-center border border-dashed border-white/10 rounded-2xl"><p class="text-gray-400 text-xs">Esta colección está vacía.</p></div>';
            return;
        }

        const promesasTMDB = items.map(async item => {
            try {
                const r = await fetch(`https://api.themoviedb.org/3/${item.media_type}/${item.tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`);
                return await r.json();
            } catch (err) {
                return null;
            }
        });

        const detallesTMDB = await Promise.all(promesasTMDB);

        let totalMinutos = 0;
        detallesTMDB.forEach(info => {
            if (info && info.runtime) totalMinutos += info.runtime;
        });

        const statsElement = document.getElementById('inlineListStats');
        if (statsElement && totalMinutos > 0) {
            const horas = Math.floor(totalMinutos / 60);
            const minutos = totalMinutos % 60;
            statsElement.innerText = `⏱️ Tiempo estimado de maratón: ${horas}h ${minutos}m`;
        }

        container.innerHTML = detallesTMDB.map((info, idx) => {
            if (!info || info.success === false) return '';
            const movieTitle = info.title || info.name;
            const poster = info.poster_path ? `https://image.tmdb.org/t/p/w500${info.poster_path}` : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=60';
            const year = (info.release_date || info.first_air_date || '').split('-')[0];
            const mediaType = items[idx].media_type;
            const tmdbId = items[idx].tmdb_id;

            return `
                <div onclick="openTitleDetails(${tmdbId}, '${mediaType}', event)" class="group relative aspect-[2/3] rounded-xl overflow-hidden shadow-xl bg-surface border border-white/10 hover:border-brand transition-all cursor-pointer">
                    <img src="${poster}" alt="${movieTitle}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                        <span class="text-[10px] bg-brand text-white font-bold uppercase px-2 py-0.5 rounded-full w-fit mb-1">${mediaType}</span>
                        <h4 class="text-white font-bold text-xs truncate">${movieTitle}</h4>
                        <span class="text-[10px] text-gray-400">${year}</span>
                    </div>
                </div>
            `;
        }).join('');

    } catch (e) {
        console.error("Error cargando elementos de la lista en línea", e);
    }
}
// ==========================================
// CARGAR RESEÑAS DE OTROS USUARIOS EN EL MODAL
// ==========================================
function loadCommunityReviewsForModal(targetTmdbId) {
    const container = document.getElementById('communityReviewsContainer');
    if (!container) return;

    container.innerHTML = '<p class="text-xs text-gray-500 italic">Buscando opiniones...</p>';

    // Recorremos el localStorage buscando todas las reseñas guardadas
    const allKeys = Object.keys(localStorage);
    let communityReviews = [];

    allKeys.forEach(key => {
        // Identificamos las claves de reseñas (por ejemplo, cuando se guarden globalmente o por usuario)
        if (key === 'pelist_user_reviews') {
            try {
                const reviewsMap = JSON.parse(localStorage.getItem(key) || '{}');
                if (reviewsMap[targetTmdbId]) {
                    const currentLoggedUser = localStorage.getItem('pelist_user') || 'Usuario';
                    communityReviews.push({
                        username: currentLoggedUser,
                        review: reviewsMap[targetTmdbId]
                    });
                }
            } catch(e) {}
        }
        
        // Si tienes perfiles múltiples guardados bajo prefijos de usuario en el storage
        if (key.startsWith('pelist_reviews_')) {
            const username = key.replace('pelist_reviews_', '');
            try {
                const userReviews = JSON.parse(localStorage.getItem(key) || '{}');
                if (userReviews[targetTmdbId]) {
                    communityReviews.push({
                        username: username,
                        review: userReviews[targetTmdbId]
                    });
                }
            } catch(e) {}
        }
    });

    // También podemos revisar las valoraciones guardadas
    const ratingsMap = JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}');
    const currentRating = ratingsMap[targetTmdbId];

    if (communityReviews.length === 0) {
        container.innerHTML = '<p class="text-xs text-gray-500 italic">Aún no hay reseñas de la comunidad para este título. ¡Sé el primero en opinar!</p>';
        return;
    }

    container.innerHTML = communityReviews.map(item => `
        <div class="bg-darker border border-white/5 rounded-xl p-3 flex flex-col gap-1">
            <div class="flex items-center justify-between">
                <span class="text-xs font-bold text-brand">@${item.username}</span>
                ${currentRating ? `<span class="text-[10px] text-yellow-400 font-semibold">★ ${currentRating}/5</span>` : ''}
            </div>
            <p class="text-xs text-gray-300 leading-relaxed">"${item.review}"</p>
        </div>
    `).join('');
}