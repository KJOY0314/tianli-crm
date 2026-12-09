PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm -At <<'SQL'
select sku from products order by sku;
SQL
