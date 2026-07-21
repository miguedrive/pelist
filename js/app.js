const TMDB_API_KEY = 'e0c06cbb60f5b64f4da817e0520d0c27'; // <-- REEMPLAZAR
const MI_API_URL = 'api/index.php';

let currentListId = null;

// Referencias DOM
const dashboardView = document.getElementById('dashboardView');
const listView = document.getElementById('listView');
const searchModal = document.getElementById('searchModal');
const listsContainer = document.getElementById('listsContainer');
const moviesContainer = document.getElementById('moviesContainer');
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');

// Navegación
document.getElementById('brand').addEventListener('click', loadDashboard);
document.getElementById('btnVolver').addEventListener('click', loadDashboard);
document.getElementById('btnCerrarBuscador').addEventListener('click', () => searchModal.classList.add('hidden'));
document.getElementById('btnAbrirBuscador').addEventListener('click', () => {
    searchModal.classList.remove('hidden');
    searchInput.value = '';
    searchResults.innerHTML = '<p class="text-gray-500 text-center py-10">Empieza a escribir para buscar en TMDB...</p>';
    setTimeout(() => searchInput.focus(), 100);
});

// Cargar Dashboard
async function loadDashboard() {
    listView.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    
    const res = await fetch(`${MI_API_URL}?action=get_lists`);
    const listas = await res.json();
    
    listsContainer.innerHTML = listas.map(lista => `
        <div onclick="openList(${lista.id}, '${lista.title}')" class="group bg-surface border border-white/5 p-8 rounded-xl cursor-pointer hover:border-white/20 hover:bg-surface/80 transition-all shadow-lg hover:-translate-y-1">
            <h3 class="font-bold text-2xl text-white group-hover:text-brand transition-colors">${lista.title}</h3>
            <p class="text-sm text-gray-500 mt-2">Ver colección &rarr;</p>
        </div>
    `).join('');
}

// Crear Lista
document.getElementById('btnNuevaLista').addEventListener('click', async () => {
    const title = prompt('Nombre de la nueva colección:');
    if (!title || title.trim() === '') return;

    await fetch(`${MI_API_URL}?action=create_list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() })
    });
    loadDashboard();
});

// Abrir Lista y cargar pósters
async function openList(id, title) {
    currentListId = id;
    document.getElementById('currentListTitle').innerText = title;
    dashboardView.classList.add('hidden');
    listView.classList.remove('hidden');
    
    moviesContainer.innerHTML = '<div class="col-span-full py-20 text-center text-gray-500 animate-pulse">Sincronizando base de datos...</div>';
    
    const res = await fetch(`${MI_API_URL}?action=get_items&list_id=${id}`);
    const items = await res.json();
    
    if (items.length === 0) {
        moviesContainer.innerHTML = `
            <div class="col-span-full py-20 flex flex-col items-center justify-center border-2 border-dashed border-white/10 rounded-xl">
                <p class="text-gray-400 mb-4 text-lg">Esta colección está vacía.</p>
            </div>`;
        return;
    }
    
    // Consultar a TMDB por cada ID guardado
    const promesasTMDB = items.map(item => 
        fetch(`https://api.themoviedb.org/3/${item.media_type}/${item.tmdb_id}?api_key=${TMDB_API_KEY}&language=es-ES`)
        .then(res => res.json())
    );
    
    const detallesTMDB = await Promise.all(promesasTMDB);
    
    // Renderizar los pósters con el botón de eliminar añadido
    moviesContainer.innerHTML = detallesTMDB.map(info => `
        <div class="group relative aspect-[2/3] rounded-lg overflow-hidden shadow-lg bg-surface">
            <img src="${info.poster_path ? 'https://image.tmdb.org/t/p/w500'+info.poster_path : 'https://via.placeholder.com/500x750?text=Sin+Imagen'}" alt="${info.title || info.name}" class="w-full h-full object-cover group-hover:scale-110 group-hover:opacity-40 transition-all duration-500">
            
            <!-- Botón Eliminar (Esquina superior derecha) -->
            <button onclick="removeMovieFromList(${info.id}, event)" class="absolute top-2 right-2 bg-black/70 hover:bg-brand text-white w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 z-10 font-bold text-lg cursor-pointer">
                &times;
            </button>

            <div class="absolute inset-0 flex items-center justify-center p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                <h4 class="text-white font-bold text-center text-lg drop-shadow-md">${info.title || info.name}</h4>
            </div>
        </div>
    `).join('');
}

// Buscador
let timeoutBuscador;
searchInput.addEventListener('input', (e) => {
    clearTimeout(timeoutBuscador);
    const query = e.target.value;
    if (query.length < 3) return;
    
    searchResults.innerHTML = '<p class="text-gray-500 text-center py-4">Buscando...</p>';
    
    timeoutBuscador = setTimeout(async () => {
        const res = await fetch(`https://api.themoviedb.org/3/search/multi?api_key=${TMDB_API_KEY}&language=es-ES&query=${query}`);
        const data = await res.json();
        const filtrados = data.results.filter(item => item.media_type === 'movie' || item.media_type === 'tv');
        
        if (filtrados.length === 0) {
            searchResults.innerHTML = '<p class="text-gray-500 text-center py-4">No se encontraron resultados.</p>';
            return;
        }

        searchResults.innerHTML = filtrados.map(item => {
            const titulo = item.title || item.name;
            const año = (item.release_date || item.first_air_date || '').split('-')[0];
            const imagen = item.poster_path ? `https://image.tmdb.org/t/p/w92${item.poster_path}` : 'https://via.placeholder.com/92x138?text=N/A';
            
            return `
            <div class="flex items-center justify-between hover:bg-white/5 p-3 rounded-lg transition-colors border border-transparent hover:border-white/10 group">
                <div class="flex items-center gap-4">
                    <div class="w-12 h-16 bg-darker rounded overflow-hidden flex-shrink-0">
                        <img src="${imagen}" class="w-full h-full object-cover" alt="${titulo}">
                    </div>
                    <div>
                        <p class="font-bold text-gray-200 group-hover:text-white transition-colors">${titulo} <span class="text-gray-500 font-normal text-sm">(${año})</span></p>
                        <p class="text-xs tracking-widest uppercase text-brand mt-1 font-semibold">${item.media_type === 'movie' ? 'Película' : 'Serie'}</p>
                    </div>
                </div>
                <button onclick="addMovieToList(${item.id}, '${item.media_type}')" class="bg-white/10 hover:bg-white text-white hover:text-black w-10 h-10 rounded-full flex items-center justify-center font-bold transition-colors">
                    +
                </button>
            </div>
            `;
        }).join('');
    }, 400);
});

// Guardar
// Guardar o avisar de duplicado
async function addMovieToList(tmdb_id, media_type) {
    if (!currentListId) return;
    
    const res = await fetch(`${MI_API_URL}?action=add_item`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ list_id: currentListId, tmdb_id, media_type })
    });
    
    const data = await res.json();
    
    // Si PHP detecta que es un duplicado, mostramos el aviso y detenemos la ejecución
    if (!data.success && data.error === 'duplicate') {
        alert('¡Este título ya está agregado a esta lista!');
        return; 
    }
    
    // Si se guardó correctamente, cerramos el buscador y recargamos la vista
    searchModal.classList.add('hidden');
    openList(currentListId, document.getElementById('currentListTitle').innerText);
}
loadDashboard();

async function removeMovieFromList(tmdb_id, event) {
    // Evita que el clic se propague al resto de la tarjeta
    if(event) event.stopPropagation(); 
    
    if (!confirm('¿Seguro que quieres quitar este título de la lista?')) return;
    
    await fetch(`${MI_API_URL}?action=remove_item`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ list_id: currentListId, tmdb_id })
    });
    
    // Recarga la vista automáticamente para reflejar el cambio
    openList(currentListId, document.getElementById('currentListTitle').innerText);
}