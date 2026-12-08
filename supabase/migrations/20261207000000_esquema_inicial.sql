-- =========================================================================
-- AseGurala - Esquema inicial (Supabase / Postgres)
-- Control de asistencia con biométrico ZKTeco MB10-VL + Arduino (relé)
-- Zona horaria de negocio: America/Lima
-- =========================================================================

-- ---------- Tablas maestras ----------

create table public.docentes (
  id          bigint generated always as identity primary key,
  dni         varchar(15)  not null unique,
  nombres     varchar(120) not null,
  apellidos   varchar(120) not null,
  email       varchar(120),
  estado      boolean      not null default true,
  created_at  timestamptz  not null default now(),
  updated_at  timestamptz  not null default now()
);

create table public.cursos (
  id          bigint generated always as identity primary key,
  codigo      varchar(30)  not null unique,
  nombre      varchar(150) not null,
  estado      boolean      not null default true,
  created_at  timestamptz  not null default now(),
  updated_at  timestamptz  not null default now()
);

-- "codigo" = ID de usuario registrado en el biométrico ZKTeco.
create table public.alumnos (
  id          bigint generated always as identity primary key,
  dni         varchar(20)  not null unique,
  codigo      varchar(30)  unique,
  nombres     varchar(120) not null,
  apellidos   varchar(120) not null default '',
  email       varchar(120),
  estado      boolean      not null default true,
  created_at  timestamptz  not null default now(),
  updated_at  timestamptz  not null default now()
);

create table public.docente_curso (
  id          bigint generated always as identity primary key,
  docente_id  bigint  not null references public.docentes(id) on delete cascade,
  curso_id    bigint  not null references public.cursos(id)   on delete cascade,
  estado      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (docente_id, curso_id)
);

create table public.horarios (
  id                bigint generated always as identity primary key,
  docente_curso_id  bigint      not null references public.docente_curso(id) on delete cascade,
  seccion           varchar(20) not null default 'A',
  dia_semana        smallint    not null check (dia_semana between 1 and 7), -- ISO: 1=lunes ... 7=domingo
  hora_inicio       time        not null,
  hora_fin          time        not null,
  estado            boolean     not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (hora_fin > hora_inicio)
);

create table public.curso_alumno (
  id          bigint generated always as identity primary key,
  curso_id    bigint  not null references public.cursos(id)  on delete cascade,
  alumno_id   bigint  not null references public.alumnos(id) on delete cascade,
  seccion     varchar(20),
  estado      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (curso_id, alumno_id)
);

-- ---------- Operación ----------

create table public.sesiones_clase (
  id                bigint generated always as identity primary key,
  horario_id        bigint      not null references public.horarios(id) on delete restrict, -- protege el historial
  fecha             date        not null,
  hora_inicio_real  timestamptz,
  hora_fin_real     timestamptz,
  estado            varchar(20) not null default 'iniciada' check (estado in ('iniciada', 'finalizada')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (horario_id, fecha)
);

create table public.asistencias (
  id               bigint generated always as identity primary key,
  sesion_clase_id  bigint      not null references public.sesiones_clase(id) on delete cascade,
  alumno_id        bigint      not null references public.alumnos(id)        on delete restrict, -- protege el historial
  estado           varchar(20) not null default 'falta' check (estado in ('asistio', 'falta')),
  hora_marcacion   timestamptz,
  origen           varchar(30) not null default 'ZKTeco MB10-VL',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (sesion_clase_id, alumno_id)
);

-- Registro crudo de cada marcación que llega del biométrico (auditoría).
create table public.marcaciones (
  id                 bigint generated always as identity primary key,
  dispositivo_id     varchar(50)  not null,
  user_id            varchar(50)  not null,
  nombre_biometrico  varchar(150),
  marcado_en         timestamptz  not null,
  resultado          varchar(30)  not null default 'pendiente',
  -- pendiente | registrada | alumno_no_encontrado | sin_sesion
  alumno_id          bigint references public.alumnos(id) on delete set null,
  sesion_clase_id    bigint references public.sesiones_clase(id) on delete set null,
  created_at         timestamptz not null default now(),
  unique (dispositivo_id, user_id, marcado_en)
);

-- Cola de comandos para el agente local (Arduino / relé del biométrico).
create table public.comandos_hardware (
  id               bigint generated always as identity primary key,
  sesion_clase_id  bigint references public.sesiones_clase(id) on delete cascade,
  comando          varchar(30) not null check (comando in ('INICIAR_CLASE', 'FINALIZAR_CLASE')),
  estado           varchar(20) not null default 'pendiente' check (estado in ('pendiente', 'en_proceso', 'ok', 'error')),
  respuesta        text,
  created_at       timestamptz not null default now(),
  procesado_at     timestamptz
);

-- Latido del agente local: estado del Arduino y del biométrico.
create table public.dispositivos (
  id               varchar(50) primary key,
  nombre           varchar(120),
  arduino_ok       boolean not null default false,
  biometrico_ok    boolean not null default false,
  mensaje          text,
  ultimo_latido    timestamptz
);

-- ---------- Índices ----------
create index on public.docente_curso (curso_id);
create index on public.horarios (docente_curso_id);
create index on public.curso_alumno (alumno_id);
create index on public.sesiones_clase (fecha, estado);
create index on public.asistencias (alumno_id);
create index on public.marcaciones (resultado);
create index on public.comandos_hardware (estado);

-- ---------- updated_at automático ----------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['docentes','cursos','alumnos','docente_curso','horarios','curso_alumno','sesiones_clase','asistencias']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.tg_set_updated_at()', t);
  end loop;
end $$;

-- ---------- Seguridad (RLS) ----------
-- Solo usuarios autenticados (administradores del panel) acceden directamente.
-- El kiosco y el agente local operan desde el servidor con la service role.
-- IMPORTANTE: desactivar el registro público de usuarios en Supabase Auth.
do $$
declare t text;
begin
  foreach t in array array['docentes','cursos','alumnos','docente_curso','horarios','curso_alumno',
                           'sesiones_clase','asistencias','marcaciones','comandos_hardware','dispositivos']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "admin_total" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- =========================================================================
-- Funciones de negocio
-- =========================================================================

-- Inicia la sesión de clase de un horario (ventana: 10 min antes del inicio hasta el fin),
-- precarga la lista de asistencia y encola el comando para encender el biométrico.
create or replace function public.iniciar_sesion(p_horario_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ahora     timestamp := (now() at time zone 'America/Lima');
  v_hoy       date      := v_ahora::date;
  v_dia       int       := extract(isodow from v_ahora)::int;
  v_h         record;
  v_existente record;
  v_sesion_id bigint;
begin
  select h.*, dc.curso_id
    into v_h
    from horarios h
    join docente_curso dc on dc.id = h.docente_curso_id
    join cursos c        on c.id = dc.curso_id
   where h.id = p_horario_id and h.estado and dc.estado and c.estado
   for update of h;

  if not found then
    return jsonb_build_object('ok', false, 'codigo', 'horario_invalido', 'mensaje', 'Horario no encontrado o inactivo.');
  end if;

  if v_h.dia_semana <> v_dia then
    return jsonb_build_object('ok', false, 'codigo', 'fuera_de_dia', 'mensaje', 'No tienes esta clase programada para hoy.');
  end if;

  if v_ahora < (v_hoy + v_h.hora_inicio - interval '10 minutes') or v_ahora >= (v_hoy + v_h.hora_fin) then
    return jsonb_build_object('ok', false, 'codigo', 'fuera_de_horario',
      'mensaje', 'Estás fuera del horario permitido (se habilita 10 min antes del inicio).');
  end if;

  select * into v_existente from sesiones_clase where horario_id = p_horario_id and fecha = v_hoy;
  if found then
    return jsonb_build_object('ok', false, 'codigo', 'ya_existe', 'sesion_id', v_existente.id,
      'mensaje', case when v_existente.estado = 'iniciada' then 'Esta clase ya está iniciada.' else 'Esta clase ya fue finalizada hoy.' end);
  end if;

  insert into sesiones_clase (horario_id, fecha, hora_inicio_real, estado)
  values (p_horario_id, v_hoy, now(), 'iniciada')
  returning id into v_sesion_id;

  insert into asistencias (sesion_clase_id, alumno_id, estado)
  select v_sesion_id, ca.alumno_id, 'falta'
    from curso_alumno ca
    join alumnos a on a.id = ca.alumno_id
   where ca.curso_id = v_h.curso_id
     and ca.estado and a.estado
     and (ca.seccion is null or ca.seccion = v_h.seccion)
  on conflict do nothing;

  insert into comandos_hardware (sesion_clase_id, comando) values (v_sesion_id, 'INICIAR_CLASE');

  return jsonb_build_object('ok', true, 'sesion_id', v_sesion_id, 'mensaje', '¡Clase iniciada! Encendiendo biométrico ZKTeco MB10-VL...');
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'codigo', 'ya_existe', 'mensaje', 'Esta clase ya está iniciada.');
end $$;

-- Finaliza la sesión y encola el apagado del biométrico.
-- El agente sincroniza las marcaciones pendientes antes de cortar el relé.
create or replace function public.finalizar_sesion(p_sesion_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_s record;
begin
  select * into v_s from sesiones_clase where id = p_sesion_id for update;

  if not found or v_s.estado <> 'iniciada' then
    return jsonb_build_object('ok', false, 'codigo', 'no_iniciada', 'mensaje', 'La clase no está iniciada o ya fue finalizada.');
  end if;

  update sesiones_clase set estado = 'finalizada', hora_fin_real = now() where id = p_sesion_id;
  insert into comandos_hardware (sesion_clase_id, comando) values (p_sesion_id, 'FINALIZAR_CLASE');

  return jsonb_build_object('ok', true, 'sesion_id', p_sesion_id, 'mensaje', 'Clase finalizada. Apagando biométrico...');
end $$;

-- Registra una marcación del biométrico y la asigna a la sesión correcta:
-- la sesión de ese día cuyo curso tiene matriculado al alumno y cuya ventana
-- (inicio programado - 15 min .. fin real) contiene la hora de marcación.
create or replace function public.registrar_marcacion(
  p_dispositivo_id text,
  p_user_id        text,
  p_nombre         text,
  p_marcado_en     timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marcacion  marcaciones%rowtype;
  v_alumno     alumnos%rowtype;
  v_sesion_id  bigint;
  v_norm       text;
  v_local      timestamp := (p_marcado_en at time zone 'America/Lima');
begin
  insert into marcaciones (dispositivo_id, user_id, nombre_biometrico, marcado_en)
  values (p_dispositivo_id, trim(p_user_id), nullif(trim(p_nombre), ''), p_marcado_en)
  on conflict (dispositivo_id, user_id, marcado_en) do update set nombre_biometrico = excluded.nombre_biometrico
  returning * into v_marcacion;

  if v_marcacion.resultado = 'registrada' then
    return jsonb_build_object('ok', true, 'duplicada', true, 'sesion_id', v_marcacion.sesion_clase_id);
  end if;

  -- 1) Por ID del biométrico (codigo) o DNI
  select * into v_alumno from alumnos
   where estado and (codigo = trim(p_user_id) or dni = trim(p_user_id))
   order by (codigo = trim(p_user_id)) desc
   limit 1;

  -- 2) Por nombre normalizado (sin espacios, guiones ni puntos)
  if not found and coalesce(trim(p_nombre), '') <> '' then
    v_norm := regexp_replace(upper(p_nombre), '[[:space:]_.-]', '', 'g');
    select * into v_alumno from alumnos
     where estado and (
       regexp_replace(upper(apellidos || nombres), '[[:space:]_.-]', '', 'g') = v_norm or
       regexp_replace(upper(nombres || apellidos), '[[:space:]_.-]', '', 'g') = v_norm)
     limit 1;
  end if;

  if v_alumno.id is null then
    update marcaciones set resultado = 'alumno_no_encontrado' where id = v_marcacion.id;
    return jsonb_build_object('ok', false, 'codigo', 'alumno_no_encontrado',
      'mensaje', format('Usuario ID %s no encontrado en el padrón.', p_user_id));
  end if;

  select s.id into v_sesion_id
    from sesiones_clase s
    join horarios h       on h.id = s.horario_id
    join docente_curso dc on dc.id = h.docente_curso_id
    join curso_alumno ca  on ca.curso_id = dc.curso_id and ca.alumno_id = v_alumno.id and ca.estado
   where s.fecha = v_local::date
     and v_local >= (s.fecha + h.hora_inicio - interval '15 minutes')
     and p_marcado_en <= coalesce(s.hora_fin_real, now() + interval '1 minute')
   order by s.hora_inicio_real desc
   limit 1;

  if v_sesion_id is null then
    update marcaciones set resultado = 'sin_sesion', alumno_id = v_alumno.id where id = v_marcacion.id;
    return jsonb_build_object('ok', false, 'codigo', 'sin_sesion',
      'mensaje', format('%s, %s no tiene una clase en curso.', v_alumno.apellidos, v_alumno.nombres));
  end if;

  insert into asistencias (sesion_clase_id, alumno_id, estado, hora_marcacion)
  values (v_sesion_id, v_alumno.id, 'asistio', p_marcado_en)
  on conflict (sesion_clase_id, alumno_id) do update
    set estado = 'asistio',
        hora_marcacion = case when asistencias.estado = 'asistio'
                              then least(asistencias.hora_marcacion, excluded.hora_marcacion)
                              else excluded.hora_marcacion end;

  update marcaciones set resultado = 'registrada', alumno_id = v_alumno.id, sesion_clase_id = v_sesion_id
   where id = v_marcacion.id;

  return jsonb_build_object('ok', true, 'sesion_id', v_sesion_id,
    'alumno', v_alumno.apellidos || ', ' || v_alumno.nombres,
    'mensaje', format('Asistencia marcada para %s, %s', v_alumno.apellidos, v_alumno.nombres));
end $$;

-- Solo el servidor (service role) puede ejecutar las funciones de negocio.
revoke execute on function public.iniciar_sesion(bigint) from public, anon, authenticated;
revoke execute on function public.finalizar_sesion(bigint) from public, anon, authenticated;
revoke execute on function public.registrar_marcacion(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.iniciar_sesion(bigint) to service_role;
grant execute on function public.finalizar_sesion(bigint) to service_role;
grant execute on function public.registrar_marcacion(text, text, text, timestamptz) to service_role;

-- El agente escucha nuevos comandos por Realtime.
alter publication supabase_realtime add table public.comandos_hardware;
