-- =========================================================================
-- AseGurala - Elimina el esquema anterior (o una instalación previa de este)
-- para poder aplicar la migración desde cero.
--
-- ⚠ BORRA TODOS LOS DATOS de estas tablas. Usar solo en un proyecto vacío
--   o de pruebas. No toca auth.users (usuarios del panel).
--
-- Orden en el SQL Editor de Supabase:
--   1. supabase/reset_esquema_anterior.sql   (este archivo)
--   2. supabase/migrations/20261207000000_esquema_inicial.sql
--   3. supabase/seed.sql
-- =========================================================================

begin;

drop table if exists
  public.asistencias,
  public.marcaciones,
  public.comandos_hardware,
  public.comandos,
  public.sesiones_clase,
  public.horarios,
  public.curso_alumno,
  public.docente_curso,
  public.alumnos,
  public.cursos,
  public.docentes,
  public.dispositivos
cascade;

-- Funciones del esquema anterior y de este (todas sus sobrecargas)
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as firma
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('iniciar_sesion', 'finalizar_sesion', 'confirmar_comando', 'expirar_comandos',
                         'registrar_marcacion', 'tg_set_updated_at')
  loop
    execute format('drop function %s cascade', f.firma);
    raise notice 'Eliminada: %', f.firma;
  end loop;
end $$;

commit;
