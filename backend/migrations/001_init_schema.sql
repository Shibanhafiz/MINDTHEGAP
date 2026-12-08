begin;

create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    full_name text,
    role text not null check (role in ('student', 'job_seeker')),
    institution text,
    education_level text,
    graduation_year integer,
    bio text,
    location text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    role text not null check (role in ('user', 'admin')),
    created_at timestamptz not null default now()
);

create table if not exists public.skills (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    category text,
    created_at timestamptz not null default now()
);

create table if not exists public.user_skills (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    skill_id uuid not null references public.skills(id) on delete cascade,
    evidence_type text not null check (evidence_type in ('repository_detected', 'assessment_verified')),
    source text,
    confidence integer check (confidence is null or (confidence >= 0 and confidence <= 100)),
    created_at timestamptz not null default now(),
    constraint user_skills_unique_user_skill unique (user_id, skill_id)
);

create table if not exists public.github_connections (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    github_username text not null,
    access_token_encrypted text not null,
    connected_at timestamptz not null default now(),
    constraint github_connections_unique_user unique (user_id)
);

create table if not exists public.repositories (
    id uuid primary key default gen_random_uuid(),
    github_connection_id uuid not null references public.github_connections(id) on delete cascade,
    github_repo_id integer not null,
    full_name text not null,
    description text,
    language text,
    stargazers_count integer,
    forks_count integer,
    updated_at_github timestamptz,
    is_selected boolean not null default false,
    created_at timestamptz not null default now()
);

create table if not exists public.assessments (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    description text,
    type text not null check (type in ('mcq', 'coding')),
    skill_id uuid not null references public.skills(id) on delete cascade,
    passing_score integer not null,
    created_by uuid not null references auth.users(id) on delete cascade,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    constraint assessments_passing_score_range check (passing_score >= 0 and passing_score <= 100)
);

create table if not exists public.assessment_questions (
    id uuid primary key default gen_random_uuid(),
    assessment_id uuid not null references public.assessments(id) on delete cascade,
    question_text text not null,
    question_type text not null check (question_type in ('mcq', 'coding')),
    options jsonb,
    correct_answer text,
    test_cases jsonb,
    points integer not null default 1,
    order_index integer not null
);

create table if not exists public.assessment_attempts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    assessment_id uuid not null references public.assessments(id) on delete cascade,
    score integer not null,
    max_score integer not null,
    passed boolean not null,
    answers jsonb,
    completed_at timestamptz not null default now()
);

create table if not exists public.job_descriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    title text,
    company text,
    raw_text text not null,
    extracted_skills jsonb,
    created_at timestamptz not null default now()
);

create table if not exists public.gap_analyses (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    job_description_id uuid not null references public.job_descriptions(id) on delete cascade,
    results jsonb not null,
    created_at timestamptz not null default now()
);

create table if not exists public.roadmaps (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    gap_analysis_id uuid references public.gap_analyses(id) on delete set null,
    title text not null,
    description text,
    created_at timestamptz not null default now()
);

create table if not exists public.roadmap_items (
    id uuid primary key default gen_random_uuid(),
    roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
    milestone text not null,
    title text not null,
    description text,
    type text not null check (type in ('exercise', 'project')),
    order_index integer not null,
    is_completed boolean not null default false,
    completed_at timestamptz
);

create table if not exists public.opportunities (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    company text not null,
    description text,
    skills_required jsonb,
    location text,
    application_url text,
    is_active boolean not null default true,
    created_by uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.skills enable row level security;
alter table public.user_skills enable row level security;
alter table public.github_connections enable row level security;
alter table public.repositories enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.job_descriptions enable row level security;
alter table public.gap_analyses enable row level security;
alter table public.roadmaps enable row level security;
alter table public.roadmap_items enable row level security;
alter table public.opportunities enable row level security;

create policy profiles_select_own on public.profiles
    for select to authenticated using (id = auth.uid());
create policy profiles_insert_own on public.profiles
    for insert to authenticated with check (id = auth.uid());
create policy profiles_update_own on public.profiles
    for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_delete_own on public.profiles
    for delete to authenticated using (id = auth.uid());

create policy user_roles_select_own on public.user_roles
    for select to authenticated using (user_id = auth.uid());

create policy skills_select_authenticated on public.skills
    for select to authenticated using (true);

create policy user_skills_select_own on public.user_skills
    for select to authenticated using (user_id = auth.uid());
create policy user_skills_insert_own on public.user_skills
    for insert to authenticated with check (user_id = auth.uid());
create policy user_skills_update_own on public.user_skills
    for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy user_skills_delete_own on public.user_skills
    for delete to authenticated using (user_id = auth.uid());

create policy github_connections_select_own on public.github_connections
    for select to authenticated using (user_id = auth.uid());
create policy github_connections_insert_own on public.github_connections
    for insert to authenticated with check (user_id = auth.uid());
create policy github_connections_update_own on public.github_connections
    for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy github_connections_delete_own on public.github_connections
    for delete to authenticated using (user_id = auth.uid());

create policy repositories_select_own on public.repositories
    for select to authenticated
    using (github_connection_id in (select id from public.github_connections where user_id = auth.uid()));
create policy repositories_insert_own on public.repositories
    for insert to authenticated
    with check (github_connection_id in (select id from public.github_connections where user_id = auth.uid()));
create policy repositories_update_own on public.repositories
    for update to authenticated
    using (github_connection_id in (select id from public.github_connections where user_id = auth.uid()))
    with check (github_connection_id in (select id from public.github_connections where user_id = auth.uid()));
create policy repositories_delete_own on public.repositories
    for delete to authenticated
    using (github_connection_id in (select id from public.github_connections where user_id = auth.uid()));

create policy assessments_select_authenticated on public.assessments
    for select to authenticated using (true);

create policy assessment_questions_select_authenticated on public.assessment_questions
    for select to authenticated using (true);

create policy assessment_attempts_select_own on public.assessment_attempts
    for select to authenticated using (user_id = auth.uid());
create policy assessment_attempts_insert_own on public.assessment_attempts
    for insert to authenticated with check (user_id = auth.uid());
create policy assessment_attempts_update_own on public.assessment_attempts
    for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy assessment_attempts_delete_own on public.assessment_attempts
    for delete to authenticated using (user_id = auth.uid());

create policy job_descriptions_select_own on public.job_descriptions
    for select to authenticated using (user_id = auth.uid());
create policy job_descriptions_insert_own on public.job_descriptions
    for insert to authenticated with check (user_id = auth.uid());
create policy job_descriptions_update_own on public.job_descriptions
    for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy job_descriptions_delete_own on public.job_descriptions
    for delete to authenticated using (user_id = auth.uid());

create policy gap_analyses_select_own on public.gap_analyses
    for select to authenticated using (user_id = auth.uid());
create policy gap_analyses_insert_own on public.gap_analyses
    for insert to authenticated with check (user_id = auth.uid());
create policy gap_analyses_update_own on public.gap_analyses
    for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy gap_analyses_delete_own on public.gap_analyses
    for delete to authenticated using (user_id = auth.uid());

create policy roadmaps_select_own on public.roadmaps
    for select to authenticated using (user_id = auth.uid());
create policy roadmaps_insert_own on public.roadmaps
    for insert to authenticated with check (user_id = auth.uid());
create policy roadmaps_update_own on public.roadmaps
    for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy roadmaps_delete_own on public.roadmaps
    for delete to authenticated using (user_id = auth.uid());

create policy roadmap_items_select_own on public.roadmap_items
    for select to authenticated
    using (roadmap_id in (select id from public.roadmaps where user_id = auth.uid()));
create policy roadmap_items_insert_own on public.roadmap_items
    for insert to authenticated
    with check (roadmap_id in (select id from public.roadmaps where user_id = auth.uid()));
create policy roadmap_items_update_own on public.roadmap_items
    for update to authenticated
    using (roadmap_id in (select id from public.roadmaps where user_id = auth.uid()))
    with check (roadmap_id in (select id from public.roadmaps where user_id = auth.uid()));
create policy roadmap_items_delete_own on public.roadmap_items
    for delete to authenticated
    using (roadmap_id in (select id from public.roadmaps where user_id = auth.uid()));

create policy opportunities_select_authenticated on public.opportunities
    for select to authenticated using (true);

create index if not exists user_skills_user_id_idx on public.user_skills (user_id);
create index if not exists user_skills_skill_id_idx on public.user_skills (skill_id);
create index if not exists github_connections_user_id_idx on public.github_connections (user_id);
create index if not exists repositories_github_connection_id_idx on public.repositories (github_connection_id);
create index if not exists assessment_attempts_user_id_idx on public.assessment_attempts (user_id);
create index if not exists assessment_attempts_assessment_id_idx on public.assessment_attempts (assessment_id);
create index if not exists job_descriptions_user_id_idx on public.job_descriptions (user_id);
create index if not exists gap_analyses_user_id_idx on public.gap_analyses (user_id);
create index if not exists roadmaps_user_id_idx on public.roadmaps (user_id);
create index if not exists roadmap_items_roadmap_id_idx on public.roadmap_items (roadmap_id);

commit;
