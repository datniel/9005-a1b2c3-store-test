# Despliegue en servidor — Nova Store

Guía paso a paso para publicar la tienda con Docker Compose detrás del Nginx del servidor (HTTPS).

| Qué | Dominio | Contenedor (solo en el servidor) |
| --- | --- | --- |
| Tienda (React) | `https://test-nova-store.datniel.com` | `web` → `127.0.0.1:8080` |
| API | `https://api-test-nova.datniel.com` | `api` → `127.0.0.1:3001` |
| PostgreSQL | — (no se publica) | `db` (red interna de Docker) |

```
Navegador ──HTTPS──► Nginx del servidor ──HTTP──► 127.0.0.1:8080  (web: Nginx + React)
                     (tus certificados)  └──────► 127.0.0.1:3001  (api: Node)
                                                        │
                                                        └──► db:5432 (PostgreSQL, volumen pgdata)
```

La tienda llama a la API directamente en `https://api-test-nova.datniel.com/api`; la API solo acepta llamadas del navegador desde `https://test-nova-store.datniel.com` (CORS).

---

## 1. Requisitos en el servidor

- Docker Engine y el plugin Compose v2 (`docker compose version` debe responder).
- Registros DNS `A` (o `AAAA`) de `test-nova-store.datniel.com` y `api-test-nova.datniel.com` apuntando a la IP del servidor.
- Puertos 80 y 443 abiertos en el firewall. **No** abras 8080, 3001 ni 5432: solo los usa el Nginx local.

## 2. Copiar el proyecto al servidor

Sube la carpeta del proyecto (por ejemplo a `/opt/nova-store`) **sin** `node_modules`, `dist`, `coverage` ni archivos `.env`:

```bash
# Desde tu máquina, en la carpeta del proyecto
rsync -av --exclude node_modules --exclude dist --exclude coverage --exclude '.env' \
  ./ usuario@servidor:/opt/nova-store/
```

(o con `git clone` si lo subes a un repositorio). En el servidor se necesitan: `docker-compose.yml`, `.env.example`, `api/` y `web/`.

## 3. Crear el `.env` y la contraseña de la base de datos

```bash
cd /opt/nova-store
cp .env.example .env
chmod 600 .env                      # solo tu usuario puede leerlo
openssl rand -hex 24                # genera una contraseña segura (solo 0-9a-f)
nano .env
```

Valores a definir:

```dotenv
PUBLIC_API_URL=https://api-test-nova.datniel.com/api
CORS_ORIGIN=https://test-nova-store.datniel.com

WEB_BIND=127.0.0.1:8080
API_BIND=127.0.0.1:3001

POSTGRES_DB=nova_store
POSTGRES_USER=nova
POSTGRES_PASSWORD=<la contraseña generada>

WOMPI_API_URL=https://sandbox.wompi.co/v1
WOMPI_PUBLIC_KEY=pub_test_...
WOMPI_INTEGRITY_SECRET=test_integrity_...
```

**Sobre la contraseña de la base de datos:**

- **No tienes que crear la base de datos ni el usuario a mano.** Al primer arranque, el contenedor `db` crea el usuario `POSTGRES_USER` con `POSTGRES_PASSWORD`, la base `POSTGRES_DB`, y ejecuta `api/database/schema.sql` + `seed.sql`. La API recibe la misma contraseña desde el mismo `.env`.
- Esa contraseña **solo se aplica cuando se crea el volumen** (`pgdata`). Si después cambias `POSTGRES_PASSWORD` en el `.env`, PostgreSQL seguirá con la anterior y la API no podrá conectarse. Para cambiarla más adelante, ver [Cambiar la contraseña](#cambiar-la-contraseña-de-la-base-de-datos).
- Usa contraseñas sin `$` (Compose interpreta `$` como variable); `openssl rand -hex` lo garantiza.
- Si dejas `POSTGRES_PASSWORD` vacía, `docker compose` se niega a arrancar.

## 4. Construir y levantar

```bash
docker compose config --quiet && echo "configuración OK"   # valida el compose y el .env
docker compose up -d --build
docker compose ps                                          # espera a que todo diga "healthy"
```

El orden es automático: `db` (healthy) → `api` (healthy) → `web`. La primera vez tarda unos minutos (descarga imágenes y compila).

Comprobación local en el servidor, antes de tocar Nginx:

```bash
curl -s http://127.0.0.1:3001/api/health      # {"status":"ok"}
curl -s http://127.0.0.1:3001/api/products    # los 3 productos
curl -s http://127.0.0.1:8080/healthz         # ok
```

## 5. Nginx del servidor (HTTPS)

Dos `server` que reenvían a los puertos locales. Lo importante es el `proxy_pass` y, en la API, el `proxy_read_timeout` (el pago espera la respuesta de Wompi, hasta ~30 s):

```nginx
# Tienda
server {
  listen 443 ssl;
  http2 on;
  server_name test-nova-store.datniel.com;
  # ssl_certificate / ssl_certificate_key ...

  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}

# API
server {
  listen 443 ssl;
  http2 on;
  server_name api-test-nova.datniel.com;
  # ssl_certificate / ssl_certificate_key ...

  location / {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 90s;
  }
}

# HTTP → HTTPS
server {
  listen 80;
  server_name test-nova-store.datniel.com api-test-nova.datniel.com;
  return 301 https://$host$request_uri;
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

No agregues cabeceras CORS en este Nginx: la API ya las envía según `CORS_ORIGIN` (duplicarlas rompe el navegador).

## 6. Verificación final

1. `https://api-test-nova.datniel.com/api/health` → `{"status":"ok"}`.
2. Abre `https://test-nova-store.datniel.com`: deben cargar el producto y "Más productos". Recarga en `/productos/2`: no debe dar 404.
3. Compra con la tarjeta `4242 4242 4242 4242` (aprobada) y con `4111 1111 1111 1111` (rechazada). El stock debe bajar solo con la aprobada.
4. Postman: cambia la variable `baseUrl` de la colección a `https://api-test-nova.datniel.com`.

Si la tienda carga pero no muestra productos, abre la consola del navegador (F12):
- Error de **CORS** → revisa que `CORS_ORIGIN` sea exactamente `https://test-nova-store.datniel.com` (sin `/` final) y reinicia la API: `docker compose up -d api`.
- La petición va a una URL equivocada → `PUBLIC_API_URL` se **incrusta al compilar**; tras cambiarla: `docker compose up -d --build web`.

---

## Operación

### Actualizar el código

```bash
cd /opt/nova-store
# sube los cambios (rsync / git pull)
docker compose up -d --build api web     # la base de datos y sus datos no se tocan
docker image prune -f                    # limpia imágenes viejas
```

Si un cambio agrega columnas o tablas, aplica el SQL correspondiente (ver `api/database/schema.sql`) o arranca una vez con `DB_SYNC=safe`/`alter` (ver README → Base de datos).

### Logs y estado

```bash
docker compose ps
docker compose logs -f api
docker compose logs --tail 100 web
```

### Backup y restauración

```bash
# Backup (archivo .sql comprimido con fecha)
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > backup-$(date +%F).sql.gz

# Restaurar (sobre una base vacía)
gunzip -c backup-AAAA-MM-DD.sql.gz | docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

### Cambiar la contraseña de la base de datos

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "ALTER USER \"$POSTGRES_USER\" PASSWORD '"'"'NUEVA_CONTRASEÑA'"'"';"'
# luego pon la misma en POSTGRES_PASSWORD del .env y reinicia la API:
docker compose up -d api
```

### Reiniciar desde cero (⚠️ borra todos los datos)

```bash
docker compose down -v      # elimina contenedores y el volumen pgdata
docker compose up -d --build
```

### Paso a producción en Wompi

Cuando tengas las llaves de producción: `WOMPI_API_URL=https://production.wompi.co/v1`, `WOMPI_PUBLIC_KEY=pub_prod_...`, `WOMPI_INTEGRITY_SECRET=prod_integrity_...`, y `docker compose up -d api`.
