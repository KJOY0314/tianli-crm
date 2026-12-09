-- 天立 CRM 数据库结构（从生产库 pg_dump -s 导出，2026-12-09）
-- 用法：createdb crm && psql -d crm -f schema.sql
-- 本文件只含结构，不含数据；业务数据从 pg_dump -Fc 备份恢复。

--
-- PostgreSQL database dump
--

\restrict NvxcNqxWuNQFwhDvJuk8JBvfsh7e1vUzBLvENus38BMsDPJCncAHwn5ksilcHGC

-- Dumped from database version 18.7 (Ubuntu 18.7-0ubuntu0.26.04.1)
-- Dumped by pg_dump version 18.7 (Ubuntu 18.7-0ubuntu0.26.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: after_sale_items; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.after_sale_items (
    id integer NOT NULL,
    after_sale_id integer NOT NULL,
    product_id integer,
    product_name text DEFAULT ''::text NOT NULL,
    qty numeric(12,2) DEFAULT 0 NOT NULL,
    reason text DEFAULT ''::text NOT NULL
);


ALTER TABLE public.after_sale_items OWNER TO crm;

--
-- Name: after_sale_items_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.after_sale_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.after_sale_items_id_seq OWNER TO crm;

--
-- Name: after_sale_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.after_sale_items_id_seq OWNED BY public.after_sale_items.id;


--
-- Name: after_sales; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.after_sales (
    id integer NOT NULL,
    as_no text NOT NULL,
    customer_id integer NOT NULL,
    order_id integer,
    type text DEFAULT '破损'::text NOT NULL,
    demand text DEFAULT '补发'::text NOT NULL,
    photos text DEFAULT ''::text NOT NULL,
    amount numeric(14,2) DEFAULT 0 NOT NULL,
    status text DEFAULT '待审核'::text NOT NULL,
    review_by integer,
    review_note text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.after_sales OWNER TO crm;

--
-- Name: after_sales_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.after_sales_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.after_sales_id_seq OWNER TO crm;

--
-- Name: after_sales_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.after_sales_id_seq OWNED BY public.after_sales.id;


--
-- Name: announcements; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.announcements (
    id integer NOT NULL,
    title text NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    type text DEFAULT '通知'::text NOT NULL,
    pinned boolean DEFAULT false NOT NULL,
    start_at timestamp with time zone DEFAULT now() NOT NULL,
    end_at timestamp with time zone,
    active boolean DEFAULT true NOT NULL,
    created_by integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.announcements OWNER TO crm;

--
-- Name: announcements_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.announcements_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.announcements_id_seq OWNER TO crm;

--
-- Name: announcements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.announcements_id_seq OWNED BY public.announcements.id;


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.audit_logs (
    id bigint NOT NULL,
    org_id integer,
    actor_id integer,
    actor_name text DEFAULT ''::text NOT NULL,
    action text NOT NULL,
    entity text DEFAULT ''::text NOT NULL,
    entity_id text DEFAULT ''::text NOT NULL,
    before_data jsonb,
    after_data jsonb,
    ip text DEFAULT ''::text NOT NULL,
    user_agent text DEFAULT ''::text NOT NULL,
    request_id text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.audit_logs OWNER TO crm;

--
-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_logs_id_seq OWNER TO crm;

--
-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;


--
-- Name: contracts; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.contracts (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    contract_no text NOT NULL,
    name text NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    status text DEFAULT '有效'::text NOT NULL
);


ALTER TABLE public.contracts OWNER TO crm;

--
-- Name: contracts_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.contracts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.contracts_id_seq OWNER TO crm;

--
-- Name: contracts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.contracts_id_seq OWNED BY public.contracts.id;


--
-- Name: credit_ledger; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.credit_ledger (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    order_id integer,
    type text NOT NULL,
    amount numeric(14,2) NOT NULL,
    balance_after numeric(14,2) DEFAULT 0 NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.credit_ledger OWNER TO crm;

--
-- Name: credit_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.credit_ledger_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.credit_ledger_id_seq OWNER TO crm;

--
-- Name: credit_ledger_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.credit_ledger_id_seq OWNED BY public.credit_ledger.id;


--
-- Name: customer_addresses; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.customer_addresses (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    contact text DEFAULT ''::text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    region text DEFAULT ''::text NOT NULL,
    addr text DEFAULT ''::text NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.customer_addresses OWNER TO crm;

--
-- Name: customer_addresses_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.customer_addresses_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_addresses_id_seq OWNER TO crm;

--
-- Name: customer_addresses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.customer_addresses_id_seq OWNED BY public.customer_addresses.id;


--
-- Name: customer_companies; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.customer_companies (
    id integer NOT NULL,
    user_id integer NOT NULL,
    customer_id integer NOT NULL
);


ALTER TABLE public.customer_companies OWNER TO crm;

--
-- Name: customer_companies_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.customer_companies_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_companies_id_seq OWNER TO crm;

--
-- Name: customer_companies_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.customer_companies_id_seq OWNED BY public.customer_companies.id;


--
-- Name: customer_files; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.customer_files (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    fname text DEFAULT ''::text NOT NULL,
    ftype text DEFAULT ''::text NOT NULL,
    status text DEFAULT '已归档'::text NOT NULL,
    note text DEFAULT ''::text NOT NULL
);


ALTER TABLE public.customer_files OWNER TO crm;

--
-- Name: customer_files_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.customer_files_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_files_id_seq OWNER TO crm;

--
-- Name: customer_files_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.customer_files_id_seq OWNED BY public.customer_files.id;


--
-- Name: customer_level_backup_20261203; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.customer_level_backup_20261203 (
    id integer,
    code text,
    level text
);


ALTER TABLE public.customer_level_backup_20261203 OWNER TO crm;

--
-- Name: customer_prices; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.customer_prices (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    product_id integer NOT NULL,
    price numeric(12,2) NOT NULL,
    start_date date,
    end_date date,
    remark text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.customer_prices OWNER TO crm;

--
-- Name: customer_prices_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.customer_prices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_prices_id_seq OWNER TO crm;

--
-- Name: customer_prices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.customer_prices_id_seq OWNED BY public.customer_prices.id;


--
-- Name: customers; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.customers (
    id integer NOT NULL,
    name text NOT NULL,
    ctype text DEFAULT '经销商'::text NOT NULL,
    tag text DEFAULT '流通'::text NOT NULL,
    address text DEFAULT ''::text NOT NULL,
    contact text DEFAULT ''::text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    salesperson_id integer,
    status text DEFAULT '合作中'::text NOT NULL,
    brand_scale text DEFAULT ''::text NOT NULL,
    accumulated numeric(14,2) DEFAULT 0 NOT NULL,
    receivable numeric(14,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    code text,
    level text DEFAULT 'C'::text NOT NULL,
    settle_mode text DEFAULT '现款'::text NOT NULL,
    credit_limit numeric(14,2) DEFAULT 0 NOT NULL,
    credit_days integer DEFAULT 0 NOT NULL,
    credit_used numeric(14,2) DEFAULT 0 NOT NULL,
    order_locked boolean DEFAULT false NOT NULL,
    rebate_group text DEFAULT ''::text NOT NULL,
    org_id integer,
    archived_at timestamp with time zone
);


ALTER TABLE public.customers OWNER TO crm;

--
-- Name: customers_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.customers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customers_id_seq OWNER TO crm;

--
-- Name: customers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.customers_id_seq OWNED BY public.customers.id;


--
-- Name: damage_compensations; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.damage_compensations (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    quarter text DEFAULT ''::text NOT NULL,
    sku text DEFAULT ''::text NOT NULL,
    product_name text DEFAULT ''::text NOT NULL,
    unit text DEFAULT '箱'::text NOT NULL,
    qty integer DEFAULT 0 NOT NULL,
    remark text DEFAULT ''::text NOT NULL
);


ALTER TABLE public.damage_compensations OWNER TO crm;

--
-- Name: damage_compensations_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.damage_compensations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.damage_compensations_id_seq OWNER TO crm;

--
-- Name: damage_compensations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.damage_compensations_id_seq OWNED BY public.damage_compensations.id;


--
-- Name: erp_archive_customers_20261203; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.erp_archive_customers_20261203 (
    id integer,
    code text,
    name text,
    status text
);


ALTER TABLE public.erp_archive_customers_20261203 OWNER TO crm;

--
-- Name: erp_archive_products_20261203; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.erp_archive_products_20261203 (
    id integer,
    sku text,
    name text,
    status text
);


ALTER TABLE public.erp_archive_products_20261203 OWNER TO crm;

--
-- Name: event_log; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.event_log (
    id bigint NOT NULL,
    user_id integer,
    event text NOT NULL,
    target_type text,
    target_id text,
    amount numeric(12,2),
    payload jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.event_log OWNER TO crm;

--
-- Name: event_log_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.event_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.event_log_id_seq OWNER TO crm;

--
-- Name: event_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.event_log_id_seq OWNED BY public.event_log.id;


--
-- Name: import_batches; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.import_batches (
    id integer NOT NULL,
    kind text NOT NULL,
    summary jsonb DEFAULT '{}'::jsonb NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    status text DEFAULT 'committed'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    rolled_back_at timestamp with time zone
);


ALTER TABLE public.import_batches OWNER TO crm;

--
-- Name: import_batches_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.import_batches_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.import_batches_id_seq OWNER TO crm;

--
-- Name: import_batches_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.import_batches_id_seq OWNED BY public.import_batches.id;


--
-- Name: invitations; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.invitations (
    id integer NOT NULL,
    org_id integer NOT NULL,
    code_hash text NOT NULL,
    role text NOT NULL,
    phone text,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    used_by integer,
    revoked_at timestamp with time zone,
    created_by integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.invitations OWNER TO crm;

--
-- Name: invitations_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.invitations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.invitations_id_seq OWNER TO crm;

--
-- Name: invitations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.invitations_id_seq OWNED BY public.invitations.id;


--
-- Name: login_logs; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.login_logs (
    id bigint NOT NULL,
    user_id integer,
    username text DEFAULT ''::text NOT NULL,
    success boolean NOT NULL,
    reason text DEFAULT ''::text NOT NULL,
    ip text DEFAULT ''::text NOT NULL,
    user_agent text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.login_logs OWNER TO crm;

--
-- Name: login_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.login_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.login_logs_id_seq OWNER TO crm;

--
-- Name: login_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.login_logs_id_seq OWNED BY public.login_logs.id;


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.notifications (
    id integer NOT NULL,
    user_id integer,
    role text DEFAULT ''::text NOT NULL,
    title text NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    kind text DEFAULT ''::text NOT NULL,
    ref_type text DEFAULT ''::text NOT NULL,
    ref_id integer,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.notifications OWNER TO crm;

--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.notifications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notifications_id_seq OWNER TO crm;

--
-- Name: notifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.notifications_id_seq OWNED BY public.notifications.id;


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.order_items (
    id integer NOT NULL,
    order_id integer NOT NULL,
    product_id integer NOT NULL,
    unit text DEFAULT '箱'::text NOT NULL,
    qty numeric(12,3) DEFAULT 0 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    gift integer DEFAULT 0 NOT NULL,
    remark text DEFAULT ''::text NOT NULL,
    price_source text DEFAULT '默认'::text NOT NULL,
    base_price numeric(12,2) DEFAULT 0 NOT NULL,
    amount numeric(14,2) DEFAULT 0 NOT NULL
);


ALTER TABLE public.order_items OWNER TO crm;

--
-- Name: order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.order_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.order_items_id_seq OWNER TO crm;

--
-- Name: order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.order_items_id_seq OWNED BY public.order_items.id;


--
-- Name: order_shipments; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.order_shipments (
    id integer NOT NULL,
    order_id integer NOT NULL,
    delivery_no text DEFAULT ''::text NOT NULL,
    carrier text DEFAULT ''::text NOT NULL,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    shipped_at timestamp with time zone DEFAULT now() NOT NULL,
    note text DEFAULT ''::text NOT NULL
);


ALTER TABLE public.order_shipments OWNER TO crm;

--
-- Name: order_shipments_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.order_shipments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.order_shipments_id_seq OWNER TO crm;

--
-- Name: order_shipments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.order_shipments_id_seq OWNED BY public.order_shipments.id;


--
-- Name: order_status_log; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.order_status_log (
    id integer NOT NULL,
    order_id integer NOT NULL,
    from_status text DEFAULT ''::text NOT NULL,
    to_status text NOT NULL,
    operator_id integer,
    note text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.order_status_log OWNER TO crm;

--
-- Name: order_status_log_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.order_status_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.order_status_log_id_seq OWNER TO crm;

--
-- Name: order_status_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.order_status_log_id_seq OWNED BY public.order_status_log.id;


--
-- Name: orders; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.orders (
    id integer NOT NULL,
    order_no text NOT NULL,
    customer_id integer,
    customer_name text DEFAULT ''::text NOT NULL,
    ship_date date,
    salesperson_id integer,
    pay_voucher text DEFAULT ''::text NOT NULL,
    remark text DEFAULT ''::text NOT NULL,
    status text DEFAULT '待审核'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by integer,
    settle_mode text DEFAULT '现款'::text NOT NULL,
    credit_amount numeric(14,2) DEFAULT 0 NOT NULL,
    total_amount numeric(14,2) DEFAULT 0 NOT NULL,
    warehouse_id integer,
    address_id integer,
    delivery_no text DEFAULT ''::text NOT NULL,
    carrier text DEFAULT ''::text NOT NULL,
    shipped_at timestamp with time zone,
    signed_at timestamp with time zone,
    cancel_reason text DEFAULT ''::text NOT NULL,
    reject_reason text DEFAULT ''::text NOT NULL,
    is_reserve boolean DEFAULT false NOT NULL,
    shortage boolean DEFAULT false NOT NULL,
    price_snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
    addr_name text DEFAULT ''::text NOT NULL,
    addr_contact text DEFAULT ''::text NOT NULL,
    addr_phone text DEFAULT ''::text NOT NULL,
    addr_region text DEFAULT ''::text NOT NULL,
    addr_detail text DEFAULT ''::text NOT NULL
);


ALTER TABLE public.orders OWNER TO crm;

--
-- Name: orders_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.orders_id_seq OWNER TO crm;

--
-- Name: orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.orders_id_seq OWNED BY public.orders.id;


--
-- Name: org_members; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.org_members (
    id integer NOT NULL,
    org_id integer NOT NULL,
    user_id integer NOT NULL,
    role text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    is_primary boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.org_members OWNER TO crm;

--
-- Name: org_members_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.org_members_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.org_members_id_seq OWNER TO crm;

--
-- Name: org_members_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.org_members_id_seq OWNED BY public.org_members.id;


--
-- Name: orgs; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.orgs (
    id integer NOT NULL,
    type text NOT NULL,
    name text NOT NULL,
    code text,
    status text DEFAULT 'active'::text NOT NULL,
    legacy_customer_id integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT orgs_type_check CHECK ((type = ANY (ARRAY['platform'::text, 'dealer'::text])))
);


ALTER TABLE public.orgs OWNER TO crm;

--
-- Name: orgs_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.orgs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.orgs_id_seq OWNER TO crm;

--
-- Name: orgs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.orgs_id_seq OWNED BY public.orgs.id;


--
-- Name: payments; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.payments (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    order_id integer,
    amount numeric(14,2) DEFAULT 0 NOT NULL,
    method text DEFAULT '银行转账'::text NOT NULL,
    pay_date date DEFAULT CURRENT_DATE NOT NULL
);


ALTER TABLE public.payments OWNER TO crm;

--
-- Name: payments_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.payments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.payments_id_seq OWNER TO crm;

--
-- Name: payments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.payments_id_seq OWNED BY public.payments.id;


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.permissions (
    key text NOT NULL,
    name text NOT NULL,
    description text
);


ALTER TABLE public.permissions OWNER TO crm;

--
-- Name: price_locks; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.price_locks (
    id integer NOT NULL,
    scope text DEFAULT 'all'::text NOT NULL,
    level text,
    customer_id integer,
    product_id integer,
    price numeric(12,2),
    start_at timestamp with time zone DEFAULT now() NOT NULL,
    end_at timestamp with time zone,
    note text DEFAULT ''::text NOT NULL,
    active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.price_locks OWNER TO crm;

--
-- Name: price_locks_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.price_locks_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.price_locks_id_seq OWNER TO crm;

--
-- Name: price_locks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.price_locks_id_seq OWNED BY public.price_locks.id;


--
-- Name: price_tiers; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.price_tiers (
    id integer NOT NULL,
    scope text DEFAULT 'level'::text NOT NULL,
    level text,
    customer_id integer,
    product_id integer,
    min_qty numeric(12,2) DEFAULT 0 NOT NULL,
    price numeric(12,2) NOT NULL,
    start_date date,
    end_date date,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.price_tiers OWNER TO crm;

--
-- Name: price_tiers_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.price_tiers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.price_tiers_id_seq OWNER TO crm;

--
-- Name: price_tiers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.price_tiers_id_seq OWNED BY public.price_tiers.id;


--
-- Name: product_categories; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.product_categories (
    code text NOT NULL,
    name text NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.product_categories OWNER TO crm;

--
-- Name: products; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.products (
    id integer NOT NULL,
    sku text NOT NULL,
    name text NOT NULL,
    category text DEFAULT '醋类'::text NOT NULL,
    spec text DEFAULT ''::text NOT NULL,
    packing text DEFAULT ''::text NOT NULL,
    dist_price numeric(12,2) DEFAULT 0 NOT NULL,
    retail_price numeric(12,2) DEFAULT 0 NOT NULL,
    status text DEFAULT '在售'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    unit text DEFAULT '箱'::text NOT NULL,
    pack_qty numeric(12,2) DEFAULT 0 NOT NULL,
    min_order_qty numeric(12,2) DEFAULT 1 NOT NULL,
    image text DEFAULT ''::text NOT NULL,
    cat_code text DEFAULT ''::text NOT NULL,
    is_gift boolean DEFAULT false NOT NULL,
    seasonal boolean DEFAULT false NOT NULL,
    stock_alert numeric(12,2) DEFAULT 0 NOT NULL,
    price_effective_at timestamp with time zone,
    archived_at timestamp with time zone
);


ALTER TABLE public.products OWNER TO crm;

--
-- Name: products_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.products_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.products_id_seq OWNER TO crm;

--
-- Name: products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.products_id_seq OWNED BY public.products.id;


--
-- Name: punches; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.punches (
    id integer NOT NULL,
    salesperson_id integer,
    customer_id integer,
    punch_time timestamp with time zone DEFAULT now() NOT NULL,
    lat text DEFAULT ''::text NOT NULL,
    lng text DEFAULT ''::text NOT NULL,
    photos text DEFAULT ''::text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    customer_name text DEFAULT ''::text NOT NULL,
    location text DEFAULT ''::text NOT NULL
);


ALTER TABLE public.punches OWNER TO crm;

--
-- Name: punches_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.punches_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.punches_id_seq OWNER TO crm;

--
-- Name: punches_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.punches_id_seq OWNED BY public.punches.id;


--
-- Name: rebate_ledger; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.rebate_ledger (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    policy_id integer,
    period text DEFAULT ''::text NOT NULL,
    base_value numeric(14,2) DEFAULT 0 NOT NULL,
    rebate_amount numeric(14,2) DEFAULT 0 NOT NULL,
    status text DEFAULT '待兑现'::text NOT NULL,
    settled_at timestamp with time zone,
    note text DEFAULT ''::text NOT NULL
);


ALTER TABLE public.rebate_ledger OWNER TO crm;

--
-- Name: rebate_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.rebate_ledger_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.rebate_ledger_id_seq OWNER TO crm;

--
-- Name: rebate_ledger_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.rebate_ledger_id_seq OWNED BY public.rebate_ledger.id;


--
-- Name: rebate_policies; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.rebate_policies (
    id integer NOT NULL,
    name text NOT NULL,
    cycle text DEFAULT '季度'::text NOT NULL,
    period text DEFAULT ''::text NOT NULL,
    basis text DEFAULT 'qty'::text NOT NULL,
    rebate_group text DEFAULT ''::text NOT NULL,
    tiers jsonb DEFAULT '[]'::jsonb NOT NULL,
    reward_type text DEFAULT '抵货款'::text NOT NULL,
    status text DEFAULT '启用'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.rebate_policies OWNER TO crm;

--
-- Name: rebate_policies_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.rebate_policies_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.rebate_policies_id_seq OWNER TO crm;

--
-- Name: rebate_policies_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.rebate_policies_id_seq OWNED BY public.rebate_policies.id;


--
-- Name: rebates; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.rebates (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    quarter text DEFAULT ''::text NOT NULL,
    target numeric(14,2) DEFAULT 0 NOT NULL,
    achieved numeric(14,2) DEFAULT 0 NOT NULL,
    rebate_amount numeric(14,2) DEFAULT 0 NOT NULL
);


ALTER TABLE public.rebates OWNER TO crm;

--
-- Name: rebates_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.rebates_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.rebates_id_seq OWNER TO crm;

--
-- Name: rebates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.rebates_id_seq OWNED BY public.rebates.id;


--
-- Name: receivables; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.receivables (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    amount numeric(14,2) DEFAULT 0 NOT NULL,
    credit_days text DEFAULT '30天'::text NOT NULL,
    due_date date,
    status text DEFAULT '正常'::text NOT NULL
);


ALTER TABLE public.receivables OWNER TO crm;

--
-- Name: receivables_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.receivables_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.receivables_id_seq OWNER TO crm;

--
-- Name: receivables_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.receivables_id_seq OWNED BY public.receivables.id;


--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.role_permissions (
    role_key text NOT NULL,
    permission_key text NOT NULL
);


ALTER TABLE public.role_permissions OWNER TO crm;

--
-- Name: roles; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.roles (
    key text NOT NULL,
    name text NOT NULL,
    scope text NOT NULL,
    description text,
    CONSTRAINT roles_scope_check CHECK ((scope = ANY (ARRAY['platform'::text, 'dealer'::text])))
);


ALTER TABLE public.roles OWNER TO crm;

--
-- Name: settings; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.settings (
    key text NOT NULL,
    value text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.settings OWNER TO crm;

--
-- Name: sms_codes; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.sms_codes (
    id integer NOT NULL,
    phone text NOT NULL,
    code_hash text NOT NULL,
    purpose text DEFAULT 'login'::text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    used_at timestamp with time zone,
    ip text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.sms_codes OWNER TO crm;

--
-- Name: sms_codes_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.sms_codes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sms_codes_id_seq OWNER TO crm;

--
-- Name: sms_codes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.sms_codes_id_seq OWNED BY public.sms_codes.id;


--
-- Name: statement_items; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.statement_items (
    id integer NOT NULL,
    statement_id integer NOT NULL,
    kind text NOT NULL,
    ref_id integer,
    ref_no text DEFAULT ''::text NOT NULL,
    happen_date date,
    amount numeric(14,2) DEFAULT 0 NOT NULL,
    note text DEFAULT ''::text NOT NULL
);


ALTER TABLE public.statement_items OWNER TO crm;

--
-- Name: statement_items_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.statement_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.statement_items_id_seq OWNER TO crm;

--
-- Name: statement_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.statement_items_id_seq OWNED BY public.statement_items.id;


--
-- Name: statements; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.statements (
    id integer NOT NULL,
    customer_id integer NOT NULL,
    period text NOT NULL,
    begin_amount numeric(14,2) DEFAULT 0 NOT NULL,
    order_amount numeric(14,2) DEFAULT 0 NOT NULL,
    payment_amount numeric(14,2) DEFAULT 0 NOT NULL,
    rebate_amount numeric(14,2) DEFAULT 0 NOT NULL,
    end_amount numeric(14,2) DEFAULT 0 NOT NULL,
    status text DEFAULT '待确认'::text NOT NULL,
    generated_at timestamp with time zone DEFAULT now() NOT NULL,
    confirmed_at timestamp with time zone
);


ALTER TABLE public.statements OWNER TO crm;

--
-- Name: statements_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.statements_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.statements_id_seq OWNER TO crm;

--
-- Name: statements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.statements_id_seq OWNED BY public.statements.id;


--
-- Name: stock; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.stock (
    id integer NOT NULL,
    product_id integer NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    initial_qty numeric(12,2) DEFAULT 0 NOT NULL,
    safety_stock numeric(12,2) DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    warehouse_id integer
);


ALTER TABLE public.stock OWNER TO crm;

--
-- Name: stock_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.stock_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_id_seq OWNER TO crm;

--
-- Name: stock_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.stock_id_seq OWNED BY public.stock.id;


--
-- Name: stock_moves; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.stock_moves (
    id integer NOT NULL,
    product_id integer NOT NULL,
    warehouse_id integer,
    type text NOT NULL,
    qty numeric(12,2) NOT NULL,
    before_qty numeric(12,2) DEFAULT 0 NOT NULL,
    after_qty numeric(12,2) DEFAULT 0 NOT NULL,
    ref_type text DEFAULT ''::text NOT NULL,
    ref_id integer,
    note text DEFAULT ''::text NOT NULL,
    operator_id integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.stock_moves OWNER TO crm;

--
-- Name: stock_moves_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.stock_moves_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_moves_id_seq OWNER TO crm;

--
-- Name: stock_moves_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.stock_moves_id_seq OWNED BY public.stock_moves.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.users (
    id integer NOT NULL,
    username text NOT NULL,
    password_hash text NOT NULL,
    name text NOT NULL,
    role text NOT NULL,
    data_scope text DEFAULT ''::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    token_version integer DEFAULT 0 NOT NULL,
    must_change_password boolean DEFAULT false NOT NULL,
    phone text,
    phone_verified_at timestamp with time zone,
    last_login_at timestamp with time zone,
    reg_status text DEFAULT 'approved'::text NOT NULL,
    source text DEFAULT 'admin'::text NOT NULL
);


ALTER TABLE public.users OWNER TO crm;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO crm;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: visits; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.visits (
    id integer NOT NULL,
    salesperson_id integer,
    customer_id integer,
    visit_date date DEFAULT CURRENT_DATE NOT NULL,
    vtime text DEFAULT ''::text NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    display text DEFAULT ''::text NOT NULL,
    feedback text DEFAULT ''::text NOT NULL,
    photos text DEFAULT ''::text NOT NULL,
    status text DEFAULT '待打卡'::text NOT NULL
);


ALTER TABLE public.visits OWNER TO crm;

--
-- Name: visits_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.visits_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.visits_id_seq OWNER TO crm;

--
-- Name: visits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.visits_id_seq OWNED BY public.visits.id;


--
-- Name: warehouses; Type: TABLE; Schema: public; Owner: crm
--

CREATE TABLE public.warehouses (
    id integer NOT NULL,
    name text NOT NULL,
    address text DEFAULT ''::text NOT NULL,
    contact text DEFAULT ''::text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.warehouses OWNER TO crm;

--
-- Name: warehouses_id_seq; Type: SEQUENCE; Schema: public; Owner: crm
--

CREATE SEQUENCE public.warehouses_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.warehouses_id_seq OWNER TO crm;

--
-- Name: warehouses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: crm
--

ALTER SEQUENCE public.warehouses_id_seq OWNED BY public.warehouses.id;


--
-- Name: after_sale_items id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sale_items ALTER COLUMN id SET DEFAULT nextval('public.after_sale_items_id_seq'::regclass);


--
-- Name: after_sales id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sales ALTER COLUMN id SET DEFAULT nextval('public.after_sales_id_seq'::regclass);


--
-- Name: announcements id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.announcements ALTER COLUMN id SET DEFAULT nextval('public.announcements_id_seq'::regclass);


--
-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);


--
-- Name: contracts id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.contracts ALTER COLUMN id SET DEFAULT nextval('public.contracts_id_seq'::regclass);


--
-- Name: credit_ledger id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.credit_ledger ALTER COLUMN id SET DEFAULT nextval('public.credit_ledger_id_seq'::regclass);


--
-- Name: customer_addresses id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_addresses ALTER COLUMN id SET DEFAULT nextval('public.customer_addresses_id_seq'::regclass);


--
-- Name: customer_companies id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_companies ALTER COLUMN id SET DEFAULT nextval('public.customer_companies_id_seq'::regclass);


--
-- Name: customer_files id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_files ALTER COLUMN id SET DEFAULT nextval('public.customer_files_id_seq'::regclass);


--
-- Name: customer_prices id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_prices ALTER COLUMN id SET DEFAULT nextval('public.customer_prices_id_seq'::regclass);


--
-- Name: customers id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customers ALTER COLUMN id SET DEFAULT nextval('public.customers_id_seq'::regclass);


--
-- Name: damage_compensations id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.damage_compensations ALTER COLUMN id SET DEFAULT nextval('public.damage_compensations_id_seq'::regclass);


--
-- Name: event_log id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.event_log ALTER COLUMN id SET DEFAULT nextval('public.event_log_id_seq'::regclass);


--
-- Name: import_batches id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.import_batches ALTER COLUMN id SET DEFAULT nextval('public.import_batches_id_seq'::regclass);


--
-- Name: invitations id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.invitations ALTER COLUMN id SET DEFAULT nextval('public.invitations_id_seq'::regclass);


--
-- Name: login_logs id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.login_logs ALTER COLUMN id SET DEFAULT nextval('public.login_logs_id_seq'::regclass);


--
-- Name: notifications id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.notifications ALTER COLUMN id SET DEFAULT nextval('public.notifications_id_seq'::regclass);


--
-- Name: order_items id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_items ALTER COLUMN id SET DEFAULT nextval('public.order_items_id_seq'::regclass);


--
-- Name: order_shipments id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_shipments ALTER COLUMN id SET DEFAULT nextval('public.order_shipments_id_seq'::regclass);


--
-- Name: order_status_log id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_status_log ALTER COLUMN id SET DEFAULT nextval('public.order_status_log_id_seq'::regclass);


--
-- Name: orders id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orders ALTER COLUMN id SET DEFAULT nextval('public.orders_id_seq'::regclass);


--
-- Name: org_members id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.org_members ALTER COLUMN id SET DEFAULT nextval('public.org_members_id_seq'::regclass);


--
-- Name: orgs id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orgs ALTER COLUMN id SET DEFAULT nextval('public.orgs_id_seq'::regclass);


--
-- Name: payments id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.payments ALTER COLUMN id SET DEFAULT nextval('public.payments_id_seq'::regclass);


--
-- Name: price_locks id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.price_locks ALTER COLUMN id SET DEFAULT nextval('public.price_locks_id_seq'::regclass);


--
-- Name: price_tiers id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.price_tiers ALTER COLUMN id SET DEFAULT nextval('public.price_tiers_id_seq'::regclass);


--
-- Name: products id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.products ALTER COLUMN id SET DEFAULT nextval('public.products_id_seq'::regclass);


--
-- Name: punches id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.punches ALTER COLUMN id SET DEFAULT nextval('public.punches_id_seq'::regclass);


--
-- Name: rebate_ledger id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebate_ledger ALTER COLUMN id SET DEFAULT nextval('public.rebate_ledger_id_seq'::regclass);


--
-- Name: rebate_policies id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebate_policies ALTER COLUMN id SET DEFAULT nextval('public.rebate_policies_id_seq'::regclass);


--
-- Name: rebates id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebates ALTER COLUMN id SET DEFAULT nextval('public.rebates_id_seq'::regclass);


--
-- Name: receivables id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.receivables ALTER COLUMN id SET DEFAULT nextval('public.receivables_id_seq'::regclass);


--
-- Name: sms_codes id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.sms_codes ALTER COLUMN id SET DEFAULT nextval('public.sms_codes_id_seq'::regclass);


--
-- Name: statement_items id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.statement_items ALTER COLUMN id SET DEFAULT nextval('public.statement_items_id_seq'::regclass);


--
-- Name: statements id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.statements ALTER COLUMN id SET DEFAULT nextval('public.statements_id_seq'::regclass);


--
-- Name: stock id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.stock ALTER COLUMN id SET DEFAULT nextval('public.stock_id_seq'::regclass);


--
-- Name: stock_moves id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.stock_moves ALTER COLUMN id SET DEFAULT nextval('public.stock_moves_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: visits id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.visits ALTER COLUMN id SET DEFAULT nextval('public.visits_id_seq'::regclass);


--
-- Name: warehouses id; Type: DEFAULT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.warehouses ALTER COLUMN id SET DEFAULT nextval('public.warehouses_id_seq'::regclass);


--
-- Name: after_sale_items after_sale_items_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sale_items
    ADD CONSTRAINT after_sale_items_pkey PRIMARY KEY (id);


--
-- Name: after_sales after_sales_as_no_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sales
    ADD CONSTRAINT after_sales_as_no_key UNIQUE (as_no);


--
-- Name: after_sales after_sales_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sales
    ADD CONSTRAINT after_sales_pkey PRIMARY KEY (id);


--
-- Name: announcements announcements_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: contracts contracts_contract_no_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_contract_no_key UNIQUE (contract_no);


--
-- Name: contracts contracts_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_pkey PRIMARY KEY (id);


--
-- Name: credit_ledger credit_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_pkey PRIMARY KEY (id);


--
-- Name: customer_addresses customer_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_pkey PRIMARY KEY (id);


--
-- Name: customer_companies customer_companies_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_companies
    ADD CONSTRAINT customer_companies_pkey PRIMARY KEY (id);


--
-- Name: customer_companies customer_companies_user_customer_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_companies
    ADD CONSTRAINT customer_companies_user_customer_key UNIQUE (user_id, customer_id);


--
-- Name: customer_files customer_files_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_files
    ADD CONSTRAINT customer_files_pkey PRIMARY KEY (id);


--
-- Name: customer_prices customer_prices_customer_id_product_id_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_prices
    ADD CONSTRAINT customer_prices_customer_id_product_id_key UNIQUE (customer_id, product_id);


--
-- Name: customer_prices customer_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_prices
    ADD CONSTRAINT customer_prices_pkey PRIMARY KEY (id);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- Name: damage_compensations damage_compensations_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.damage_compensations
    ADD CONSTRAINT damage_compensations_pkey PRIMARY KEY (id);


--
-- Name: event_log event_log_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.event_log
    ADD CONSTRAINT event_log_pkey PRIMARY KEY (id);


--
-- Name: import_batches import_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.import_batches
    ADD CONSTRAINT import_batches_pkey PRIMARY KEY (id);


--
-- Name: invitations invitations_code_hash_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_code_hash_key UNIQUE (code_hash);


--
-- Name: invitations invitations_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_pkey PRIMARY KEY (id);


--
-- Name: login_logs login_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.login_logs
    ADD CONSTRAINT login_logs_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);


--
-- Name: order_shipments order_shipments_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_shipments
    ADD CONSTRAINT order_shipments_pkey PRIMARY KEY (id);


--
-- Name: order_status_log order_status_log_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_status_log
    ADD CONSTRAINT order_status_log_pkey PRIMARY KEY (id);


--
-- Name: orders orders_order_no_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_order_no_key UNIQUE (order_no);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: org_members org_members_org_id_user_id_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.org_members
    ADD CONSTRAINT org_members_org_id_user_id_key UNIQUE (org_id, user_id);


--
-- Name: org_members org_members_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.org_members
    ADD CONSTRAINT org_members_pkey PRIMARY KEY (id);


--
-- Name: orgs orgs_legacy_customer_id_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orgs
    ADD CONSTRAINT orgs_legacy_customer_id_key UNIQUE (legacy_customer_id);


--
-- Name: orgs orgs_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orgs
    ADD CONSTRAINT orgs_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (key);


--
-- Name: price_locks price_locks_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.price_locks
    ADD CONSTRAINT price_locks_pkey PRIMARY KEY (id);


--
-- Name: price_tiers price_tiers_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.price_tiers
    ADD CONSTRAINT price_tiers_pkey PRIMARY KEY (id);


--
-- Name: product_categories product_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT product_categories_pkey PRIMARY KEY (code);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: products products_sku_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_sku_key UNIQUE (sku);


--
-- Name: punches punches_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.punches
    ADD CONSTRAINT punches_pkey PRIMARY KEY (id);


--
-- Name: rebate_ledger rebate_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebate_ledger
    ADD CONSTRAINT rebate_ledger_pkey PRIMARY KEY (id);


--
-- Name: rebate_policies rebate_policies_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebate_policies
    ADD CONSTRAINT rebate_policies_pkey PRIMARY KEY (id);


--
-- Name: rebates rebates_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebates
    ADD CONSTRAINT rebates_pkey PRIMARY KEY (id);


--
-- Name: receivables receivables_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.receivables
    ADD CONSTRAINT receivables_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (role_key, permission_key);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (key);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (key);


--
-- Name: sms_codes sms_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.sms_codes
    ADD CONSTRAINT sms_codes_pkey PRIMARY KEY (id);


--
-- Name: statement_items statement_items_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.statement_items
    ADD CONSTRAINT statement_items_pkey PRIMARY KEY (id);


--
-- Name: statements statements_customer_id_period_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.statements
    ADD CONSTRAINT statements_customer_id_period_key UNIQUE (customer_id, period);


--
-- Name: statements statements_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.statements
    ADD CONSTRAINT statements_pkey PRIMARY KEY (id);


--
-- Name: stock_moves stock_moves_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.stock_moves
    ADD CONSTRAINT stock_moves_pkey PRIMARY KEY (id);


--
-- Name: stock stock_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.stock
    ADD CONSTRAINT stock_pkey PRIMARY KEY (id);


--
-- Name: stock stock_product_id_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.stock
    ADD CONSTRAINT stock_product_id_key UNIQUE (product_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: visits visits_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_pkey PRIMARY KEY (id);


--
-- Name: warehouses warehouses_name_key; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_name_key UNIQUE (name);


--
-- Name: warehouses warehouses_pkey; Type: CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_pkey PRIMARY KEY (id);


--
-- Name: customers_code_uniq; Type: INDEX; Schema: public; Owner: crm
--

CREATE UNIQUE INDEX customers_code_uniq ON public.customers USING btree (code);


--
-- Name: idx_audit_logs_action; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_audit_logs_action ON public.audit_logs USING btree (action, created_at DESC);


--
-- Name: idx_audit_logs_actor; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_audit_logs_actor ON public.audit_logs USING btree (actor_id, created_at DESC);


--
-- Name: idx_audit_logs_created; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_audit_logs_created ON public.audit_logs USING btree (created_at DESC);


--
-- Name: idx_audit_logs_entity; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_audit_logs_entity ON public.audit_logs USING btree (entity, entity_id, created_at DESC);


--
-- Name: idx_credit_ledger_cust; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_credit_ledger_cust ON public.credit_ledger USING btree (customer_id, created_at DESC);


--
-- Name: idx_cust_salesperson; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_cust_salesperson ON public.customers USING btree (salesperson_id);


--
-- Name: idx_customer_prices_cust; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_customer_prices_cust ON public.customer_prices USING btree (customer_id);


--
-- Name: idx_customers_archived_at; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_customers_archived_at ON public.customers USING btree (archived_at);


--
-- Name: idx_customers_org; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_customers_org ON public.customers USING btree (org_id);


--
-- Name: idx_event_log_created; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_event_log_created ON public.event_log USING btree (created_at DESC);


--
-- Name: idx_event_log_event; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_event_log_event ON public.event_log USING btree (event, created_at DESC);


--
-- Name: idx_event_log_user; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_event_log_user ON public.event_log USING btree (user_id, created_at DESC);


--
-- Name: idx_invitations_org; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_invitations_org ON public.invitations USING btree (org_id);


--
-- Name: idx_login_logs_created; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_login_logs_created ON public.login_logs USING btree (created_at DESC);


--
-- Name: idx_login_logs_username; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_login_logs_username ON public.login_logs USING btree (username, created_at DESC);


--
-- Name: idx_notifications_user; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id, created_at DESC);


--
-- Name: idx_order_status_log; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_order_status_log ON public.order_status_log USING btree (order_id, created_at);


--
-- Name: idx_orders_createdby; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_orders_createdby ON public.orders USING btree (created_by, created_at DESC);


--
-- Name: idx_orders_customer; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_orders_customer ON public.orders USING btree (customer_id, created_at DESC);


--
-- Name: idx_orders_status; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_orders_status ON public.orders USING btree (status);


--
-- Name: idx_org_members_org; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_org_members_org ON public.org_members USING btree (org_id);


--
-- Name: idx_org_members_user; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_org_members_user ON public.org_members USING btree (user_id);


--
-- Name: idx_products_archived_at; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_products_archived_at ON public.products USING btree (archived_at);


--
-- Name: idx_rebate_ledger_cust; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_rebate_ledger_cust ON public.rebate_ledger USING btree (customer_id, period);


--
-- Name: idx_sms_codes_phone; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_sms_codes_phone ON public.sms_codes USING btree (phone, created_at DESC);


--
-- Name: idx_statement_items; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_statement_items ON public.statement_items USING btree (statement_id);


--
-- Name: idx_stock_moves_prod; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_stock_moves_prod ON public.stock_moves USING btree (product_id, created_at DESC);


--
-- Name: idx_users_reg_status; Type: INDEX; Schema: public; Owner: crm
--

CREATE INDEX idx_users_reg_status ON public.users USING btree (reg_status) WHERE (reg_status = 'pending'::text);


--
-- Name: uq_price_tiers; Type: INDEX; Schema: public; Owner: crm
--

CREATE UNIQUE INDEX uq_price_tiers ON public.price_tiers USING btree (scope, COALESCE(level, ''::text), COALESCE(customer_id, 0), COALESCE(product_id, 0), min_qty);


--
-- Name: uq_users_phone; Type: INDEX; Schema: public; Owner: crm
--

CREATE UNIQUE INDEX uq_users_phone ON public.users USING btree (phone) WHERE ((phone IS NOT NULL) AND (phone <> ''::text));


--
-- Name: after_sale_items after_sale_items_after_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sale_items
    ADD CONSTRAINT after_sale_items_after_sale_id_fkey FOREIGN KEY (after_sale_id) REFERENCES public.after_sales(id) ON DELETE CASCADE;


--
-- Name: after_sale_items after_sale_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sale_items
    ADD CONSTRAINT after_sale_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: after_sales after_sales_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sales
    ADD CONSTRAINT after_sales_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: after_sales after_sales_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sales
    ADD CONSTRAINT after_sales_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE SET NULL;


--
-- Name: after_sales after_sales_review_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.after_sales
    ADD CONSTRAINT after_sales_review_by_fkey FOREIGN KEY (review_by) REFERENCES public.users(id);


--
-- Name: announcements announcements_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: contracts contracts_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: credit_ledger credit_ledger_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: credit_ledger credit_ledger_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.credit_ledger
    ADD CONSTRAINT credit_ledger_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE SET NULL;


--
-- Name: customer_addresses customer_addresses_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_companies customer_companies_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_companies
    ADD CONSTRAINT customer_companies_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_companies customer_companies_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_companies
    ADD CONSTRAINT customer_companies_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: customer_files customer_files_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_files
    ADD CONSTRAINT customer_files_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_prices customer_prices_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_prices
    ADD CONSTRAINT customer_prices_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_prices customer_prices_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customer_prices
    ADD CONSTRAINT customer_prices_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: customers customers_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.orgs(id);


--
-- Name: customers customers_salesperson_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_salesperson_id_fkey FOREIGN KEY (salesperson_id) REFERENCES public.users(id);


--
-- Name: damage_compensations damage_compensations_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.damage_compensations
    ADD CONSTRAINT damage_compensations_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: invitations invitations_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: invitations invitations_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.orgs(id) ON DELETE CASCADE;


--
-- Name: invitations invitations_used_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_used_by_fkey FOREIGN KEY (used_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: order_shipments order_shipments_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_shipments
    ADD CONSTRAINT order_shipments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_status_log order_status_log_operator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_status_log
    ADD CONSTRAINT order_status_log_operator_id_fkey FOREIGN KEY (operator_id) REFERENCES public.users(id);


--
-- Name: order_status_log order_status_log_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.order_status_log
    ADD CONSTRAINT order_status_log_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: orders orders_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: orders orders_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: orders orders_salesperson_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_salesperson_id_fkey FOREIGN KEY (salesperson_id) REFERENCES public.users(id);


--
-- Name: org_members org_members_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.org_members
    ADD CONSTRAINT org_members_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.orgs(id) ON DELETE CASCADE;


--
-- Name: org_members org_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.org_members
    ADD CONSTRAINT org_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: orgs orgs_legacy_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.orgs
    ADD CONSTRAINT orgs_legacy_customer_id_fkey FOREIGN KEY (legacy_customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: payments payments_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: payments payments_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id);


--
-- Name: price_locks price_locks_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.price_locks
    ADD CONSTRAINT price_locks_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: price_locks price_locks_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.price_locks
    ADD CONSTRAINT price_locks_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: price_tiers price_tiers_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.price_tiers
    ADD CONSTRAINT price_tiers_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: price_tiers price_tiers_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.price_tiers
    ADD CONSTRAINT price_tiers_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: punches punches_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.punches
    ADD CONSTRAINT punches_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: punches punches_salesperson_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.punches
    ADD CONSTRAINT punches_salesperson_id_fkey FOREIGN KEY (salesperson_id) REFERENCES public.users(id);


--
-- Name: rebate_ledger rebate_ledger_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebate_ledger
    ADD CONSTRAINT rebate_ledger_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: rebate_ledger rebate_ledger_policy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebate_ledger
    ADD CONSTRAINT rebate_ledger_policy_id_fkey FOREIGN KEY (policy_id) REFERENCES public.rebate_policies(id) ON DELETE SET NULL;


--
-- Name: rebates rebates_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.rebates
    ADD CONSTRAINT rebates_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: receivables receivables_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.receivables
    ADD CONSTRAINT receivables_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_permission_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_key_fkey FOREIGN KEY (permission_key) REFERENCES public.permissions(key) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_role_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_key_fkey FOREIGN KEY (role_key) REFERENCES public.roles(key) ON DELETE CASCADE;


--
-- Name: statement_items statement_items_statement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.statement_items
    ADD CONSTRAINT statement_items_statement_id_fkey FOREIGN KEY (statement_id) REFERENCES public.statements(id) ON DELETE CASCADE;


--
-- Name: statements statements_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.statements
    ADD CONSTRAINT statements_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: stock_moves stock_moves_operator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.stock_moves
    ADD CONSTRAINT stock_moves_operator_id_fkey FOREIGN KEY (operator_id) REFERENCES public.users(id);


--
-- Name: stock_moves stock_moves_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.stock_moves
    ADD CONSTRAINT stock_moves_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: stock stock_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.stock
    ADD CONSTRAINT stock_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: visits visits_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: visits visits_salesperson_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: crm
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_salesperson_id_fkey FOREIGN KEY (salesperson_id) REFERENCES public.users(id);


--
-- PostgreSQL database dump complete
--

\unrestrict NvxcNqxWuNQFwhDvJuk8JBvfsh7e1vUzBLvENus38BMsDPJCncAHwn5ksilcHGC

