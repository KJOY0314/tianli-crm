# 手工 HTTPS 站点模板（若不用 certbot 自动签发，而是用阿里云/腾讯云给的证书文件）
#
# 用法：
#   1) 把证书文件放到 /etc/nginx/ssl/ ：
#        fullchain.pem  （或 .crt / .pem 合并链）
#        privkey.pem    （或 .key）
#   2) 把本文件里的 __DOMAIN__ 全部替换成你的域名
#   3) sudo cp https-site.conf.tpl /etc/nginx/sites-enabled/crm-https
#   4) sudo nginx -t && sudo systemctl reload nginx
#
# 注意：原来的 /etc/nginx/sites-enabled/crm（listen 80 default_server）保留不动即可，
#      下面这段只负责 443 与 80→443 跳转（跳转只对指定域名生效，不影响 IP 直连）。

server {
    listen 80;
    listen [::]:80;
    server_name __DOMAIN__;

    # certbot / 备案校验文件可放在这里
    location /.well-known/acme-challenge/ {
        root /var/www/crm;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name __DOMAIN__;

    ssl_certificate     /etc/nginx/ssl/fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 10m;

    root /var/www/crm;
    index index.html;
    charset utf-8;

    client_max_body_size 30m;

    location /api/ {
        client_max_body_size 30m;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ~* \.md$ {
        default_type text/plain;
        charset utf-8;
    }

    location /app/ {
        try_files $uri $uri/ =404;
        add_header Cache-Control "no-cache, no-store, must-revalidate";
    }

    location / {
        try_files $uri $uri/ =404;
    }
}
