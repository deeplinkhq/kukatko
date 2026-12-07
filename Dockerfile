# Kukátko je jeden statický soubor. Nginx ho jen servíruje, na serveru se nic nestaví.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY public/ /usr/share/nginx/html/
EXPOSE 80
