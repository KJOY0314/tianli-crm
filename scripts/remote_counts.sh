PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm -At <<'SQL'
select 'products', count(*) from products;
select 'customer_prices', count(*) from customer_prices;
select 'orders', count(*) from orders;
select 'order_items', count(*) from order_items;
select 'customers', count(*) from customers;
SQL
