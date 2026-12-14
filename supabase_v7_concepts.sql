-- =====================================================================
-- UniQuiz Pro V7.0 概念速查与知识引擎 · Supabase 建表脚本
-- 使用方法：打开 Supabase 后台 -> SQL Editor -> New query -> 全选粘贴 -> Run
-- 说明：本脚本可重复安全执行，完全不影响现有的 course_banks / user_study_progress 表。
-- =====================================================================

-- 1. 科目概念库表（按科目存储预置/导入的概念卡片 JSON，支持云端热更新与按章追加）
create table if not exists public.concept_banks (
  course_id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  owner_email text,
  course_name text not null default '',
  concepts jsonb not null default '[]'::jsonb,
  visibility text not null default 'public' check (visibility in ('private', 'public')),
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists idx_concept_banks_owner on public.concept_banks(owner_id);

-- 2. 个人概念学习记录表（严格私有：存 AI 实时查词生词本、掌握度、个人补充笔记与自定义提示词）
create table if not exists public.user_concepts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 3. 开启行级安全策略（RLS）
alter table public.concept_banks enable row level security;
alter table public.user_concepts enable row level security;

-- concept_banks 权限：创建者可完整读写；公开概念库所有已登录用户只读共享
drop policy if exists "concept_banks_select" on public.concept_banks;
create policy "concept_banks_select"
on public.concept_banks for select
using (
  auth.uid() = owner_id
  or visibility = 'public'
);

drop policy if exists "concept_banks_insert_own" on public.concept_banks;
create policy "concept_banks_insert_own"
on public.concept_banks for insert
with check (auth.uid() = owner_id);

drop policy if exists "concept_banks_update_own" on public.concept_banks;
create policy "concept_banks_update_own"
on public.concept_banks for update
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "concept_banks_delete_own" on public.concept_banks;
create policy "concept_banks_delete_own"
on public.concept_banks for delete
using (auth.uid() = owner_id);

-- user_concepts 权限：严格私有，仅本人可读写
drop policy if exists "user_concepts_all_own" on public.user_concepts;
create policy "user_concepts_all_own"
on public.user_concepts for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
