-- Teste grátis de 5 dias pra dono de restaurante, pedido direto na landing
-- /para-restaurantes (ver TrialSignupForm) — sem precisar de admin criar a
-- conta manualmente. O cadastro usa o fluxo normal de auth.signUp (igual
-- /signup), só que manda o nome/categoria do restaurante como metadata do
-- usuário; o próprio gatilho de criação de conta lê essa metadata e já
-- cria o restaurante + eleva o papel pra restaurant_owner na mesma
-- transação — funciona tanto com confirmação de e-mail ligada quanto
-- desligada, sem precisar de uma segunda chamada de servidor depois do
-- signup.

alter table restaurants add column if not exists trial_ends_at timestamptz;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $function$
declare
  trial_name text := new.raw_user_meta_data ->> 'trial_restaurant_name';
  trial_category text := new.raw_user_meta_data ->> 'trial_restaurant_category';
  new_restaurant_id uuid;
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'phone'
  );

  if trial_name is not null and trim(trial_name) <> '' then
    insert into public.restaurants (name, category, owner_id, trial_ends_at)
    values (trim(trial_name), coalesce(nullif(trim(trial_category), ''), 'Geral'), new.id, now() + interval '5 days')
    returning id into new_restaurant_id;

    update public.profiles
    set role = 'restaurant_owner', restaurant_id = new_restaurant_id
    where id = new.id;
  end if;

  return new;
end;
$function$;
