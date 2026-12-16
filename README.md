# Sheik Biju — tienda y administración

La tienda HTML entregada se convirtió en una aplicación Node.js con panel en **/admin** y PostgreSQL como fuente de verdad. Conserva diseño, imágenes, productos de referencia y flujo de sacola/Instagram. El panel permite crear, editar, ocultar, eliminar y ordenar productos, categorías y publicaciones; cambiar textos, imágenes, enlaces, SEO y mensajes de pedidos. Los cambios no son visibles hasta publicar.

## Despliegue
1. Instala Node.js 22 o superior y ejecuta `npm install`.
2. Copia `.env.example` a `.env`. Introduce la contraseña de PostgreSQL de forma privada en `DATABASE_URL` (host y base ya configurados) y establece una contraseña administrativa larga, única. No subas `.env` a GitHub; el repositorio es público.
3. Ejecuta `npm start`. Visita `http://localhost:3000/` y `http://localhost:3000/admin`. Para desarrollo local solamente, indica `COOKIE_SECURE=false`.
4. En producción usa HTTPS con un proxy inverso; mantén `COOKIE_SECURE=true`. Si tu proveedor utiliza contenedores, configura `HOST=0.0.0.0`. Configura certificados confiables y TLS para PostgreSQL según el servidor. No usar GitHub Pages: necesita backend Node.js y conectividad a PostgreSQL.

Al iniciar, el backend crea solo la tabla `sheik_cms_content`, si no existe; inserta el catálogo inicial únicamente cuando no existe el registro. No altera ni elimina otras tablas. El usuario de PostgreSQL necesita permisos CREATE/SELECT/INSERT/UPDATE para esta tabla. Realiza una copia de seguridad y configura el firewall para permitir el puerto 5432 desde el servidor de aplicación.

La tabla guarda el contenido estructurado en JSONB y una revisión para evitar sobreescritura de cambios concurrentes. Las imágenes subidas quedan en PostgreSQL, y los archivos iniciales se incluyen en `public/media`. Las sesiones de administración caducan a las 8 horas y se guardan en memoria (reiniciar el servidor cerrará sesiones); usa una sola instancia o adapta el almacenamiento de sesiones si escalas. No hay pasarela de pago: pedidos por Instagram, igual que el original.

## Pruebas
`npm test` ejecuta pruebas del renderizado, validación y API con un almacenamiento de prueba en memoria. Para verificar la conexión real, inicia el proceso con las variables de entorno y publica un cambio de prueba en /admin. La conectividad a la BD externa no estuvo disponible durante el desarrollo.

## Coolify
Crea una aplicación desde el repositorio GitHub, rama `main`, build pack **Dockerfile**, directorio base `/`, puerto **3000**. En Environment Variables configura `DATABASE_URL` con la URL PostgreSQL privada, `ADMIN_PASSWORD` con una nueva contraseña, `COOKIE_SECURE=true` y (opcional) `HOST=0.0.0.0`. Habilita el dominio HTTPS de Coolify. La comprobación de salud consulta `/health` y devuelve HTTP 200 solo cuando la BD responde. Despliega y entra en `https://tu-dominio/admin`. En Coolify no necesitas subir un archivo .env ni publicar las credenciales en GitHub.
