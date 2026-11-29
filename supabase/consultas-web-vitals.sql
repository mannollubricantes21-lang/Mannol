-- =====================================================
-- MANNOL POS · Consultas de telemetría web_vitals (Etapa C)
-- =====================================================
-- Complemento del panel «Rendimiento» del menú de home: cuando haya
-- acumuladas 1-2 semanas de uso real, ejecutar SOLO la consulta que haga
-- falta en Supabase → SQL Editor (el editor corre como postgres, así que
-- ve todo sin importar RLS). Todas las consultas son de solo lectura.
--
-- Umbral Core Web Vitals (p75): LCP ≤ 2.5 s · INP ≤ 200 ms · CLS ≤ 0.1.
-- Decisión del sprint de optimización: optimizar la vista con peor p75
-- que además concentre más muestras (peso real en el equipo).

-- ─────────────────────────────────────────────────────
-- 1 · p75 por métrica (últimos 14 días) — el número del panel, con detalle
-- ─────────────────────────────────────────────────────
select
  metric,
  round((percentile_cont(0.75) within group (order by value))::numeric, 3) as p75,
  count(*) as muestras,
  min(created_at) as desde,
  max(created_at) as hasta
from public.web_vitals
where created_at > now() - interval '14 days'
group by metric
order by metric;

-- ─────────────────────────────────────────────────────
-- 2 · p75 por vista (últimos 14 días) — ¿dónde duele?
-- ─────────────────────────────────────────────────────
select
  metric,
  coalesce(view, '(sin vista)') as vista,
  round((percentile_cont(0.75) within group (order by value))::numeric, 3) as p75,
  count(*) as muestras
from public.web_vitals
where created_at > now() - interval '14 days'
group by metric, view
order by metric, p75 desc;

-- ─────────────────────────────────────────────────────
-- 3 · p75 por semana (últimas 8 semanas) — tendencia antes/después de una
--     optimización (la «después» debe mejorar y sostenerse)
-- ─────────────────────────────────────────────────────
select
  metric,
  date_trunc('week', created_at)::date as semana,
  round((percentile_cont(0.75) within group (order by value))::numeric, 3) as p75,
  count(*) as muestras
from public.web_vitals
where created_at > now() - interval '8 weeks'
group by metric, date_trunc('week', created_at)
order by metric, semana desc;

-- ─────────────────────────────────────────────────────
-- 4 · Peores vistas por p75 de LCP (las candidatas a optimizar, con peso)
-- ─────────────────────────────────────────────────────
select
  coalesce(view, '(sin vista)') as vista,
  build,
  round((percentile_cont(0.75) within group (order by value))::numeric, 3) as p75_lcp_ms,
  count(*) as muestras
from public.web_vitals
where metric = 'LCP'
  and created_at > now() - interval '14 days'
group by view, build
order by p75_lcp_ms desc
limit 10;

-- ─────────────────────────────────────────────────────
-- 5 · Distribución de calidad por métrica (cuántos equipos están bien)
-- ─────────────────────────────────────────────────────
select
  metric,
  rating,
  count(*) as muestras,
  round(100.0 * count(*) / sum(count(*)) over (partition by metric), 1) as pct
from public.web_vitals
where created_at > now() - interval '14 days'
group by metric, rating
order by metric, rating;

-- ─────────────────────────────────────────────────────
-- 6 · Participación del equipo (¿ya miden todos los dispositivos?)
--     Si un usuario no aparece, su teléfono no está reportando:
--     revisar que tenga sesión iniciada y versión ≥ v5.40.0.
-- ─────────────────────────────────────────────────────
select
  u.email,
  count(*) as muestras,
  -- v5.42.1: calificado con w. — sin esto PostgreSQL da ERROR 42702
  -- «column reference "created_at" is ambiguous» porque web_vitals Y
  -- auth.users tienen created_at. Queremos la fecha de las MUESTRAS.
  min(w.created_at)::date as primera,
  max(w.created_at)::date as ultima
from public.web_vitals w
left join auth.users u on u.id = w.user_id
group by u.email
order by muestras desc;
