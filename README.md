# 🎬 PELIST. — El Arte de Coleccionar y Compartir Cine

![Pelist Banner](https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1200&h=400&fit=crop&q=80)

> *"En efecto, es cine 🚬."*  
> Una plataforma social moderna para cinéfilos y seriéfilos diseñada para crear listas colaborativas, escribir reseñas, descubrir títulos al azar y conectar con amigos.

---

## ✨ Características Principales

* **📚 Colecciones Personalizadas y Colaborativas:** Crea listas públicas o privadas por género (*Sci-Fi, Terror, Drama, Clásicos, Animación*) e invita a amigos a colaborar en tiempo real mediante enlaces directos.
* **⭐ Diario de Cine y Reseñas:** Sistema de calificación granular con soporte de **medias estrellas (0.5 a 5.0)**, marcadores de contenido visto con barra de progreso y feed de reseñas de la comunidad.
* **⛩️ Descubrimiento Dinámico:**
  * **Momento Otaku:** Exploración aleatoria de las mejores series de animación japonesa de todos los tiempos.
  * **¿No sabes qué mirar?:** Generador instantáneo de 3 películas y 3 series al azar para resolver el qué ver hoy.
  * **Top Semanal & Tendencias:** Carrusel hero interactivo con los estrenos y títulos más populares del momento.
* **💬 Interacción Social y Mensajería:** Perfiles públicos con biografía, estadísticas de actividad, enlaces sociales y bandeja de entrada de **mensajes privados** entre usuarios.
* **📺 Guía de Streaming:** Integración directa para consultar en qué plataformas (Netflix, Prime Video, Max, Disney+, etc.) está disponible cada título.

---

## 🛠️ Stack Tecnológico

* **Frontend:** HTML5 Semántico, CSS3 moderno (efecto *Film Grain* cinematográfico y animaciones fluidas) y **Tailwind CSS**.
* **Lógica e Interactividad:** JavaScript Vanilla (ES6+) modularizado (`js/app.js`).
* **Datos Cinematográficos:** Integración en tiempo real con la **API de TMDB** (The Movie Database).
* **Analítica y Métricas:** Google Analytics (`gtag.js`) y contador de visitas persistente.

---

## 📁 Estructura del Proyecto

```text
pelist/
├── index.html          # Estructura principal, vistas dinámicas y modales
├── README.md           # Documentación del proyecto
├── js/
│   └── app.js          # Lógica de TMDB, autenticación, listas, reseñas y chat
└── uploads/
    └── pelist_banner_2.jpg  # Recursos gráficos y banners temáticos
```

---

## 🚀 Instalación y Despliegue Local

1. **Clona este repositorio:**
   ```bash
   git clone https://github.com/tu-usuario/pelist.git
   cd pelist
   ```

2. **Configura tu API Key de TMDB:**
   Asegúrate de incluir tu clave de API válida dentro de `js/app.js` en la constante `TMDB_API_KEY`.

3. **Ejecuta un servidor local:**
   Puedes abrir `index.html` directamente o levantar un servidor local ligero (por ejemplo, con Live Server en VS Code o Python):
   ```bash
   python3 -m http.server 8080
   ```
   Luego ingresa a `http://localhost:8080` en tu navegador.

---

## 📱 Próximos Pasos (Roadmap)

- [ ] **Soporte PWA / TWA:** Implementación de `manifest.json` y `sw.js` para empaquetado nativo en Android.
- [ ] **Notificaciones Push:** Alertas en tiempo real para mensajes privados, nuevas reseñas e invitaciones a colecciones.
- [ ] **Navegación Inferior Móvil:** Barra de navegación *Bottom Sheet* optimizada para pantallas táctiles.

---

## ☕ Apoya el Proyecto

Si disfrutas usando **Pelist** y quieres ayudarnos a mantener los servidores activos y seguir desarrollando nuevas funciones:

👉 [**Invítanos un café en MercadoPago**](https://link.mercadopago.com.ar/miguedrive)

---

<p align="center">
  Hecho con 🍿 y pasión por el cine • <strong>PELIST.</strong>
</p>
