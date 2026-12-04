-- Culto da Virada: quantas das pessoas são crianças (para calcular a comida) e link do grupo do WhatsApp.
alter table public.virada_confirmacoes add column if not exists criancas int not null default 0;
alter table public.virada_confirmacoes drop constraint if exists virada_criancas_ok;
alter table public.virada_confirmacoes add constraint virada_criancas_ok check (criancas >= 0 and criancas <= pessoas);

update public.settings
set value = value || '{"grupo": "https://chat.whatsapp.com/BVWwR5gbqdOAI74uDgjbn2"}'::jsonb, updated_at = now()
where key = 'virada' and not (value ? 'grupo');

-- Aviso para a liderança já mostra adultos e crianças
create or replace function public.avisar_virada()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notificar_papel('intercessao', 'virada', 'Nova confirmação no Culto da Virada',
    new.nome || ' · ' || new.pessoas || case when new.pessoas = 1 then ' pessoa' else ' pessoas' end
      || case when new.criancas > 0 then ' (' || new.criancas || case when new.criancas = 1 then ' criança)' else ' crianças)' end else '' end,
    '/admin#virada');
  return new;
end $$;
