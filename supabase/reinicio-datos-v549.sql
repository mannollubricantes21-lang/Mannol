-- ============================================================
-- v5.49.0 · Reinicio de datos de operación
-- ============================================================
-- El panel Admin → «Reiniciar datos» (v5.49.0) borra ventas, comisiones,
-- traspasos y demás datos de operación. Siete tablas ya tenían policy de
-- borrado admin desde versiones anteriores; estas cinco no la tenían, así
-- que sin este paso la base rechazaría el borrado con «row-level security».
-- Ejecuta este archivo UNA vez en el SQL Editor de Supabase si tu base se
-- instaló antes de la v5.49.0. En una instalación nueva no hace falta:
-- instalar.sql ya incluye estas policies.
-- Solo el admin borra; ni gestores ni vendedores.
-- ============================================================

alter table public.daily_closures    enable row level security;
alter table public.transfer_requests enable row level security;
alter table public.stock_movements   enable row level security;
alter table public.web_vitals        enable row level security;
alter table public.pin_attempts      enable row level security;

drop policy if exists "daily_closures_delete_admin" on public.daily_closures;
create policy "daily_closures_delete_admin" on public.daily_closures
  for delete to authenticated using (public.is_admin());

drop policy if exists "transfer_requests_delete_admin" on public.transfer_requests;
create policy "transfer_requests_delete_admin" on public.transfer_requests
  for delete to authenticated using (public.is_admin());

drop policy if exists "stock_movements_delete_admin" on public.stock_movements;
create policy "stock_movements_delete_admin" on public.stock_movements
  for delete to authenticated using (public.is_admin());

drop policy if exists "web_vitals_delete_admin" on public.web_vitals;
create policy "web_vitals_delete_admin" on public.web_vitals
  for delete to authenticated using (public.is_admin());

drop policy if exists "pin_attempts_delete_admin" on public.pin_attempts;
create policy "pin_attempts_delete_admin" on public.pin_attempts
  for delete to authenticated using (public.is_admin());
