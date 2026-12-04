-- Culto da Virada: confirmações de presença vindas do site (pop-up) e configuração da campanha.
create table if not exists public.virada_confirmacoes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nome text not null check (char_length(nome) between 2 and 120),
  whatsapp text not null check (char_length(whatsapp) between 8 and 30),
  pessoas int not null default 1 check (pessoas between 1 and 30),
  perfil text check (perfil in ('Membro', 'Visitante', 'Primeira vez')),
  observacao text check (char_length(observacao) <= 500),
  confirmado_whatsapp boolean not null default false
);
alter table public.virada_confirmacoes enable row level security;

-- Qualquer visitante confirma; só a equipe lê, marca e apaga
drop policy if exists "virada envia" on public.virada_confirmacoes;
create policy "virada envia" on public.virada_confirmacoes for insert to anon, authenticated with check (confirmado_whatsapp = false);
drop policy if exists "virada equipe" on public.virada_confirmacoes;
create policy "virada equipe" on public.virada_confirmacoes for all to authenticated
  using (public.is_admin() or public.is_staff()) with check (public.is_admin() or public.is_staff());

-- Avisa a liderança (sino + celular) a cada confirmação
create or replace function public.avisar_virada()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notificar_papel('intercessao', 'virada', 'Nova confirmação no Culto da Virada',
    new.nome || ' · ' || new.pessoas || case when new.pessoas = 1 then ' pessoa' else ' pessoas' end, '/admin#virada');
  return new;
end $$;
drop trigger if exists avisar_virada on public.virada_confirmacoes;
create trigger avisar_virada after insert on public.virada_confirmacoes for each row execute function public.avisar_virada();

-- Configuração editável no painel (faixa/pop-up ligados, data, horário e texto)
insert into public.settings (key, value) values
  ('virada', '{"ativo": true, "data": "2026-12-31", "horario": "", "titulo": "Culto da Virada", "texto": "Vamos começar 2027 juntos, na presença de Deus. Confirme sua presença e venha com a sua família!"}')
on conflict (key) do nothing;
