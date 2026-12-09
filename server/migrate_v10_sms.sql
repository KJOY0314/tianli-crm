-- v10：手机号 + 短信验证码登录（自助注册）
-- 说明：users 已有 phone / phone_verified_at（唯一索引 uq_users_phone），这里只补审核状态和验证码表。

alter table users add column if not exists reg_status text not null default 'approved';  -- approved | pending | rejected
alter table users add column if not exists source text not null default 'admin';       -- admin | sms | invite

create table if not exists sms_codes (
  id          serial primary key,
  phone       text not null,
  code_hash   text not null,
  purpose     text not null default 'login',
  expires_at  timestamptz not null,
  attempts    integer not null default 0,
  used_at     timestamptz,
  ip          text,
  created_at  timestamptz not null default now()
);

create index if not exists idx_sms_codes_phone on sms_codes (phone, created_at desc);
create index if not exists idx_users_reg_status on users (reg_status) where reg_status = 'pending';
