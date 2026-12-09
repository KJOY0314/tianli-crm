PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm -At -F '|' <<'SQL'
select sku, name, dist_price, retail_price, status from products order by sku;
SQL
