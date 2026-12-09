PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm -At -F '|' <<'SQL'
select code, name, sort, active from product_categories order by sort, code;
SQL
