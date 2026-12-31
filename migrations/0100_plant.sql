-- One row for each workspace. Times of the plan are the plant's own clock; times of records are UTC.
create table plant (
  id text primary key,
  workspace_id text not null unique references organization(id) on delete cascade,
  timezone text not null default 'America/Chicago',
  address text not null default '',
  reviewers text not null default '[]',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create table line (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  name text not null,
  hours text not null,
  washes text not null,
  wash_minutes integer not null default 240,
  full_clean integer not null,
  quick_clean integer not null,
  setup_change integer not null default 0,
  overnight integer not null default 1,
  closed text not null default '[]',
  full_steps text not null default '[]',
  tests text not null default '[]',
  -- what is on the line: 'clean', 'unknown' or 'product', with what that product held at the time
  now_state text not null default 'unknown' check (now_state in ('clean', 'unknown', 'product')),
  now_product text,
  now_allergens text not null default '[]',
  now_since text,
  floor_note text,
  floor_note_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index line_workspace on line (workspace_id, created_at);
create table product (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  name text not null,
  code text not null default '',
  ingredients text not null default '',
  allergens text not null default '[]',
  setup text not null default '',
  clean_before integer not null default 0,
  speeds text not null default '{}',
  -- nobody plans a product until a named person has checked its allergens
  confirmed_by text,
  confirmed_at text,
  retired integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index product_workspace on product (workspace_id, name);
create table pair_rule (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  from_product text not null references product(id) on delete cascade,
  to_product text not null references product(id) on delete cascade,
  minutes integer,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (from_product, to_product)
);
create index pair_workspace on pair_rule (workspace_id);
create table customer_order (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  number text not null default '',
  product_id text not null references product(id),
  qty real not null,
  made real not null default 0,
  due text not null,
  earliest text,
  customer text not null default '',
  rush integer not null default 0,
  status text not null default 'open' check (status in ('open', 'hold', 'done')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index order_workspace on customer_order (workspace_id, status, due);
create table plan (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  number integer not null,
  status text not null default 'draft' check (status in ('draft', 'issued', 'replaced')),
  start text not null,
  input text not null,
  suggested text not null,
  by_due text not null,
  by_ladder text not null,
  own text,
  chosen text not null default 'suggested' check (chosen in ('suggested', 'own')),
  made_by text not null,
  issued_by text,
  issued_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (workspace_id, number)
);
-- What the floor does: one row for each run and each clean of an issued plan, in the order of the line.
create table task (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  plan_id text not null references plan(id) on delete cascade,
  line_id text not null references line(id) on delete cascade,
  seq integer not null,
  kind text not null check (kind in ('run', 'full', 'quick', 'setup', 'wash')),
  status text not null default 'planned' check (status in ('planned', 'going', 'failed', 'done', 'skipped')),
  planned_start text not null,
  planned_end text not null,
  order_id text references customer_order(id) on delete set null,
  product_id text references product(id) on delete set null,
  product_name text not null default '',
  allergens text not null default '[]',
  from_name text not null default '',
  leaving text not null default '[]',
  why text not null default '',
  steps text not null default '[]',
  qty real,
  made real,
  lot text not null default '',
  late integer not null default 0,
  -- a run that stops for a sanitation is two parts
  part integer not null default 1,
  parts integer not null default 1,
  started_at text,
  started_by text,
  finished_at text,
  finished_by text,
  -- the line's state before this task began, so that a start made by mistake can be taken back
  was text,
  note text not null default '',
  reviewed_at text,
  reviewed_by text,
  review_note text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index task_line on task (workspace_id, line_id, status);
create index task_plan on task (plan_id, line_id, seq);
-- Each try at a clean. Rows are only ever added.
create table clean_try (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  task_id text not null references task(id) on delete cascade,
  number integer not null,
  started_at text not null,
  finished_at text not null,
  steps text not null,
  looked_clean integer not null,
  tests text not null,
  passed integer not null,
  correction text not null default '',
  note text not null default '',
  done_by text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (task_id, number)
);
create index try_workspace on clean_try (workspace_id, created_at);
create trigger clean_try_fixed before update on clean_try begin select raise(abort, 'A cleaning record cannot be changed'); end;
