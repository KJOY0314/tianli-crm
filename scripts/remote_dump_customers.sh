PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm -At -F '|' <<'SQL'
select coalesce(code,''), name, coalesce(contact,''), coalesce(phone,'') from customers order by name;
SQL
