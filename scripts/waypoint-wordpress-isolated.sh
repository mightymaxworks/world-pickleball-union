#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
network="waypoint-cms-$(date +%s)-$$"
db="$network-db";wp="$network-wp"
cleanup(){ docker rm -f "$wp" "$db" >/dev/null 2>&1 || true; docker network rm "$network" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker network create "$network" >/dev/null
docker run -d --name "$db" --network "$network" -e MARIADB_ROOT_PASSWORD=fixture-root -e MARIADB_DATABASE=wordpress -e MARIADB_USER=wordpress -e MARIADB_PASSWORD=fixture-only mariadb:11.4 >/dev/null
for i in $(seq 1 45);do if docker exec "$db" mariadb-admin ping -uroot -pfixture-root --silent >/dev/null 2>&1;then break;fi; sleep 2;done
docker exec "$db" mariadb-admin ping -uroot -pfixture-root --silent
docker run -d --name "$wp" --network "$network" -p 127.0.0.1:8088:80 -e WORDPRESS_DB_HOST="$db" -e WORDPRESS_DB_USER=wordpress -e WORDPRESS_DB_PASSWORD=fixture-only -e WORDPRESS_DB_NAME=wordpress -e "WORDPRESS_CONFIG_EXTRA=define('WAYPOINT_PUBLIC_ORIGIN','https://fixture.example');" wordpress:php8.3-apache >/dev/null
for i in $(seq 1 45);do if docker exec "$wp" test -f /var/www/html/wp-config.php && curl -sfL --max-time 5 http://127.0.0.1:8088/wp-admin/install.php >/dev/null;then break;fi;sleep 2;done
docker exec "$wp" mkdir -p /var/www/html/wp-content/plugins/waypoint-public-display /var/www/html/wp-content/mu-plugins
docker cp integrations/wordpress/waypoint-public-display.php "$wp":/var/www/html/wp-content/plugins/waypoint-public-display/waypoint-public-display.php
docker cp integrations/wordpress/waypoint-public-display.css "$wp":/var/www/html/wp-content/plugins/waypoint-public-display/waypoint-public-display.css
docker cp tests/waypoint-wordpress-http-fixture.php "$wp":/var/www/html/wp-content/mu-plugins/fixture.php
docker cp tests/waypoint-wordpress-install.php "$wp":/tmp/waypoint-wordpress-install.php
ids=$(docker exec "$wp" php /tmp/waypoint-wordpress-install.php | sed -n 's/^WPU_PAGE_IDS=//p')
[[ "$ids" =~ ^[0-9]+,[0-9]+$ ]]
WPU_WP_PAGE_IDS="$ids" node tests/waypoint-wordpress-browser.mjs
