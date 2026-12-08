-- =====================================================================
-- UniQuiz V5 云端三表架构升级脚本（个人私有库 + 班级/分享码共享库 + 独立进度）
-- 使用方法：打开 Supabase 后台 -> SQL Editor -> New query -> 全选粘贴 -> Run
-- 说明：本脚本可重复安全执行，不会删除旧表 user_study_data，旧数据可自动平滑迁移。
-- =====================================================================

-- 1. 课程题库表（按课程拆分存储，支持私有 / 凭码共享 / 班级码批量共享）
create table if not exists public.course_banks (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  owner_email text,
  course_meta jsonb not null default '{}'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  visibility text not null default 'private' check (visibility in ('private', 'code', 'public')),
  share_code text,
  class_code text,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists idx_course_banks_owner on public.course_banks(owner_id);
create index if not exists idx_course_banks_share_code on public.course_banks(upper(share_code));
create index if not exists idx_course_banks_class_code on public.course_banks(upper(class_code));

-- 2. 个人订阅关系表（记录每个账号订阅了哪些共享课程）
create table if not exists public.user_subscriptions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bank_id text not null references public.course_banks(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (user_id, bank_id)
);

create index if not exists idx_user_subscriptions_user on public.user_subscriptions(user_id);

-- 3. 个人学习进度表（仅存轻量刷题记录、错题、笔记、断点，每次答题仅同步几 KB）
create table if not exists public.user_study_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. 开启行级安全策略（RLS）
alter table public.course_banks enable row level security;
alter table public.user_subscriptions enable row level security;
alter table public.user_study_progress enable row level security;

-- course_banks 权限：
-- 创建者拥有完整读写权限；订阅者与公开课仅可只读，绝不会误删改原题库
drop policy if exists "banks_select_own_or_subscribed" on public.course_banks;
create policy "banks_select_own_or_subscribed"
on public.course_banks for select
using (
  auth.uid() = owner_id
  or visibility = 'public'
  or (
    visibility = 'code'
    and exists (
      select 1 from public.user_subscriptions s
      where s.bank_id = course_banks.id and s.user_id = auth.uid()
    )
  )
);

drop policy if exists "banks_insert_own" on public.course_banks;
create policy "banks_insert_own"
on public.course_banks for insert
with check (auth.uid() = owner_id);

drop policy if exists "banks_update_own" on public.course_banks;
create policy "banks_update_own"
on public.course_banks for update
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "banks_delete_own" on public.course_banks;
create policy "banks_delete_own"
on public.course_banks for delete
using (auth.uid() = owner_id);

-- user_subscriptions 权限：仅本人可管理自己的订阅
drop policy if exists "subs_all_own" on public.user_subscriptions;
create policy "subs_all_own"
on public.user_subscriptions for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- user_study_progress 权限：严格私有，仅本人可读写
drop policy if exists "progress_all_own" on public.user_study_progress;
create policy "progress_all_own"
on public.user_study_progress for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- 5. 安全凭码订阅函数（支持 6 位课程分享码或统一班级码，不暴露任何私密题库）
create or replace function public.subscribe_by_code(p_code text)
returns table (
  bank_id text,
  course_name text,
  question_count integer,
  version integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '请先登录云端账号';
  end if;
  if length(v_code) < 3 then
    raise exception '请输入有效的分享码或班级码';
  end if;

  insert into public.user_subscriptions (user_id, bank_id)
  select v_uid, cb.id
  from public.course_banks cb
  where cb.visibility in ('code', 'public')
    and (upper(coalesce(cb.share_code, '')) = v_code or upper(coalesce(cb.class_code, '')) = v_code)
    and cb.owner_id <> v_uid
  on conflict (user_id, bank_id) do nothing;

  return query
  select
    cb.id as bank_id,
    coalesce(cb.course_meta->>'name', cb.id) as course_name,
    coalesce(jsonb_array_length(cb.questions), 0) as question_count,
    cb.version
  from public.course_banks cb
  where cb.visibility in ('code', 'public')
    and (upper(coalesce(cb.share_code, '')) = v_code or upper(coalesce(cb.class_code, '')) = v_code);
end;
$$;

grant execute on function public.subscribe_by_code(text) to authenticated;
