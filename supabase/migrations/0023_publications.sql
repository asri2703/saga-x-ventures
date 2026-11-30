-- Which brand was sent which piece.
--
-- Publishing used to be one switch for everybody: a published article was
-- visible to every brand holding a key. That stops working the moment brands
-- are paying clients rather than one site of Asri's — one buys gold coverage
-- and nothing else, another is given a piece nobody else gets.
--
-- A withdrawal sets removed_at rather than deleting the row. A brand keeps
-- its own copy of what it was sent, so the only way it learns to drop a piece
-- is by being told, and a deleted row tells nobody anything. The row is
-- deleted only when the piece itself is deleted.

create table if not exists publications (
  kind       text not null check (kind in ('article', 'insight')),
  content_id uuid not null,
  brand_id   uuid not null references brands (id) on delete cascade,
  sent_at    timestamptz not null default now(),
  removed_at timestamptz,
  primary key (kind, content_id, brand_id)
);

-- What a brand may see, and what it must drop since its cursor.
create index if not exists publications_brand_idx on publications (brand_id, kind, removed_at);

-- Service role only, like every other table here.
alter table publications enable row level security;
