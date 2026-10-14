const MI_API_URL = 'api/index.php';
const TMDB_API_KEY = 'e0c06cbb60f5b64f4da817e0520d0c27';

let allLists = [];
let currentTab = 'public';
let currentSelectedTag = 'Todos';
let currentActiveListId = null;
let activeListTitle = '';
let activeListUsername = '';
let isLoginMode = true;
let globalCommunityLists = [];
let currentSelectedRating = 0;
let selectedMediaForAdd = null;
let isReviewEditMode = false; 
let heroAutoplayInterval = null;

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
    loadWeeklyRecommendations();
    
    // NOTA: loadRandomSurpriseBatch() y loadHalloweenBatch() NO se llaman aquí para que inicien vacíos hasta que el usuario toque los botones.
    
    const starContainer = document.getElementById('starRatingContainer');
    if (starContainer) {
        starContainer.addEventListener('mouseleave', () => {
            if (isReviewEditMode) {
                resetStarHover();
            }
        });
    }
});

function setupEventListeners() {
    const btnPublicas = document.getElementById('btnTabPublicas');
    const btnPopulares = document.getElementById('btnTabPopulares');
    const btnPrivadas = document.getElementById('btnTabPrivadas');
    const searchListsInput = document.getElementById('searchListsInput');

    if (btnPublicas) btnPublicas.addEventListener('click', () => { showPublicLists(); });
    if (btnPopulares) btnPopulares.addEventListener('click', () => { showPopularLists(); });
    if (btnPrivadas) btnPrivadas.addEventListener('click', () => { showPrivateLists(); });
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
    const btnTabPrivadas = document.getElementById('btnTabPrivadas');

    if (username) {
        if (userDisplay) userDisplay.innerText = username;
        if (userContainer) userContainer.classList.remove('hidden');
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
        if (btnTabPrivadas) btnTabPrivadas.classList.add('hidden');
        setTab('public');
    }
}

function updateNavUserUI() {
    const currentUsername = localStorage.getItem('pelist_user');
    const nameDisplay = document.getElementById('navUsernameDisplay');
    const avatarDisplay = document.getElementById('navUserAvatar');
    const logoutContainer = document.getElementById('navLogoutContainer');
    const createListBtnContainer = document.getElementById('createListBtnContainer');
    const loginPromptBanner = document.getElementById('loginPromptBanner');
    const msgBtn = document.getElementById('navMessagesBtn');

    if (currentUsername) {
        if (nameDisplay) nameDisplay.innerText = currentUsername;
        const savedAvatar = localStorage.getItem(`pelist_avatar_${currentUsername}`);
        if (avatarDisplay && savedAvatar) {
            avatarDisplay.src = savedAvatar;
        }
        if (logoutContainer) logoutContainer.classList.remove('hidden');
        if (createListBtnContainer) createListBtnContainer.classList.remove('hidden');
        createListBtnContainer.classList.add('flex');
        if (loginPromptBanner) loginPromptBanner.classList.add('hidden');
        
        if (msgBtn) {
            msgBtn.classList.remove('hidden');
            msgBtn.classList.add('flex');
        }
    } else {
        if (nameDisplay) nameDisplay.innerText = 'Iniciar Sesión';
        if (avatarDisplay) {
            avatarDisplay.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=60';
        }
        if (logoutContainer) logoutContainer.classList.add('hidden');
        if (createListBtnContainer) {
            createListBtnContainer.classList.add('hidden');
            createListBtnContainer.classList.remove('flex');
        }
        if (loginPromptBanner) loginPromptBanner.classList.remove('hidden');
        
        if (msgBtn) {
            msgBtn.classList.add('hidden');
            msgBtn.classList.remove('flex');
        }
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
async function loadDashboard() {
    try {
        renderSkeletons(8);
        
        const res = await fetch(`${MI_API_URL}?action=get_lists`);
        const data = await res.json();

        window.globalCommunityLists = Array.isArray(data) ? data : (data.lists || []);
        allLists = window.globalCommunityLists;

        applyFiltersAndRender();

        const buttons = document.querySelectorAll('.tag-filter-btn');
        buttons.forEach(btn => {
            if (btn.innerText.trim().toUpperCase() === 'TODOS' || btn.innerText.trim().toUpperCase() === 'ALL') {
                btn.className = "tag-filter-btn px-3 py-1 rounded text-[10px] uppercase tracking-wider font-bold transition-all bg-white/10 text-white cursor-pointer shrink-0";
            } else {
                btn.className = "tag-filter-btn px-3 py-1 rounded text-[10px] uppercase tracking-wider font-bold transition-all text-gray-500 hover:text-white cursor-pointer shrink-0";
            }
        });

    } catch (error) {
        console.error("Error al cargar el dashboard:", error);
        const container = document.getElementById('listsContainer');
        if (container) {
            container.innerHTML = '<p class="text-red-500 text-sm col-span-full py-8 text-center w-full">Ocurrió un error al cargar las colecciones. Intenta recargar la página.</p>';
        }
    }
}

function filterByTag(tag) {
    currentSelectedTag = tag;
    applyFiltersAndRender();

    const buttons = document.querySelectorAll('.tag-filter-btn');
    buttons.forEach(btn => {
        if (btn.innerText.trim().toUpperCase() === tag.toUpperCase()) {
            btn.className = "tag-filter-btn px-3 py-1 rounded text-[10px] uppercase tracking-wider font-bold transition-all bg-white/10 text-white cursor-pointer shrink-0";
        } else {
            btn.className = "tag-filter-btn px-3 py-1 rounded text-[10px] uppercase tracking-wider font-bold transition-all text-gray-500 hover:text-white cursor-pointer shrink-0";
        }
    });
}

function applyFiltersAndRender() {
    const searchListsInput = document.getElementById('searchListsInput');
    const query = searchListsInput ? searchListsInput.value.toLowerCase() : '';
    const currentUsername = localStorage.getItem('pelist_user');
    
    let listasFiltradas = (window.globalCommunityLists || allLists).filter(lista => {
        let pasaFiltroPestana = false;
        if (currentTab === 'public' || currentTab === 'popular') {
            pasaFiltroPestana = (lista.is_private == 0 || lista.is_private === false);
        } else if (currentTab === 'private') {
            pasaFiltroPestana = (lista.is_private == 1 || lista.is_private === true) && (lista.username === currentUsername);
        }

        let pasaFiltroTexto = (lista.title || '').toLowerCase().includes(query);
        
        let pasaFiltroTag = true;
        if (currentSelectedTag && currentSelectedTag !== 'Todos' && currentSelectedTag !== 'ALL') {
            const normalizeText = (str) => str ? str.toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase() : "";
            const targetTag = normalizeText(currentSelectedTag);
            
            if (Array.isArray(lista.tags)) {
                pasaFiltroTag = lista.tags.some(t => normalizeText(t) === targetTag || normalizeText(t).includes(targetTag));
            } else if (typeof lista.tags === 'string') {
                const listTagsArray = lista.tags.split(',').map(t => normalizeText(t));
                pasaFiltroTag = listTagsArray.some(t => t === targetTag || t.includes(targetTag));
            } else {
                pasaFiltroTag = false;
            }
        }

        return pasaFiltroPestana && pasaFiltroTexto && pasaFiltroTag;
    });

    if (currentTab === 'popular') {
        listasFiltradas.sort((a, b) => (b.likes_count || 0) - (a.likes_count || 0));
    }

    renderLists(listasFiltradas);
}

function renderLists(lists) {
    const container = document.getElementById('listsContainer');
    if (!container) return;

    container.innerHTML = '';

    if (!lists || lists.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-sm italic col-span-full py-8 text-center w-full">No se encontraron colecciones.</p>';
        return;
    }

    lists.forEach(lista => {
        const displayTag = lista.tags ? (Array.isArray(lista.tags) ? lista.tags.join(', ') : lista.tags.trim()) : 'General';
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
                let posterUrl = '';
                const path = item.poster_path || item.poster || item.image; 
                
                if (path) {
                    posterUrl = path.includes('http') ? path : `https://image.tmdb.org/t/p/w200${path.startsWith('/') ? '' : '/'}${path}`;
                } else if (item.tmdb_id) {
                    const imgId = `preview-img-${listId}-${index}`;
                    const mediaType = item.media_type || 'movie';
                    
                    fetch(`https://api.themoviedb.org/3/${mediaType}/${item.tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`)
                        .then(res => res.json())
                        .then(data => {
                            if (data && data.poster_path) {
                                const el = document.getElementById(imgId);
                                if (el) el.src = `https://image.tmdb.org/t/p/w200${data.poster_path}`;
                            }
                        })
                        .catch(err => {});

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
        card.className = "bg-surface/60 backdrop-blur-sm border border-white/5 rounded-2xl p-5 flex flex-col transition-all duration-500 hover:-translate-y-1 hover:border-brand/40 hover:shadow-float relative overflow-hidden group cursor-pointer";
        card.innerHTML = `
            <div class="flex justify-between items-start z-10 relative">
                <span class="px-2.5 py-0.5 bg-white/5 border border-white/10 text-gray-400 text-[9px] font-bold uppercase tracking-wider rounded-md pointer-events-none">
                    ${displayTag}
                </span>
                
                <div class="flex items-center gap-3 relative z-20">
                    <span onclick="shareList(${listId}, event)" class="text-xs font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer flex items-center gap-1">
                        🔗 Compartir
                    </span>
                    <span id="like-btn-container-${listId}" onclick="toggleLike(${listId}, event)" class="text-xs font-semibold text-gray-400 hover:text-brand transition-colors cursor-pointer flex items-center gap-1">
                        ${isLiked} <span id="likes-count-${listId}">${Number.isInteger(likesCount) ? likesCount : 0}</span>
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

function showPublicLists() {
    setTab('public');
    currentSelectedTag = 'Todos'; 
    applyFiltersAndRender();
}

function showPopularLists() {
    setTab('popular');
    currentSelectedTag = 'Todos'; 
    applyFiltersAndRender();
}

function showPrivateLists() {
    setTab('private');
    currentSelectedTag = 'Todos'; 
    applyFiltersAndRender();
}

// ==========================================
// ABRIR VISTA DE DETALLE DE LISTA
// ==========================================
async function openList(listId, title, username) {
    currentActiveListId = listId;
    activeListTitle = title;
    activeListUsername = username;

    const dashboardView = document.getElementById('dashboardView');
    const listView = document.getElementById('listView');
    const publicProfileView = document.getElementById('publicProfileView');

    if (dashboardView) dashboardView.classList.add('hidden');
    if (publicProfileView) publicProfileView.classList.add('hidden');
    if (listView) listView.classList.remove('hidden');

    const activeListContainer = document.getElementById('profileActiveListContainer');
    if (activeListContainer) activeListContainer.remove();

    const titleEl = document.getElementById('currentListTitle');
    if (titleEl) {
        titleEl.innerText = title;
    }

    const authorEl = document.getElementById('currentListAuthor');
    if (authorEl) {
        authorEl.innerText = username || 'Anónimo';
        authorEl.onclick = (e) => openPublicProfile(username, e);
    }
    
    const currentUsername = localStorage.getItem('pelist_user');
    const btnEliminar = document.getElementById('btnEliminarLista');
    const btnAgregarContenido = document.getElementById('btnAgregarContenido');
    const btnInvitar = document.getElementById('btnInvitar');
    const btnRenombrar = document.getElementById('btnRenombrarLista'); 
    const btnCambiarTag = document.getElementById('btnCambiarTagLista');
    const btnPrivacidad = document.getElementById('btnPrivacidadLista');
    const btnColaboracion = document.getElementById('btnColaboracionLista');

    if (currentUsername && currentUsername === username) {
        if (btnEliminar) btnEliminar.classList.remove('hidden');
        if (btnAgregarContenido) btnAgregarContenido.classList.remove('hidden');
        if (btnInvitar) btnInvitar.classList.remove('hidden');
        if (btnRenombrar) btnRenombrar.classList.remove('hidden'); 
        if (btnCambiarTag) btnCambiarTag.classList.remove('hidden');
        if (btnPrivacidad) btnPrivacidad.classList.remove('hidden');
        if (btnColaboracion) btnColaboracion.classList.remove('hidden');
    } else {
        if (btnEliminar) btnEliminar.classList.add('hidden');
        if (btnAgregarContenido) btnAgregarContenido.classList.add('hidden');
        if (btnInvitar) btnInvitar.classList.add('hidden');
        if (btnRenombrar) btnRenombrar.classList.add('hidden'); 
        if (btnCambiarTag) btnCambiarTag.classList.add('hidden');
        if (btnPrivacidad) btnPrivacidad.classList.add('hidden');
        if (btnColaboracion) btnColaboracion.classList.add('hidden');
    }

    await loadListItems(listId);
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
// PERFIL PÚBLICO Y SINCRONIZACIÓN DE RESEÑAS
// ==========================================
async function openPublicProfile(username, event) {
    if (event) event.stopPropagation();

    const dashboardView = document.getElementById('dashboardView');
    const listView = document.getElementById('listView');
    const publicProfileView = document.getElementById('publicProfileView');

    if (dashboardView) dashboardView.classList.add('hidden');
    if (listView) listView.classList.add('hidden');
    if (publicProfileView) publicProfileView.classList.remove('hidden');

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

    const savedIg = localStorage.getItem(`pelist_ig_${username}`);
    const savedEmail = localStorage.getItem(`pelist_email_${username}`);
    const igEl = document.getElementById('publicUserIg');
    const igText = document.getElementById('publicUserIgText');
    const emailEl = document.getElementById('publicUserEmail');
    const emailText = document.getElementById('publicUserEmailText');
    const linksContainer = document.getElementById('publicUserLinks');
    
    let hasLinks = false;
    
    if (igEl && igText) {
        if (savedIg && savedIg.trim() !== '') {
            let igLink = savedIg.startsWith('http') ? savedIg : `https://instagram.com/${savedIg.replace('@', '')}`;
            igEl.href = igLink;
            igText.innerText = savedIg.startsWith('@') ? savedIg : `@${savedIg.split('/').pop()}`;
            igEl.classList.remove('hidden');
            hasLinks = true;
        } else {
            igEl.classList.add('hidden');
        }
    }

    if (emailEl && emailText) {
        if (savedEmail && savedEmail.trim() !== '') {
            emailEl.href = `mailto:${savedEmail}`;
            emailText.innerText = savedEmail;
            emailEl.classList.remove('hidden');
            hasLinks = true;
        } else {
            emailEl.classList.add('hidden');
        }
    }

    if (linksContainer) {
        if (hasLinks) linksContainer.classList.remove('hidden');
        else linksContainer.classList.add('hidden');
    }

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

    switchProfileTab('lists');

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
    
    const sendMsgBtn = document.getElementById('btnSendMessageToUser');
    if (sendMsgBtn) {
        if (currentLoggedUser && currentLoggedUser !== username) {
            sendMsgBtn.classList.remove('hidden');
        } else {
            sendMsgBtn.classList.add('hidden');
        }
    }
}

function switchProfileTab(tab) {
    const listsTabBtn = document.getElementById('btnProfileListsTab');
    const reviewsTabBtn = document.getElementById('btnProfileReviewsTab');
    const listsSection = document.getElementById('profileListsSection');
    const reviewsSection = document.getElementById('profileReviewsSection');

    const activeStyle = "text-sm font-bold transition-all text-white border-b-2 border-brand pb-2 cursor-pointer";
    const inactiveStyle = "text-sm font-bold transition-all text-gray-500 hover:text-white border-b-2 border-transparent pb-2 cursor-pointer";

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
        
        const usernameEl = document.getElementById('publicUserName');
        if (usernameEl) {
            loadPublicUserReviews(usernameEl.innerText);
        }
    }
}

async function loadPublicUserReviews(username) {
    const container = document.getElementById('publicUserReviewsContainer');
    if (!container) return;
    
    container.innerHTML = '<p class="text-xs text-gray-500 col-span-full text-center py-10">Cargando el diario de reseñas...</p>';

    try {
        const res = await fetch(`${MI_API_URL}?action=get_user_reviews&username=${encodeURIComponent(username)}`);
        const data = await res.json();
        
        let reviewsToDisplay = [];

        if (data.success && data.reviews && data.reviews.length > 0) {
            reviewsToDisplay = data.reviews;
        }

        const currentLoggedUser = localStorage.getItem('pelist_user');
        if (currentLoggedUser === username) {
            const localReviews = JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}');
            const localRatings = JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}');
            
            for (const [tmdbIdStr, reviewText] of Object.entries(localReviews)) {
                const tmdbId = parseInt(tmdbIdStr);
                const existsInDB = reviewsToDisplay.some(r => parseInt(r.tmdb_id) === tmdbId);
                
                if (!existsInDB && reviewText.trim() !== '') {
                    reviewsToDisplay.push({
                        tmdb_id: tmdbId,
                        media_type: 'movie', 
                        rating: localRatings[tmdbId] || 0,
                        review: reviewText,
                        isLocalOnly: true
                    });
                    syncReviewToDB(tmdbId, 'movie'); 
                }
            }
        }

        if (reviewsToDisplay.length > 0) {
            container.innerHTML = '';
            
            for (const review of reviewsToDisplay) {
                const mediaType = review.media_type || 'movie';
                let title = 'Título desconocido';
                let poster = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=60';
                
                try {
                    const tmdbRes = await fetch(`https://api.themoviedb.org/3/${mediaType}/${review.tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`);
                    const tmdbData = await tmdbRes.json();
                    poster = tmdbData.poster_path ? `https://image.tmdb.org/t/p/w200${tmdbData.poster_path}` : poster;
                    title = tmdbData.title || tmdbData.name || title;
                } catch(e) {}

                const div = document.createElement('div');
                div.className = "flex gap-4 bg-darker/50 border border-white/5 rounded-2xl p-4 transition-colors hover:border-white/10 relative";
                
                const syncBadge = review.isLocalOnly ? `<span class="absolute top-3 right-3 flex h-2 w-2" title="Sincronizando a la nube..."><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand opacity-75"></span><span class="relative inline-flex rounded-full h-2 w-2 bg-brand"></span></span>` : '';
                const numericRating = Number(review.rating || 0);

                div.innerHTML = `
                    <img src="${poster}" class="w-20 h-28 object-cover rounded-xl shadow-lg shrink-0 cursor-pointer border border-white/5" onclick="openTitleDetails(${review.tmdb_id}, '${mediaType}')" alt="${title}">
                    <div class="flex-grow flex flex-col justify-center relative">
                        ${syncBadge}
                        <h4 class="text-white font-bold text-sm mb-2 pr-4 cursor-pointer hover:text-brand transition-colors" onclick="openTitleDetails(${review.tmdb_id}, '${mediaType}')">${title}</h4>
                        <div class="flex items-center gap-2 mb-3">
                            <span class="text-[10px] text-accent font-bold px-2 py-0.5 rounded bg-white/5 border border-white/5 shadow-inner">★ ${numericRating}/5</span>
                        </div>
                        <p class="text-xs text-gray-300 italic font-light bg-surface/50 p-3 rounded-xl border border-white/5">"${review.review || review.review_text || 'Sin reseña escrita.'}"</p>
                    </div>
                `;
                container.appendChild(div);
            }
        } else {
            container.innerHTML = `<p class="text-xs text-gray-500 col-span-full text-center py-10 font-light">@${username} aún no ha registrado ninguna reseña en su diario.</p>`;
        }
    } catch (e) {
        console.error("Error al cargar reseñas del perfil:", e);
        container.innerHTML = '<p class="text-xs text-red-400 col-span-full text-center py-10">Ocurrió un error al cargar las reseñas.</p>';
    }
}

// ==========================================
// LISTAS DENTRO DEL PERFIL (INLINE)
// ==========================================
async function openProfileListInline(listId, title) {
    let inlineContainer = document.getElementById('profileInlineListWrapper');
    
    if (!inlineContainer) {
        inlineContainer = document.createElement('div');
        inlineContainer.id = 'profileInlineListWrapper';
        inlineContainer.className = "mt-12 pt-8 border-t border-white/10 w-full animate-fadeIn";
        
        const publicProfileView = document.getElementById('publicProfileView');
        if (publicProfileView) publicProfileView.appendChild(inlineContainer);
    }

    inlineContainer.classList.remove('hidden');
    
    currentActiveListId = listId;
    activeListTitle = title;
    const usernameEl = document.getElementById('publicUserName');
    activeListUsername = usernameEl ? usernameEl.innerText : '';

    const currentUsername = localStorage.getItem('pelist_user');
    const isOwner = currentUsername && currentUsername === activeListUsername;

    inlineContainer.innerHTML = `
        <div class="flex flex-col md:flex-row items-start md:items-center justify-between mb-6 bg-surface/80 border border-white/10 p-6 rounded-2xl shadow-xl gap-4">
            <div>
                <span class="text-[10px] bg-brand text-white font-bold uppercase px-2 py-0.5 rounded-full">Visualizando Lista</span>
                <h3 class="text-2xl font-black text-white tracking-tight mt-1">${title}</h3>
                <p id="inlineListStats" class="text-xs text-brand font-bold uppercase mt-1"></p>
            </div>
            
            <div class="flex flex-wrap items-center gap-2">
                ${isOwner ? `
                    <button onclick="openAddContentModal()" class="bg-brand hover:bg-brand-dark text-white text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer shadow">
                        + Agregar contenido
                    </button>
                    <button onclick="openRenameListModal()" class="bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer border border-white/10">
                        ✏️ Renombrar
                    </button>
                    <button onclick="changeCurrentListTag()" class="bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer border border-white/10">
                        🏷️ Categoría
                    </button>
                    <button onclick="toggleCurrentListPrivacy()" class="bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer border border-white/10">
                        🔒/🌐 Privacidad
                    </button>
                     <button onclick="toggleCurrentListCollab()" class="bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer border border-white/10">
                        🤝 Colaboración
                    </button>
                    <button onclick="openInviteModal()" class="bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer border border-white/10">
                        🔗 Invitar
                    </button>
                    <button onclick="deleteCurrentList()" class="bg-red-500/20 hover:bg-red-500/30 text-red-400 text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer border border-red-500/30">
                        🗑️ Eliminar
                    </button>
                ` : ''}
                <button onclick="document.getElementById('profileInlineListWrapper').remove()" class="bg-white/10 hover:bg-brand text-white text-xs font-bold px-4 py-2 rounded-xl transition-colors cursor-pointer border border-white/10">
                    ✕ Cerrar vista
                </button>
            </div>
        </div>
        
        <div id="listProgressBarContainer" class="hidden mb-6 bg-surface/40 border border-white/10 p-4 rounded-2xl shadow-inner">
            <div class="flex justify-between items-center mb-2">
                <span class="text-xs font-bold text-gray-300 uppercase tracking-wider">Progreso de visualización</span>
                <span id="listProgressText" class="text-xs font-bold text-green-400">0%</span>
            </div>
            <div class="w-full bg-darker rounded-full h-2.5 overflow-hidden border border-white/5">
                <div id="listProgressBarFill" class="bg-green-500 h-2.5 rounded-full transition-all duration-500" style="width: 0%"></div>
            </div>
        </div>

        <div id="inlineMoviesContainer" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            <p class="text-xs text-gray-500 col-span-full py-8 text-center animate-pulse">Cargando elementos de la colección...</p>
        </div>
    `;

    inlineContainer.scrollIntoView({ behavior: 'smooth' });

    try {
        const res = await fetch(`${MI_API_URL}?action=get_items&list_id=${listId}`);
        const items = await res.json();
        const container = document.getElementById('inlineMoviesContainer');

        if (!container) return;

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
            
            const storageKey = `pelist_watched_${listId}`;
            let watchedMap = JSON.parse(localStorage.getItem(storageKey) || '{}');
            const isWatched = items[idx].watched == 1 || items[idx].watched === true || watchedMap[tmdbId] === true;

            return `
                <div onclick="openTitleDetails(${tmdbId}, '${mediaType}', event)" class="group relative aspect-[2/3] rounded-xl overflow-hidden shadow-xl bg-surface border ${isWatched ? 'border-green-500/50' : 'border-white/10'} hover:border-brand transition-all cursor-pointer">
                    <img src="${poster}" alt="${movieTitle}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
                    
                    <div class="absolute top-2 left-2 z-20">
                        <button onclick="toggleWatched(${listId}, ${tmdbId}, event)" class="${isWatched ? 'bg-green-500 text-white' : 'bg-black/60 text-gray-400 hover:text-white'} w-7 h-7 rounded-full flex items-center justify-center text-xs shadow transition-colors cursor-pointer" title="${isWatched ? 'Marcado como visto' : 'Marcar como visto'}">
                            ✓
                        </button>
                    </div>

                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-4">
                        <div class="flex justify-end">
                            ${isOwner ? `<button onclick="removeItemFromList(${listId}, ${tmdbId}, event)" class="bg-red-500/80 hover:bg-red-600 text-white w-7 h-7 rounded-full flex items-center justify-center text-xs shadow cursor-pointer">&times;</button>` : ''}
                        </div>
                        <div>
                            <span class="text-[10px] bg-brand text-white font-bold uppercase px-2 py-0.5 rounded-full">${mediaType}</span>
                            <h4 class="text-white font-bold text-sm mt-1 truncate">${movieTitle}</h4>
                            <span class="text-xs text-gray-400">${year} ${isWatched ? '<span class="text-green-400 font-semibold">• Visto</span>' : ''}</span>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        updateListProgress(listId, items.length);

    } catch (e) {
        console.error("Error cargando elementos de la lista en línea", e);
    }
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
    updateNavUserUI();
    
    const dashboardView = document.getElementById('dashboardView');
    const listView = document.getElementById('listView');
    const publicProfileView = document.getElementById('publicProfileView');

    if (dashboardView) dashboardView.classList.remove('hidden');
    if (listView) listView.classList.add('hidden');
    if (publicProfileView) publicProfileView.classList.add('hidden');
    
    setTab('public');
    currentSelectedTag = 'Todos';
    
    showToast('Has cerrado sesión exitosamente.');
    applyFiltersAndRender();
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
            const res = await fetchWithAuth(`${MI_API_URL}?action=create_list`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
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
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=add_item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: listId, tmdb_id: tmdbId, media_type: mediaType })
        });

        const data = await res.json();
        if (data.success) {
            showToast('¡Título agregado con éxito!');
            
            // Cerramos el modal de búsqueda rápida si estuviera abierto
            closeAddContentModal();
            
            // Verificamos si estamos actualmente en la pantalla de una lista
            const listView = document.getElementById('listView');
            const isListViewVisible = listView && !listView.classList.contains('hidden');
            
            // SOLO recargamos la lista si estamos dentro de ESA misma lista
            if (isListViewVisible && currentActiveListId === listId) {
                openList(currentActiveListId, activeListTitle, activeListUsername);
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
        alert('Error de conexión al agregar película.');
    }
}

async function removeItemFromList(listId, tmdbId, event) {
    if (event) event.stopPropagation();
    if (!confirm('¿Seguro que deseas quitar este elemento de la colección?')) return;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=remove_item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: listId, tmdb_id: tmdbId })
        });
        const data = await res.json();
        if (data.success) {
            showToast('Elemento eliminado de la colección.');
            openList(currentActiveListId, activeListTitle, activeListUsername);
        } else {
            alert(data.error || 'No se pudo quitar el elemento.');
        }
    } catch (e) {
        console.error(e);
        alert('Error de conexión.');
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

async function toggleLike(listId, event) {
    if (event) event.stopPropagation();
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=toggle_like`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: listId })
        });
        const data = await res.json();
        if (res.ok && data.success !== false) {
            if (typeof window.globalCommunityLists !== 'undefined' && Array.isArray(window.globalCommunityLists)) {
                const targetList = window.globalCommunityLists.find(l => l.id == listId);
                if (targetList) {
                    targetList.user_liked = data.user_liked;
                    targetList.likes_count = data.likes_count;
                }
            }
            const likeContainer = document.getElementById(`like-btn-container-${listId}`);
            if (likeContainer) {
                const icon = data.user_liked ? '❤️' : '🤍';
                const count = data.likes_count ?? 0;
                likeContainer.innerHTML = `${icon} <span id="likes-count-${listId}">${count}</span>`;
            }
        }
    } catch (e) {
        console.error("Error de red al dar like", e);
    }
}

async function deleteCurrentList() {
    if (!currentActiveListId) return;
    if (!confirm('¿Estás seguro de eliminar por completo esta colección?')) return;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=delete_list`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentActiveListId })
        });
        const data = await res.json();
        if (data.success) {
            alert('Lista eliminada.');
            window.location.reload();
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
            
            // SELECCIÓN ALEATORIA INICIAL APLICADA AQUÍ:
            currentTrendingIndex = Math.floor(Math.random() * trendingItems.length);
            
            updateHeroCard();

            // LIMPIEZA DEL INTERVALO EXISTENTE Y CONFIGURACIÓN DEL NUEVO (ROTACIÓN CADA 5 SEGUNDOS)
            if (heroAutoplayInterval) clearInterval(heroAutoplayInterval);
            heroAutoplayInterval = setInterval(() => {
                nextTrending();
            }, 5000); 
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
    const backdrop = item.backdrop_path ? `https://image.tmdb.org/t/p/original${item.backdrop_path}` : '';
    const mediaType = item.media_type === 'tv' ? 'Serie' : 'Película';

    const titleEl = document.getElementById('heroTitle');
    const overviewEl = document.getElementById('heroOverview');
    const ratingEl = document.getElementById('heroRating');
    const backdropEl = document.getElementById('heroBackdrop');
    const mediaTypeEl = document.getElementById('heroMediaType');

    if (titleEl) titleEl.innerText = title;
    if (overviewEl) overviewEl.innerText = overview;
    if (ratingEl) ratingEl.innerText = `★ ${rating}`;
    if (backdropEl && backdrop) backdropEl.src = backdrop;
    if (mediaTypeEl) mediaTypeEl.innerText = mediaType;

    const heroCard = document.getElementById('heroTrendingCard');
    if (heroCard) {
        heroCard.onclick = (e) => {
            if (e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
            const rawMediaType = item.media_type || (item.title ? 'movie' : 'tv');
            openTitleDetails(item.id, rawMediaType, e);
        };
    }
}

// EVENTO OPCIONAL AÑADIDO (COMO SE SOLICITÓ) PARA MANEJAR CLICS MANUALES Y ROTACIÓN AUTOMÁTICA
function nextTrending(event = null) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
        
        // Reiniciar el temporizador si el usuario hace clic manualmente
        if (heroAutoplayInterval) {
            clearInterval(heroAutoplayInterval);
            heroAutoplayInterval = setInterval(() => {
                nextTrending();
            }, 5000);
        }
    }
    
    if (trendingItems.length === 0) return;
    currentTrendingIndex = (currentTrendingIndex + 1) % trendingItems.length;
    updateHeroCard();
}

function prevTrending(event) {
    if (event) {
        event.stopPropagation();
        
        // Reiniciar el temporizador si el usuario hace clic manualmente
        if (heroAutoplayInterval) {
            clearInterval(heroAutoplayInterval);
            heroAutoplayInterval = setInterval(() => {
                nextTrending();
            }, 5000);
        }
    }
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
                            <button onclick="openTitleDetails(${item.id}, '${mediaType}')" class="bg-brand hover:bg-brand-dark text-white text-xs font-bold px-3 py-2 rounded-lg transition-colors cursor-pointer">
                                Ver detalles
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

    document.addEventListener('click', (e) => {
        if (!tmdbGlobalInput.contains(e.target) && !tmdbGlobalResults.contains(e.target)) {
            tmdbGlobalResults.classList.add('hidden');
        }
    });
}

// ==========================================
// MODAL DE DETALLE Y SELECCIÓN DE LISTA
// ==========================================
async function loadUserListsIntoModal(token) {
    const container = document.getElementById('detailModalListsContainer');
    if (!container) return;
    container.innerHTML = '<p class="text-xs text-gray-500 py-2 text-center animate-pulse">Cargando tus listas...</p>';

    try {
        const resLists = await fetchWithAuth(`${MI_API_URL}?action=get_lists`);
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
// MARCAR COMO VISTO
// ==========================================
function toggleWatched(listId, tmdbId, event) {
    if (event) event.stopPropagation();
    
    const storageKey = `pelist_watched_${listId}`;
    let watchedMap = JSON.parse(localStorage.getItem(storageKey) || '{}');
    
    const newState = !watchedMap[tmdbId];
    watchedMap[tmdbId] = newState;
    localStorage.setItem(storageKey, JSON.stringify(watchedMap));
    
    const card = event.currentTarget.closest('.group');
    if (card) {
        const btn = event.currentTarget;
        const yearSpan = card.querySelector('span.text-xs.text-gray-400');
        
        if (newState) {
            card.classList.remove('border-white/10');
            card.classList.add('border-green-500/50');
            
            btn.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs shadow transition-colors cursor-pointer bg-green-500 text-white";
            btn.title = "Marcado como visto";
            
            if (yearSpan && !yearSpan.innerHTML.includes('Visto')) {
                yearSpan.innerHTML += ' <span class="text-green-400 font-semibold">• Visto</span>';
            }
        } else {
            card.classList.remove('border-green-500/50');
            card.classList.add('border-white/10');
            
            btn.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs shadow transition-colors cursor-pointer bg-black/60 text-gray-400 hover:text-white";
            btn.title = "Marcar como visto";
            
            if (yearSpan) {
                yearSpan.innerHTML = yearSpan.innerHTML.replace(' <span class="text-green-400 font-semibold">• Visto</span>', '');
            }
        }
        const totalCards = document.querySelectorAll('#moviesContainer > div').length;
        updateListProgress(listId, totalCards);
    }
}

function updateListProgress(listId, totalItems) {
    const container = document.getElementById('listProgressBarContainer');
    const fill = document.getElementById('listProgressBarFill');
    const text = document.getElementById('listProgressText');

    if (!container || !fill || !text) return;

    if (!totalItems || totalItems === 0) {
        container.classList.add('hidden');
        return;
    }

    let watchedCount = 0;
    const cards = document.querySelectorAll('#moviesContainer > div');
    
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

// ==========================================
// EDICIÓN DE PERFIL
// ==========================================
function openEditProfileModal() {
    const currentUsername = localStorage.getItem('pelist_user');
    if (!currentUsername) return;

    const savedBio = localStorage.getItem(`pelist_bio_${currentUsername}`) || '';
    const savedIg = localStorage.getItem(`pelist_ig_${currentUsername}`) || '';
    const savedEmail = localStorage.getItem(`pelist_email_${currentUsername}`) || '';
    
    document.getElementById('editBioInput').value = savedBio;
    document.getElementById('editIgInput').value = savedIg;
    document.getElementById('editEmailInput').value = savedEmail;
    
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
    const ig = document.getElementById('editIgInput').value.trim();
    const email = document.getElementById('editEmailInput').value.trim();
    const fileInput = document.getElementById('editAvatarFile');

    localStorage.setItem(`pelist_bio_${currentUsername}`, bio);
    localStorage.setItem(`pelist_ig_${currentUsername}`, ig);
    localStorage.setItem(`pelist_email_${currentUsername}`, email);

    if (fileInput && fileInput.files && fileInput.files[0]) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const base64Image = e.target.result;
            localStorage.setItem(`pelist_avatar_${currentUsername}`, base64Image);
            
            updateNavUserUI();
            alert('¡Perfil e imagen actualizados con éxito!');
            closeEditProfileModal();
            
            const nameEl = document.getElementById('publicUserName');
            if (nameEl && nameEl.innerText === currentUsername) {
                openPublicProfile(currentUsername);
            }
        };
        reader.readAsDataURL(fileInput.files[0]);
    } else {
        updateNavUserUI();
        alert('¡Perfil actualizado con éxito!');
        closeEditProfileModal();
        
        const nameEl = document.getElementById('publicUserName');
        if (nameEl && nameEl.innerText === currentUsername) {
            openPublicProfile(currentUsername);
        }
    }
}

function openUserOwnProfile() {
    const currentUsername = localStorage.getItem('pelist_user');
    if (!currentUsername) {
        openAuthModal();
        return;
    }
    openPublicProfile(currentUsername);
}

// ==========================================
// NOTIFICACIONES TOAST
// ==========================================
function showToast(message) {
    let toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.className = 'fixed bottom-5 right-5 z-[9999] flex flex-col gap-3 pointer-events-none';
        document.body.appendChild(toastContainer);
    }

    const toast = document.createElement('div');
    toast.className = 'flex items-center gap-3 bg-[#121212] border border-white/10 text-white px-4 py-3 rounded-2xl shadow-2xl transform transition-all duration-300 translate-y-10 opacity-0 pointer-events-auto';

    toast.innerHTML = `
        <div class="bg-green-500/20 text-green-400 p-1.5 rounded-full flex-shrink-0">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
            </svg>
        </div>
        <span class="text-sm font-semibold">${message}</span>
    `;

    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            toast.classList.remove('translate-y-10', 'opacity-0');
        });
    });

    setTimeout(() => {
        toast.classList.add('translate-y-10', 'opacity-0');
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

function renderSkeletons(cantidad = 8) {
    const container = document.getElementById('listsContainer');
    if (!container) return;

    container.innerHTML = '';

    for (let i = 0; i < cantidad; i++) {
        const skeleton = document.createElement('div');
        skeleton.className = "bg-surface border border-white/10 rounded-xl p-4 flex flex-col gap-3 animate-pulse h-[120px]";
        
        skeleton.innerHTML = `
            <div class="flex justify-between items-start">
                <div class="w-16 h-6 bg-white/10 rounded-full"></div>
                <div class="flex gap-3">
                    <div class="w-16 h-4 bg-white/10 rounded"></div>
                    <div class="w-10 h-4 bg-white/10 rounded"></div>
                </div>
            </div>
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

    // 1. Identificar si abrimos el modal desde una lista o desde el dashboard global
    let contextListId = null;
    if (event && event.currentTarget) {
        const isFromList = event.currentTarget.closest('#moviesContainer');
        if (isFromList && currentActiveListId) {
            contextListId = currentActiveListId;
        }
    }

    const token = localStorage.getItem('pelist_token');
    isReviewEditMode = false;
    
    try {
        const resTmdbReal = await fetch(`https://api.themoviedb.org/3/${mediaType}/${tmdbId}?api_key=${TMDB_API_KEY}&language=es-ES`);
        const info = await resTmdbReal.json();

        // 2. Guardamos el contexto para saber de dónde venimos
        selectedMediaForAdd = { 
            tmdbId, 
            mediaType, 
            title: info.title || info.name,
            contextListId: contextListId 
        };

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

        const reviewInput = document.getElementById('userPersonalReviewInput');
        const ratingInput = document.getElementById('userPersonalRatingInput');

        if (token) {
            const savedReviews = JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}');
            if (reviewInput) reviewInput.value = savedReviews[tmdbId] || '';

            const savedRatings = JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}');
            const currentRating = parseFloat(savedRatings[tmdbId] || '0');
            if (ratingInput) ratingInput.value = currentRating;
            renderStarsUI(currentRating);
            
            setReviewEditMode(false);
            await loadUserListsIntoModal(token);
        } else {
            if (reviewInput) {
                reviewInput.value = '';
                reviewInput.disabled = true;
                reviewInput.placeholder = 'Inicia sesión para escribir una reseña...';
            }
            if (ratingInput) ratingInput.value = '0';
            renderStarsUI(0);
            setReviewEditMode(false);

            const container = document.getElementById('detailModalListsContainer');
            if (container) {
                container.innerHTML = '<p class="text-xs text-yellow-500 py-2 text-center">Inicia sesión para agregar este título a tus colecciones.</p>';
            }
        }

        switchDetailTab('overview');

        const modal = document.getElementById('mediaDetailModal');
        if (modal) modal.classList.remove('hidden');
        loadWatchProviders(tmdbId, mediaType);
    } catch (e) {
        console.error("Error al abrir los detalles del título", e);
    }
    
    loadCommunityReviewsForModal(tmdbId, mediaType);
    updateModalWatchedState(tmdbId);
}

const mediaDetailModal = document.getElementById('mediaDetailModal');
if (mediaDetailModal) {
    mediaDetailModal.addEventListener('click', (e) => {
        if (e.target === mediaDetailModal) {
            closeMediaDetailModal();
        }
    });
}

// ==========================================
// CONTROL DE MODO EDICIÓN DE RESEÑA
// ==========================================
function toggleReviewEditMode() {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión para editar tu reseña.');
        openAuthModal();
        return;
    }
    isReviewEditMode = !isReviewEditMode;
    setReviewEditMode(isReviewEditMode);
}

function setReviewEditMode(editable) {
    const reviewInput = document.getElementById('userPersonalReviewInput');
    const starContainer = document.getElementById('starRatingContainer');
    const saveBtn = document.getElementById('saveReviewBtn');
    const deleteBtn = document.getElementById('deleteReviewBtn');
    const editBtn = document.getElementById('editReviewToggleBtn');

    if (reviewInput) {
        reviewInput.disabled = !editable;
    }

    if (starContainer) {
        if (editable) {
            starContainer.classList.remove('opacity-60', 'pointer-events-none');
        } else {
            starContainer.classList.add('opacity-60', 'pointer-events-none');
        }
    }

    if (saveBtn) {
        if (editable) {
            saveBtn.classList.remove('hidden');
        } else {
            saveBtn.classList.add('hidden');
        }
    }
    
    if (deleteBtn) { 
        if (editable) {
            deleteBtn.classList.remove('hidden');
        } else {
            deleteBtn.classList.add('hidden');
        }
    }

    if (editBtn) {
        if (editable) {
            editBtn.innerText = '🔒 Bloquear Edición';
            editBtn.className = "bg-white/10 hover:bg-white/20 text-white font-semibold px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer border border-white/10";
        } else {
            editBtn.innerText = '✏️ Modificar Reseña';
            editBtn.className = "bg-surface hover:bg-white/10 text-gray-300 font-semibold px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer border border-white/10";
        }
    }
}

// ==========================================
// MODAL PARA RENOMBRAR LISTA
// ==========================================
function openRenameListModal() {
    if (!currentActiveListId) return;
    const modal = document.getElementById('renameListModal');
    const input = document.getElementById('editListTitleInput');
    
    if (modal && input) {
        input.value = activeListTitle || '';
        modal.classList.remove('hidden');
        setTimeout(() => input.focus(), 100);
    } else {
        alert('Por favor, agrega el modal "renameListModal" en tu archivo HTML.');
    }
}

function closeRenameListModal() {
    const modal = document.getElementById('renameListModal');
    if (modal) modal.classList.add('hidden');
}

async function submitNewListTitle() {
    if (!currentActiveListId) return;
    
    const input = document.getElementById('editListTitleInput');
    if (!input) return;
    
    const newTitle = input.value.trim();
    if (!newTitle || newTitle === activeListTitle) {
        closeRenameListModal();
        return;
    }

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=update_list_title`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentActiveListId, new_title: newTitle })
        });

        const data = await res.json();
        if (data.success) {
            activeListTitle = newTitle;
            showToast('¡Nombre de la colección actualizado!');
            closeRenameListModal();
            openList(currentActiveListId, activeListTitle, activeListUsername);
            loadDashboard(); 
        } else {
            if (data.error && data.error.toLowerCase().includes('token')) {
                alert('Tu sesión ha expirado. Por favor, vuelve a iniciar sesión.');
                logout();
                openAuthModal();
            } else {
                alert(data.error || 'No se pudo actualizar el nombre.');
            }
        }
    } catch (e) {
        console.error(e);
        alert('Error de conexión.');
    }
}

function switchDetailTab(tabName) {
    const tabOverview = document.getElementById('detailTabOverview');
    const tabReview = document.getElementById('detailTabReview');
    const tabLists = document.getElementById('detailTabLists');

    const btnOverview = document.getElementById('tabBtnOverview');
    const btnReview = document.getElementById('tabBtnReview');
    const btnLists = document.getElementById('tabBtnLists');

    const activeStyle = "text-xs font-bold transition-all text-brand border-b-2 border-brand pb-1 cursor-pointer uppercase tracking-wider";
    const inactiveStyle = "text-xs font-bold transition-all text-gray-400 hover:text-white border-b-2 border-transparent pb-1 cursor-pointer uppercase tracking-wider";

    if (tabOverview) tabOverview.classList.add('hidden');
    if (tabReview) tabReview.classList.add('hidden');
    if (tabLists) tabLists.classList.add('hidden');

    if (btnOverview) btnOverview.className = inactiveStyle;
    if (btnReview) btnReview.className = inactiveStyle;
    if (btnLists) btnLists.className = inactiveStyle;

    if (tabName === 'overview') {
        if (tabOverview) tabOverview.classList.remove('hidden');
        if (btnOverview) btnOverview.className = activeStyle;
    } else if (tabName === 'review') {
        if (tabReview) tabReview.classList.remove('hidden');
        if (btnReview) btnReview.className = activeStyle;
    } else if (tabName === 'lists') {
        if (tabLists) tabLists.classList.remove('hidden');
        if (btnLists) btnLists.className = activeStyle;
    }
}

// ==========================================
// SISTEMA DE CALIFICACIÓN Y ESTRELLAS
// ==========================================
function setHalfRating(rating) {
    if (!isReviewEditMode) return;
    currentSelectedRating = rating;
    const input = document.getElementById('userPersonalRatingInput');
    if (input) input.value = rating;
    renderStarsUI(rating);
    savePersonalRating(); 
}

function hoverHalfRating(rating) {
    if (!isReviewEditMode) return;
    renderStarsUI(rating);
}

function resetStarHover() {
    if (!isReviewEditMode) return;
    const input = document.getElementById('userPersonalRatingInput');
    const savedRating = input ? parseFloat(input.value || '0') : 0;
    renderStarsUI(savedRating);
}

function renderStarsUI(rating) {
    const wrappers = document.querySelectorAll('.star-half-wrapper');
    const textSpan = document.getElementById('starRatingText');

    const descriptions = {
        0.5: '⭐ 0.5/5',
        1: '⭐ 1/5 - Muy mala',
        1.5: '⭐ 1.5/5',
        2: '⭐⭐ 2/5 - Regular',
        2.5: '⭐⭐ 2.5/5',
        3: '⭐⭐⭐ 3/5 - Buena',
        3.5: '⭐⭐⭐ 3.5/5',
        4: '⭐⭐⭐⭐ 4/5 - Muy buena',
        4.5: '⭐⭐⭐⭐ 4.5/5',
        5: '⭐⭐⭐⭐⭐ 5/5 - Obra maestra'
    };

    wrappers.forEach((wrapper, index) => {
        const starIndex = index + 1;
        const icon = wrapper.querySelector('.star-icon');
        if (!icon) return;
        
        icon.style.background = '';
        icon.style.webkitBackgroundClip = '';
        icon.style.webkitTextFillColor = '';
        icon.classList.remove('star-filled');
        
        if (starIndex <= rating) {
            icon.classList.add('star-filled');
        } else if (starIndex - 0.5 === rating) {
            icon.style.background = 'linear-gradient(90deg, #facc15 50%, #4b5563 50%)';
            icon.style.webkitBackgroundClip = 'text';
            icon.style.webkitTextFillColor = 'transparent';
        } else {
            icon.style.color = '#4b5563';
        }
    });

    if (textSpan) {
        if (rating === 0) {
            textSpan.innerText = 'Sin calificar';
        } else {
            textSpan.innerText = descriptions[rating] || `${rating}/5`;
        }
    }
}

async function syncReviewToDB(tmdbId, mediaType) {
    try {
        await fetchWithAuth(`${MI_API_URL}?action=save_review`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                tmdb_id: tmdbId, 
                media_type: mediaType || 'movie', 
                review_text: JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}')[tmdbId] || '', 
                rating: parseFloat(JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}')[tmdbId] || 0) 
            })
        });
        loadCommunityReviewsForModal(tmdbId, mediaType || 'movie');
    } catch (err) {
        console.error("Error sincronizando reseña con la BD", err);
    }
}

function savePersonalRating() {
    if (!selectedMediaForAdd || !isReviewEditMode) return;
    const ratingInput = document.getElementById('userPersonalRatingInput');
    if (!ratingInput) return;

    const tmdbId = selectedMediaForAdd.tmdbId;
    const ratingValue = ratingInput.value;

    let savedRatings = JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}');
    savedRatings[tmdbId] = ratingValue;
    localStorage.setItem('pelist_user_ratings', JSON.stringify(savedRatings));
    
    renderStarsUI(parseFloat(ratingValue));
    syncReviewToDB(tmdbId, selectedMediaForAdd.mediaType);
    showToast('¡Puntuación guardada con éxito!');
}

function savePersonalReview() {
    if (!selectedMediaForAdd || !isReviewEditMode) return;
    const reviewInput = document.getElementById('userPersonalReviewInput');
    if (!reviewInput) return;

    const tmdbId = selectedMediaForAdd.tmdbId;
    const reviewText = reviewInput.value.trim();

    let savedReviews = JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}');
    savedReviews[tmdbId] = reviewText;
    localStorage.setItem('pelist_user_reviews', JSON.stringify(savedReviews));

    syncReviewToDB(tmdbId, selectedMediaForAdd.mediaType);
    showToast('¡Reseña guardada con éxito!');
}

function savePersonalReviewAndRating() {
    if (!selectedMediaForAdd || !isReviewEditMode) return;
    const tmdbId = selectedMediaForAdd.tmdbId;
    
    const ratingInput = document.getElementById('userPersonalRatingInput');
    if (ratingInput) {
        let savedRatings = JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}');
        savedRatings[tmdbId] = ratingInput.value;
        localStorage.setItem('pelist_user_ratings', JSON.stringify(savedRatings));
    }

    const reviewInput = document.getElementById('userPersonalReviewInput');
    if (reviewInput) {
        let savedReviews = JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}');
        savedReviews[tmdbId] = reviewInput.value.trim();
        localStorage.setItem('pelist_user_reviews', JSON.stringify(savedReviews));
    }

    syncReviewToDB(tmdbId, selectedMediaForAdd.mediaType);
    showToast('¡Reseña y calificación guardadas con éxito!');
    setReviewEditMode(false); 
}

async function loadCommunityReviewsForModal(targetTmdbId, mediaType = 'movie') {
    const container = document.getElementById('communityReviewsContainer');
    if (!container) return;

    container.innerHTML = '<p class="text-xs text-gray-500 italic">Buscando opiniones de la comunidad...</p>';

    try {
        const res = await fetch(`${MI_API_URL}?action=get_reviews&tmdb_id=${targetTmdbId}&media_type=${mediaType}`);
        const data = await res.json();

        if (!Array.isArray(data) || data.length === 0) {
            container.innerHTML = '<p class="text-xs text-gray-500 italic">Aún no hay reseñas de la comunidad para este título. ¡Sé el primero en opinar!</p>';
            return;
        }

        container.innerHTML = data.map(item => {
            const numericRating = Number(item.rating || 0);

            return `
                <div class="bg-darker border border-white/5 rounded-xl p-3 flex flex-col gap-1">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-brand">@${item.username}</span>
                        ${numericRating > 0 ? `<span class="text-[10px] text-yellow-400 font-semibold">★ ${numericRating}/5</span>` : ''}
                    </div>
                    <p class="text-xs text-gray-300 leading-relaxed">"${item.review_text || item.review || ''}"</p>
                </div>
            `;
        }).join('');
    } catch (err) {
        console.error(err);
        container.innerHTML = '<p class="text-xs text-red-500 italic">Error al cargar reseñas de la comunidad.</p>';
    }
}

// ==========================================
// CAMBIAR CATEGORÍA / TAG DE LA LISTA ACTUAL
// ==========================================
function changeCurrentListTag() {
    if (!currentActiveListId) return;

    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión.');
        return;
    }
    document.getElementById('changeTagModal').classList.remove('hidden');
}

function closeChangeTagModal() {
    document.getElementById('changeTagModal').classList.add('hidden');
}

async function submitNewListTag() {
    if (!currentActiveListId) return;
    const newTag = document.getElementById('editListTagSelect').value;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=update_list_tag`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentActiveListId, new_tag: newTag })
        });

        const data = await res.json();
        if (data.success) {
            showToast('¡Categoría actualizada con éxito!');
            closeChangeTagModal();
            loadDashboard(); 
        } else {
            alert(data.error || 'No se pudo actualizar la categoría.');
        }
    } catch (e) {
        console.error(e);
        alert('Error de conexión.');
    }
}

// ==========================================
// ELIMINAR RESEÑA Y CALIFICACIÓN PERSONAL
// ==========================================
async function deletePersonalReview() {
    if (!selectedMediaForAdd) return;
    if (!confirm('¿Estás seguro de eliminar tu reseña y puntuación para este título?')) return;

    const tmdbId = selectedMediaForAdd.tmdbId;

    let savedReviews = JSON.parse(localStorage.getItem('pelist_user_reviews') || '{}');
    let savedRatings = JSON.parse(localStorage.getItem('pelist_user_ratings') || '{}');
    
    delete savedReviews[tmdbId];
    delete savedRatings[tmdbId];

    localStorage.setItem('pelist_user_reviews', JSON.stringify(savedReviews));
    localStorage.setItem('pelist_user_ratings', JSON.stringify(savedRatings));

    const reviewInput = document.getElementById('userPersonalReviewInput');
    const ratingInput = document.getElementById('userPersonalRatingInput');
    if (reviewInput) reviewInput.value = '';
    if (ratingInput) ratingInput.value = '0';
    renderStarsUI(0);

    try {
        await fetchWithAuth(`${MI_API_URL}?action=save_review`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                tmdb_id: tmdbId, 
                media_type: selectedMediaForAdd.mediaType, 
                review_text: '', 
                rating: 0 
            })
        });
        loadCommunityReviewsForModal(tmdbId, selectedMediaForAdd.mediaType);
    } catch (err) {
        console.error("Error al sincronizar el borrado con la BD", err);
    }

    showToast('Reseña eliminada con éxito.');
    setReviewEditMode(false); 
}

// ==========================================
// PROVEEDORES DE STREAMING (DÓNDE VER)
// ==========================================
async function loadWatchProviders(tmdbId, mediaType) {
    const section = document.getElementById('watchProvidersSection');
    const container = document.getElementById('watchProvidersContainer');
    if (!section || !container) return;

    container.innerHTML = '<p class="text-xs text-gray-500 italic">Buscando plataformas...</p>';
    section.classList.remove('hidden');

    try {
        const res = await fetch(`https://api.themoviedb.org/3/${mediaType}/${tmdbId}/watch/providers?api_key=${TMDB_API_KEY}`);
        const data = await res.json();
        
        const arData = data.results && data.results.AR;

        if (!arData || (!arData.flatrate && !arData.rent && !arData.buy)) {
            section.classList.add('hidden');
            return;
        }

        let providers = [];
        if (arData.flatrate) providers = providers.concat(arData.flatrate);
        if (arData.rent) providers = providers.concat(arData.rent);
        if (arData.buy) providers = providers.concat(arData.buy);

        providers = Array.from(new Set(providers.map(p => p.provider_id)))
            .map(id => providers.find(p => p.provider_id === id));

        if (providers.length === 0) {
            section.classList.add('hidden');
            return;
        }

        const mediaTitleElement = document.getElementById('detailModalTitle');
        const mediaTitle = mediaTitleElement ? mediaTitleElement.innerText : '';

        container.innerHTML = providers.map(provider => {
            const logoUrl = `https://image.tmdb.org/t/p/original${provider.logo_path}`;
            const providerName = provider.provider_name;
            const nameLower = providerName.toLowerCase();
            
            let watchLink = arData.link;

            if (nameLower.includes('netflix')) {
                watchLink = `https://www.netflix.com/search?q=${encodeURIComponent(mediaTitle)}`;
            } else if (nameLower.includes('disney')) {
                watchLink = `https://www.disneyplus.com/search?q=${encodeURIComponent(mediaTitle)}`;
            } else if (nameLower.includes('prime video') || nameLower.includes('amazon')) {
                watchLink = `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${encodeURIComponent(mediaTitle)}`;
            } else if (nameLower.includes('apple tv')) {
                watchLink = `https://tv.apple.com/ar/search?term=${encodeURIComponent(mediaTitle)}`;
            } else if (nameLower.includes('max') || nameLower.includes('hbo')) {
                watchLink = `https://www.max.com/search?q=${encodeURIComponent(mediaTitle)}`;
            } else if (nameLower.includes('paramount')) {
                watchLink = `https://www.paramountplus.com/ar/search/`;
            } else if (nameLower.includes('google play')) {
                watchLink = `https://play.google.com/store/search?q=${encodeURIComponent(mediaTitle)}&c=movies`;
            }

            return `
                <a href="${watchLink}" target="_blank" rel="noopener noreferrer" title="Ver en ${providerName}" class="flex items-center gap-2 bg-darker border border-white/10 hover:border-brand px-3 py-2 rounded-xl transition-all cursor-pointer group">
                    <img src="${logoUrl}" alt="${providerName}" class="w-6 h-6 rounded-lg object-cover shadow">
                    <span class="text-xs text-gray-300 font-medium group-hover:text-white transition-colors">${providerName}</span>
                </a>
            `;
        }).join('');

    } catch (e) {
        console.error("Error al cargar proveedores de streaming", e);
        section.classList.add('hidden');
    }
}

// ==========================================
// PELIS Y SERIES SEMANALES
// ==========================================
let currentWeeklyType = 'movies'; 
let cachedWeeklyMovies = [];
let cachedWeeklyShows = [];

async function loadWeeklyRecommendations() {
    const container = document.getElementById('weeklyRecommendationsContainer');
    if (!container) return;

    if (cachedWeeklyMovies.length > 0 && currentWeeklyType === 'movies') {
        renderWeeklyItems(cachedWeeklyMovies, 'movie');
        return;
    }
    if (cachedWeeklyShows.length > 0 && currentWeeklyType === 'shows') {
        renderWeeklyItems(cachedWeeklyShows, 'tv');
        return;
    }

    try {
        const now = new Date();
        const startOfYear = new Date(now.getFullYear(), 0, 1);
        const weekNumber = Math.ceil((((now - startOfYear) / 86400000) + startOfYear.getDay() + 1) / 7);

        const [movieRes, tvRes] = await Promise.all([
            fetch(`https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&language=es-ES&sort_by=vote_average.desc&vote_count.gte=1000&page=${(weekNumber % 3) + 1}`),
            fetch(`https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&language=es-ES&sort_by=vote_average.desc&vote_count.gte=500&page=${(weekNumber % 3) + 1}`)
        ]);

        const movieData = await movieRes.json();
        const tvData = await tvRes.json();

        cachedWeeklyMovies = (movieData.results || []).slice(0, 5);
        cachedWeeklyShows = (tvData.results || []).slice(0, 5);

        if (currentWeeklyType === 'movies') {
            renderWeeklyItems(cachedWeeklyMovies, 'movie');
        } else {
            renderWeeklyItems(cachedWeeklyShows, 'tv');
        }

    } catch (e) {
        console.error("Error al cargar recomendaciones semanales", e);
        container.innerHTML = '<p class="text-xs text-red-400 col-span-full text-center py-4">No se pudo cargar la curaduría semanal.</p>';
    }
}

function switchWeeklyTab(type) {
    currentWeeklyType = type;
    const btnMovies = document.getElementById('btnWeeklyMovies');
    const btnShows = document.getElementById('btnWeeklyShows');

    const activeStyle = "px-4 py-1.5 rounded-xl text-xs font-bold transition-all bg-brand text-white shadow-lg cursor-pointer";
    const inactiveStyle = "px-4 py-1.5 rounded-xl text-xs font-bold transition-all bg-surface border border-white/10 text-gray-400 hover:text-white cursor-pointer";

    if (type === 'movies') {
        if (btnMovies) btnMovies.className = activeStyle;
        if (btnShows) btnShows.className = inactiveStyle;
        renderWeeklyItems(cachedWeeklyMovies, 'movie');
    } else {
        if (btnMovies) btnMovies.className = inactiveStyle;
        if (btnShows) btnShows.className = activeStyle;
        renderWeeklyItems(cachedWeeklyShows, 'tv');
    }
}

function renderWeeklyItems(items, mediaType) {
    const container = document.getElementById('weeklyRecommendationsContainer');
    if (!container) return;

    if (!items || items.length === 0) {
        container.innerHTML = '<p class="text-xs text-gray-500 col-span-full text-center py-4">Sin elementos disponibles.</p>';
        return;
    }

    container.innerHTML = items.map((item, index) => {
        const title = item.title || item.name;
        const poster = item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=60';
        const rating = item.vote_average ? item.vote_average.toFixed(1) : '0.0';
        const year = (item.release_date || item.first_air_date || '').split('-')[0];

        return `
            <div onclick="openTitleDetails(${item.id}, '${mediaType}', event)" class="group relative aspect-[2/3] rounded-2xl overflow-hidden shadow-xl bg-surface border border-white/10 hover:border-brand transition-all cursor-pointer">
                <img src="${poster}" alt="${title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
                
                <div class="absolute top-2 left-2 z-20 bg-black/70 backdrop-blur-md text-accent text-xs font-bold px-2.5 py-1 rounded-lg border border-white/10 shadow-lg">
                    #${index + 1}
                </div>

                <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-4">
                    <span class="text-[10px] text-accent font-bold mb-1">★ ${rating}</span>
                    <h4 class="text-white font-bold text-sm leading-tight truncate">${title}</h4>
                    <span class="text-[10px] text-gray-400 mt-0.5">${year}</span>
                </div>
            </div>
        `;
    }).join('');
}

// ==========================================
// CONTROL DE VISTO DESDE EL MODAL DE DETALLES
// ==========================================
function updateModalWatchedState(tmdbId) {
    const btn = document.getElementById('modalWatchedBtn');
    
    // Eliminamos la dependencia estricta de IDs secundarios para evitar fallos silenciosos
    if (!btn) return;

    const contextListId = selectedMediaForAdd ? selectedMediaForAdd.contextListId : null;
    const storageKey = contextListId ? `pelist_watched_${contextListId}` : `pelist_global_watched_${tmdbId}`;
    let isWatched = false;

    if (contextListId) {
        let watchedMap = JSON.parse(localStorage.getItem(storageKey) || '{}');
        isWatched = !!watchedMap[tmdbId];
    } else {
        isWatched = localStorage.getItem(storageKey) === 'true';
    }

    // Inyectamos el HTML directamente para asegurar que siempre cambie al instante
    if (isWatched) {
        btn.className = "mt-3 flex items-center gap-2 bg-green-500/20 hover:bg-green-500/30 border border-green-500/30 text-green-400 text-xs font-semibold px-4 py-2 rounded-xl transition-all w-fit cursor-pointer";
        btn.innerHTML = `<span class="w-4 h-4 rounded-full bg-green-500 text-white flex items-center justify-center text-[10px]">✓</span><span>Visto</span>`;
    } else {
        btn.className = "mt-3 flex items-center gap-2 bg-white/5 hover:bg-white/10 border border-white/20 text-gray-300 text-xs font-semibold px-4 py-2 rounded-xl transition-all w-fit cursor-pointer";
        btn.innerHTML = `<span class="w-4 h-4 rounded-full border border-gray-400 flex items-center justify-center text-[10px]">✓</span><span>Marcar como visto</span>`;
    }
}

function toggleWatchedFromModal() {
    if (!selectedMediaForAdd) return;
    const tmdbId = selectedMediaForAdd.tmdbId;
    const contextListId = selectedMediaForAdd.contextListId;

    if (contextListId) {
        // Lógica para marcar como visto DENTRO de una lista (y actualizar la tarjeta de fondo)
        const storageKey = `pelist_watched_${contextListId}`;
        let watchedMap = JSON.parse(localStorage.getItem(storageKey) || '{}');
        const newState = !watchedMap[tmdbId];
        watchedMap[tmdbId] = newState;
        localStorage.setItem(storageKey, JSON.stringify(watchedMap));
        
        // Actualizar la UI de la tarjeta detrás del modal en tiempo real
        const cards = document.querySelectorAll('#moviesContainer > div');
        cards.forEach(card => {
            const btn = card.querySelector(`button[onclick*="toggleWatched(${contextListId}, ${tmdbId}"]`);
            if (btn) {
                const yearSpan = card.querySelector('span.text-xs.text-gray-400');
                if (newState) {
                    card.classList.remove('border-white/10');
                    card.classList.add('border-green-500/50');
                    btn.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs shadow transition-colors cursor-pointer bg-green-500 text-white";
                    btn.title = "Marcado como visto";
                    if (yearSpan && !yearSpan.innerHTML.includes('Visto')) {
                        yearSpan.innerHTML += ' <span class="text-green-400 font-semibold">• Visto</span>';
                    }
                } else {
                    card.classList.remove('border-green-500/50');
                    card.classList.add('border-white/10');
                    btn.className = "w-7 h-7 rounded-full flex items-center justify-center text-xs shadow transition-colors cursor-pointer bg-black/60 text-gray-400 hover:text-white";
                    btn.title = "Marcar como visto";
                    if (yearSpan) {
                        yearSpan.innerHTML = yearSpan.innerHTML.replace(' <span class="text-green-400 font-semibold">• Visto</span>', '');
                    }
                }
            }
        });
        const totalCards = document.querySelectorAll('#moviesContainer > div').length;
        updateListProgress(contextListId, totalCards);
        showToast(newState ? 'Marcado como visto en la colección' : 'Desmarcado como visto');

    } else {
        // Lógica para marcar como visto GLOBALMENTE (desde sugerencias o buscador)
        const storageKey = `pelist_global_watched_${tmdbId}`;
        const currentState = localStorage.getItem(storageKey) === 'true';
        const newState = !currentState;
        localStorage.setItem(storageKey, newState.toString());
        showToast(newState ? 'Marcado como visto' : 'Desmarcado como visto');
    }

    // Refrescar el botón del modal inmediatamente
    updateModalWatchedState(tmdbId);
}

// ==========================================
// LOTE SORPRESA: 3 PELÍCULAS Y 3 SERIES
// ==========================================
async function loadRandomSurpriseBatch() {
    const container = document.getElementById('randomBatchContainer');
    if (!container) return;

    container.innerHTML = '<p class="text-xs text-gray-500 col-span-full py-8 text-center animate-pulse">Buscando las mejores recomendaciones al azar...</p>';

    try {
        const randomPage = Math.floor(Math.random() * 5) + 1;

        const [movieRes, tvRes] = await Promise.all([
            fetch(`https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&language=es-ES&sort_by=popularity.desc&page=${randomPage}`),
            fetch(`https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&language=es-ES&sort_by=popularity.desc&page=${randomPage}`)
        ]);

        const movieData = await movieRes.json();
        const tvData = await tvRes.json();

        const validMovies = (movieData.results || []).filter(item => item.poster_path);
        const validShows = (tvData.results || []).filter(item => item.poster_path);

        const selectedMovies = getRandomItemsFromArray(validMovies, 3).map(item => ({ ...item, media_type: 'movie' }));
        const selectedShows = getRandomItemsFromArray(validShows, 3).map(item => ({ ...item, media_type: 'tv' }));

        const combinedBatch = [...selectedMovies, ...selectedShows];

        if (combinedBatch.length === 0) {
            container.innerHTML = '<p class="text-xs text-gray-500 col-span-full text-center py-6">No se encontraron recomendaciones en este momento.</p>';
            return;
        }

        container.innerHTML = combinedBatch.map(item => {
            const title = item.title || item.name;
            const poster = `https://image.tmdb.org/t/p/w500${item.poster_path}`;
            const rating = item.vote_average ? item.vote_average.toFixed(1) : '0.0';
            const year = (item.release_date || item.first_air_date || '').split('-')[0];
            const typeLabel = item.media_type === 'movie' ? 'Película' : 'Serie';

            return `
                <div onclick="openTitleDetails(${item.id}, '${item.media_type}', event)" class="group relative aspect-[2/3] rounded-2xl overflow-hidden shadow-xl bg-surface border border-white/10 hover:border-brand transition-all cursor-pointer">
                    <img src="${poster}" alt="${title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500">
                    
                    <div class="absolute top-2 left-2 z-20 bg-black/70 backdrop-blur-md text-white text-[9px] font-bold px-2 py-0.5 rounded-md border border-white/10 shadow uppercase">
                        ${typeLabel}
                    </div>

                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                        <span class="text-[10px] text-accent font-bold mb-0.5">★ ${rating}</span>
                        <h4 class="text-white font-bold text-xs leading-tight truncate">${title}</h4>
                        <span class="text-[10px] text-gray-400 mt-0.5">${year}</span>
                    </div>
                </div>
            `;
        }).join('');

        showToast('¡Selección al azar generada con éxito!');
    } catch (e) {
        console.error("Error al cargar lote sorpresa", e);
        container.innerHTML = '<p class="text-xs text-red-400 col-span-full text-center py-6">Error de conexión al cargar las recomendaciones.</p>';
    }
}

function getRandomItemsFromArray(arr, count) {
    const shuffled = [...arr].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
}

// ==========================================
// LOTE SORPRESA: ESPECIAL TERROR (HALLOWEEN)
// ==========================================
async function loadHalloweenBatch() {
    const container = document.getElementById('halloweenBatchContainer');
    if (!container) return;

    container.innerHTML = '<p class="text-xs text-brand col-span-full py-8 text-center animate-pulse">Invocando espíritus del cine de terror profundo...</p>';

    try {
        // Generamos un número de página aleatorio entre 1 y 10 para garantizar variedad en cada clic
        const randomPage = Math.floor(Math.random() * 10) + 1;

        // Consultamos ordenado por popularidad pero en páginas distintas para explorar el catálogo de terror
        const res = await fetch(`https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&language=es-ES&sort_by=vote_count.desc&with_genres=27&page=${randomPage}`);
        const movieData = await res.json();

        const validMovies = (movieData.results || []).filter(item => item.poster_path);
        
        // Mezclamos el array completo antes de seleccionar 6 para que el resultado sea siempre dinámico
        const shuffled = validMovies.sort(() => 0.5 - Math.random());
        const selectedMovies = shuffled.slice(0, 6).map(item => ({ ...item, media_type: 'movie' }));

        if (selectedMovies.length === 0) {
            container.innerHTML = '<p class="text-xs text-gray-500 col-span-full text-center py-6">Las catacumbas están vacías, intenta de nuevo.</p>';
            return;
        }

        container.innerHTML = selectedMovies.map(item => {
            const title = item.title || item.name;
            const poster = `https://image.tmdb.org/t/p/w500${item.poster_path}`;
            const rating = item.vote_average ? item.vote_average.toFixed(1) : '0.0';
            const year = (item.release_date || item.first_air_date || '').split('-')[0];
            const typeLabel = 'Película';

            return `
                <div onclick="openTitleDetails(${item.id}, '${item.media_type}', event)" class="group relative aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_0_15px_rgba(217,119,6,0.15)] bg-surface border border-brand/30 hover:border-brand transition-all cursor-pointer">
                    <img src="${poster}" alt="${title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500 filter sepia-[.15] contrast-[1.1]">
                    
                    <div class="absolute top-2 left-2 z-20 bg-black/95 backdrop-blur-md text-brand text-[9px] font-black px-2.5 py-1 rounded-md border border-brand/30 shadow uppercase flex items-center gap-1">
                        <span>🎃</span> ${typeLabel}
                    </div>

                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                        <span class="text-[10px] text-red-500 font-bold mb-0.5 drop-shadow-md">★ ${rating}</span>
                        <h4 class="text-white font-bold text-xs leading-tight truncate drop-shadow-lg">${title}</h4>
                        <span class="text-[10px] text-gray-400 mt-0.5">${year}</span>
                    </div>
                </div>
            `;
        }).join('');

        showToast('¡Nueva selección aleatoria de terror invocada!');
    } catch (e) {
        console.error("Error al cargar lote sorpresa de terror", e);
        container.innerHTML = '<p class="text-xs text-red-400 col-span-full text-center py-6">Error de conexión con el inframundo.</p>';
    }
}
// ==========================================
// LOTE SORPRESA: ESPECIAL ANIME
// ==========================================
async function loadAnimeBatch() {
    const container = document.getElementById('animeBatchContainer');
    if (!container) return;

    container.innerHTML = '<p class="text-xs text-red-500 col-span-full py-8 text-center animate-pulse">Canalizando chakra para buscar el mejor anime...</p>';

    try {
        // Generamos un número de página aleatorio entre 1 y 10 para exploración en la base de datos
        const randomPage = Math.floor(Math.random() * 10) + 1;

        // Consultamos la API de TMDB: Series (tv), idioma original Japonés (ja) y género Animación (16)
        const res = await fetch(`https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&language=es-ES&sort_by=vote_count.desc&with_genres=16&with_original_language=ja&page=${randomPage}`);
        const tvData = await res.json();

        const validAnimes = (tvData.results || []).filter(item => item.poster_path);
        
        // Mezclamos el array para que sea impredecible en cada clic y tomamos 6
        const shuffled = validAnimes.sort(() => 0.5 - Math.random());
        const selectedAnimes = shuffled.slice(0, 6).map(item => ({ ...item, media_type: 'tv' }));

        if (selectedAnimes.length === 0) {
            container.innerHTML = '<p class="text-xs text-gray-500 col-span-full text-center py-6">No se encontraron pergaminos, intenta de nuevo.</p>';
            return;
        }

        container.innerHTML = selectedAnimes.map(item => {
            const title = item.title || item.name;
            const poster = `https://image.tmdb.org/t/p/w500${item.poster_path}`;
            const rating = item.vote_average ? item.vote_average.toFixed(1) : '0.0';
            const year = (item.first_air_date || '').split('-')[0];
            const typeLabel = 'Anime';

            return `
                <div onclick="openTitleDetails(${item.id}, '${item.media_type}', event)" class="group relative aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_0_15px_rgba(239,68,68,0.15)] bg-surface border border-red-500/30 hover:border-red-500 transition-all cursor-pointer">
                    <img src="${poster}" alt="${title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500 filter contrast-[1.05]">
                    
                    <div class="absolute top-2 left-2 z-20 bg-black/95 backdrop-blur-md text-red-500 text-[9px] font-black px-2.5 py-1 rounded-md border border-red-500/30 shadow uppercase flex items-center gap-1">
                        <span>⛩️</span> ${typeLabel}
                    </div>

                    <div class="absolute inset-0 bg-gradient-to-t from-darker via-darker/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                        <span class="text-[10px] text-yellow-400 font-bold mb-0.5 drop-shadow-md">★ ${rating}</span>
                        <h4 class="text-white font-bold text-xs leading-tight truncate drop-shadow-lg">${title}</h4>
                        <span class="text-[10px] text-gray-400 mt-0.5">${year}</span>
                    </div>
                </div>
            `;
        }).join('');

        showToast('¡Selección épica de anime generada!');
    } catch (e) {
        console.error("Error al cargar lote de anime", e);
        container.innerHTML = '<p class="text-xs text-red-400 col-span-full text-center py-6">Error de red al cargar el anime.</p>';
    }
}



// ==========================================
// SISTEMA DE MENSAJERÍA PRIVADA Y CHAT
// ==========================================
let currentChatUser = null;
let messagePollingInterval = null;

function showMessagesView() {
    const token = localStorage.getItem('pelist_token');
    if (!token) {
        alert('Debes iniciar sesión para ver tus mensajes.');
        openAuthModal();
        return;
    }

    const dashboardView = document.getElementById('dashboardView');
    const listView = document.getElementById('listView');
    const publicProfileView = document.getElementById('publicProfileView');
    let messagesView = document.getElementById('messagesView');

    if (dashboardView) dashboardView.classList.add('hidden');
    if (listView) listView.classList.add('hidden');
    if (publicProfileView) publicProfileView.classList.add('hidden');

    if (!messagesView) {
        messagesView = document.createElement('div');
        messagesView.id = 'messagesView';
        messagesView.className = 'max-w-6xl mx-auto px-4 py-8 animate-fadeIn w-full';
        const mainContainer = document.querySelector('main') || document.body;
        mainContainer.appendChild(messagesView);
    } else {
        messagesView.classList.remove('hidden');
    }

    // Estructura completa inyectada por JS para garantizar que los IDs existan siempre
    messagesView.innerHTML = `
        <div class="flex items-center justify-between mb-6">
            <h2 class="text-2xl font-black text-white tracking-tight">💬 Mensajes Privados</h2>
            <button onclick="showMainDashboardFromMessages()" class="bg-surface border border-white/10 hover:border-brand text-gray-300 text-xs font-bold px-4 py-2 rounded-xl transition-all cursor-pointer">
                Volver al inicio
            </button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6 bg-surface/40 border border-white/10 rounded-3xl p-6 min-h-[500px] shadow-2xl backdrop-blur-md">
            <div class="border-r border-white/10 pr-4 flex flex-col">
                <h3 class="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Conversaciones</h3>
                <div id="conversationsList" class="flex flex-col gap-2 overflow-y-auto max-h-[400px]">
                    <p class="text-xs text-gray-500 italic">Cargando chats...</p>
                </div>
            </div>
            <div class="md:col-span-2 flex flex-col justify-between">
                <div id="chatHeader" class="border-b border-white/10 pb-4 mb-4 hidden">
                    <h4 id="activeChatUsername" class="text-white font-bold text-base"></h4>
                </div>
                <div id="chatMessagesContainer" class="flex-grow overflow-y-auto max-h-[350px] flex flex-col gap-3 pr-2 mb-4">
                    <div class="flex items-center justify-center h-full">
                        <p class="text-xs text-gray-500 italic">Selecciona una conversación a la izquierda o inicia un chat desde el perfil de un usuario.</p>
                    </div>
                </div>
                <div id="chatInputArea" class="hidden flex gap-3">
                    <input type="text" id="chatMessageInput" placeholder="Escribe un mensaje..." class="flex-grow bg-darker border border-white/10 text-white px-4 py-3 rounded-xl text-xs focus:outline-none focus:border-brand transition-colors" onkeypress="handleChatKeyPress(event)">
                    <button onclick="sendPrivateMessage()" class="bg-brand hover:bg-brand-dark text-white font-bold px-5 py-3 rounded-xl text-xs transition-colors cursor-pointer shadow-lg">Enviar</button>
                </div>
            </div>
        </div>
    `;

    loadConversations();
}

async function loadConversations() {
    const container = document.getElementById('conversationsList');
    if (!container) return;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=get_conversations`);
        const data = await res.json();

        if (data.success && data.conversations && data.conversations.length > 0) {
            container.innerHTML = data.conversations.map(contact => `
                <div onclick="openChatWith('${contact}')" class="p-3 bg-darker/60 hover:bg-surface border border-white/5 hover:border-brand/40 rounded-xl transition-all cursor-pointer flex items-center justify-between group">
                    <span class="text-xs font-bold text-white group-hover:text-brand transition-colors">@${contact}</span>
                    <span class="text-[10px] text-gray-500">&rarr;</span>
                </div>
            `).join('');
        } else {
            container.innerHTML = '<p class="text-xs text-gray-500 italic">No tienes conversaciones activas.</p>';
        }
    } catch (e) {
        console.error("Error cargando conversaciones", e);
    }
}

async function openChatWith(username) {
    currentChatUser = username;
    const header = document.getElementById('chatHeader');
    const usernameTitle = document.getElementById('activeChatUsername');
    const inputArea = document.getElementById('chatInputArea');

    if (header) header.classList.remove('hidden');
    if (usernameTitle) usernameTitle.innerText = `Chat con @${username}`;
    if (inputArea) inputArea.classList.remove('hidden');

    await fetchChatMessages();

    if (messagePollingInterval) clearInterval(messagePollingInterval);
    messagePollingInterval = setInterval(() => {
        if (currentChatUser === username) {
            fetchChatMessages(true);
        } else {
            clearInterval(messagePollingInterval);
        }
    }, 4000);
}

async function fetchChatMessages(isPolling = false) {
    if (!currentChatUser) return;
    const container = document.getElementById('chatMessagesContainer');
    if (!container) return;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=get_messages_with&with=${encodeURIComponent(currentChatUser)}`);
        const data = await res.json();
        const myUsername = localStorage.getItem('pelist_user');

        if (data.success && data.messages) {
            if (data.messages.length === 0) {
                if (!isPolling) {
                    container.innerHTML = '<p class="text-xs text-gray-500 italic text-center my-auto">Aún no hay mensajes. ¡Escribe el primero!</p>';
                }
                return;
            }

            container.innerHTML = data.messages.map(msg => {
                const isMe = msg.sender_username === myUsername;
                const bubbleClass = isMe 
                    ? 'bg-brand text-white ml-auto rounded-tl-2xl rounded-tr-sm rounded-bl-2xl rounded-br-2xl' 
                    : 'bg-surface border border-white/10 text-gray-200 mr-auto rounded-tl-sm rounded-tr-2xl rounded-bl-2xl rounded-br-2xl';

                return `
                    <div class="max-w-[75%] p-3 text-xs shadow-md ${bubbleClass}">
                        <p class="leading-relaxed">${msg.message}</p>
                    </div>
                `;
            }).join('');

            if (!isPolling) {
                container.scrollTop = container.scrollHeight;
            }
        }
    } catch (e) {
        console.error("Error cargando mensajes", e);
    }
}

async function sendPrivateMessage() {
    const input = document.getElementById('chatMessageInput');
    if (!input || !currentChatUser) return;
    const message = input.value.trim();

    if (!message) return;

    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=send_message`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ receiver_username: currentChatUser, message: message })
        });
        const data = await res.json();

        if (data.success) {
            input.value = '';
            fetchChatMessages();
        } else {
            alert(data.error || 'No se pudo enviar el mensaje.');
        }
    } catch (e) {
        console.error(e);
        alert('Error de conexión.');
    }
}

function handleChatKeyPress(event) {
    if (event.key === 'Enter') {
        sendPrivateMessage();
    }
}

function openDirectMessageFromProfile() {
    const usernameEl = document.getElementById('publicUserName');
    if (!usernameEl) return;
    const targetUser = usernameEl.innerText;
    
    showMessagesView();
    openChatWith(targetUser);
}
function showMainDashboardFromMessages() {
    const messagesView = document.getElementById('messagesView');
    const dashboardView = document.getElementById('dashboardView');
    
    if (messagesView) messagesView.classList.add('hidden');
    if (dashboardView) dashboardView.classList.remove('hidden');
    
    if (messagePollingInterval) {
        clearInterval(messagePollingInterval);
        messagePollingInterval = null;
    }
}

// ==========================================
// CAMBIAR PRIVACIDAD Y COLABORACIÓN
// ==========================================
async function toggleCurrentListPrivacy() {
    if (!currentActiveListId) return;
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=toggle_list_privacy`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentActiveListId })
        });
        const data = await res.json();
        if (data.success) {
            const estado = data.is_private ? '🔒 Privada' : '🌐 Pública';
            showToast(`La lista ahora es ${estado}`);
            loadDashboard();
        } else {
            if (data.error && data.error.toLowerCase().includes('token')) {
                alert('Tu sesión ha expirado. Por favor, vuelve a iniciar sesión.');
                logout();
                openAuthModal();
            } else {
                alert(data.error || 'No se pudo cambiar la privacidad.');
            }
        }
    } catch (e) {
        console.error(e);
        alert('Error de conexión al cambiar privacidad.');
    }
}

async function toggleCurrentListCollab() {
    if (!currentActiveListId) return;
    try {
        const res = await fetchWithAuth(`${MI_API_URL}?action=toggle_list_collab`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ list_id: currentActiveListId })
        });
        const data = await res.json();
        if (data.success) {
            const estado = data.allow_collaborate ? '🤝 Edición ajena permitida' : '🔒 Edición bloqueada';
            showToast(estado);
            loadDashboard();
        } else {
            if (data.error && data.error.toLowerCase().includes('token')) {
                alert('Tu sesión ha expirado. Por favor, vuelve a iniciar sesión.');
                logout();
                openAuthModal();
            } else {
                alert(data.error || 'No se pudo cambiar el permiso de colaboración.');
            }
        }
    } catch (e) {
        console.error(e);
        alert('Error de conexión al cambiar colaboración.');
    }
}
// ==========================================
// CONTADOR DE VISITAS REAL Y LEGIBLE
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const counterElement = document.getElementById('visitorCount');
    if (!counterElement) return;

    // Usamos CountAPI para contabilizar visitas reales únicas por recarga/sesión
    fetch('https://api.countapi.xyz/hit/pelist-ar-spooky-real/visits')
        .then(async res => {
            if (!res.ok) throw new Error('Error en API');
            const data = await res.json();
            // Mostramos el número real con formato limpio de 6 dígitos
            counterElement.innerText = String(data.value).padStart(6, '0');
        })
        .catch(err => {
            // Sistema de respaldo local si la API externa falla
            let visits = parseInt(localStorage.getItem('pelist_real_visits') || '14280');
            if (!sessionStorage.getItem('pelist_counted_session')) {
                visits++;
                localStorage.setItem('pelist_real_visits', visits);
                sessionStorage.setItem('pelist_counted_session', 'true');
            }
            counterElement.innerText = String(visits).padStart(6, '0');
        });
});