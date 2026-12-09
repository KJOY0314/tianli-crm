PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm -At -F '|' <<'SQL'
select table_name, column_name, data_type, coalesce(column_default,''), is_nullable from information_schema.columns where table_schema='public' and table_name in ('products','orders','order_items','customer_prices') order by table_name, ordinal_position;
SQL
